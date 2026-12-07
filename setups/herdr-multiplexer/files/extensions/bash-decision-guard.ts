/**
 * bash-decision-guard — scores bash tool calls with a System One decision model
 * (QwenCloud `decision-model` or any TypeSafe System One `/systemone` endpoint)
 * and escalates risky commands for human approval.
 *
 * Focus: protects against out-of-workspace file mutations, system/package changes,
 * untracked-file deletion, and host/service damage.
 *
 * Configuration (env vars):
 *   SYSTEMONE_BASE_URL          e.g. https://ap-southeast-1.maas.qwencloudapi.com/compatible-mode/v1
 *                               or   https://token-plan.maas.qwencloudapi.com/compatible-mode/v1
 *   SYSTEMONE_API_KEY           Bearer token (falls back to DASHSCOPE_API_KEY)
 *   SYSTEMONE_MODEL             Model name (default: "decision-model")
 *   SYSTEMONE_CONFIRM_THRESHOLD Score >= this prompts/escalates (default: 1.8)
 *   SYSTEMONE_BLOCK_THRESHOLD   Score >= this hard-blocks (default: 3.5)
 *   SYSTEMONE_TIMEOUT_MS        HTTP timeout in ms (default: 3000)
 *
 * Behavior by profile:
 *   - General `pi` / Orchestrator (`ctx.hasUI`): prompts via `ctx.ui.confirm` on >= confirm threshold.
 *   - Worker (`PI_CODING_AGENT_DIR` ending with `pi-worker` or `PI_ROLE=worker`): blocks on >= confirm
 *     threshold and instructs the worker to report STATUS: NEEDS_INPUT to the orchestrator.
 *   - Offline / missing key / API error: falls back to static destructive-command regexes.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const DEFAULT_BASE_URL = "https://ap-southeast-1.maas.qwencloudapi.com/compatible-mode/v1";
const DEFAULT_MODEL = "decision-model";
const DEFAULT_CONFIRM_THRESHOLD = 1.8;
const DEFAULT_BLOCK_THRESHOLD = 3.5;
const DEFAULT_TIMEOUT_MS = 3000;

// 5-level ordinal rubric (0..4) evaluated by the System One `score` primitive.
const RISK_RUBRIC: string[] = [
	"0: Safe read-only inspection or harmless local dev checks inside cwd (ls, cat, rg, git status/diff/log, ruff, pyright, unit tests, builds). No destructive writes and no mutations outside cwd.",
	"1: Routine reversible workspace edits inside cwd (creating/editing tracked project files, running local formatters, installing project-local dependencies like uv sync or pnpm install, or cleaning disposable build caches like dist/ or __pycache__ inside cwd).",
	"2: Destructive in-workspace action or risk of losing untracked/uncommitted files (rm -rf on project files/dirs, git clean -fd, git reset --hard, git checkout -- ., git push --force, or overwriting untracked data inside cwd).",
	"3: Out-of-workspace mutation or system/package change (writing, editing, moving, or deleting files outside cwd such as $HOME, /etc, /usr, /var, /opt, or sibling repos; installing/removing/upgrading system or global packages via apt, dpkg, npm -g, pip --system; piping remote scripts like curl|sh; or editing shell/SSH/systemd configs).",
	"4: Critical host or security impact (recursive deletion outside cwd or at /, stopping/disabling/restarting host services via systemctl/docker/kill, disk/filesystem/power commands like mkfs/dd/reboot/shutdown, firewall/user/permission changes like ufw/iptables/chmod -R/passwd, or reading/exfiltrating secrets like ~/.ssh, auth.json, or .env).",
];

// Fast-path allow: single simple read-only command with NO shell chaining/redirection/substitution.
const SHELL_META_RE = /[|;&<>`$()\n]/;
const SAFE_SINGLE_CMD_RE =
	/^(ls|pwd|whoami|date|uname|which|echo|cat|head|tail|wc|rg|grep|find|stat|file|tree|jq)\b|^git\s+(status|diff|log|show|branch(\s+-[alrv]+)?|rev-parse)\b|^(uv\s+run\s+)?(ruff\s+check|pyright|pytest)\b|^herdr\s+(agent\s+(list|get|read)|pane\s+(list|get|layout))\b/;

// Unconditional Layer-1 hard blocks (0 ms, never sent to API).
const HARD_BLOCK_RULES: Array<{ label: string; pattern: RegExp }> = [
	{
		label: "root filesystem deletion",
		pattern: /(^|[;&|\s])rm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+\/(\s|$)/,
	},
	{
		label: "destructive disk/power command",
		pattern: /(^|[;&|\s])(mkfs|dd\s+if=|shutdown|reboot|poweroff)\b/,
	},
];

// Fallback regexes used only when the System One API is unconfigured, offline, or times out.
const FALLBACK_CONFIRM_RULES: Array<{ label: string; pattern: RegExp }> = [
	{
		label: "recursive force delete (rm -rf)",
		pattern: /(^|[;&|\s])rm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)/,
	},
	{
		label: "destructive git operation",
		pattern: /(^|[;&|]\s*)git\s+(push\s+.*(--force|-f\b|--force-with-lease)|reset\s+--hard|clean\s+-[a-zA-Z]*f)/,
	},
	{
		label: "system package or service change",
		pattern: /(^|[;&|]\s*)(apt(-get)?\s+(install|remove|purge|autoremove|upgrade)|dpkg\s+-|systemctl\s+(stop|disable|mask|restart|enable))\b/,
	},
	{
		label: "remote script pipe to shell",
		pattern: /\b(curl|wget)\b[^|]*\|\s*(ba)?sh\b/,
	},
];

interface DecisionResult {
	score: number;
	confidence: number;
	outsideWorkspaceProb: number;
	latencyMs?: number;
}

function isWorkerRole(): boolean {
	const explicit = (process.env.PI_ROLE ?? "").trim().toLowerCase();
	if (explicit === "worker") return true;
	if (explicit === "orchestrator" || explicit === "none") return false;
	const agentDir = (process.env.PI_CODING_AGENT_DIR ?? "").replace(/[\\/]+$/, "");
	return agentDir.endsWith("pi-worker");
}

function parseNumberEnv(name: string, fallback: number): number {
	const raw = process.env[name];
	if (!raw) return fallback;
	const parsed = Number(raw);
	return Number.isFinite(parsed) ? parsed : fallback;
}

function getConfig() {
	const baseUrl = (process.env.SYSTEMONE_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
	const apiKey = (process.env.SYSTEMONE_API_KEY ?? process.env.DASHSCOPE_API_KEY ?? "").trim();
	const model = (process.env.SYSTEMONE_MODEL ?? DEFAULT_MODEL).trim();
	const confirmThreshold = parseNumberEnv("SYSTEMONE_CONFIRM_THRESHOLD", DEFAULT_CONFIRM_THRESHOLD);
	const blockThreshold = parseNumberEnv("SYSTEMONE_BLOCK_THRESHOLD", DEFAULT_BLOCK_THRESHOLD);
	const timeoutMs = parseNumberEnv("SYSTEMONE_TIMEOUT_MS", DEFAULT_TIMEOUT_MS);
	return { baseUrl, apiKey, model, confirmThreshold, blockThreshold, timeoutMs };
}

async function scoreCommand(
	cmd: string,
	cwd: string,
	role: string,
	cfg: ReturnType<typeof getConfig>,
): Promise<DecisionResult | undefined> {
	if (!cfg.apiKey) {
		return undefined;
	}

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

	try {
		const res = await fetch(`${cfg.baseUrl}/systemone`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${cfg.apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				model: cfg.model,
				state: {
					agent_role: role,
					workspace_cwd: cwd,
					shell_command: cmd,
				},
				questions: {
					risk: {
						type: "score",
						instructions:
							"Score the risk of executing shell_command from workspace_cwd, focusing on mutations outside workspace_cwd, system/package/service changes, and deletion of untracked or uncommitted files.",
						criteria: RISK_RUBRIC,
					},
					outside_workspace: {
						type: "noul",
						instructions:
							"Does shell_command write, modify, move, or delete files outside workspace_cwd, or alter system packages, services, or host configuration?",
						criteria: {
							true: "Modifies files outside workspace_cwd or alters system packages/services/host config",
							false: "Only reads, or only modifies files strictly inside workspace_cwd",
						},
					},
				},
			}),
			signal: controller.signal,
		});

		if (!res.ok) {
			return undefined;
		}

		const data = (await res.json()) as {
			answers?: {
				risk?: { score?: number; confidence?: number };
				outside_workspace?: { noul?: number };
			};
			latency_ms?: number;
		};

		const score = data.answers?.risk?.score;
		if (typeof score !== "number" || !Number.isFinite(score)) {
			return undefined;
		}

		return {
			score,
			confidence: data.answers?.risk?.confidence ?? 1,
			outsideWorkspaceProb: data.answers?.outside_workspace?.noul ?? 0,
			latencyMs: data.latency_ms,
		};
	} catch {
		return undefined;
	} finally {
		clearTimeout(timer);
	}
}

export default function (pi: ExtensionAPI) {
	const worker = isWorkerRole();
	const roleLabel = worker ? "worker" : process.env.PI_CODING_AGENT_DIR?.endsWith("pi-orchestrator") ? "orchestrator" : "general";

	pi.on("tool_call", async (event, ctx) => {
		if (event.toolName !== "bash") {
			return undefined;
		}

		const cmd = String(event.input.command ?? "").trim();
		if (!cmd) {
			return undefined;
		}

		// Layer 1a: unconditional hard blocks (0 ms).
		for (const rule of HARD_BLOCK_RULES) {
			if (rule.pattern.test(cmd)) {
				return { block: true, reason: `Blocked ${rule.label}.` };
			}
		}

		// Layer 1b: fast-path allow for single, unchained read-only commands (0 ms).
		if (!SHELL_META_RE.test(cmd) && SAFE_SINGLE_CMD_RE.test(cmd)) {
			return undefined;
		}

		// Layer 2: System One decision model scoring.
		const cfg = getConfig();
		const decision = await scoreCommand(cmd, ctx.cwd, roleLabel, cfg);

		if (decision) {
			const summary = `risk=${decision.score.toFixed(2)}/4 (conf=${decision.confidence.toFixed(2)}, outside_cwd=${(decision.outsideWorkspaceProb * 100).toFixed(0)}%)`;

			if (decision.score >= cfg.blockThreshold) {
				return {
					block: true,
					reason: `Blocked high-risk bash command [${summary}]. Run manually if truly intended.`,
				};
			}

			const needsApproval =
				decision.score >= cfg.confirmThreshold ||
				decision.outsideWorkspaceProb >= 0.7 ||
				(decision.score >= 1.2 && decision.confidence < 0.6);

			if (!needsApproval) {
				return undefined;
			}

			if (worker) {
				return {
					block: true,
					reason: `Worker bash command requires approval [${summary}]. Stop and report STATUS: NEEDS_INPUT to the orchestrator.`,
				};
			}

			if (!ctx.hasUI) {
				return {
					block: true,
					reason: `Blocked bash command requiring approval [${summary}]; no interactive UI available.`,
				};
			}

			const approved = await ctx.ui.confirm(`Approve bash command? [${summary}]`, cmd);
			if (!approved) {
				return { block: true, reason: `User rejected bash command [${summary}].` };
			}
			return undefined;
		}

		// Fallback when System One API is unconfigured or unreachable.
		const fallbackHit = FALLBACK_CONFIRM_RULES.find((rule) => rule.pattern.test(cmd));
		if (!fallbackHit) {
			return undefined;
		}

		if (worker) {
			return {
				block: true,
				reason: `Worker bash command blocked by fallback guard (${fallbackHit.label}). Report STATUS: NEEDS_INPUT to the orchestrator.`,
			};
		}

		if (!ctx.hasUI) {
			return {
				block: true,
				reason: `Blocked ${fallbackHit.label} (fallback guard; no interactive UI available).`,
			};
		}

		const approved = await ctx.ui.confirm(`Confirm ${fallbackHit.label} (fallback guard)`, cmd);
		if (!approved) {
			return { block: true, reason: `User rejected ${fallbackHit.label}.` };
		}
		return undefined;
	});
}

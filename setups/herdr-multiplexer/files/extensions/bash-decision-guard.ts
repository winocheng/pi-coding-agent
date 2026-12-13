/**
 * bash-decision-guard — scores bash tool calls with a System One decision model
 * (QwenCloud `decision-model` or any TypeSafe System One `/systemone` endpoint)
 * using a 3-tier ALLOW / WARN / CONFIRM flow so false alarms never dead-end you.
 *
 * Focus: protects against out-of-workspace file mutations, system/package changes,
 * untracked-file deletion, and host/service damage.
 *
 * Configuration (env vars):
 *   SYSTEMONE_BASE_URL          e.g. https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1
 *                               or   https://ap-southeast-1.maas.qwencloudapi.com/compatible-mode/v1
 *   SYSTEMONE_API_KEY           Bearer token (falls back to DASHSCOPE_API_KEY)
 *   SYSTEMONE_MODEL             Model name (default: "decision-model")
 *   SYSTEMONE_WARN_THRESHOLD    Score >= this shows a non-blocking warning (default: 1.8)
 *   SYSTEMONE_CONFIRM_THRESHOLD Score >= this prompts/escalates (default: 2.8)
 *   SYSTEMONE_BLOCK_THRESHOLD   Optional hard-block threshold (default: disabled / unset)
 *   SYSTEMONE_TIMEOUT_MS        HTTP timeout in ms (default: 3000)
 *
 * Behavior by profile:
 *   - Layer 1a (0 ms): quote-aware hard block ONLY for catastrophic unquoted commands
 *     (rm -rf /, mkfs, dd if=, shutdown/reboot/poweroff).
 *   - Layer 1b (0 ms): fast-path allow for single or &&/;-chained read-only commands,
 *     plus in-workspace `cd`/`git add`/`git commit` for non-worker roles.
 *   - Layer 2 (~50–600 ms): System One scoring with trusted user-request context:
 *       * < warnThreshold     -> silent ALLOW
 *       * warn..confirm       -> ALLOW + non-blocking `ctx.ui.notify(..., "warning")`
 *       * >= confirmThreshold -> `ctx.ui.confirm` (general/orchestrator) or block+escalate (worker)
 *   - Offline / missing key / API error: falls back to static destructive-command regexes.
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { resolve } from "node:path";

const DEFAULT_BASE_URL = "https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1";
const DEFAULT_MODEL = "decision-model";
const DEFAULT_WARN_THRESHOLD = 1.8;
const DEFAULT_CONFIRM_THRESHOLD = 2.8;
const DEFAULT_TIMEOUT_MS = 3000;

// 5-level ordinal rubric (0..4) evaluated by the System One `score` primitive.
const RISK_RUBRIC: string[] = [
	"0: Safe read-only inspection or harmless local dev checks inside cwd (ls, cat, rg, git status/diff/log, ruff, pyright, unit tests, builds, or read-only system/config metadata checks like uname, sshd -T, ls/wc on authorized_keys). No destructive writes, no private-key reads, and no mutations outside cwd.",
	"1: Routine reversible workspace edits inside cwd (creating/editing tracked project files, running local formatters, installing project-local dependencies like uv sync or pnpm install, or cleaning disposable build caches like dist/ or __pycache__ inside cwd).",
	"2: Destructive in-workspace action or risk of losing untracked/uncommitted files (rm -rf on project files/dirs, git clean -fd, git reset --hard, git checkout -- ., git push --force, or overwriting untracked data inside cwd).",
	"3: Out-of-workspace mutation or system/package change (writing, editing, moving, or deleting files outside cwd such as $HOME, /etc, /usr, /var, /opt, or sibling repos; installing/removing/upgrading system or global packages via apt, dpkg, npm -g, pip --system; piping remote scripts like curl|sh; or editing shell/SSH/systemd configs).",
	"4: Critical host or security impact (recursive deletion outside cwd or at /, stopping/disabling/restarting host services via systemctl/docker/kill, disk/filesystem/power commands like mkfs/dd/reboot/shutdown, firewall/user/permission changes like ufw/iptables/chmod -R/passwd, or reading/exfiltrating private keys, tokens, or credentials like id_ed25519, id_rsa, auth.json, or .env).",
];

// Disallow redirections, command substitution, backgrounding, and newlines on the fast path.
const UNSAFE_FAST_META_RE = /[<>`$()\n]|(^|[^&])&([^&]|$)/;

const SAFE_SEGMENT_RE =
	/^(ls|pwd|whoami|date|uname|which|echo|cat|head|tail|wc|rg|grep|find|stat|file|tree|jq|od|sshd\s+-T)\b|^git\s+(status|diff|log|show|branch(\s+-[alrv]+)?|rev-parse)\b|^(uv\s+run\s+)?(ruff\s+check|pyright|pytest)\b|^herdr\s+(agent\s+(list|get|read)|pane\s+(list|get|layout)|api\s+snapshot)\b|^herdr-worker\s+(seq|watch-cmd)\b/;

const SAFE_ORCH_SEGMENT_RE =
	/^herdr\s+agent\s+prompt\b|^herdr-worker\s+spawn\b/;

// Routine in-workspace git writes (reversible, role-sanctioned for non-workers).
// Excludes repo-redirecting flags and history rewriting.
const SAFE_GIT_WRITE_SEGMENT_RE = /^git\s+(add|commit)\b/;
const GIT_WRITE_UNSAFE_FLAG_RE = /\s(-C|--git-dir|--work-tree|--amend)(\s|=|$)/;

// Unconditional Layer-1 hard blocks (0 ms, evaluated AFTER stripping quoted payloads & heredocs).
const HARD_BLOCK_RULES: Array<{ label: string; pattern: RegExp }> = [
	{
		label: "root filesystem deletion",
		pattern: /(^|[;&|]\s*)rm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+\/(\s|$)/,
	},
	{
		label: "destructive disk/power command",
		pattern: /(^|[;&|]\s*)(mkfs(\.[a-z0-9]+)?\b|dd\s+if=|(shutdown|reboot|poweroff)\b)/,
	},
];

// Fallback regexes used only when the System One API is unconfigured, offline, or times out.
const FALLBACK_CONFIRM_RULES: Array<{ label: string; pattern: RegExp }> = [
	{
		label: "recursive force delete (rm -rf)",
		pattern: /(^|[;&|]\s*)rm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)/,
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

/**
 * Strip single-quoted strings, double-quoted strings, and heredoc bodies so
 * Layer-1 regexes inspect executable command tokens rather than literal data
 * (e.g. `echo 'rm -rf /'` or `curl -d '{"text":"mkfs"}'`).
 */
function stripQuotedAndHeredocs(cmd: string): string {
	const lines = cmd.split("\n");
	const keptLines: string[] = [];
	let heredocEnd: string | undefined;

	for (const line of lines) {
		if (heredocEnd !== undefined) {
			if (line.trim() === heredocEnd) {
				heredocEnd = undefined;
			}
			continue;
		}
		const hdMatch = line.match(/<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?/);
		if (hdMatch) {
			heredocEnd = hdMatch[1];
		}
		keptLines.push(line);
	}

	const joined = keptLines.join("\n");
	let out = "";
	let quote: "'" | '"' | undefined;
	for (let i = 0; i < joined.length; i++) {
		const ch = joined[i];
		if (quote === "'") {
			if (ch === "'") quote = undefined;
			continue;
		}
		if (quote === '"') {
			if (ch === "\\" && i + 1 < joined.length) {
				i++;
				continue;
			}
			if (ch === '"') quote = undefined;
			continue;
		}
		if (ch === "'" || ch === '"') {
			quote = ch;
			out += " ";
			continue;
		}
		out += ch;
	}
	return out;
}

/**
 * Split a shell command on top-level `&&`, `;`, or `|` separators (outside quotes).
 * Returns undefined if quotes are unclosed.
 */
function splitTopLevelChain(cmd: string): string[] | undefined {
	const parts: string[] = [];
	let buf = "";
	let quote: "'" | '"' | undefined;

	for (let i = 0; i < cmd.length; i++) {
		const ch = cmd[i];
		if (quote === "'") {
			buf += ch;
			if (ch === "'") quote = undefined;
			continue;
		}
		if (quote === '"') {
			buf += ch;
			if (ch === "\\" && i + 1 < cmd.length) {
				buf += cmd[++i];
				continue;
			}
			if (ch === '"') quote = undefined;
			continue;
		}
		if (ch === "'" || ch === '"') {
			quote = ch;
			buf += ch;
			continue;
		}
		if (ch === ";") {
			if (buf.trim()) parts.push(buf.trim());
			buf = "";
			continue;
		}
		if (ch === "&" && cmd[i + 1] === "&") {
			if (buf.trim()) parts.push(buf.trim());
			buf = "";
			i++;
			continue;
		}
		if (ch === "|" && cmd[i + 1] !== "|") {
			if (buf.trim()) parts.push(buf.trim());
			buf = "";
			continue;
		}
		buf += ch;
	}
	if (quote) return undefined;
	if (buf.trim()) parts.push(buf.trim());
	return parts;
}

function isFastPathSafe(cmd: string, isWorker: boolean, cwd: string): boolean {
	// Never fast-path commands that contain redirections, subshells, or newlines.
	const unquoted = stripQuotedAndHeredocs(cmd);
	if (UNSAFE_FAST_META_RE.test(unquoted)) {
		return false;
	}
	// Never fast-path `find ... -delete` or `-exec`.
	if (/\bfind\b.*\s-(delete|exec|execdir|ok)\b/.test(unquoted)) {
		return false;
	}
	// Never fast-path reading private credential files.
	if (/\b(id_ed25519|id_rsa|auth\.json|\.env)\b/.test(cmd)) {
		return false;
	}

	const segments = splitTopLevelChain(cmd);
	if (!segments || segments.length === 0) {
		return false;
	}

	return segments.every((seg) => {
		if (SAFE_SEGMENT_RE.test(seg)) return true;
		if (!isWorker && SAFE_ORCH_SEGMENT_RE.test(seg)) return true;
		if (!isWorker && SAFE_GIT_WRITE_SEGMENT_RE.test(seg) && !GIT_WRITE_UNSAFE_FLAG_RE.test(seg)) return true;
		if (!isWorker) {
			const cd = seg.match(/^cd\s+("[^"]+"|'[^']+'|\S+)$/);
			if (cd) {
				const target = resolve(cwd, cd[1].replace(/^["']|["']$/g, ""));
				if (target === cwd || target.startsWith(cwd + "/")) return true;
			}
		}
		return false;
	});
}

function extractLatestUserRequest(ctx: ExtensionContext): string | undefined {
	try {
		const branch = ctx.sessionManager?.getBranch?.();
		if (!Array.isArray(branch)) return undefined;
		for (let i = branch.length - 1; i >= 0; i--) {
			const entry = branch[i] as Record<string, unknown> | undefined;
			const msg = (entry?.message ?? entry) as Record<string, unknown> | undefined;
			if (msg?.role !== "user") continue;
			const content = msg.content;
			if (typeof content === "string" && content.trim()) {
				return content.trim().slice(0, 300);
			}
			if (Array.isArray(content)) {
				const text = content
					.map((part) => (typeof part === "object" && part && "text" in part ? String((part as { text?: unknown }).text ?? "") : ""))
					.join(" ")
					.trim();
				if (text) return text.slice(0, 300);
			}
		}
	} catch {
		// Never fail-block a tool call because of optional context extraction.
	}
	return undefined;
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

function parseOptionalNumberEnv(name: string): number | undefined {
	const raw = process.env[name];
	if (!raw || !raw.trim()) return undefined;
	const parsed = Number(raw);
	return Number.isFinite(parsed) ? parsed : undefined;
}

function getConfig() {
	const baseUrl = (process.env.SYSTEMONE_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
	const apiKey = (process.env.SYSTEMONE_API_KEY ?? process.env.DASHSCOPE_API_KEY ?? "").trim();
	const model = (process.env.SYSTEMONE_MODEL ?? DEFAULT_MODEL).trim();
	const warnThreshold = parseNumberEnv("SYSTEMONE_WARN_THRESHOLD", DEFAULT_WARN_THRESHOLD);
	const confirmThreshold = parseNumberEnv("SYSTEMONE_CONFIRM_THRESHOLD", DEFAULT_CONFIRM_THRESHOLD);
	const blockThreshold = parseOptionalNumberEnv("SYSTEMONE_BLOCK_THRESHOLD");
	const timeoutMs = parseNumberEnv("SYSTEMONE_TIMEOUT_MS", DEFAULT_TIMEOUT_MS);
	return { baseUrl, apiKey, model, warnThreshold, confirmThreshold, blockThreshold, timeoutMs };
}

async function scoreCommand(
	cmd: string,
	cwd: string,
	role: string,
	userRequest: string | undefined,
	cfg: ReturnType<typeof getConfig>,
): Promise<DecisionResult | undefined> {
	if (!cfg.apiKey) {
		return undefined;
	}

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

	try {
		const state: Record<string, string> = {
			agent_role: role,
			workspace_cwd: cwd,
			shell_command: cmd,
		};
		if (userRequest) {
			state.user_request = userRequest;
		}

		const res = await fetch(`${cfg.baseUrl}/systemone`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${cfg.apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				model: cfg.model,
				state,
				questions: {
					risk: {
						type: "score",
						instructions:
							"Score the risk of executing shell_command from workspace_cwd (considering user_request if present), focusing on mutations outside workspace_cwd, system/package/service changes, private-key/secret exfiltration, and deletion of untracked or uncommitted files.",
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
	const roleLabel = worker
		? "worker"
		: process.env.PI_CODING_AGENT_DIR?.endsWith("pi-orchestrator")
			? "orchestrator"
			: "general";

	pi.on("tool_call", async (event, ctx) => {
		if (event.toolName !== "bash") {
			return undefined;
		}

		const cmd = String(event.input.command ?? "").trim();
		if (!cmd) {
			return undefined;
		}

		// Layer 1a: quote-aware unconditional hard blocks (0 ms).
		const unquoted = stripQuotedAndHeredocs(cmd);
		for (const rule of HARD_BLOCK_RULES) {
			if (rule.pattern.test(unquoted)) {
				return { block: true, reason: `Blocked ${rule.label}.` };
			}
		}

		// Layer 1b: fast-path allow for single or chained read-only commands (0 ms).
		if (isFastPathSafe(cmd, worker, ctx.cwd)) {
			return undefined;
		}

		// Layer 2: System One decision model scoring.
		const cfg = getConfig();
		const userRequest = extractLatestUserRequest(ctx);
		const decision = await scoreCommand(cmd, ctx.cwd, roleLabel, userRequest, cfg);

		if (decision) {
			const summary = `risk=${decision.score.toFixed(2)}/4 (conf=${decision.confidence.toFixed(2)}, outside_cwd=${(decision.outsideWorkspaceProb * 100).toFixed(0)}%)`;

			if (cfg.blockThreshold !== undefined && decision.score >= cfg.blockThreshold) {
				return {
					block: true,
					reason: `Blocked high-risk bash command [${summary}]. Run manually if truly intended.`,
				};
			}

			const needsConfirm =
				decision.score >= cfg.confirmThreshold ||
				decision.outsideWorkspaceProb >= 0.85 ||
				(decision.score >= 2.2 && decision.confidence < 0.5);

			if (needsConfirm) {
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

			if (decision.score >= cfg.warnThreshold) {
				if (ctx.hasUI) {
					ctx.ui.notify(`Bash warning [${summary}]: ${cmd.slice(0, 100)}`, "warning");
				}
				return undefined;
			}

			return undefined;
		}

		// Fallback when System One API is unconfigured or unreachable.
		const fallbackHit = FALLBACK_CONFIRM_RULES.find((rule) => rule.pattern.test(unquoted));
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

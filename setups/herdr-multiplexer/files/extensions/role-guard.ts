/**
 * role-guard — enforces orchestrator vs. worker boundaries in Pi.
 *
 * Role resolution:
 *   1. PI_ROLE env var ("orchestrator" | "worker" | "designer" | "none")
 *   2. PI_CODING_AGENT_DIR ending with "pi-worker"       -> "worker"
 *   3. PI_CODING_AGENT_DIR ending with "pi-designer"     -> "designer" (worker-style rules)
 *   4. PI_CODING_AGENT_DIR ending with "pi-orchestrator" -> "orchestrator"
 *   5. Otherwise                                         -> "none" (unrestricted general `pi`)
 *
 * What it registers:
 *   - handler `tool_call` — blocks out-of-role file edits and shell commands
 *
 * Note: This is a behavioral guardrail against agent drift, not a security sandbox.
 */

import path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Role = "orchestrator" | "worker" | "designer" | "none";

interface GuardRule {
	pattern: RegExp;
	reason: string;
}

const COMMON_DANGEROUS_RULES: GuardRule[] = [
	{
		pattern: /(^|[;&|]\s*)rm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+\/(\s|$)/,
		reason: "Refusing destructive root deletion.",
	},
	{
		pattern: /(^|[;&|]\s*)(mkfs(\.[a-z0-9]+)?\b|dd\s+if=|(shutdown|reboot|poweroff)\b)/,
		reason: "Refusing destructive system command.",
	},
];

// Shell evaluators execute quoted payloads, so quoted text is code again when one is present.
const SHELL_EVALUATOR_RE = /\b(bash|sh|zsh|dash|eval|python3?|node|perl)\s+(-c|-e)\b/;

/** Strip single/double-quoted strings and heredoc bodies so payload words are not commands. */
function stripQuotedAndHeredocs(cmd: string): string {
	const lines = cmd.split("\n");
	const kept: string[] = [];
	let heredocEnd: string | undefined;
	for (const line of lines) {
		if (heredocEnd !== undefined) {
			if (line.trim() === heredocEnd) heredocEnd = undefined;
			continue;
		}
		const hd = line.match(/<<-?\s*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?/);
		if (hd) heredocEnd = hd[1];
		kept.push(line);
	}
	const joined = kept.join("\n");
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

const WORKER_BASH_RULES: GuardRule[] = [
	{
		pattern:
			/(^|[;&|]\s*)git\s+(commit|push|reset|checkout|switch|rebase|merge|cherry-pick|stash|tag|clean|am|apply)\b/,
		reason: "Worker must not mutate git state. Leave commits, branches, and pushes to the orchestrator.",
	},
	{
		pattern: /(^|[;&|]\s*)git\s+branch\s+.*(-[dDmM]|--delete|--move)\b/,
		reason: "Worker must not delete or rename branches. Leave git ownership to the orchestrator.",
	},
	{
		pattern: /(^|[;&|]\s*)gh\s+(pr|release)\s+(create|merge|close|edit|delete)\b/,
		reason: "Worker must not create or modify PRs/releases. Leave GitHub write actions to the orchestrator.",
	},
	{
		pattern: /(^|[;&|]\s*)(herdr|herdr-worker)\b/,
		reason: "Worker must not run herdr commands. Pane and agent management belong to the orchestrator.",
	},
	{
		pattern: /(^|[;&|]\s*)openspec\s+archive\b/,
		reason: "Worker must not archive OpenSpec changes. Archiving and roadmap bookkeeping belong to the orchestrator.",
	},
];

const ORCHESTRATOR_BASH_RULES: GuardRule[] = [
	{
		pattern: /(^|[;&|]\s*)sed\s+[^|;&]*-i\b/,
		reason: "Orchestrator must not edit files with sed -i. Delegate implementation to the worker.",
	},
	{
		pattern: /(^|[;&|]\s*)perl\s+[^|;&]*-i\b/,
		reason: "Orchestrator must not edit files with perl -i. Delegate implementation to the worker.",
	},
	{
		pattern: /(^|[;&|]\s*)tee\s+(?!-a\s+\/tmp\/|\/tmp\/)/,
		reason: "Orchestrator must not write project files with tee. Delegate implementation to the worker.",
	},
];

function detectRole(): Role {
	const explicit = (process.env.PI_ROLE ?? "").trim().toLowerCase();
	if (explicit === "worker" || explicit === "designer" || explicit === "orchestrator" || explicit === "none") {
		return explicit;
	}
	const agentDir = (process.env.PI_CODING_AGENT_DIR ?? "").replace(/[\\/]+$/, "");
	if (agentDir.endsWith("pi-worker")) {
		return "worker";
	}
	if (agentDir.endsWith("pi-designer")) {
		return "designer";
	}
	if (agentDir.endsWith("pi-orchestrator")) {
		return "orchestrator";
	}
	return "none";
}

function normalizeRelPath(rawPath: string, cwd: string): string {
	const resolved = path.isAbsolute(rawPath) ? rawPath : path.resolve(cwd, rawPath);
	return path.relative(cwd, resolved).replace(/\\/g, "/");
}

function isOrchestratorAllowedEditPath(relPath: string): boolean {
	if (relPath.startsWith("../")) {
		return false;
	}
	if (relPath === "openspec" || relPath.startsWith("openspec/")) {
		return true;
	}
	if (relPath.toLowerCase().endsWith(".md")) {
		return true;
	}
	return false;
}

function isWorkerBlockedEditPath(relPath: string): boolean {
	return relPath.startsWith("openspec/specs/") || relPath.startsWith("openspec/changes/archive/");
}

function checkRules(cmd: string, rules: GuardRule[]): string | undefined {
	for (const rule of rules) {
		const m = rule.pattern.exec(cmd);
		if (m) {
			return `${rule.reason} Matched: "${m[0].trim().slice(0, 60)}".`;
		}
	}
	return undefined;
}

export default function (pi: ExtensionAPI) {
	const role = detectRole();
	if (role === "none") {
		return;
	}

	pi.on("tool_call", async (event, ctx) => {
		if (event.toolName === "edit" || event.toolName === "write") {
			const rawPath = String(event.input.path ?? event.input.file_path ?? "");
			if (!rawPath) {
				return undefined;
			}
			const relPath = normalizeRelPath(rawPath, ctx.cwd);

			if (role === "orchestrator" && !isOrchestratorAllowedEditPath(relPath)) {
				return {
					block: true,
					reason:
						`Orchestrator may only edit openspec/ and Markdown docs (attempted: ${relPath}). ` +
						"Delegate code and config implementation to the worker.",
				};
			}

			if ((role === "worker" || role === "designer") && isWorkerBlockedEditPath(relPath)) {
				return {
					block: true,
					reason:
						`Worker must not modify ${relPath}. ` +
						"Canonical specs and archives are owned by the orchestrator.",
				};
			}
			return undefined;
		}

		if (event.toolName !== "bash") {
			return undefined;
		}

		const cmd = String(event.input.command ?? "");
		// Words inside quoted payloads are data, not commands — unless a shell
		// evaluator (bash -c, eval, python -c, ...) executes them as code.
		const scannable = SHELL_EVALUATOR_RE.test(cmd) ? cmd : stripQuotedAndHeredocs(cmd);
		const commonHit = checkRules(scannable, COMMON_DANGEROUS_RULES);
		if (commonHit) {
			return { block: true, reason: commonHit };
		}

		const roleRules = role === "worker" || role === "designer" ? WORKER_BASH_RULES : ORCHESTRATOR_BASH_RULES;
		const roleHit = checkRules(scannable, roleRules);
		if (roleHit) {
			return { block: true, reason: roleHit };
		}

		return undefined;
	});
}

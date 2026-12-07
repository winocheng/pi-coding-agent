/**
 * role-guard — enforces orchestrator vs. worker boundaries in Pi.
 *
 * Role resolution:
 *   1. PI_ROLE env var ("orchestrator" | "worker" | "none")
 *   2. PI_CODING_AGENT_DIR ending with "pi-worker"       -> "worker"
 *   3. PI_CODING_AGENT_DIR ending with "pi-orchestrator" -> "orchestrator"
 *   4. Otherwise                                         -> "none" (unrestricted general `pi`)
 *
 * What it registers:
 *   - handler `tool_call` — blocks out-of-role file edits and shell commands
 *
 * Note: This is a behavioral guardrail against agent drift, not a security sandbox.
 */

import path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Role = "orchestrator" | "worker" | "none";

interface GuardRule {
	pattern: RegExp;
	reason: string;
}

const COMMON_DANGEROUS_RULES: GuardRule[] = [
	{
		pattern: /(^|[;&|\s])rm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+\/(\s|$)/,
		reason: "Refusing destructive root deletion.",
	},
	{
		pattern: /(^|[;&|\s])(mkfs|dd\s+if=|shutdown|reboot|poweroff)\b/,
		reason: "Refusing destructive system command.",
	},
];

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
	if (explicit === "worker" || explicit === "orchestrator" || explicit === "none") {
		return explicit;
	}
	const agentDir = (process.env.PI_CODING_AGENT_DIR ?? "").replace(/[\\/]+$/, "");
	if (agentDir.endsWith("pi-worker")) {
		return "worker";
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
		if (rule.pattern.test(cmd)) {
			return rule.reason;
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

			if (role === "worker" && isWorkerBlockedEditPath(relPath)) {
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
		const commonHit = checkRules(cmd, COMMON_DANGEROUS_RULES);
		if (commonHit) {
			return { block: true, reason: commonHit };
		}

		const roleRules = role === "worker" ? WORKER_BASH_RULES : ORCHESTRATOR_BASH_RULES;
		const roleHit = checkRules(cmd, roleRules);
		if (roleHit) {
			return { block: true, reason: roleHit };
		}

		return undefined;
	});
}

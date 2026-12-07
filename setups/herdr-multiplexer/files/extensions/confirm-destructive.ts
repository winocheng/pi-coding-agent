/**
 * confirm-destructive — asks for confirmation before irreversible shell commands
 * in the unrestricted general `pi` profile (`~/.pi/agent`).
 *
 * What it registers:
 *   - handler `tool_call` — prompts via `ctx.ui.confirm` on high-risk bash commands
 *
 * Modes: prompts in tui/rpc (`ctx.hasUI === true`); blocks fail-closed in headless modes.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

interface ConfirmRule {
	label: string;
	pattern: RegExp;
}

const DESTRUCTIVE_RULES: ConfirmRule[] = [
	{
		label: "recursive force delete (rm -rf)",
		pattern: /(^|[;&|\s])rm\s+-[a-zA-Z]*r[a-zA-Z]*f|(rm\s+-[a-zA-Z]*f[a-zA-Z]*r)/,
	},
	{
		label: "forced git push or hard reset",
		pattern: /(^|[;&|]\s*)git\s+(push\s+.*(--force|-f\b|--force-with-lease)|reset\s+--hard|clean\s+-[a-zA-Z]*f)/,
	},
	{
		label: "systemd service stop/disable/restart",
		pattern: /(^|[;&|]\s*)systemctl\s+(stop|disable|mask|restart)\b/,
	},
	{
		label: "package removal (apt remove/purge)",
		pattern: /(^|[;&|]\s*)apt(-get)?\s+(remove|purge|autoremove)\b/,
	},
	{
		label: "disk/system power command",
		pattern: /(^|[;&|\s])(mkfs|dd\s+if=|shutdown|reboot|poweroff)\b/,
	},
];

export default function (pi: ExtensionAPI) {
	pi.on("tool_call", async (event, ctx) => {
		if (event.toolName !== "bash") {
			return undefined;
		}

		const cmd = String(event.input.command ?? "");
		const hit = DESTRUCTIVE_RULES.find((rule) => rule.pattern.test(cmd));
		if (!hit) {
			return undefined;
		}

		if (!ctx.hasUI) {
			return {
				block: true,
				reason: `Blocked ${hit.label} because no interactive UI is available for confirmation.`,
			};
		}

		const approved = await ctx.ui.confirm(`Confirm ${hit.label}`, cmd);
		if (!approved) {
			return {
				block: true,
				reason: `User rejected ${hit.label}.`,
			};
		}

		return undefined;
	});
}

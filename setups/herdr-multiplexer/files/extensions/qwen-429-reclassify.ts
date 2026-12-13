/**
 * qwen-429-reclassify — retry Qwen Token Plan TPM throttles locally.
 *
 * The token-plan gateway returns HTTP 429 with code `insufficient_quota` and message
 * "Allocated quota exceeded, please increase your quota limit" for *transient per-model
 * TPM throttling* (Qwen support, 2026-12-13). pi-ai classifies `insufficient_quota` /
 * "quota exceeded" as non-retryable billing exhaustion, so those throttles abort turns
 * instead of retrying (see CONFIGURATION_GUIDE.md §17).
 *
 * This extension hooks `message_end` (a chained transform whose replacement is written
 * back in place before agent-session's retry decision) and rewrites only that exact
 * throttle wording, for qwen providers, into retryable rate-limit wording. The original
 * text is preserved in `originalErrorMessage` for audit. Real allocation exhaustion uses
 * different wording and is untouched; retry budgets still cap attempts.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const THROTTLE_RE = /Allocated quota exceeded/i;

export default function (pi: ExtensionAPI) {
	pi.on("message_end", async (event) => {
		const m = event.message;
		if (m.role !== "assistant" || m.stopReason !== "error") return undefined;
		const em = String(m.errorMessage ?? "");
		if (!THROTTLE_RE.test(em)) return undefined;
		if (!/qwen/i.test(String(m.provider ?? ""))) return undefined;
		return {
			message: {
				...m,
				errorMessage:
					"429 too many requests: transient per-model TPM throttle on Qwen Token Plan " +
					"(reclassified locally for retry; original wording in originalErrorMessage).",
				originalErrorMessage: em,
			} as typeof m,
		};
	});
}

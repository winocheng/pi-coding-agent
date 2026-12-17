/**
 * image-gen — `generate_image` tool for the designer role.
 *
 * Calls the Qwen Token Plan's DashScope-native multimodal-generation endpoint
 * (qwen-image-3.0-pro by default). Verified 2026-12-17: the plan gateways 404 on
 * the OpenAI-compatible /images/generations route, but the native route works
 * with the plan key on both gateways and returns a downloadable PNG URL.
 *
 * Registers only in the designer role (PI_CODING_AGENT_DIR ending "pi-designer"
 * or PI_ROLE=designer). Requires SYSTEMONE_API_KEY in the environment.
 */

import fs from "node:fs/promises";
import path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const DEFAULT_MODEL = "qwen-image-3.0-pro";
const LEGACY_BASE = "https://token-plan.ap-southeast-1.maas.aliyuncs.com";
const TIMEOUT_MS = 600_000; // docs: image generation can take minutes; use >=600s

const MIME: Record<string, string> = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".gif": "image/gif",
	".bmp": "image/bmp",
	".tif": "image/tiff",
	".tiff": "image/tiff",
};

function isDesigner(): boolean {
	if ((process.env.PI_ROLE ?? "").trim().toLowerCase() === "designer") return true;
	const dir = (process.env.PI_CODING_AGENT_DIR ?? "").replace(/[\\/]+$/, "");
	return dir.endsWith("pi-designer");
}

function apiBase(): string {
	const stripped = (process.env.SYSTEMONE_BASE_URL ?? "").replace(/\/compatible-mode\/v1\/?$/, "");
	return stripped || LEGACY_BASE;
}

function fail(text: string) {
	return { content: [{ type: "text" as const, text }], details: {}, isError: true };
}

export default function (pi: ExtensionAPI) {
	if (!isDesigner()) return;

	pi.registerTool({
		name: "generate_image",
		label: "Generate Image",
		description:
			"Generate a raster image with the Qwen image model (qwen-image-3.0-pro) and save it to a file inside the working tree. " +
			"Supports text-to-image and image-to-image editing (pass 1-3 reference_images). " +
			"Build prompts with the 5-part framework: image type, subject, environment, technical specs, constraints. " +
			"Generation can take several minutes; the tool waits synchronously.",
		parameters: Type.Object({
			prompt: Type.String({
				description:
					"Positive prompt: content, subject, scene, style, lighting, composition. Keep any in-image text short (titles/phrases).",
			}),
			output_path: Type.String({
				description: "Where to save the PNG, relative to the working directory (e.g. assets/hero.png). Must stay inside the working tree.",
			}),
			size: Type.Optional(
				Type.String({
					description: "Output resolution WxH, e.g. 1024x1024 or 1328x768. Pixel area 512x512..2048x2048, aspect 1:8..8:1. Omit to let the model choose.",
				}),
			),
			negative_prompt: Type.Optional(Type.String({ description: "What to exclude, e.g. 'blurry, extra fingers, watermark, text'." })),
			model: Type.Optional(Type.String({ description: `Image model id (default ${DEFAULT_MODEL}; plan also lists wan2.7-image, wan2.7-image-pro).` })),
			reference_images: Type.Optional(
				Type.Array(Type.String(), {
					description: "1-3 local file paths or public URLs for image-to-image editing. Order matters; the prompt is the edit instruction.",
				}),
			),
			seed: Type.Optional(Type.Integer({ description: "Fixed seed (0..2147483647) for reproducible variations." })),
			prompt_extend: Type.Optional(Type.Boolean({ description: "Intelligent prompt rewriting (default true). Set false when the prompt is already fully specified." })),
		}),
		async execute(_toolCallId, params, signal, onUpdate, ctx) {
			const apiKey = process.env.SYSTEMONE_API_KEY;
			if (!apiKey) return fail("SYSTEMONE_API_KEY is not set in this pane's environment; cannot call the image API.");

			const outAbs = path.resolve(ctx.cwd, params.output_path);
			const rel = path.relative(ctx.cwd, outAbs);
			if (rel.startsWith("..") || path.isAbsolute(rel)) {
				return fail(`output_path must stay inside the working tree (${ctx.cwd}); got ${params.output_path}`);
			}

			// Build content parts: reference images first (I2I), then the text prompt.
			const content: Array<Record<string, string>> = [];
			const refs = params.reference_images ?? [];
			if (refs.length > 3) return fail("qwen-image-3.0 accepts at most 3 reference images.");
			for (const ref of refs) {
				if (/^https?:\/\//.test(ref)) {
					content.push({ image: ref });
					continue;
				}
				const abs = path.resolve(ctx.cwd, ref);
				try {
					const buf = await fs.readFile(abs);
					const mime = MIME[path.extname(abs).toLowerCase()] ?? "image/png";
					content.push({ image: `data:${mime};base64,${buf.toString("base64")}` });
				} catch (e) {
					return fail(`Cannot read reference image ${ref}: ${(e as Error).message}`);
				}
			}
			content.push({ text: params.prompt });

			const parameters: Record<string, unknown> = { n: 1, watermark: false };
			if (params.size) parameters.size = params.size.replace(/x/gi, "*"); // OpenAI x -> DashScope *
			if (params.negative_prompt) parameters.negative_prompt = params.negative_prompt;
			if (params.seed !== undefined) parameters.seed = params.seed;
			parameters.prompt_extend = params.prompt_extend ?? true;

			const model = params.model || DEFAULT_MODEL;
			const body = { model, input: { messages: [{ role: "user", content }] }, parameters };

			onUpdate?.({ content: [{ type: "text", text: `Generating with ${model} (may take minutes)…` }] });

			let json: any;
			try {
				const timeout = AbortSignal.timeout(TIMEOUT_MS);
				const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
				const resp = await fetch(`${apiBase()}/api/v1/services/aigc/multimodal-generation/generation`, {
					method: "POST",
					headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
					body: JSON.stringify(body),
					signal: combined,
				});
				json = await resp.json();
				if (!resp.ok || json.code) {
					return fail(`Image API error (HTTP ${resp.status}): ${json.code ?? ""} ${json.message ?? JSON.stringify(json).slice(0, 300)}`);
				}
			} catch (e) {
				return fail(`Image API request failed: ${(e as Error).message}`);
			}

			const parts = json?.output?.choices?.[0]?.message?.content ?? [];
			const imageUrl = parts.find((p: any) => p.image)?.image;
			if (!imageUrl) return fail(`No image in API response: ${JSON.stringify(json).slice(0, 300)}`);

			try {
				const imgResp = await fetch(imageUrl, { signal: AbortSignal.timeout(120_000) });
				if (!imgResp.ok) return fail(`Image download failed (HTTP ${imgResp.status}); URL expires after 24h.`);
				const buf = Buffer.from(await imgResp.arrayBuffer());
				await fs.mkdir(path.dirname(outAbs), { recursive: true });
				await fs.writeFile(outAbs, buf);
				const usage = json.usage ?? {};
				const summary =
					`Saved ${rel} (${usage.output_width ?? "?"}x${usage.output_height ?? "?"}, ${buf.length.toLocaleString()} bytes, model ${model}, request_id ${json.request_id ?? "?"}). ` +
					`Read the file back to QA it against the brief.`;
				return {
					content: [{ type: "text", text: summary }],
					details: { path: rel, bytes: buf.length, width: usage.output_width, height: usage.output_height, model, request_id: json.request_id },
				};
			} catch (e) {
				return fail(`Image download/save failed: ${(e as Error).message}`);
			}
		},
	});
}

---
name: ai-image-generator
description: "Generate raster art assets with the Qwen image models on the Token Plan via the generate_image tool. Covers model choice, the 5-part prompting framework, sizes and aspect ratios, image-to-image editing, reproducibility, and the visual QA loop. Use when a task needs photographs, textures, illustrations, hero images, posters, or any raster asset. Triggers: 'generate image', 'ai image', 'hero image', 'illustration', 'texture', 'sprite', 'poster', 'raster asset', 'ai art', 'image generation'."
---

# AI Image Generator (Qwen Token Plan)

Adapted for this setup from [jezweb/claude-skills ai-image-generator](https://github.com/jezweb/claude-skills/blob/main/plugins/design-assets/skills/ai-image-generator/SKILL.md)
(Gemini/GPT patterns) to the Qwen image models served on our Token Plan. Verified
2026-12-17: `qwen-image-3.0-pro` is on the plan and callable with the plan key.

## Tool first

Use the **`generate_image` tool** (registered by `image-gen.ts` in this profile). It calls
the DashScope-native multimodal-generation endpoint, waits synchronously (can take
minutes), downloads the PNG into the working tree, and reports dimensions and request id.
Do not hand-roll curl calls unless the tool is unavailable.

## Model choice

| Need | Model | Why |
|------|-------|-----|
| Default: scenes, illustrations, posters | `qwen-image-3.0-pro` | Flagship quality; strong Chinese/English text rendering; intelligent prompt rewriting |
| Faster/cheaper drafts | `qwen-image-3.0` | Standard quality, quicker iteration |
| Alternative style engine | `wan2.7-image` / `wan2.7-image-pro` | Wan series, also on the plan |

**In-image text:** qwen-image-3.0-pro renders short titles and phrases well. Long paragraphs
drift (wrong/missing characters). Keep in-image text short; set long copy in HTML/SVG instead.

**Transparency:** do not assume alpha output. For icons needing transparent backgrounds,
prefer hand-authored SVG.

## The 5-part prompting framework

Build every prompt in this order (credit: jezweb skill):

1. **Image type** — "A photorealistic photograph", "An isometric illustration", "A flat vector-style icon"
2. **Subject** — who/what, with specific details
3. **Environment** — setting and spatial relationships
4. **Technical specs** — camera/lighting for photos ("85mm f/2.0, natural window light"); palette/style for illustrations
5. **Constraints** — what to exclude; also pass as `negative_prompt`

```
BAD:  "professional woman, spa, warm lighting, high quality, 4K"
GOOD: "A professional skin treatment scene in a warm clinical setting. A practitioner
in blue gloves uses a microneedling pen on the client's forehead. Warm golden-hour
light from a window to the left. Shot at 85mm f/2.0, shallow depth of field.
No text, no watermarks."
```

## Sizes and aspect ratios

- `size` is `WxH` (e.g. `1328x768`). Pixel area must be within 512x512..2048x2048;
  aspect ratio 1:8..8:1. Omit `size` to let the model choose from the prompt.
- Common picks: hero 16:9 (`1328x768`), card 4:3 (`1024x768`), avatar/icon 1:1
  (`1024x1024`), mobile hero 9:16 (`768x1328`), OG 1.91:1 (`1200x630`).

## Editing and variations

- **Image-to-image:** pass 1-3 `reference_images` (local paths or URLs); the prompt becomes
  the edit instruction. Say what to KEEP unchanged, not only what to change:
  "Keep the character, pose, and palette unchanged. Only change: background to a night market."
- **Reproducible variations:** fix `seed`, vary the prompt slightly. For style exploration,
  generate several candidates, read them back, pick the best, delete the rest.
- **`prompt_extend`** defaults true (rewrites simple prompts richer). Set false when the
  prompt is already fully specified and you want literal control.

## QA loop (required)

1. Read the saved file back with the `read` tool — you have vision.
2. Check against the brief: AI artifacts (extra fingers, floating objects, garbled text),
   wrong details, composition, style consistency.
3. If it misses: append negative guidance to `negative_prompt`, tighten the prompt, or fix
   the seed and regenerate. Never ship an asset you have not looked at.
4. For web use, convert to WebP when the project convention asks (PIL/`cwebp` if available;
   ask via NEEDS_INPUT before installing tooling).

## Common mistakes

| Mistake | Fix |
|---------|-----|
| Keyword-soup prompts | Narrative direction with the 5-part framework |
| Long in-image text | Short titles only; set long copy in HTML/SVG |
| Assuming transparent PNG | Hand-author SVG for transparent icons |
| Shipping unseen assets | Always read the file back and QA |
| Vague edit instructions | State what to KEEP, then the single change |
| Blocking on many sequential generations | Generate candidates in one task pass, pick, delete rejects |

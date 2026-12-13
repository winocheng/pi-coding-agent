import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
export default function (pi: ExtensionAPI) {
  pi.registerProvider("fakeqwen", {
    name: "Fake Qwen", baseUrl: "http://127.0.0.1:8787/v1", apiKey: "x", api: "openai-completions",
    models: [{ type: "chat", id: "fake-max", name: "Fake Max", reasoning: false, input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 128000, maxTokens: 8192 }],
  });
}

import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { Decision, SYSTEM, prompt, type Model } from "./decision.ts";

const MODEL = "claude-opus-5-6";

/** Claude API. The client finds ANTHROPIC_API_KEY or an `ant auth login` sign-in by itself. */
export function claudeApi(client = new Anthropic()): Model {
  return async (request) => {
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // another model answers if this one declines
      system: SYSTEM,
      messages: [{ role: "user", content: prompt(request) }],
      output_config: { effort: "low", format: betaZodOutputFormat(Decision) },
    });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new Error(`no usable answer: ${res.stop_reason}`);
    return res.parsed_output;
  };
}

/** Claude Code, for a person who has a Claude plan and no API account. It runs with every tool turned off. */
export function claudeCode(): Model {
  const args = [
    "-p", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--tools", "",
    "--model", "opus", "--system-prompt", SYSTEM,
    "--json-schema", JSON.stringify(z.toJSONSchema(Decision, { target: "draft-7" })), "--output-format", "json",
  ];
  return (request) =>
    new Promise((resolve, reject) => {
      const p = spawn("claude", args, { cwd: tmpdir(), timeout: 120_000 });
      let out = "";
      let err = "";
      p.stdout.on("data", (d) => (out += d));
      p.stderr.on("data", (d) => (err += d));
      p.on("error", reject);
      p.on("close", (code) => {
        try {
          if (!out) throw new Error(`claude: ${err.trim() || `stopped with code ${code}`}`);
          const res = JSON.parse(out);
          if (code !== 0 || res.is_error) throw new Error(`claude: ${res.result}`);
          resolve(Decision.parse(res.structured_output));
        } catch (e) {
          reject(e);
        }
      });
      p.stdin.end(prompt(request));
    });
}

export function pickModel(name = process.env.AGENT_MODEL ?? "api"): Model {
  if (name === "api") return claudeApi();
  if (name === "claude-code") return claudeCode();
  throw new Error(`AGENT_MODEL is "${name}", use "api" or "claude-code"`);
}

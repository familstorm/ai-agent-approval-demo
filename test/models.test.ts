// Runs the API client against a local stand-in, so the tests need no account.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import { claudeApi } from "../src/models.ts";

async function ask(stop_reason: string, text: string) {
  let body: any;
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    body = JSON.parse(raw);
    res.setHeader("content-type", "application/json").end(JSON.stringify({
      id: "msg_test", type: "message", role: "assistant", model: body.model, stop_reason, stop_sequence: null,
      content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 },
    }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const client = new Anthropic({ apiKey: "test", maxRetries: 0, baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}` });
  try {
    return { answer: await claudeApi(client)({ id: "a", from: "secret@one.example", text: "How much?" }), body };
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
const good = JSON.stringify({ category: "quote", reason: "asks for a price", reply: "Hello" });

test("the model gets no tools and no address", async () => {
  const { answer, body } = await ask("end_turn", good);
  assert.equal(answer.category, "quote");
  assert.equal(body.tools, undefined);
  assert.ok(!JSON.stringify(body).includes("secret@one.example"));
});

test("a refusal or a wrong category is an error, not a draft", async () => {
  await assert.rejects(ask("refusal", good), /refusal/);
  await assert.rejects(ask("end_turn", good.replace("quote", "refund")));
});

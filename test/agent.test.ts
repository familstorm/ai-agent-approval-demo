import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { Agent } from "../src/agent.ts";
import type { Model, Request } from "../src/decision.ts";

const requests: Request[] = [
  { id: "a", from: "a@one.example", text: "How much?" },
  { id: "b", from: "b@two.example", text: "It is broken" },
];
const model: Model = async (r) => ({ category: "quote", reason: "test", reply: `Reply to ${r.id}` });

let file: string;
let sent: string[];
const send = async (to: string, text: string) => void sent.push(`${to}: ${text}`);
beforeEach(() => {
  file = join(mkdtempSync(join(tmpdir(), "agent-")), "drafts.json");
  sent = [];
});

test("nothing is sent without an approval", async () => {
  const agent = new Agent(file);
  await agent.draft(requests, model);
  await agent.send(send);
  assert.deepEqual(sent, []);
});

test("only the approved draft is sent, and only once", async () => {
  const agent = new Agent(file);
  await agent.draft(requests, model);
  agent.approve("a");
  agent.reject("b");
  await agent.send(send);
  await new Agent(file).send(send); // a new run reads the same file
  assert.deepEqual(sent, ["a@one.example: Reply to a"]);
});

for (const [what, from, to] of [["text", "Reply to a", "Reply with a discount"], ["address", "a@one.example", "x@else.example"]]) {
  test(`a draft whose ${what} changed after the approval needs a new approval`, async () => {
    const agent = new Agent(file);
    await agent.draft(requests, model);
    agent.approve("a");
    writeFileSync(file, readFileSync(file, "utf8").replace(from, to));
    const again = new Agent(file);
    await again.send(send);
    assert.deepEqual(sent, []);
    assert.equal(again.items[0].status, "waiting");
  });
}

test("an approval written by hand does not count", async () => {
  await new Agent(file).draft(requests, model);
  writeFileSync(file, readFileSync(file, "utf8").replaceAll('"waiting"', '"approved"'));
  await new Agent(file).send(send);
  assert.deepEqual(sent, []);
});

test("a failed model call goes to a person, and the next run tries it again", async () => {
  const agent = new Agent(file);
  await agent.draft(requests, async (r) => {
    if (r.id === "a") throw new Error("model is down");
    return model(r);
  });
  assert.deepEqual(agent.items.map((i) => i.status), ["needs a person", "waiting"]);
  assert.throws(() => agent.approve("a"), /not waiting/);
  await agent.draft(requests, model);
  assert.deepEqual(agent.items.map((i) => [i.id, i.status]), [["a", "waiting"], ["b", "waiting"]]);
});

test("spam gets no reply, even if the model wrote one", async () => {
  const agent = new Agent(file);
  await agent.draft(requests, async () => ({ category: "spam", reason: "test", reply: "Thanks!" }));
  assert.deepEqual(agent.items.map((i) => [i.status, i.reply]), [["no reply", null], ["no reply", null]]);
});

test("a request is drafted once", async () => {
  let calls = 0;
  const counted: Model = (r) => (calls++, model(r));
  await new Agent(file).draft(requests, counted);
  await new Agent(file).draft(requests, counted);
  assert.equal(calls, 2);
});

test("if sending fails, the draft stays approved for the next run", async () => {
  const agent = new Agent(file);
  await agent.draft(requests, model);
  agent.approve("a");
  await assert.rejects(agent.send(async () => { throw new Error("mail server is down"); }));
  await new Agent(file).send(send);
  assert.equal(sent.length, 1);
});

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Agent } from "./agent.ts";
import { pickModel } from "./models.ts";

const agent = new Agent("state/drafts.json");
const [command, id = ""] = process.argv.slice(2);

const commands: Record<string, () => unknown> = {
  draft: () => agent.draft(JSON.parse(readFileSync("data/requests.json", "utf8")), pickModel()),
  list: () => {},
  approve: () => agent.approve(id),
  reject: () => agent.reject(id),
  // This demo writes a file for each message. Replace this function to send real email.
  send: () =>
    agent.send(async (to, text) => {
      mkdirSync("outbox", { recursive: true });
      writeFileSync(`outbox/${Date.now()}-${to.replace(/[^\w.@-]/g, "_")}.txt`, `To: ${to}\n\n${text}\n`);
    }),
};

try {
  if (!commands[command]) throw new Error("use draft, list, approve ID, reject ID or send");
  await commands[command]();
  for (const i of agent.items) {
    console.log(`${i.id}  ${i.status.padEnd(14)}  ${i.category.padEnd(8)}  ${i.to}`);
    if (command === "list" && i.status === "waiting") console.log(`\n${i.reply}\n`);
    if (i.status === "needs a person") console.log(`    ${i.reason}`);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}

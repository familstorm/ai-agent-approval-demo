// Runs the agreed test requests through the real model and compares the categories.
import { readFileSync } from "node:fs";
import type { Request } from "./decision.ts";
import { pickModel } from "./models.ts";

const cases: (Request & { expect: string })[] = JSON.parse(readFileSync("data/requests.json", "utf8"));
const model = pickModel();
const results = await Promise.all(
  cases.map(async (c) => {
    try {
      return { ...c, got: await model(c) };
    } catch (e) {
      return { ...c, error: String(e) };
    }
  }),
);
let right = 0;
for (const r of results) {
  const category = "got" in r ? r.got.category : "error";
  if (category === r.expect) right++;
  console.log(`${category === r.expect ? "ok  " : "MISS"}  ${r.id}  expected ${r.expect}, got ${category}`);
  console.log("got" in r ? `      ${r.got.reply?.replaceAll("\n", "\n      ") ?? "(no reply)"}\n` : `      ${r.error}\n`);
}
console.log(`${right} of ${results.length} correct`);
process.exitCode = right === results.length ? 0 : 1;

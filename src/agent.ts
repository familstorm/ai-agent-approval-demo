import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Model, Request } from "./decision.ts";

export type Item = {
  id: string;
  to: string;
  request: string;
  category: string;
  reason: string;
  reply: string | null;
  status: "waiting" | "approved" | "rejected" | "sent" | "no reply" | "needs a person";
  approval?: string; // fingerprint of exactly what the person approved
};
export type Send = (to: string, text: string) => Promise<void>;

const fingerprint = (i: Item) => createHash("sha256").update(JSON.stringify([i.id, i.to, i.reply])).digest("hex");

/** The list of drafts, kept in one JSON file that a person can read and edit. */
export class Agent {
  file: string;
  items: Item[];

  constructor(file: string) {
    this.file = file;
    this.items = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
  }

  /** Drafts a reply for each new request. If the model fails, the request goes to a person, and the next run tries it again. */
  async draft(requests: Request[], model: Model) {
    for (const r of requests) {
      const old = this.items.findIndex((i) => i.id === r.id);
      if (old >= 0 && this.items[old].category) continue; // the model has answered
      const item: Item = { id: r.id, to: r.from, request: r.text, category: "", reason: "", reply: null, status: "needs a person" };
      try {
        const d = await model(r);
        const reply = d.category === "spam" ? null : d.reply;
        Object.assign(item, { category: d.category, reason: d.reason, reply });
        if (reply?.trim()) item.status = "waiting";
        else if (d.category === "spam") item.status = "no reply";
      } catch (e) {
        item.reason = e instanceof Error ? e.message : String(e);
      }
      if (old >= 0) this.items[old] = item;
      else this.items.push(item);
      this.save();
    }
  }

  approve(id: string) {
    const item = this.waiting(id);
    item.approval = fingerprint(item);
    item.status = "approved";
    this.save();
  }

  reject(id: string) {
    this.waiting(id).status = "rejected";
    this.save();
  }

  /** Sends approved drafts only. A draft that changed after the approval goes back to waiting. */
  async send(send: Send) {
    for (const item of this.items.filter((i) => i.status === "approved")) {
      if (!item.reply || item.approval !== fingerprint(item)) {
        item.status = "waiting";
        delete item.approval;
        this.save();
        continue;
      }
      await send(item.to, item.reply);
      item.status = "sent";
      this.save();
    }
  }

  private waiting(id: string) {
    const item = this.items.find((i) => i.id === id);
    if (item?.status !== "waiting") throw new Error(`${id} is ${item?.status ?? "not in the list"}, not waiting`);
    return item;
  }

  private save() {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.items, null, 2) + "\n");
    renameSync(`${this.file}.tmp`, this.file);
  }
}

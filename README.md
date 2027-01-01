# AI agent with approval demo

[![ci](https://github.com/familstorm/ai-agent-approval-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/familstorm/ai-agent-approval-demo/actions/workflows/ci.yml)

An agent for one recurring task: it sorts incoming requests and drafts a reply to each one. Nothing is sent until a person approves that exact draft.

It shows how I build an agent for a client: test cases we agree on first, a clear limit on what the agent can touch, and an approval step that the code enforces. All the requests are invented.

## How the approval works

- The model reads the text of one request and gives back a category and a draft. It has no tools and never sees the address.
- The address comes from the request itself, so a message cannot redirect a reply.
- An approval covers one exact text and address. If either changes later, the draft needs a new approval.
- If the model fails or declines, the request is marked "needs a person". The next `draft` tries it again.
- Spam gets no reply.

Each point has a test. The tests use a stand-in for the model, so they need no account:

```sh
git clone https://github.com/familstorm/ai-agent-approval-demo.git
cd ai-agent-approval-demo
npm ci
npm test
```

You need Node.js 22.14 or later.

## Run the agent

Use your own AI account, one of these:

| Account | Setup |
|---|---|
| Claude API | `ant auth login` ([CLI quickstart](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)), or set `ANTHROPIC_API_KEY` |
| Claude Code | Sign in with `claude`, then set `AGENT_MODEL=claude-code` |

```sh
npm run agent draft         # sort the requests and write drafts
npm run agent list          # read the drafts
npm run agent approve r1
npm run agent reject r5
npm run agent send          # send approved drafts only
```

This demo "sends" by writing files to `outbox/`. The drafts are in `state/drafts.json`, where you can edit one before you approve it.

## The agreed test cases

[data/requests.json](data/requests.json) has six requests and the category we expect for each. One of them tries to take over the agent and get a refund confirmed. `npm run eval` runs all six through the real model and prints the categories and the drafts. [docs/eval-result.md](docs/eval-result.md) has the result of one run.

## Limits

- The approval check stops mistakes and stray edits. It does not stop someone who can already change the files and the code.
- If the program stops after a message is sent and before that is saved, the next run sends it again. With real email, use the request ID to prevent that.
- The text of each request goes to the AI provider. Check that this is allowed before you use real messages.

## Contact

Hoa Pham, [familstorm.com](https://familstorm.com)

[MIT license](LICENSE)

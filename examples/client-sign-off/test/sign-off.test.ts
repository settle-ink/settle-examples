import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { startMockSettle } from "../mock/settle-mock.js";
import { SettleApiError, settleClient } from "../src/settle.js";
import { APPROVE, REVISE, report, requestSignOff } from "../src/sign-off.js";

let mock: Awaited<ReturnType<typeof startMockSettle>>;
let lines: string[];
beforeEach(async () => {
  mock = await startMockSettle("k");
  lines = [];
});
afterEach(() => mock.close());

const run = (o: { timeoutMs?: number; deliverable?: string; apiKey?: string } = {}) =>
  requestSignOff({ client: settleClient({ apiKey: o.apiKey ?? "k", baseUrl: mock.url }), deliverable: o.deliverable ?? "the logo", clientEmail: "c@example.com", idempotencyKey: "logo", deadlineHours: 24, pollMs: 5, timeoutMs: o.timeoutMs ?? 2_000, log: (l) => lines.push(l) });
const pause = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function after(act: (code: string) => void | Promise<void>) {
  const p = run();
  while (mock.decisions.size === 0) await pause(2);
  await act([...mock.decisions.keys()][0]!);
  return p;
}

describe("client sign-off", () => {
  it("an approval counts at the deadline, not when the client taps", async () => {
    let done = false;
    const r = await after(async (code) => {
      mock.vote(code, APPROVE);
      await pause(60);
      assert.equal(done, false);
      assert.ok(lines.some((l) => l.startsWith("1 of 1 answered")));
      mock.deadline(code);
    }).finally(() => (done = true));
    assert.equal(r.kind, "approved");
    assert.equal(report(r).exitCode, 0);
  });

  it("asking for changes is not a sign-off", async () => {
    const r = await after((code) => (mock.vote(code, REVISE), mock.deadline(code)));
    assert.equal(r.kind, "changes_requested");
    assert.equal(report(r).exitCode, 1);
  });

  it("no answer by the deadline is not a sign-off", async () => {
    const r = await after((code) => mock.deadline(code));
    assert.equal(r.kind, "no_result");
    assert.equal(report(r).exitCode, 1);
  });

  it("refuses a sign-off on an edited request", async () => {
    const r = await after((code) => (mock.edit(code, "Something else?"), mock.vote(code, APPROVE), mock.deadline(code)));
    assert.equal(r.kind, "changed");
  });

  it("a second run resumes the same decision and emails nobody", async () => {
    assert.equal((await run({ timeoutMs: 30 })).kind, "timeout");
    await run({ timeoutMs: 30 });
    assert.equal(mock.decisions.size, 1);
    assert.ok(lines.some((l) => l.includes("nobody was emailed again")));
  });

  it("says so when the invitation email failed", async () => {
    mock.breakEmail();
    await run({ timeoutMs: 30 });
    assert.ok(lines.some((l) => l.includes("not delivered")));
  });

  it("API refusals are errors: a wrong key, a reused key, a question that is too long", async () => {
    const status = (n: number) => (e: unknown) => e instanceof SettleApiError && e.status === n;
    await assert.rejects(run({ apiKey: "no" }), status(401));
    await assert.rejects(run({ deliverable: "x".repeat(140) }), status(400));
    await run({ timeoutMs: 30 });
    await assert.rejects(run({ deliverable: "another thing" }), status(409));
  });
});

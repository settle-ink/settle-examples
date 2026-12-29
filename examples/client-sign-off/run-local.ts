/** The same flow offline, against a local stand-in for Settle. No key, no email. Run: npm run demo */
import { startMockSettle } from "./mock/settle-mock.js";
import { settleClient } from "./src/settle.js";
import { APPROVE, report, requestSignOff } from "./src/sign-off.js";

const mock = await startMockSettle("stlk_local");
const code = () => [...mock.decisions.keys()][0]!;
setTimeout(() => (console.log("(the client taps Approved)"), mock.vote(code(), APPROVE)), 800);
setTimeout(() => (console.log("(the deadline passes)"), mock.deadline(code())), 1_800);
const result = await requestSignOff({
  client: settleClient({ apiKey: "stlk_local", baseUrl: mock.url }),
  deliverable: "the final logo suite",
  clientEmail: "client@example.com",
  idempotencyKey: "sign-off-demo",
  deadlineHours: 24,
  pollMs: 200,
  timeoutMs: 10_000,
  log: (line) => console.log(line),
});
console.log(report(result).message);
await mock.close();

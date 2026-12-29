/**
 * Settle example: a client signs off a deliverable, against hosted Settle for Teams.
 *
 *   SETTLE_API_KEY=stlk_...              a full-access key
 *   CLIENT_EMAIL=client@example.com      who signs off; this person gets a real email
 *   DELIVERABLE="the final logo suite"   optional
 *   DEADLINE_HOURS=24                    optional, 1 to 720
 *
 * Each new sign-off counts as one managed decision on your plan. Run: npm start
 */
import { settleClient } from "./src/settle.js";
import { report, requestSignOff } from "./src/sign-off.js";

const apiKey = process.env.SETTLE_API_KEY;
const clientEmail = process.env.CLIENT_EMAIL;
if (!apiKey || !clientEmail) {
  console.error("Set SETTLE_API_KEY (https://settle.ink/dashboard/settings) and CLIENT_EMAIL.");
  process.exit(2);
}
const deadlineHours = Number(process.env.DEADLINE_HOURS ?? 24);
if (!Number.isInteger(deadlineHours) || deadlineHours < 1 || deadlineHours > 720) {
  console.error("DEADLINE_HOURS must be a whole number from 1 to 720.");
  process.exit(2);
}
const deliverable = process.env.DELIVERABLE ?? "the final logo suite";

const result = await requestSignOff({
  client: settleClient({ apiKey, baseUrl: process.env.SETTLE_BASE_URL }),
  deliverable,
  clientEmail,
  // The same deliverable is the same request. In your system, use your own record's id.
  idempotencyKey: `sign-off-${deliverable.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 100)}`,
  deadlineHours,
  pollMs: 30_000,
  timeoutMs: (deadlineHours + 1) * 3_600_000, // decisions close within minutes of the deadline
  log: (line) => console.log(line),
});

const { message, exitCode } = report(result);
console.log(message);
// Your next step goes here, only when result.kind === "approved".
process.exitCode = exitCode;

/**
 * Settle family example, against hosted Settle. No account or key: Settle's guest polls.
 *
 *   NOTIFY_URL=https://your-host.example/settle   optional: where Settle calls back (https, 443)
 *   PORT=8788                                       where this process listens for that callback
 *
 * Without NOTIFY_URL the agent checks the poll every minute instead.
 * Run: npx tsx run.ts
 */
import { createInterface } from "node:readline/promises";
import { settleClient } from "./src/settle.js";
import { FamilyAgent, memoryStore } from "./src/family-agent.js";
import { callbackServer } from "./src/server.js";
import { watchUntilDone } from "./src/watch.js";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const agent = new FamilyAgent({
  settle: settleClient({ client: "family-example" }),
  store: memoryStore(), // keep guestToken and the polls somewhere durable in a real assistant
  notifyUrl: process.env.NOTIFY_URL ?? null,
  user: {
    tell: async (m) => console.log(`\n${m}`),
    ask: async (q) => /^y(es)?$/i.test((await rl.question(`\n${q} (yes/no) `)).trim()),
  },
  // Replace with your booking integration. It only ever runs after the user says yes.
  book: async (choice) => ({ reference: `(pretend) booked ${choice}` }),
});

if (process.env.NOTIFY_URL) callbackServer(agent).listen(Number(process.env.PORT ?? 8788));
await agent.ask("Where should we eat on Friday?", ["Nando's", "Wagamama", "Cook at home"], `dinner-${new Date().toISOString().slice(0, 10)}`, 60);
console.log("\nWaiting for the vote to close. The family votes in the browser, with no app or account.");
await watchUntilDone(agent, 60_000); // stays up until you have answered
rl.close();
process.exit(0);

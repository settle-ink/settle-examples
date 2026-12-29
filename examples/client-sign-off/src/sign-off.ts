import type { DecisionStatus, SettleClient } from "./settle.js";

// Ask, wait for the deadline, act on the result. An answer before the deadline is not final
// (people can still change it), so only a settled decision counts. It is a sign-off only when the
// approve option won AND the request fingerprint is still the one from creation.

export const APPROVE = "Approved: go to production";
export const REVISE = "Not yet: needs changes";

export type SignOff =
  | { kind: "approved" | "changes_requested" | "no_result" | "changed"; decision: DecisionStatus }
  | { kind: "timeout"; decision: DecisionStatus | null };

export async function requestSignOff(deps: {
  client: SettleClient;
  deliverable: string;
  clientEmail: string;
  idempotencyKey: string;
  deadlineHours: number;
  pollMs: number;
  timeoutMs: number;
  log: (line: string) => void;
}): Promise<SignOff> {
  const { client, log } = deps;
  const created = await client.createDecision({
    question: `Do you sign off on ${deps.deliverable}?`,
    options: [APPROVE, REVISE],
    stakeholder_emails: [deps.clientEmail],
    rule: "majority",
    deadline_hours: deps.deadlineHours,
    idempotency_key: deps.idempotencyKey,
  });
  if (!created.created) log(`Already asked, nobody was emailed again: ${created.decision_url}`);
  else if (created.invitations === "sent") log(`Emailed ${deps.clientEmail} a private link. Your view: ${created.decision_url}`);
  else log(`The decision is open, but the email was not delivered. Resend it from ${created.decision_url}`);
  const fingerprint = created.request_fingerprint;
  if (!fingerprint) throw new Error("Settle returned no request_fingerprint, so a sign-off can't be verified.");

  const stopAt = Date.now() + deps.timeoutMs;
  let state: DecisionStatus | null = null;
  let answered = -1;
  while (Date.now() < stopAt) {
    state = await client.getStatus(created.short_code);
    if (state.status !== "open") break;
    if (state.total_voters !== answered) {
      answered = state.total_voters;
      log(`${answered} of ${state.invited} answered. The result is final at the deadline (${state.expires_at}).`);
    }
    await new Promise((r) => setTimeout(r, deps.pollMs));
  }
  if (!state || state.status === "open") return { kind: "timeout", decision: state };
  if (state.status !== "settled" || !state.winner) return { kind: "no_result", decision: state };
  if (state.request_fingerprint !== fingerprint) return { kind: "changed", decision: state };
  return { kind: state.winner.label === APPROVE ? "approved" : "changes_requested", decision: state };
}

/** What to tell the operator, and the exit code: 0 only for a sign-off. */
export function report(r: SignOff): { message: string; exitCode: 0 | 1 } {
  switch (r.kind) {
    case "approved":
      return { message: "Signed off. Going to production.", exitCode: 0 };
    case "changes_requested":
      return { message: "The client wants changes. Not going to production.", exitCode: 1 };
    case "no_result":
      return { message: `Closed without a sign-off${r.decision.outcome_message ? `: ${r.decision.outcome_message}` : ""}. Not going to production.`, exitCode: 1 };
    case "changed":
      return { message: "The request was edited after it was sent, so this sign-off isn't for what was asked. Not going to production.", exitCode: 1 };
    case "timeout":
      return { message: "Stopped waiting. It is still open: run this again to resume it.", exitCode: 1 };
  }
}

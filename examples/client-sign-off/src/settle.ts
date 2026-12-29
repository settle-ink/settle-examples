// A minimal client for the Settle for Teams REST API: send a decision to people outside your
// organisation, then read its status. Plain fetch, no dependencies.

export interface CreateInput {
  /** At most 140 characters. */
  question: string;
  /** 2 to 6 options, at most 80 characters each. */
  options: string[];
  /** Each person is emailed their own private vote link. */
  stakeholder_emails: string[];
  rule: "majority" | "unanimity" | "creator_decides";
  /** 1 to 720. The decision closes, and the result is final, at this deadline. */
  deadline_hours: number;
  /** Retry safety: the same key returns the same decision and emails nobody again. */
  idempotency_key: string;
}

export interface Created {
  id: string;
  short_code: string;
  decision_url: string;
  request_fingerprint: string | null;
  /** false: the key already named this decision, so nothing was sent. */
  created: boolean;
  /** Only when this call created it. */
  invitations?: "sent" | "partial_failure" | "failed";
}

export interface DecisionStatus {
  short_code: string;
  decision_url: string;
  question: string;
  /** open | settled | escalated (closed without a valid result) | expired (closed unresolved) */
  status: string;
  expires_at: string | null;
  /** People who answered, out of `invited`. */
  total_voters: number;
  invited: number;
  winner: { label: string; yes: number; no: number; maybe: number } | null;
  outcome_message: string | null;
  request_fingerprint: string | null;
}

export class SettleApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
  ) {
    super(`Settle API ${status}: ${JSON.stringify(body)}`);
    this.name = "SettleApiError";
  }
}

export interface SettleClient {
  createDecision(input: CreateInput): Promise<Created>;
  getStatus(shortCode: string): Promise<DecisionStatus>;
}

export function settleClient(opts: { apiKey: string; baseUrl?: string }): SettleClient {
  const base = (opts.baseUrl ?? "https://settle.ink").replace(/\/$/, "");
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${opts.apiKey}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) throw new SettleApiError(res.status, json);
    return json as T;
  }
  return {
    createDecision: (input) => call<Created>("POST", "/api/v1/decisions", input),
    getStatus: (shortCode) => call<DecisionStatus>("GET", `/api/v1/decisions/${encodeURIComponent(shortCode)}/status`),
  };
}

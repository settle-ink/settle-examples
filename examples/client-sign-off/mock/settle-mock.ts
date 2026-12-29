import { createServer, type Server } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";

// A local stand-in for the two Settle for Teams endpoints this example calls, with the hosted
// API's paths, field names, limits and answers. It is not Settle.

interface Dec { id: string; code: string; question: string; options: string[]; emails: string[]; status: string; votes: Map<string, string>; winner: string | null; message: string | null; fingerprint: string; expires: string }

export async function startMockSettle(apiKey: string) {
  const decisions = new Map<string, Dec>();
  const byKey = new Map<string, { code: string; request: string }>();
  const print = (q: string, o: string[]) => createHash("sha256").update(JSON.stringify([q, o])).digest("hex");
  let base = "";
  let emailDown = false;
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    const json = (status: number, body: unknown) => void res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const path = new URL(req.url ?? "/", "http://mock").pathname;
      if (req.headers.authorization !== `Bearer ${apiKey}`) return json(401, { error: "invalid or revoked API key" });
      if (path === "/api/v1/decisions" && req.method === "POST") {
        const b = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { question?: string; options?: string[]; stakeholder_emails?: string[]; deadline_hours?: number; idempotency_key?: string };
        if (!b.question || b.question.length > 140) return json(400, { error: "question is required (1–140 chars)" });
        if (!b.options || b.options.length < 2 || b.options.length > 6) return json(400, { error: "provide 2–6 options" });
        if (b.options.some((o) => o.length > 80)) return json(400, { error: "each option must be ≤ 80 chars" });
        if (!b.stakeholder_emails?.length) return json(400, { error: "provide at least one stakeholder email" });
        const request = print(b.question, b.options);
        const prior = b.idempotency_key ? byKey.get(b.idempotency_key) : undefined;
        if (prior) {
          if (prior.request !== request) return json(409, { error: "idempotency_key_reused", field: "idempotency_key" });
          const p = decisions.get(prior.code)!;
          return json(200, { id: p.id, short_code: p.code, status: p.status, decision_url: `${base}/dashboard/d/${p.code}`, request_fingerprint: p.fingerprint, created: false, replayed: true });
        }
        const id = randomUUID();
        const code = id.slice(0, 6).toUpperCase();
        const d: Dec = { id, code, question: b.question, options: b.options, emails: b.stakeholder_emails, status: "open", votes: new Map(), winner: null, message: null, fingerprint: request, expires: new Date(Date.now() + (b.deadline_hours ?? 24) * 3_600_000).toISOString() };
        decisions.set(code, d);
        if (b.idempotency_key) byKey.set(b.idempotency_key, { code, request });
        return json(201, { id, short_code: code, status: "open", decision_url: `${base}/dashboard/d/${code}`, request_fingerprint: request, created: true, replayed: false, deadline: d.expires, invitations: emailDown ? "failed" : "sent" });
      }
      const d = req.method === "GET" ? decisions.get(path.match(/^\/api\/v1\/decisions\/([^/]+)\/status$/)?.[1] ?? "") : undefined;
      if (!d) return json(404, { error: "not_found" });
      const count = (label: string) => ({ label, yes: [...d.votes.values()].filter((v) => v === label).length, no: 0, maybe: 0 });
      json(200, { short_code: d.code, decision_url: `${base}/dashboard/d/${d.code}`, question: d.question, status: d.status, expires_at: d.expires, total_voters: d.votes.size, invited: d.emails.length, winner: d.winner ? count(d.winner) : null, outcome_message: d.message, options: d.options.map(count), request_fingerprint: d.fingerprint });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url: base,
    decisions,
    /** The client answers on their private link. The decision stays open. */
    vote: (code: string, option: string) => void decisions.get(code)!.votes.set("client", option),
    /** The deadline passes: a met rule settles, otherwise it escalates. */
    deadline(code: string) {
      const d = decisions.get(code)!;
      d.winner = d.votes.get("client") ?? null;
      d.status = d.winner ? "settled" : "escalated";
      d.message = d.winner ? null : "Nobody responded by the deadline.";
    },
    edit(code: string, question: string) {
      const d = decisions.get(code)!;
      d.question = question;
      d.fingerprint = print(question, d.options);
    },
    breakEmail: () => void (emailDown = true),
    close: () => new Promise<void>((r) => (server.closeAllConnections(), server.close(() => r()))),
  };
}

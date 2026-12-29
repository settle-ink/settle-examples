# Client sign-off

An agent asks a client to sign off a deliverable. The client gets an email with a private link
and answers in the browser, with no app and no account. The agent acts on the result.

## What it does

1. Asks "Do you sign off on the final logo suite?" with two options.
2. Settle emails the client their own vote link.
3. The agent checks every 30 seconds and shows when the client has answered.
4. **The result is final at the deadline**, not when the client taps, because an answer can
   still change until then. Settle closes the decision within minutes of the deadline.
5. The agent goes ahead only if the approve option won **and** the request fingerprint still
   matches the one it got at creation. Anything else stops it, with a non-zero exit code.

## Run it offline (no key, no email)

```bash
npm install
npm run demo     # a local stand-in for Settle
npm test         # the rules above, as tests
```

## Run it against Settle

You need a Settle for Teams plan and a **full-access** API key from
[settle.ink/dashboard/settings](https://settle.ink/dashboard/settings).

```bash
export SETTLE_API_KEY=stlk_your_key_here
export CLIENT_EMAIL=you@example.com     # this person gets a real email: try your own first
export DEADLINE_HOURS=1
npm start
```

Each new sign-off counts as one managed decision on your plan. Running the script again for the
same deliverable returns the same decision and sends no second email. For a new one, set
`DELIVERABLE="the brand guidelines"`.

## Files

| File | What it does |
|---|---|
| `src/settle.ts` | Sends a decision and reads its status |
| `src/sign-off.ts` | Asks, waits for the deadline, checks the result and the fingerprint |
| `mock/settle-mock.ts` | A local stand-in for Settle, for the demo and tests |

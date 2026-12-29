# settle-examples

Working examples of AI agents that ask people outside your workflow to decide, using
[Settle](https://settle.ink). People answer from a link in the browser, with no app and no
account.

| Example | What it does | Needs |
|---|---|---|
| [client-sign-off](./examples/client-sign-off/) | An agent emails a client a private link to sign off a deliverable, and acts on the result | A Settle for Teams API key |
| [family-decision](./examples/family-decision/) | A family votes on dinner; the agent hears back and asks its user before booking | Nothing: no key or account |

## Try one now

Every example runs offline first, with no key. You need Node.js 18.17 or later.

```bash
git clone https://github.com/settle-ink/settle-examples.git
cd settle-examples/examples/client-sign-off
npm install
npm run demo
```

## Links

- [settle.ink/agents](https://settle.ink/agents): external approvals for AI agents
- [npm: settle-mcp](https://www.npmjs.com/package/settle-mcp): the Settle MCP server

## License

MIT

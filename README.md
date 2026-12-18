# Commons

One account for a small team's tools: mail, chat, calls, calendar, project tasks, a shared cash book, a time clock (clock in / clock out) and a testnet wallet. Other apps can use "Sign in with Commons".

The whole thing runs in your browser. The real server code (`server/functions`, TypeScript) is bundled and executed against an in-memory database, so there is nothing to install, no account to create and no backend to reach.

## Try it

Open the demo and pick a person on the sign-in screen: no password needed.

- Maya, admin (sees the admin area)
- Ben, team lead
- Chloe, accountant
- Dev, developer

The data lives in your browser's local storage. "Reset demo data" in the pill at the bottom right starts over. Open two tabs as different people and chat live.

## Run it locally

```
npm install
npm run build
python tools/serve.py 8124
```

Then open http://127.0.0.1:8124/. `npm run schema` rebuilds the table definitions from `server/migrations`.

## What is where

| Path | What |
|---|---|
| `js/` | Front end, plain JavaScript, no framework |
| `server/functions/api` | Account, mail, chat, calendar, admin, wallet API |
| `server/functions/projects` | Projects, tasks, cash book, time clock |
| `server/migrations` | PostgreSQL schema and row level security |
| `demo/` | Browser runtime: in-memory database, demo sign-in, seed data |

With a real Supabase project the same server code deploys as two edge functions and the migrations apply as they are. The demo swaps only the database client.

## Notes

- Two-factor sign-in is switched off in the demo. The server code for it (codes, passkeys, device approval) is still there.
- Push notifications are stubbed in the browser.
- All people, mails and amounts are invented.

Built by Karam. MIT licensed.

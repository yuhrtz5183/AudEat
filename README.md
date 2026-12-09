# AudEat

AudEat keeps food safety inspections in one place. Inspectors check stores against a checklist and
create tickets for the problems they find. Store owners send photos of each fix, and inspectors
approve it, reject it or schedule a follow-up visit.

**Live site:** https://aud-eat.vercel.app (the first request can take up to a minute while the API wakes up)

| Inspectors can | Store owners can |
|---|---|
| Search stores and inspect them with an 8-item checklist, notes and photos | See their store's open tickets, nearest deadline first |
| Create remediation tickets with a deadline | Send a comment and photos as evidence of a fix |
| Review evidence and schedule follow-ups | See the inspector's decision and what to do next |
| Track overdue tickets and each store's history | Open their store's past inspections |

## Run it

You need [Node.js](https://nodejs.org) 24. The frontend comes with demo data, so it runs without the backend:

```sh
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and sign in with the password `audeat-demo`:

- Inspector: `inspector@audeat.test`
- Store owner: `owner.blueplate@audeat.test`

These accounts are for running it locally. On the live site, create your own account.

To run the real API and database, see [backend/README.md](backend/README.md).

## Test

```sh
cd frontend
npm test                          # unit and component tests
npx playwright install chromium   # once, for the browser tests
npm run test:e2e                  # browser tests

cd ../backend                     # needs Java 17
./mvnw test                       # API tests
```

GitHub Actions runs all of them on every pull request, with the API tests on PostgreSQL. The API is
also [fuzz tested](backend/README.md#fuzz-testing) with Jazzer.

## Built with

| Folder | What it is |
|---|---|
| `frontend/` | React 19 and Vite, hosted on Vercel |
| `frontend/mock/` | The demo data and a stand-in for the API |
| `backend/` | Spring Boot 4 (Java 17) and PostgreSQL, hosted on Azure |

A push to `main` deploys both.

Made by team Killjoy for CS5551.

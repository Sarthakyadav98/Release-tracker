# Release Tracker

Track which version of each service is live in **dev**, **staging** and **production**, who shipped it, and what you can safely roll back to.

Built with the MERN stack (MongoDB, Express, React, Node.js) for the Frigga Cloud Software Developer Intern assessment.

![Overview](docs/screenshots/overview.png)

## The problem

Small teams usually answer "what's in production right now?", "did this version pass staging?" and "what do we roll back to?" from Slack threads and memory. Release Tracker keeps a record of every deployment and answers those questions directly, and it enforces two safety rules that teams otherwise rely on people to remember.

## Features

- **What's live, everywhere:** a matrix of every service across dev, staging and production, showing the latest *successful* deployment in each. Failed and in-progress deploys never change what is shown as live.
- **Promotion gate:** a version can only be recorded in production once the same version has succeeded in staging. Otherwise the API returns `422 PROMOTION_BLOCKED`.
- **Safe rollbacks:** roll an environment back only to a version that previously succeeded in that same environment. A rollback is recorded as a new deployment that remembers which version it replaced, so history is never rewritten.
- **Deployment lifecycle:** record a deploy as `in_progress` and later mark it `success` or `failed`. The change is one-way; closing a deployment twice returns `409`.
- **History:** per-service deployment history with environment and status filters and pagination.
- **Validation and errors:** every request is validated, and every error has the same shape: `{ "error": { "code", "message", "details"? } }`. The UI shows these messages, including field-level details.
- **Dashboard summary:** services, how many are live in production, how many environments are running a rollback, and how many versions are waiting to be promoted.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router 7, Vite, Tailwind CSS 4 |
| Backend | Node.js, Express 5, zod (request validation) |
| Database | MongoDB Atlas with Mongoose 8 |
| Tests | Jest and Supertest against a separate MongoDB test database |
| AI tool | Code0 VS Code extension (see [AI development with Code0](#ai-development-with-code0)) |

## Architecture

```
React (Vite)  ──/api──▶  Express 5
                          ├─ routes/        URL → middleware → controller
                          ├─ middleware/    validate (zod), notFound, errorHandler
                          ├─ controllers/   read req.validated, call the service, send JSON
                          ├─ services/      business rules: promotion gate, rollback, status, overview
                          └─ models/        Mongoose schemas (Service, Deployment)
                                    │
                                    ▼
                              MongoDB Atlas
```

- **Business rules live in one place** (`server/src/services/deployment.service.js`); controllers stay thin.
- **Validation happens twice:** zod checks each request before any database work, and the Mongoose schemas protect the data on every write path.
- **Versions are normalised** (`v1.2.3` → `1.2.3`) because the rules compare versions as strings.
- **"What is live"** is one aggregation: successful deployments sorted newest first, grouped by service and environment, taking the first of each group. A compound index `{ service, environment, status, createdAt }` serves the per-service queries.
- **Status changes can't race:** the `in_progress` check is part of the update query itself (`findOneAndUpdate({ _id, status: 'in_progress' })`).

### Data model

- **Service:** `name` (unique, lowercase slug), `team`, `repoUrl?`, `description?`
- **Deployment:** `service`, `environment` (dev / staging / production), `version`, `commitSha?`, `deployedBy`, `status` (in_progress / success / failed), `type` (deploy / rollback), `rollbackFrom?`, `notes?`, timestamps

## API

Base URL: `/api`

| Method | Path | Description | Errors |
|---|---|---|---|
| GET | `/health` | Server and database status | |
| GET | `/services` | List services | |
| POST | `/services` | Create a service | 400, 409 duplicate name |
| GET | `/services/:id` | Service plus the live deployment per environment | 400, 404 |
| GET | `/overview` | Every service × every environment | |
| GET | `/deployments?service=&environment=&status=&page=&limit=` | Filtered, paginated history, newest first | 400 |
| POST | `/deployments` | Record a deployment | 400, 404, 422 `PROMOTION_BLOCKED` |
| PATCH | `/deployments/:id/status` | Mark an in-progress deployment success or failed | 400, 404, 409 `INVALID_STATUS_TRANSITION` |
| POST | `/deployments/rollback` | Roll an environment back to an earlier successful version | 400, 404, 422 `INVALID_ROLLBACK_TARGET` |

## Setup

**Requirements:** Node.js 20 or later, and a MongoDB database (a free MongoDB Atlas cluster works, as does a local `mongod`).

```bash
git clone https://github.com/Sarthakyadav98/Release-tracker.git
cd Release-tracker

# Backend
cd server
npm install
cp .env.example .env        # on Windows: copy .env.example .env
# Fill in MONGODB_URI (and MONGODB_URI_TEST to run the tests)

# Frontend
cd ../client
npm install
```

**Environment variables (`server/.env`):**

| Variable | Purpose |
|---|---|
| `PORT` | API port (default 5000) |
| `MONGODB_URI` | Main database, e.g. `mongodb+srv://user:pass@cluster/release-tracker` |
| `CLIENT_ORIGIN` | Allowed CORS origin (default `http://localhost:5173`) |
| `MONGODB_URI_TEST` | A *separate* database for tests; it is wiped on every run |

## Running the app

```bash
# Terminal 1: API on http://localhost:5000
cd server
npm run seed     # optional: loads sample data (deletes existing services and deployments)
npm run dev

# Terminal 2: UI on http://localhost:5173
cd client
npm run dev
```

The seed creates four services with a realistic history: a bad release rolled back in production, a failed staging deploy that does not change what's live, an in-progress deploy, and a service with no deployments yet.

## Testing

```bash
cd server
npm test
```

The Jest and Supertest suite runs against `MONGODB_URI_TEST` and covers the main workflows: validation errors, oversized request bodies (413), duplicate names, malformed and unknown ids, the promotion gate (including `v1.0.0` = `1.0.0`), the overview ignoring a newer failed deploy, rollback targets, one-way status changes, and the standard 404 shape.

Each workflow was also tested by hand in the browser and from the command line against seeded data.

## Screenshots

| Overview | Service detail | Promotion gate |
|---|---|---|
| ![Overview](docs/screenshots/overview.png) | ![Service detail](docs/screenshots/service-detail.png) | ![Record deployment blocked](docs/screenshots/record-deployment.png) |

## AI development with Code0

I used the **Code0 VS Code extension** in its *asks-first* mode: it proposes a plan, and nothing changes until I approve it. I reviewed every file it produced before committing, and I tested each feature myself. The full log, with prompts, what Code0 produced, what I changed and screenshots, is in [`docs/code0-log.md`](docs/code0-log.md). The plan notes Code0 saved are in [`.code0/tasks/`](.code0/tasks/).

| # | Task | How Code0 helped | What I verified or changed myself |
|---|---|---|---|
| 1 | Mongoose models | Wrote both schemas with validators, enums and the compound index, and checked them with `validateSync()` | Normalised `v1.2.3` to `1.2.3` (the rules compare version strings), made the exports consistent, checked the index order matches the main query |
| 2 | Deployments API and business rules | Implemented the promotion gate, rollback, the race-free status change and the overview aggregation, following the repo's existing conventions | Tested every rule against Atlas with seeded data; noted two trade-offs (a rollback race and an index the overview can't use) |
| 3 | Service detail page (React) | Built the page: filters, pagination, status buttons, rollback targets derived from history, and ignoring out-of-date responses | Added the missing link to record a deployment, tested every action in the browser, and moved Code0's branch-per-plan commits back onto `main` |
| 4 | Bug Hunter review of the finished app | Reported five findings with exact triggers, ran several of them against the app, and listed what it ruled out (NoSQL injection, bounds, XSS via `repoUrl`, the status race) | Fixed the false 500 for oversized request bodies (now 413, with a new test) and a possible crash in the rollback dialog; documented the other three below as known limitations |

**What worked well:** Code0 followed the conventions already in the repo once I named them in the prompt, and it caught details I would have had to remember (tie-breaking by `_id`, ignoring stale responses).
**What I had to watch:** it compares data the way it is stored, so I had to make sure versions were stored in one form; and it works on its own git branch per plan and commits in-progress work when switching plans, so I kept merging its work back to `main` myself.

## Known limitations

- **No login.** `deployedBy` is free text, so anyone can record a deployment.
- **Deployments are recorded by hand** through the UI or API; nothing is pushed from CI/CD yet.
- **Fixed environments:** dev, staging and production only.
- **Two rollbacks at the same moment** for the same environment could both be recorded, because the checks and the insert are separate steps. The newest one is then live. A MongoDB transaction would close this.
- **The overview aggregation filters on `status`,** which the compound index doesn't start with, so it scans every successful deploy. That's fine at this scale; an index on `{ status: 1, createdAt: -1 }` would fix it.
- **The promotion gate checks whether a version ever succeeded in staging,** not whether it is live in staging right now.
- **Rollback options in the UI** come from the latest 100 successful deployments of an environment.
- **"Live" means the most recently *recorded* successful deployment.** If a slow deploy is recorded as in progress, a hotfix is recorded after it and succeeds, and the slow one is then marked successful, the hotfix still counts as live. Sorting by a `completedAt` time set when the status changes would fix this. (Found by Code0's Bug Hunter review; left as a design decision.)
- **If loading rollback options fails,** the rollback dialog says there's nothing to roll back to, while an error banner shows at the top of the page. The options should have their own error state.
- **Empty query parameters** such as `?page=&status=` return 400 instead of falling back to the defaults. The UI never sends them.
- **No real-time updates;** pages refresh after your own actions.

## What I'd build next

- A webhook endpoint for GitHub Actions or other CI that records deployments automatically, made idempotent on `(service, environment, commitSha)` so retries never create duplicates.
- Authentication with roles (for example, only release managers can deploy to production).
- Configurable environments per service, and the rollback checks wrapped in a transaction.

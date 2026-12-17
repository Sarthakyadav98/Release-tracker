# Code0 development log

How I used the Code0 VS Code extension while building Release Tracker. Each entry is written right after the task.

## 1. Data models (Service and Deployment)
**Agent:** Code-Zero (asks-first mode) · Screenshots: [prompt](code0/01-models-prompt.png), [response](code0/01-models-response.png)

- **What I asked Code0:** Create the two Mongoose models in `server/src/models/` with exact field rules: a unique, lowercase, slug-style service name; an http/https-only `repoUrl`; environment, status and type enums; a semver-style version; an optional hex commit SHA; length limits; timestamps; and a compound index `{ service, environment, status, createdAt: -1 }`. I told it not to install packages or touch other files.
- **What it produced:** `Service.js` and `Deployment.js`, with the enum arrays exported for reuse. It checked its own work with `validateSync()` without a database: an `ftp://` URL was rejected, `" Auth-API "` was stored as `auth-api`, an unknown environment was rejected, and an upper-case SHA was lowercased. It also pointed out that the two files exported in different shapes.
- **What I changed / verified myself:**
  - Made the exports consistent (`module.exports = { Service }`, matching `Deployment.js`).
  - Normalised versions at the model layer: a setter turns `v1.2.3` into `1.2.3`. The promotion gate and rollback rules compare versions as strings, so without this `v1.2.3` in staging and `1.2.3` in production would count as different versions and the gate would wrongly block the deploy.
  - Checked that the index order matches the main query: equality fields (service, environment, status) first, then the sort field (`createdAt`).
- **Outcome:** Both models committed. Version normalisation re-checked: `" v1.2.3 "` is stored as `1.2.3`, and `1.2` is rejected.

## 2. Deployments API and business rules
**Agent:** Code-Zero (asks-first mode, plan approved before any edit) · Screenshots: [plan](code0/02-plan.png), [response](code0/02-response.png) · Plan note: [`.code0/tasks/`](../.code0/tasks/)

- **What I asked Code0:** Add the deployments API following the conventions already in the repo (zod schemas, the `validate()` middleware with `req.validated`, `AppError` for rule violations, thin controllers, rules in a service file). Five endpoints: record a deployment with a **promotion gate** (production only after the same version succeeded in staging), a filtered and paginated history, a one-way status change (`in_progress` → `success`/`failed`), a **rollback** that only targets a version that previously succeeded in that environment, and an **overview** aggregation of what is live per service and environment.
- **What it produced:** validators, `deployment.service.js` with all the rules, a controller, two routers, and two lines in `app.js`. Two choices it made that I kept:
  - The status change puts the `in_progress` check inside the update query (`findOneAndUpdate({ _id, status: 'in_progress' })`), so two simultaneous requests cannot both succeed. A second lookup runs only on failure, to tell 404 from 409.
  - The request validator also strips the leading `v` from versions, because the rules compare versions before anything reaches the model's setter.
- **What I verified myself:** I loaded realistic history with a seed script and tested every rule against MongoDB Atlas from PowerShell:
  - Overview: a rolled-back production shows the rollback version (`auth-api` prod = 1.3.0), and a newer **failed** staging deploy does not change what is live (`payments-service` staging stays 2.0.3). A service with no deploys shows empty cells.
  - Production deploy of 2.1.0 without a staging success → 422 `PROMOTION_BLOCKED`.
  - Rollback to `v1.3.0` while 1.3.0 is live → 422 (also confirms `v1.3.0` is read as `1.3.0`); rollback to a never-deployed 9.9.9 → 422.
  - `in_progress` → `success` worked; `success` → `failed` → 409 `INVALID_STATUS_TRANSITION`.
  - Pagination: 16 records, limit 5 → 4 pages.
- **Known trade-offs I noted on review:** the rollback checks and the insert are separate steps, so two rollbacks at the same moment could both be recorded (a transaction would close this); the overview filters on `status`, which the compound index does not start with (fine at this size, an index on `{ status, createdAt }` would fix it).
- **Outcome:** All rules behave as specified; committed without changes to Code0's code.

## 3. Service detail page (React)
**Agent:** Code-Zero (asks-first mode) · Screenshot: [response](code0/03-response.png) · Plan note: [`.code0/tasks/`](../.code0/tasks/)

- **What I asked Code0:** Build only `ServiceDetail.jsx`, on top of the API client and shared components already in the repo: what is live in each environment, the deployment history with environment and status filters and pagination, "Mark success / Mark failed" on in-progress rows, and a rollback form per environment that only offers versions that previously succeeded there.
- **What it produced:** a single page that loads the service, the history and the rollback options, and reloads all three after any change. Details it got right that I checked:
  - Changing a filter resets to page 1, so you never land on a page that no longer exists.
  - A slow response for an old filter is ignored, so it can't overwrite newer results.
  - Every action button is disabled while a request runs, so nothing is submitted twice.
  - Rollback options are derived from that environment's successful history minus the live version, so the form can't produce the API's 422 in normal use.
- **What I changed / verified myself:**
  - Added the missing "Record a deployment" link to `/deploy?service=<id>`.
  - Code0 works on its own branch per plan and auto-committed in-progress work when it switched plans. I moved the work back onto `main` and re-made those commits myself so the history stays clean, keeping the `Co-authored-by: Code-Zero` line on the commit that holds its page.
  - Tested in the browser on seeded data: filters, pagination, marking `1.4.1` as success (dev's live version updates), and rolling production back from 1.3.0 to 1.4.0 (the live card and history update).
- **Known limitation:** rollback options come from the latest 100 successful deployments of that environment.
- **Outcome:** Page committed and working end to end with the API.

## 4. Bug Hunter review of the finished app
**Agent:** Bug Hunter (report-only: I asked it not to change files) · Screenshot: [review](code0/04-code-review.png)

- **What I asked Code0:** Review the services, validators, error handler and the service detail page for real bugs only. For each finding, give the file and line, a concrete trigger, the actual vs expected result, and the severity, and skip anything already listed under "Known limitations" in the README.
- **What it produced:** five findings, none high severity, most with an executed reproduction, plus a list of what it checked and ruled out: NoSQL operator injection (`?service[$ne]=1` → 400), out-of-range paging, `javascript:` repository URLs, the status-change race, and secrets in git.
- **What I did with each finding:**
  1. **Oversized request body returned 500** (express.json()'s `entity.too.large` fell through to the generic branch) → **fixed:** body-parser errors now return their own status with code `INVALID_REQUEST_BODY` (413 for too large). Added a test that failed before the fix.
  2. **"Live" follows when a deployment was recorded, not when it succeeded** → a design decision, not a quick fix, because it touches the overview, the rollback check and the service page an hour before the deadline. **Documented** in the README with the fix I'd make (a `completedAt` time).
  3. **A failed rollback-options request shows "nothing to roll back to"** → **documented** as a known limitation.
  4. **Page state can carry over between services** (could crash the rollback dialog) → not reachable today, since no link goes from one service to another. **Fixed the crash** with an optional-chaining guard; the full state reset is noted for later.
  5. **Empty query values (`?page=`) return 400** → not reachable from the UI. **Documented.**
- **Outcome:** two fixes committed, 9 tests passing, three findings recorded as known limitations so a reviewer can see them.

# End-to-end tests (Playwright)

Browser and API tests for the ICAA frontend and the sibling Go services it
talks to. The harness is **local-only**: it builds the SPA in `e2e` mode, runs
the real local backends as binaries, and replaces the login service with a
test-only auth stub. Nothing here is deployed and no production hostname is
referenced.

Two flows exercise the platform from different angles:

- **Events** — the full admin competition lifecycle (create event, teams,
  qualifying, schedule, results, playoffs, finalize) and the public event page
  that renders the result.
- **Articles** — create + publish through the real `articles-api`, then verify
  the public `/news/:slug` page in the browser. This exists to prove the
  harness is a platform harness, not an event-only one.

## Layout

```
e2e/
  support/
    config.ts             # typed E2E_* config (all defaults are localhost)
    fixtures.ts           # base test: runId, adminToken, adminPage, apiContext
    auth-stub.ts          # test-only JWKS/session/refresh + token minting
    manual-login.ts       # optional real-Google-login storage-state capture
    articles-client.ts    # typed articles-api client (create/publish/get/list)
    articles-fixtures.ts  # base fixtures + `articlesApi`
    event-client.ts       # typed event API client + seed helpers
    event-fixtures.ts     # base fixtures + `eventApi`
  specs/
    *.spec.ts             # browser specs (Playwright project `chromium`)
    *.api.spec.ts         # HTTP-only specs (Playwright project `api`)
  README.md
playwright.config.ts
.env.e2e                  # `VITE_*` overrides for `vite build --mode e2e`
scripts/e2e/              # stack lifecycle (build backends, containers, preview)
```

`e2e/support` holds shared infrastructure and service clients; `e2e/specs`
holds tests only. Specs extend the base `test` and never start the stack
themselves — Playwright's `webServer` entries (or `bun run e2e:stack`) own the
lifecycle.

### Tags and projects

| Tag         | Area                                                              |
| ----------- | ----------------------------------------------------------------- |
| `@public`   | Public site smoke (home, navigation, events list)                 |
| `@articles` | Articles create/publish + public article rendering + API contract |
| `@events`   | Event admin golden path and public event page                     |
| `@playoffs` | Playoff bracket/contract coverage                                 |
| `@circuits` | Circuit CRUD + scoring invariants (API contract)                  |

Tags are declared on each test (`test('…', { tag: '@articles' }, …)`) and
filtered with `--grep`. Projects filter by file name instead:
`chromium` ignores `*.api.spec.ts`, `api` matches only those. A spec can be
both: `articles-flow.api.spec.ts` runs under `--project=api` with no browser.

### Why `workers: 1`

All specs share one local DynamoDB instance and two shared tables, and the
admin UI lists every record in those tables. Isolation comes from unique data
names, not from a database-per-worker. `fullyParallel: false` + `workers: 1`
keeps ordering deterministic and avoids cross-test interference in the shared
tables.

### Unique per-run data

Every test gets a `runId` (`<base36 timestamp>-<random>`). Names are built
from it:

- events/teams: `E2E <runId> <label>` (via `e2eName`)
- article slug: `e2e-<runId>-article`, title `E2E <runId> article`

Never assert on a hard-coded shared record, and never assume a table is empty.
Repeated local runs against the same dedicated tables are safe.

## Prerequisites

- [Bun](https://bun.sh/) (runs the auth stub, the stack scripts, and Playwright)
- Docker (DynamoDB Local, and the backend binaries run in `alpine` on the
  `icaa-shared` network)
- A Go toolchain matching the sibling backends (~1.25)
- Sibling checkouts next to this repo:
  - `../event-registration`
  - `../articles-api`
- Chromium for Playwright:

  ```bash
  bunx playwright install chromium
  # Linux CI images that lack shared libraries:
  bunx playwright install --with-deps chromium
  ```

Dependencies: `bun install` in this repo. The backends are built by the
harness (`go build ./cmd`); no `make`, SAM, or Lambda emulation is used.

## Managed stack (default)

`E2E_MANAGE_STACK=1` (the default) makes Playwright own the stack through
`webServer` entries in dependency order:

| Service            | URL                            | How it starts                                  |
| ------------------ | ------------------------------ | ---------------------------------------------- |
| Auth stub (Bun)    | `http://localhost:3101`        | `bun scripts/e2e/auth-stub.ts`                 |
| event-registration | `http://localhost:3100`        | `go build ./cmd` + container on `icaa-shared`  |
| articles-api       | `http://localhost:3104`        | `go build ./cmd` + container on `icaa-shared`  |
| Vite preview       | `http://localhost:4173`        | serves `dist-e2e` from `vite build --mode e2e` |
| DynamoDB Local     | `http://localhost:8000`        | existing `docker compose` service `dynamodb`   |
| Jaeger             | `http://localhost:4317` (OTLP) | existing `docker compose` service `jaeger`     |

```bash
bun run test:e2e          # build e2e SPA + run the whole suite (starts/stops the stack)
bun run e2e:stack         # foreground stack only, for manual poking
```

The lifecycle script:

1. runs `docker compose up -d dynamodb jaeger` and waits for both,
2. verifies the `icaa-shared` Docker network exists,
3. creates the **dedicated** tables `event-registration-e2e` and
   `articles-api-e2e` (same schema as the dev tables; `if-not-exists` by
   catching `ResourceInUseException`),
4. starts the auth stub, then the backends (they fetch the stub JWKS at boot),
   then the preview,
5. probes each backend with a stub-minted ADMIN token and fails loudly if a
   reused service does not trust the current stub key.

Only DynamoDB and Jaeger are started from `docker-compose.yml`; MinIO and the
dev-table setup jobs are not needed. Jaeger is a live OTLP collector because the
backends force-flush spans per request: with no collector listening, every API
response waits for the flush timeout (the binaries run with
`OTEL_EXPORTER_OTLP_ENDPOINT=jaeger:4317`). The backends run with
`AWS_SAM_LOCAL=true`, `DYNAMO_TABLE_NAME=*-e2e`, and
`LOGIN_JWKS_URL=http://host.docker.internal:3101/login/.well-known/jwks.json`.
Their dev tables (`event-registration`, `articles-api`, …) are never touched,
so local dev data survives a test run.

**Port conflicts.** If a port is occupied by a healthy service the harness
reuses it (when healthy and, for backends, stub-trusting). If the port is
occupied by something else, the run fails with a message naming the port and
process; it never kills a process or container it did not start. Either free
the port or point the matching `E2E_*_URL`/`E2E_*_BACKEND_DIR` elsewhere.

Run one stack at a time on the default ports. Two harness runs may reuse the
same services, but if the stack that owns them restarts mid-run, the stub
generates a new RSA key and any token minted before the restart stops
verifying. That shows up as `401 AuthError` / `jwt is not valid`; rerun once
the other stack is idle.

**Cleanup semantics.** On normal completion Playwright sends `SIGTERM` to the
servers it spawned; the lifecycle scripts stop the processes/containers _they_
started and leave reused services alone. An interrupted run (`kill -9`, closing
the terminal) can leave an `icaa-e2e-*` container behind — see
[Cleanup](#cleanup). DynamoDB, Jaeger, and the `icaa-shared` network are left
up.

## Event backend ref requirement

`event-registration` `main` now contains the playoff (INT-65) and circuits
(INT-77..82) work, so the default sibling checkout on `main` is sufficient for
`@events`/`@playoffs`/`@circuits`. To point the harness at a different backend
ref — for example while testing an unmerged backend branch — use a detached
worktree:

```bash
git -C ../event-registration worktree add --detach /tmp/icaa-e2e-event <ref>

E2E_EVENT_BACKEND_DIR=/tmp/icaa-e2e-event bun run test:e2e
```

`E2E_EVENT_BACKEND_DIR` accepts any checkout path; `E2E_BACKEND_ROOT` moves
the default `<root>/event-registration` / `<root>/articles-api` lookup for
both backends, and `E2E_ARTICLES_BACKEND_DIR` overrides articles alone. This
env var is also the hook the cross-repo circuits CI job uses to pin backend
refs.

Articles specs only need the articles-api checkout (any branch containing the
JWKS verification commit), so they run against the plain sibling checkout.

## Reused local stack mode

Set `E2E_MANAGE_STACK=0` to keep Playwright from starting or stopping
anything, and point the URLs at an already-running stack. The simplest case is
reusing a stack from `bun run e2e:stack` on the default ports:

```bash
E2E_MANAGE_STACK=0 bunx playwright test --grep @articles
```

For a stack you started yourself, override the URLs (full list in
`e2e/support/config.ts`):

```bash
E2E_MANAGE_STACK=0 \
E2E_FRONTEND_URL=http://localhost:5173 \
E2E_EVENT_API_URL=http://localhost:3000 \
E2E_ARTICLES_API_URL=http://localhost:3004 \
E2E_AUTH_STUB_URL=http://localhost:3001 \
bunx playwright test --grep @public
```

> **Warning:** stub auth does **not** work against a plain `bun run full-dev`
> stack. Those backends fetch JWKS from the real login service, so stub-minted
> tokens are rejected. In managed mode the harness starts its own backends
> with `LOGIN_JWKS_URL` pointed at the stub; a reused backend must have been
> started the same way (the harness probes this and refuses to run otherwise).

Supported combinations:

| Stack                                                                                       | `E2E_AUTH` | Works?                                                                   |
| ------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------ |
| Managed harness (default)                                                                   | `stub`     | **Yes** — full suite, recommended                                        |
| Reused `full-dev` + manually captured storage state                                         | `manual`   | Yes, for debugging real Google sessions (UI specs); see below            |
| Reused stack whose backends were started with `LOGIN_JWKS_URL` pointing at the running stub | `stub`     | Yes — e.g. reusing a stack from a `bun run e2e:stack` terminal           |
| Reused `full-dev`                                                                           | `stub`     | No — backends reject stub tokens; the harness fails with a clear message |

## Auth

`e2e/support/auth-stub.ts` is ephemeral local test infrastructure (never
imported by `src/`, never deployed):

- Generates a fresh 2048-bit RSA keypair per start — no key material is
  committed or persisted, and a token from a previous stub run is invalid.
- Serves `GET /login/.well-known/jwks.json` with `kid: user-e2e` so the real
  backends verify tokens through their existing `LOGIN_JWKS_URL` override.
- Mints short-lived RS256 access tokens (`/test-token`, 1 h default) with the
  real claim shape (`iss: icaa.world`, `aud: icaa-api`, `email`, `roles`).
  `roles=ADMIN` is the default; `roles=` mints a non-admin token.
- Serves `GET /login/session`, `POST /login/refresh` (rotating, in-memory
  refresh cookie), and `GET /health`.
- Allows CORS only for `http://localhost:4173` and `http://localhost:5173`,
  matching the real services.

This exercises the app's own session/cookie handling, JWT verification, and
authorization (admin scope checks) end to end. It deliberately does **not**
exercise Google OAuth: there is no real-login mint endpoint, no credential
automation, and no 1Password integration.

### Manual real-OAuth debugging

When you need to debug against a real login-backed `full-dev` stack:

```bash
E2E_FRONTEND_URL=http://localhost:5173 bun run e2e:auth:manual
```

A headed Chromium opens the site; **you** complete the Google login. The
script waits for the `ICAA_ACCESS_TOKEN` cookie plus the `authStatusV2` /
`userInfoV2` localStorage keys, saves Playwright storage state to
`e2e/.auth/storage-state.json` (gitignored), and exits. Then:

```bash
E2E_AUTH=manual E2E_MANAGE_STACK=0 bunx playwright test --project=chromium
```

Use `bunx playwright test` (not `test:e2e`) here so the preview build already
being served is not rebuilt underneath you.

## Commands

```bash
# Full suite (managed stack, builds dist-e2e first)
bun run test:e2e

# One project / one tag
bunx playwright test --project=chromium
bunx playwright test --project=api
bunx playwright test --grep @articles
bunx playwright test --grep "@events|@playoffs"

# Interactive / debugging
bun run test:e2e:ui       # Playwright UI mode
bunx playwright test --debug --grep @articles
bunx playwright test --headed --project=chromium --grep @public

# Stack only, then reuse it from another terminal
bun run e2e:stack                                         # terminal 1
E2E_MANAGE_STACK=0 bunx playwright test --grep @articles  # terminal 2

# Real-login storage state (see Auth above)
bun run e2e:auth:manual

# Report
bunx playwright show-report
```

`bun run test:e2e` always rebuilds `dist-e2e` with `--mode e2e`, so
`.env.e2e` (`VITE_ARTICLES_API_URL=http://localhost:3104`, event/login/etc.
overrides) is what the browser under test sees.

### Artifacts

- `trace: retain-on-failure`, `video: retain-on-failure`,
  `screenshot: only-on-failure` → `test-results/`
- HTML report → `playwright-report/` (`bunx playwright show-report`)
- Both directories are gitignored.

Open a trace with `bunx playwright show-trace test-results/<test>/trace.zip`.

## Coverage and limitations

| Spec                            | Covers                                                                                                                                                                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `articles-flow.spec.ts`         | Create + publish an article through the real articles-api with a stub ADMIN JWT, then assert the public `/news/:slug` page renders title, published date, and Editor.js body blocks; the home news feed links to it.              |
| `articles-flow.api.spec.ts`     | Unauthenticated create → 401 `AuthError`; non-admin token → 401; draft is 404 on the public route; publish sets `publishedAt`, bumps `version`, and the article appears in the public list; duplicate slug → 409 `AlreadyExists`. |
| `public-smoke.spec.ts`          | Home hero/navigation, about page, events list structure — no seeded data.                                                                                                                                                         |
| `admin-golden-path.spec.ts`     | Full admin lifecycle through the real UI: create event, four teams, seeded qualifying results, schedule, playoff field size, bracket results, finalize, then the public page.                                                     |
| `public-event-view.spec.ts`     | Public event details page from an API-seeded finalized event: schedule, final standings, bracket, champion, placements.                                                                                                           |
| `event-contract.api.spec.ts`    | HTTP-only contract: phase enum/PATCH transitions, playoff field size required before generating a bracket, playoff side override validation.                                                                                      |
| `circuits-contract.api.spec.ts` | HTTP-only contract: circuit create/list/detail + version conflict (409 `Conflict`), and standings scoring invariants (per-event override beats the circuit default; points frozen at finalize).                                   |

Not covered on purpose:

- real Google login (stub only; manual path for debugging)
- Stripe payments / event checkout
- real email delivery and MailerLite (local senders log only)
- donation flows
- Cloudflare Pages deployment

Turnstile is used only with Cloudflare's always-passing test site key where a
local form happens to include it.

There is a targeted CI job for the circuits API-contract suite
(`.github/workflows/ci.yml`, job `e2e-circuits`): it checks out the event and
articles backends side-by-side (`E2E_EVENT_BACKEND_DIR` /
`E2E_ARTICLES_BACKEND_DIR`) and runs `bun run test:e2e:circuits`
(`--project=api --grep @circuits`). The rest of the suite still runs manually.

## Cleanup

```bash
# Stop a foreground stack
# Ctrl-C in the terminal running `bun run e2e:stack`
# Playwright stops its own webServer processes at the end of a run.

# Inspect leftovers from an interrupted run
docker ps --filter name=icaa-e2e-

# Remove only containers this harness owns (names start with icaa-e2e-)
docker rm -f <icaa-e2e-...>

# Leave DynamoDB Local and the icaa-shared network running for the next run.
```

DynamoDB Local runs `-sharedDb -inMemory`. Restarting the local `dynamodb`
container therefore clears the E2E tables — **and every other local dev
table** in that in-memory instance. Do not treat a container restart as
routine cleanup. The E2E tables are separate from dev tables, so accumulated
E2E rows are harmless; delete individual tables with the AWS CLI if you
really want a clean slate:

```bash
docker run --rm --network icaa-shared \
  -e AWS_ACCESS_KEY_ID=local -e AWS_SECRET_ACCESS_KEY=local \
  amazon/aws-cli dynamodb delete-table \
  --endpoint-url http://dynamodb:8000 --region us-east-1 \
  --table-name articles-api-e2e
```

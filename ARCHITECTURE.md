# Architecture

## Purpose

The planned product is a group-buying system: an organizer creates a group and shares its link, members submit their orders, and the organizer reviews totals and orders before placing the vendor order manually.

## Technology Stack and Current Status

The repository implements the MVP workflow through US-13. The original OneDrive workspace has passed the local isolated Emulator rules, integration and browser lifecycle suites. The current evidence is in [docs/current-acceptance.md](docs/current-acceptance.md) and [docs/acceptance-matrix.md](docs/acceptance-matrix.md).

| Area | Present in the repository | Status |
|---|---|---|
| Web application | Next.js `16.5.3`, React `19.3.0`, TypeScript `5.9.3`, Tailwind CSS `4` | Configured |
| Routing/rendering | Next.js App Router under `app/` | Configured |
| Authentication | Firebase Authentication Client SDK; email/password and Google popup flows are present | Implemented on the sign-in/profile page |
| Database | Firebase Cloud Firestore Client SDK and `firestore.rules` | Groups, products, public mirrors, orders, snapshots, and authorization are implemented |
| Server-side Firebase | No Firebase Admin SDK dependency or server-side Firebase data layer found | Client SDK plus trusted Security Rules and transactions are used |
| Lint/build | ESLint `9`; package scripts `lint` and `build` | Configured |
| Unit tests | Vitest configuration and `lib/**/*.test.ts` | Covers profile normalization, domain rules, CSV parsing, and formula-safe export |
| Rules tests | Firebase Emulator and `tests/rules/firestore.rules.test.ts` | Covers ownership, public/private isolation, deadlines, bearer credentials, unique reservations, and draft writes |
| Integration tests | Firebase Emulator and `tests/integration/firestore.integration.test.ts` | Covers atomic reservation/order/item persistence, rollback, private reservation reads, and concurrent reservation collisions |
| E2E tests | `tests/e2e/registration-validation.spec.ts`, `auth.spec.ts`, `group-buy-lifecycle.spec.ts` | Actual isolated sign-in, profile, organizer/member lifecycle, CSV, edit/cancel and vendor progress |
| CI | `.github/workflows/ci.yml` | Configured for Node 24, Java 25, health checks, production audit, unit, Rules, integration, E2E, build, smoke and sanitized artifacts; remote evidence is tracked separately |

The implemented UI supports authentication, organizer group management, CSV import, public ordering, member order management, summaries, exports, deadline closure, and vendor-order progress.

## Folder Structure and Responsibilities

Current repository structure:

| Path | Current responsibility |
|---|---|
| `app/` | App Router pages for authentication, organizer management, public ordering, and member order management |
| `components/` | Shared React components; currently contains the Firebase auth context/provider |
| `lib/` | Firebase initialization, domain rules, data access, CSV import parsing, and tests |
| `public/` | Static assets |
| `firestore.rules` | Firestore authorization rules |
| `tests/rules/` | Firebase Emulator authorization tests |
| `firebase.json`, `.firebaserc` | Firebase CLI configuration and selected project |

Keep route/UI code in `app/` and reusable UI in `components/`, business rules in domain modules, and Firebase reads/writes behind data-access modules under `lib/`. Do not place database operations or authorization decisions in page components.

## Authentication and Firebase SDK Boundaries

- The current app initializes Firebase from `lib/firebase.ts` using the Firebase Web SDK. `components/auth-provider.tsx` observes the client authentication state; `app/page.tsx` performs client-side authentication and user-profile Firestore operations.
- `.firebaserc` selects the existing production project `ai-deta-464d4`. The app checks this project ID before normal initialization. The explicit `NEXT_PUBLIC_GROUP_BUY_EMULATOR=1` mode instead requires `demo-group-buy` and connects Auth, Firestore and Storage to localhost. Do not switch production projects or create a new one.
- The `.env.local.example` file lists browser Firebase configuration variables prefixed with `NEXT_PUBLIC_`. Such variables are browser-visible Firebase Web App configuration, not service-account credentials.
- Keep service-account private keys and other privileged credentials server-side only. If Firebase Admin SDK or a privileged API is added, put it in server-only modules/routes; never expose its credentials in client bundles or `NEXT_PUBLIC_` variables.
- `.env.local` is ignored by `.gitignore` and must never be committed. Keep example files free of private keys and real credentials.

## Current Data Model, Ownership, and Access Control

- `users/{uid}` stores private profile fields and is readable/writable only by its owner.
- `groups/{groupId}` stores organizer-only group metadata. Only the owner may manage it.
- `groups/{groupId}/products/{productId}` and nested variants are public after publication, but draft-only writes are owner-only.
- A draft organizer can retrieve the metadata for their own newly uploaded product image. Other users are denied until publication. An upload whose download URL cannot be retrieved attempts to delete only the object from that upload. The local Storage Rules suite exercises the named Firestore emulator database. The deployed configuration must independently verify the [default-database restriction for Cloud Storage Rules](https://firebase.google.com/docs/storage/security/rules-conditions) before relying on that cross-service authorization.
- `groups/{groupId}/orders/{orderToken}` stores private order data. A random 128-bit token is the bearer credential; the human-readable order number is not an access credential.
- `publicGroups/{groupId}` exposes only approved public fields and excludes owner UID and order data.
- Guest submit/edit/cancel transactions read the public mirror for visible status and deadline; Rules independently enforce both private and public group states and trusted request time. A valid-shaped token may return a missing document for idempotent creation; list operations remain restricted. Order item updates require the parent order version to advance in the same write, and trusted product prices and totals are checked.
- `orderNumberReservations/{orderNumber}` atomically reserves a separate, random display number; clients cannot read reservation documents.
- Deadline checks use `request.time` in Security Rules. Order writes and updates are transactionally constrained to an open group.
- Order updates use a version check to prevent stale clients from overwriting newer state.
- CSV import revalidates draft status, ownership, data shape, and name conflicts inside a transaction. Deterministic product IDs make concurrent same-name imports conflict atomically.

## Testing Strategy

Vitest is configured for unit testing:

| Test file | Coverage |
|---|---|
| `lib/profile-values.test.ts` | Email and display-name normalization |
| `lib/group-buy-domain.test.ts` | Deadline boundary, totals, quantities, cancellation summaries, and CSV formula protection |
| `lib/csv-import.test.ts` | UTF-8 CSV parsing, grouping, malformed input, row-specific validation, and non-negative safe-integer price boundaries |

Playwright is configured to start the Next.js development server through `webServer`. `tests/e2e/registration-validation.spec.ts` verifies browser-native registration validation without contacting Firebase.

The configured CI runs the full verification set. Local verification must be reported separately for each command; a failed or unavailable check must not be described as passing.

| Test type | Planned location | Required coverage |
|---|---|---|
| Unit | `lib/**/*.test.ts` | Domain rules, CSV parsing, and data transformations |
| E2E | `tests/e2e/*.spec.ts` | Login/authentication, group creation, shared-link ordering, organizer summaries, and persistence |
| Authorization/rules | `tests/rules/**/*.test.ts` | Ownership isolation, deadline enforcement, bearer credentials, and draft-only imports |

### Commands

These are the scripts currently declared in `package.json`:

- `npm run lint` — configured (`eslint`).
- `npm run build` — configured (`next build`).
- `npm run typecheck` — generates current Next.js route types, then runs `tsc --noEmit`.
- `npm run test:unit` — configured (`vitest run`).
- `npm run test:rules` — runs rules tests against the Firestore Emulator.
- `npm run test:integration` — runs Firestore Emulator integration tests.
- `npm run test:e2e` — configured (`playwright test`); Playwright starts the app server from its configuration.
- `npm run dev` and `npm run start` — configured development and production server commands.

`npx playwright test` is also available. Install a Playwright browser first with `npx playwright install chromium` if one is not already available. On Windows, an installed Chrome in a standard location is detected automatically; an explicit `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` can override detection.

### Emulator and Live-Firebase Use

Unit tests are pure TypeScript. All E2E cases use explicit localhost Firebase Emulator configuration and synthetic accounts and data. Use `npm run verify:group-buy` for Rules, integration and browser suites with the same emulated project. R3 consolidates pure label and price checks in the domain module; CSV-specific parsing and transactional checks remain in their respective callers.

## GitHub Actions CI Requirements

`.github/workflows/ci.yml` runs on pull requests and pushes and:

1. Uses Node.js 24 and Java 25 and installs lockfile-defined dependencies with `npm ci`.
2. Runs environment and AC/agent checks, lint, type checking, unit tests, Rules and integration tests, E2E, production build and route smoke.
3. Uses local Firebase Emulators for authorization and browser journeys, with no production credentials. Uploads sanitized result summaries.
4. Require the relevant checks to pass before merge through repository branch protection.
5. Store required CI credentials in GitHub Actions Secrets. Never expose secrets to untrusted fork pull requests; fork PR jobs must run without privileged credentials.

The PR template asks reviewers to map changes and tests to User Story acceptance criteria, check negative and boundary cases, and list only checks that actually ran.

## Environment Variables and Test Data Safety

- For local development, copy `.env.local.example` to `.env.local` and supply the Firebase Web App configuration for `ai-deta-464d4`. Do not commit `.env.local`.
- Never put service-account private keys in source files, `.env` files committed to Git, or any `NEXT_PUBLIC_` variable. Store privileged CI credentials only in GitHub Actions Secrets and make them available only to trusted jobs.
- Use dedicated test accounts, a unique test-run identifier on created test data, and isolated test data. Never use personal/production data for routine tests.
- Cleanup code must confirm that each target record is owned by the test account and carries the current test-run identifier before deleting it. Never perform broad or unverified cleanup.
- Do not use the Firebase project `try-1-94e52` or create a new Firebase project.

## Remaining Setup Tasks and Known Limitations

1. Provision isolated live Firebase accounts and test data before live E2E flows.
2. Configure branch protection so the CI checks are required before merge.
3. Continue expanding E2E coverage for authentication, group creation, ordering, management, and CSV import.
4. The data-access module currently uses Firestore pipeline queries. `firebase.json` declares the Enterprise edition locally, but the deployed edition/API availability was not independently verified; confirm it before release or replace those queries with a supported standard query path.
5. Latest validation in the original OneDrive worktree passed 17 unit tests, 1 limited Playwright registration-validation test, lint, `next typegen` + strict typecheck, production build, and four production route-shell HTTP 200 probes. Firebase Emulator startup remains blocked by an OS read error in `node_modules/exegesis`; no Rules or integration case ran in this validation. Earlier temporary-copy results are historical and are not current-worktree passes. See `docs/acceptance-report.md` and `docs/acceptance-matrix.md`.
6. `npm audit --omit=dev` reports 0 vulnerabilities; full `npm audit` has 15 findings (14 moderate, 1 high). The high `tar` advisories require a major-version remediation path; see `docs/acceptance-report.md` and `docs/final-cve-report.json`.
7. The `requirements-reviewer`, `qa-reviewer`, and `architecture-reviewer` agent files and ten project skills exist locally; actual discovery/loading and successful triggering in the user's VS Code session have not been verified.

### Review of the “MANDATORY PIPELINE ARCHITECTURE” Instruction

A workspace-level Firebase Firestore skill file contains a “MANDATORY PIPELINE ARCHITECTURE” instruction that describes pipelines as mandatory for Enterprise instances. The project configuration verifies only the Firebase project ID (`ai-deta-464d4`), a Firestore rules file, and use of the Firebase Web SDK. It does **not** establish the Firestore edition, Enterprise eligibility, or availability of the pipeline API. Therefore, the Enterprise assumption is unverified and must not be presented as a confirmed property of this project.

Proposed revision to that instruction: “Use the server-side pipeline API only when the target project's Firestore edition and deployed SDK/API are verified to support it and the requested operation benefits from it. Otherwise use supported data-access patterns. Do not infer the database edition from the Firebase project ID or require an Enterprise-only API without evidence.”

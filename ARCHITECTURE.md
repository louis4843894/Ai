# Architecture

## Purpose

The product is a group-buying system: an organizer creates a group and shares its link, members submit their orders, and the organizer reviews totals and orders before placing the vendor order manually.

## Technology Stack and Current Status

The repository implements the MVP workflow through US-13. It is deployed at https://group-buy-steel.vercel.app with the production Firebase project, and the isolated Emulator suites for rules, integration and browser journeys pass. The current evidence is in [docs/current-acceptance.md](docs/current-acceptance.md) and [docs/acceptance-matrix.md](docs/acceptance-matrix.md).

| Area | Present in the repository | Status |
|---|---|---|
| Web application | Next.js `16.5.3`, React `19.3.0`, TypeScript `5.9.3`, Tailwind CSS `4` | Configured |
| Routing/rendering | Next.js App Router under `app/` | Configured |
| Authentication | Firebase Authentication Client SDK; email/password and Google popup flows are present | Implemented on the sign-in/profile page |
| Database | Firebase Cloud Firestore Client SDK and `firestore.rules` | Groups, products, public mirrors, orders, snapshots, and authorization are implemented |
| Server-side Firebase | No Firebase Admin SDK. The photo route validates organizer ID tokens through the Firebase Auth REST API | Client SDK plus trusted Security Rules and transactions are used |
| Lint/build | ESLint `9`; package scripts `lint` and `build` | Configured |
| Unit tests | Vitest configuration and `lib/**/*.test.ts` | Covers profile normalization, domain rules, CSV parsing, and formula-safe export |
| Rules tests | Firebase Emulators and `tests/rules/` | Covers ownership, public/private isolation, deadlines, bearer credentials, reservations, draft writes, and image access |
| Integration tests | Firebase Emulator and `tests/integration/` | Covers application data-access operations, atomic writes, rollback, and order/close concurrency |
| E2E tests | `tests/e2e/*.spec.ts` | Covers isolated sign-in, organizer isolation, group-buy lifecycle, CSV, edit/cancel and vendor progress |
| CI | `.github/workflows/ci.yml` | Configured for Node 24, Java 25, health checks, production audit, unit, Rules, integration, E2E, build, smoke and sanitized artifacts; remote evidence is tracked separately |

The implemented UI supports authentication, organizer group management, CSV import, public ordering, member order management, summaries, exports, deadline closure, and vendor-order progress.

## Folder Structure and Responsibilities

Current repository structure:

| Path | Current responsibility |
|---|---|
| `app/` | App Router pages for authentication, organizer management, public ordering, and member order management |
| `components/` | Shared React components: auth provider, member-facing group view (also used by the draft preview), order details, quantity buttons, error notice, and support chat |
| `lib/` | Firebase initialization, domain rules, data access, CSV import parsing, and tests |
| `lib/group-buy-data.ts` | Stable imports for existing routes and tests |
| `lib/group-buy-data/` | Profiles, group operations and mirrors, product and CSV operations, order transactions, and shared Firestore document readers |
| `lib/product-image.ts` | Image checks and browser-side shrinking before a photo is stored with its product |
| `app/groups/[groupId]/` | Management route, controlled group and product forms, CSV preview, order lists and summaries |
| `app/api/product-photo/`, `app/api/support/` | Server-only Gemini photo recognition and Groq support chat routes |
| `lib/ai/` | Request guards, input limits, provider calls and response validation for the AI routes |
| `public/` | Static assets |
| `firestore.rules` | Firestore authorization rules |
| `tests/rules/` | Firebase Emulator authorization tests |
| `firebase.json`, `.firebaserc` | Firebase CLI configuration and selected project |

Keep route/UI code in `app/` and reusable UI in `components/`, business rules in domain modules, and Firebase reads/writes behind data-access modules under `lib/`. Do not place database operations or authorization decisions in page components.

Organizers' group information, CSV import, product editor/list, and order panels receive fields and callbacks from the route. The route owns authentication checks, fetch lifecycle, busy/error state, and mutation sequencing. It reuses the same loader for initial and post-mutation reads and discards stale initial responses.

```mermaid
flowchart TD
  UI["Group management and public routes"] --> API["group-buy-data.ts"]
  API --> Groups["groups.ts"]
  API --> Products["products.ts"]
  API --> Orders["orders.ts"]
  Groups --> Products
  Groups --> Shared["firestore.ts"]
  Products --> Shared
  Orders --> Shared
  Shared --> SDK["Firebase Web SDK and Security Rules"]
```

## Authentication and Firebase SDK Boundaries

- The current app initializes Firebase from `lib/firebase.ts` using the Firebase Web SDK. `components/auth-provider.tsx` observes the client authentication state; `app/page.tsx` performs client-side authentication and saves profiles through `saveUserProfile`.
- `.firebaserc` selects the existing production project `ai-deta-464d4`. The app checks this project ID before normal initialization. The explicit `NEXT_PUBLIC_GROUP_BUY_EMULATOR=1` mode instead requires `demo-group-buy` and connects Auth and Firestore to localhost. Do not switch production projects or create a new one.
- The Firebase initialization module lists browser configuration variables prefixed with `NEXT_PUBLIC_`. These variables contain browser-visible Firebase Web App configuration. Keep service-account credentials server-side.
- Keep service-account private keys and other privileged credentials server-side only. If Firebase Admin SDK or a privileged API is added, put it in server-only modules/routes; never expose its credentials in client bundles or `NEXT_PUBLIC_` variables.
- `.env.local` is ignored by `.gitignore` and must never be committed. Keep example files free of private keys and real credentials.

## Current Data Model, Ownership, and Access Control

- `users/{uid}` stores private profile fields and is readable/writable only by its owner.
- `groups/{groupId}` stores organizer-only group metadata. Only the owner may manage it.
- `groups/{groupId}/products/{productId}` and nested variants are public after publication, but draft-only writes are owner-only.
- Uploaded product photos are checked (JPEG, PNG or WebP, 1 byte to 5 MB), shrunk in the browser to a JPEG of at most 800 px and 300,000 encoded characters, and stored in the product's `imageUrl` as a data URL. Ownership, the draft lock, publication and deletion therefore follow the product, and a failed save leaves no separate file. Existing HTTPS image URLs stay valid. The app does not use Cloud Storage: its Rules can only look up the default Firestore database, and this project has a named one. `storage.rules` remains deployed and tested but has no caller. See the [image decision](docs/manual-acceptance.md).
- `groups/{groupId}/orders/{orderToken}` stores private order data. A random 128-bit token is the bearer credential; the human-readable order number is not an access credential.
- An organizer can delete a draft (products first, then the group) but never a published group. A published group can be hidden with `groups/{groupId}.hidden`, which only affects the organizer's own list; the public page, orders and registration are unchanged.
- `publicGroups/{groupId}` exposes only approved public fields and excludes owner UID and order data.
- Publishing copies product names, variant names and prices into `publicGroups/{groupId}.priceList`. No update rule accepts the field, so it never changes afterwards, and members see the same list that Rules check their order items against. Rules may read 20 documents per write. One price list replaces two lookups per product, so an order can hold any number of products. Groups published before 2026-12-27 have no price list and keep the lookups, which limits their orders to seven products; `readPriceList` in `orders.ts` explains this to the member. Do not backfill the list, because a rule that accepts it after publishing would also accept new prices.
- A price is 0 to 9,999,999 and an order holds 1 to 9,999 of each variant. `maxPrice` and `maxOrderQuantity` in `lib/group-buy-domain.ts` and `firestore.rules` must stay equal. With both limits, totals stay within JavaScript's exact integers.
- Guest submit/edit/cancel transactions read the public mirror for visible status and deadline; Rules independently enforce both private and public group states and trusted request time. A valid-shaped token may return a missing document for idempotent creation; list operations remain restricted. Order item updates require the parent order version to advance in the same write, and trusted product prices and totals are checked.
- `orderNumberReservations/{orderNumber}` atomically reserves a separate, random display number; clients cannot read reservation documents.
- Deadline checks use `request.time` in Security Rules. Order writes and updates are transactionally constrained to an open group.
- Order updates use a version check to prevent stale clients from overwriting newer state.
- The organizer cancels a member's order with the same `cancelMemberOrder` transaction as the member. The organizer's order list already holds the tokens, so this needs no extra rule. Rules refuse any cancellation once registration ends (US-10 AC03), so the final totals and the vendor order stay stable.
- CSV import revalidates draft status, ownership, data shape, and name conflicts inside a transaction. Deterministic product IDs make concurrent same-name imports conflict atomically. A renamed product keeps its ID, so `createFreeProductId` hashes again when the ID of a new name is taken.

- Exported CSV cells that start with a half-width or full-width formula sign get a leading apostrophe. Text that Excel would turn into a number or date, such as `0912345678` or `7-11`, gets a leading tab.
- `next.config.ts` stops other sites from framing any page and asks search engines not to index group, management and order pages.

## Testing Strategy

Vitest is configured for unit testing:

| Test file | Coverage |
|---|---|
| `lib/profile-values.test.ts` | Email and display-name normalization |
| `lib/group-buy-domain.test.ts` | Deadline boundary, totals, price and quantity limits, price list size, cancellation summaries, and CSV protection |
| `lib/csv-import.test.ts` | UTF-8 CSV parsing, grouping, malformed input, row-specific validation, and price boundaries |
| `lib/product-image.test.ts` | Accepted image types and the size limit |
| `lib/user-message.test.ts` | Error messages that hide service details |
| `lib/ai/ai-features.test.ts` | AI request guards, limits, retries and response checks |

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
4. The `checks` job must pass before a merge. Branch protection on `main` enforces this, also for administrators.
5. Store required CI credentials in GitHub Actions Secrets. Never expose secrets to untrusted fork pull requests; fork PR jobs must run without privileged credentials.

The PR template asks reviewers to map changes and tests to User Story acceptance criteria, check negative and boundary cases, and list only checks that actually ran.

## Environment Variables and Test Data Safety

- For local development, supply the Firebase Web App configuration for `ai-deta-464d4` with the variable names in `lib/firebase.ts`. Do not commit `.env.local`. Use the Demo guide's synthetic values for emulator verification.
- Never put service-account private keys in source files, `.env` files committed to Git, or any `NEXT_PUBLIC_` variable. Store privileged CI credentials only in GitHub Actions Secrets and make them available only to trusted jobs.
- Use dedicated test accounts, a unique test-run identifier on created test data, and isolated test data. Never use personal/production data for routine tests.
- Cleanup code must confirm that each target record is owned by the test account and carries the current test-run identifier before deleting it. Never perform broad or unverified cleanup.
- Do not use the Firebase project `try-1-94e52` or create a new Firebase project.

## Remaining Setup Tasks and Known Limitations

1. `main` has been protected since 2026-12-27. A merge needs a pull request and a passing `checks` job, administrators cannot bypass this, and force pushes and deletion are blocked. The rule asks for no approvals yet; the group decides whether to require them. The [review record](docs/review-evidence.md#組員審查意見2026-12-27) lists the settings.
2. Image upload, publishing and guest ordering were completed on the live site on 2026-12-26. Publishing and ordering were checked again after the 2026-12-27 release; see the [live results](docs/review-evidence.md#更新後的正式網站實測). Live checks use one registered test account and groups whose names start with 「【示範】」. The automated suites run only on the emulators.
3. The exact-millisecond deadline comparison is tested only in the emulator, which evaluates the checked-in rule against a same-write server timestamp at a test-only document path. See [manual acceptance and test scope](docs/manual-acceptance.md).
4. The data-access module uses Firestore pipeline queries. The deployed `group-buy` database is Enterprise edition in `asia-east1` (confirmed on 2026-12-27), and the live site runs these queries. Check pipeline support before moving to another edition or project.
5. See [current verification](docs/current-acceptance.md) for local runs and revision-specific remote runs.
6. See the [dependency audit](docs/dependency-audit.md) for current findings, patched dependency paths, and the `firebase-tools` upgrade decision.
7. The [Demo guide](docs/demo-guide.md#現場-agentskill-驗收) lists the reviewer agents, skills, and prompts for VS Code runtime verification.

### Review of the “MANDATORY PIPELINE ARCHITECTURE” Instruction

A workspace-level Firebase Firestore skill file contains a “MANDATORY PIPELINE ARCHITECTURE” instruction that describes pipelines as mandatory for Enterprise instances. Repository files alone do not establish the deployed edition, so it was checked on the project itself: the `group-buy` database is Enterprise edition, and pipeline queries work on the live site. This app may keep using them. The instruction is still too broad for other projects, because it assumes the edition instead of checking it.

Proposed revision to that instruction: “Use the server-side pipeline API only when the target project's Firestore edition and deployed SDK/API are verified to support it and the requested operation benefits from it. Otherwise use supported data-access patterns. Do not infer the database edition from the Firebase project ID or require an Enterprise-only API without evidence.”

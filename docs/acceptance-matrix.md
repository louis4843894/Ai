# User Story v1.1 Acceptance Matrix

Source: [User Story v1.1 original document text](user-story-v1.1.md), extracted from `團購系統_User_Story_v1.1 - 複本.docx` without Word metadata. This matrix contains all 84 ACs from US-01 through US-13 and one Given-When-Then scenario for each AC (84 scenarios, exceeding the requested 39).

**Evidence status:** The original Given-When-Then scenarios and historical evidence remain below. The 2026-12-25 original-worktree run resolved the OneDrive dependency failure and passed Rules, integration and the browser lifecycle. See the updated status table and per-AC evidence at the end for current results, [current-acceptance.md](./current-acceptance.md) for run evidence, and [acceptance-report.md](./acceptance-report.md) for earlier records.

## US-01 — Organizer sign-in and sign-out (6 ACs)

Implementation: `app/page.tsx`, `components/auth-provider.tsx`, `firestore.rules`, `lib/firebase.ts`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | A signed-out organizer has an eligible Google account. | They complete Google sign-in. | The app authenticates them and shows My Groups. | Google popup exists; no successful Google E2E. |
| AC02 | An organizer is signed in. | They choose Sign out. | Protected organizer actions are no longer available. | Sign-out handler exists; no sign-out E2E. |
| AC03 | A visitor is signed out. | They open an organizer route or request group creation. | The app requires sign-in before the protected action. | Auth state gates organizer UI; Rules are the trusted boundary. |
| AC04 | Google sign-in is cancelled or fails. | The provider returns an error. | A useful failure message appears and retry remains possible. | Error message path exists; cancellation/error not browser-tested. |
| AC05 | A caller is unauthenticated or has another UID. | They call a private group operation directly. | Firestore Rules reject the operation regardless of hidden UI. | Rules owner-read and cross-owner update cases passed in the temporary Emulator copy; not a full route test. |
| AC06 | Two organizers each own separate groups. | Each signs in and lists groups. | Each list contains only groups owned by that UID. | `listOwnedGroups` filters owner UID; owner Rules cases passed, but two-account listing E2E is still absent. |

## US-02 — Create and edit group drafts (6 ACs)

Implementation: `app/groups/[groupId]/page.tsx`, `lib/group-buy-data.ts`, `lib/group-buy-domain.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | An authenticated organizer opens a draft form. | They enter name, description, deadline, pickup, and contact details. | All fields are available and saved to the owned draft. | Form and data helper exist; no browser flow test. |
| AC02 | A draft is being created or its deadline is edited. | The submitted deadline is invalid, equal to, or earlier than trusted server time. | The write is rejected with a clear validation message. | Client/data checks added; expired-deadline Rules case passed in the temporary Emulator copy. Exact UI error presentation remains untested. |
| AC03 | An organizer creates a group. | The create write is accepted. | Status is draft and owner/creation/update timestamps are set. | `createDraftGroup` and create Rules exist; no emulator result. |
| AC04 | The organizer has saved a draft. | They leave and reopen their own group. | Previously saved values are restored. | Firestore read/write code exists; persistence E2E absent. |
| AC05 | A group remains a draft. | A guest opens its public URL or submits an order. | Draft data is not publicly readable and no order is accepted. | Public mirror is only created on publish; no focused test executed. |
| AC06 | A field is invalid or a save fails. | The organizer submits the form. | An error is shown and entered values remain available to correct/retry. | `runAction` surfaces errors; no UI failure test. |

## US-03 — Manage products and variants (7 ACs)

Implementation: `app/groups/[groupId]/page.tsx`, `lib/group-buy-data.ts`, `lib/product-image.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | The owner has a draft. | They add, edit, or delete a product with optional image. | Only that draft's product data changes. | Product CRUD helpers/UI exist; no integration run. |
| AC02 | A product is saved without a variant. | The save is attempted. | It is rejected; the UI starts with a single-variant option. | `saveProduct` rejects zero variants; not independently tested. |
| AC03 | A product contains repeated variant names. | The owner saves it. | The duplicate is rejected case-insensitively. | Validation exists in product save; no focused test. |
| AC04 | A product name or price is blank, negative, fractional, or unsafe. | The owner saves it. | Invalid name/price is rejected; integer prices at least zero are accepted. | R3 前測新增 `isValidPrice` 與 CSV 售價邊界 unit；手動 `saveProduct` 寫入路徑未測，因此只有部分覆蓋。 |
| AC05 | An owner selects an unsupported type or image over 5 MB. | Upload starts. | The upload is rejected with an actionable message. | Client MIME/size checks and Storage Rules exist; not E2E-tested. |
| AC06 | An image upload fails while product fields are filled. | The save attempt fails. | The rest of the form remains intact and no success is reported. | UI keeps form state on failure; no upload-failure test. |
| AC07 | A group has been published. | Any client attempts to change/delete a product or variant. | Firestore Rules reject it. | Rules require draft state and same-write group timestamp; draft-owner Rules case passed, but published-product mutation is not separately covered. |

## US-04 — Publish a group and share its link (6 ACs)

Implementation: `app/groups/[groupId]/page.tsx`, `lib/group-buy-data.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | A draft is missing a required field or its deadline has passed. | The owner selects Publish. | Publish is rejected and the draft remains editable. | Client checks exist; expired deadline Rules case passed, but missing-field publish UI and publish transaction are not covered by Emulator tests. |
| AC02 | A draft has no product or a product has no valid variant. | The owner selects Publish. | Publish is rejected without creating a public mirror. | `publishGroup` validates the list; no transactional integration test. |
| AC03 | A valid draft has products and future deadline. | The owner publishes it. | Private/public statuses become open atomically and one stable group URL is available. | Transaction writes both mirrors; no end-to-end test. |
| AC04 | Clipboard access is unavailable. | The owner chooses Copy link. | A selectable link remains available and failure is not reported as success. | Share UI exists; clipboard failure not tested. |
| AC05 | A guest opens a published link or the owner repeats publish. | The page loads or publish is retried. | Public content is readable and no second group is created. | Public route and idempotent open-state handling exist; no publish/retry E2E test yet. |
| AC06 | A group is published. | The owner edits details or attempts to change products/deadline. | Only description/contact/pickup fields can change; product, price, and deadline stay fixed. | UI/data/Rules restrict fields; a dedicated published-group mutation test is still needed. |

## US-05 — View group details (6 ACs)

Implementation: `app/g/[groupId]/page.tsx`, `lib/group-buy-data.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | A guest opens a published group link. | The page finishes loading. | Name, description, deadline, pickup, and organizer contact are shown. | Public page reads mirror; no browser assertion. |
| AC02 | A product has an image or no image. | The guest views products. | Image or default artwork, product/variant names, and prices are visible. | UI implements both branches; no browser assertion. |
| AC03 | A group is open, deadline-expired, closed, or ordered. | The guest views it. | The effective state is clearly displayed. | Domain helper/unit deadline boundary test passed; status UI not E2E-tested. |
| AC04 | A group ID is missing or still a draft. | A guest opens its URL. | Private content is not returned and a clear not-found message appears. | Public read Rules and error UI exist; a focused draft/missing route assertion is still needed. |
| AC05 | A guest uses a narrow mobile viewport. | They browse and select products. | Content remains readable without horizontal overflow. | Responsive classes exist; mobile Playwright coverage absent. |
| AC06 | A guest reads public data. | The public document/page is returned. | It contains no member names, contacts, orders, or management tokens. | General public-group access does not expose private order data: Rules case passed; no full response schema assertion yet. |

## US-06 — Select products and calculate totals (6 ACs)

Implementation: `app/g/[groupId]/page.tsx`, `lib/group-buy-domain.ts`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | A group has multiple products and variants. | A member adds the same variant more than once. | Quantities merge while different variants remain separate. | Unit case for repeated variant merge passed. |
| AC02 | A member changes quantity to zero, negative, fractional, or valid positive integer. | The cart is updated. | Invalid values are rejected or removable; only positive integers are submitted. | Unit invalid-quantity test passed; browser editing not tested. |
| AC03 | The member adds or changes an item. | Cart state updates. | Each subtotal and the New Taiwan dollar total match integer arithmetic. | Subtotal/total unit coverage is partial; 14 unit tests passed. |
| AC04 | The cart is empty. | The member tries to submit. | The submit control is unavailable and no order write occurs. | Button disabled when cart empty; no E2E test. |
| AC05 | The member reviews the cart. | They inspect each row and total. | Product, variant, unit price, quantity, subtotal, and total are visible. | Cart UI implements fields; no browser assertion. |
| AC06 | A member's page is open at deadline. | They submit after the deadline. | UI disables submission and server Rules reject stale-page writes. | Client and `request.time` checks exist; Rules before/at-or-after deadline cases passed; stale-page browser behavior is untested. |

## US-07 — Submit an order and get a management link (7 ACs)

Implementation: `app/g/[groupId]/page.tsx`, `lib/group-buy-data.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | A member has a cart and form. | They review and submit name plus email or phone; note is optional. | Required fields and order details are checked before writing. | Form/data validations exist; full UI case absent. |
| AC02 | Group status, deadline, product, or variant changed after page load. | Member submits an order. | Trusted data-access/Rules reject invalid state and price is re-read from Firestore. | Transaction and Rules implement checks; no integration run. |
| AC03 | A valid order is sent. | The write transaction commits. | One active order, independent random display number, and price/name snapshots are saved. | 128-bit random number and atomic reservation/order writes added; Rules passed 8/8 and integration passed 4/4 in temporary copy, including atomic creation and invalid-batch rollback. |
| AC04 | The order transaction succeeds. | The success page is shown. | It displays the order number and private bearer management URL with a warning to preserve it. | Success page exists; no browser test. |
| AC05 | A submit times out or is retried with the same token, including after reload. | The same request is sent again. | Existing order is returned; a second order is not created. | Firestore transaction is idempotent by token; `sessionStorage` retains token; integration tests cover atomic creation/collision, not same-token retry or reload. |
| AC06 | A write fails or the deadline passes. | The member submits. | The form remains available and failure is explicit; deadline failure is distinguishable. | Error path exists; no failure-injection test. |
| AC07 | A public guest knows only the group URL or order number. | They attempt to read/manage a private order. | Access is denied unless they have the random bearer token. | Rules cases denying general private-order/reservation access passed; bearer-token lifecycle E2E remains absent. |

## US-08 — Modify or cancel an order (7 ACs)

Implementation: `app/orders/[groupId]/[token]/page.tsx`, `lib/group-buy-data.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | A valid or invalid management token is provided. | The member opens the route. | Only the matching order can be read; invalid token is rejected. | Route/data checks and bearer Rules exist; no dedicated invalid-token route test yet. |
| AC02 | An active order and open group exist. | The member edits contact fields or cart. | The new data is submitted atomically. | Update helper exists; no integration/browser test. |
| AC03 | The member changes ordered quantities. | The update is committed. | Current product prices recalculate totals and version/update time advance. | Transaction re-reads products and increments version; not tested on emulator. |
| AC04 | The member chooses Cancel. | They confirm the cancellation. | Status becomes cancelled, record remains, and totals exclude it. | Cancel helper and summary logic exist; summary unit case passed, confirmation flow not tested. |
| AC05 | An order is cancelled. | The member attempts another edit or cancel. | It cannot be restored/edited; a new order may be created while group is open. | Data layer rejects cancelled updates; no integration test. |
| AC06 | Group deadline passed or group closed. | The member opens the link or submits an edit/cancel. | Existing order remains viewable but mutation is denied. | Rule/data deadline checks exist; no emulator run. |
| AC07 | Two pages hold the same old order version. | Both submit updates in sequence. | The stale write is rejected with a reload message. | Expected-version transaction logic exists; concurrency test absent. |

## US-09 — Organizer views groups and orders (7 ACs)

Implementation: `app/page.tsx`, `app/groups/[groupId]/page.tsx`, `lib/group-buy-data.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | An organizer signs in with owned groups. | My Groups loads. | Only their group names, states, and deadlines appear. | Owner query exists; owner-read Rules cases passed, but two-account listing E2E is still absent. |
| AC02 | A group contains orders. | The owner opens management. | Order number, member name, amount, status, and update time are shown. | Management UI maps these fields; browser test absent. |
| AC03 | The owner expands an order. | They inspect detail. | Contact data, note, and item details are available to that owner. | UI detail panel exists; not E2E-tested. |
| AC04 | An owner enters search text or status filter. | The order list updates. | Search uses name/number and status filter returns matching orders. | UI filters in memory; no browser test. |
| AC05 | Active and cancelled orders exist. | The summary loads. | Count/total include active orders only. | Summary unit test confirms cancelled exclusion; totals display not E2E-tested. |
| AC06 | A group has no orders or is published. | The owner opens it. | Empty state is shown and share link is available for published groups. | UI branches exist; no browser test. |
| AC07 | Organizer B knows organizer A's group ID. | B requests the private group or orders directly. | Firestore Rules deny access. | Cross-owner update and owner-read Rules cases passed; cross-owner order-list isolation still needs a dedicated assertion. |

## US-10 — Deadline closure and early close (6 ACs)

Implementation: `app/groups/[groupId]/page.tsx`, `lib/group-buy-domain.ts`, `lib/group-buy-data.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | Current server time is before, equal to, or after the group deadline. | An order write is evaluated. | Only strictly-before writes are accepted. | Domain equality and Rules before/at-or-after deadline cases passed in local temporary copy; a true concurrent close/order race is still untested. |
| AC02 | An open group is managed by its owner. | They choose early close and confirm. | Both private/public statuses close immediately; cancelling the dialog changes nothing. | Close transaction exists; confirmation UI exists; E2E/Rules coverage absent. |
| AC03 | A stale page remains open after closure/deadline. | It creates, updates, or cancels an order. | Server Rules reject all such writes. | Order-create deadline Rules cases passed; post-close update/cancel stale-page cases remain untested. |
| AC04 | Group is closed by time or owner. | Guest and organizer pages refresh/act. | Both show closed state and failed submissions explain why. | Effective status and error handling exist; no browser test. |
| AC05 | Close and order submission race. | Both transactions are attempted concurrently. | Their Firestore conflict/order produces no post-close accepted order. | Group/order transactions and Rules gate exist; race test absent. |
| AC06 | An already-closed group receives another close or reopen request. | The owner retries or requests reopen. | Close is idempotent; reopening/extension is rejected. | Close helper returns for closed state; no emulator case. |

## US-11 — Purchase summary and CSV export (7 ACs)

Implementation: `app/groups/[groupId]/page.tsx`, `lib/group-buy-domain.ts`, `lib/group-buy-data.ts`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | Active orders contain product snapshots. | The owner views summary. | Rows group by product/variant and show quantity, unit price, subtotal, and total. | `summarizePurchases` and total functions exist; only sample summary unit case passed. |
| AC02 | An order was cancelled or source product price later changed. | Summary is generated. | Cancelled rows are excluded and saved order snapshots remain authoritative. | Cancelled exclusion unit test passed; post-price-change integration test absent. |
| AC03 | Group is open, closed, or has no orders. | Summary is shown. | Open state is labelled tentative, closed is final, and empty totals are zero. | UI has tentative/final label and empty state; no browser test. |
| AC04 | Owner exports purchase CSV. | Export is generated. | Product/variant/count/unit price/subtotal columns are present and correct. | Export code exists; not tested in browser. |
| AC05 | Owner exports order-detail CSV. | Export is generated. | Rows include order/contact/items/amount/status/note fields. | Export code exists; not tested in browser. |
| AC06 | CSV values include Chinese, newline, comma, and quotes. | Export is parsed by a CSV reader. | Data is quoted/escaped and matches on-screen totals. | CSV quoting unit case passed; full exported rows not tested. |
| AC07 | User input starts with a spreadsheet formula, or another organizer requests export. | CSV is generated or protected data is requested. | Formula is neutralized and only the owner can read/export private rows. | Formula safety unit case and owner-read Rules case passed; export authorization E2E remains absent. |

## US-12 — Mark vendor order and update progress (6 ACs)

Implementation: `app/groups/[groupId]/page.tsx`, `app/g/[groupId]/page.tsx`, `app/orders/[groupId]/[token]/page.tsx`, `lib/group-buy-data.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | A group is closed and its owner is on the management page. | They choose Mark ordered and confirm. | Status moves to ordered; open/draft groups cannot make this transition. | Confirmation added; Rules/state checks exist; test not run. |
| AC02 | A closed group transitions to ordered. | The owner enters ETA and pickup notes. | `orderedAt` is server time and progress fields are saved. | Transaction stores server timestamp; emulator test absent. |
| AC03 | A group is ordered with progress text. | Guest and member order pages load. | Both show the current ETA/progress. | Public and order page fields exist; no E2E test. |
| AC04 | Orders and items exist. | Group status/progress changes. | No order item/quantity/price/cancellation data changes. | Group-only transaction; no regression assertion. |
| AC05 | Group is already ordered. | Owner updates ETA/progress again. | Text changes while status stays ordered. | `markGroupOrdered` has ordered-state update path; not tested. |
| AC06 | Same update is retried or a write fails. | Owner submits again. | Status remains ordered without duplicate event; a failed write can be retried. | No separate event collection exists; retry/error path not tested. |

## US-13 — Batch import products by CSV (7 ACs)

Implementation: `app/groups/[groupId]/page.tsx`, `lib/csv-import.ts`, `lib/group-buy-data.ts`, `firestore.rules`.

| AC | Given | When | Then | Existing evidence / result |
|---|---|---|---|---|
| AC01 | Organizer edits a draft. | They download the template. | UTF-8 CSV includes the three required headers and sample rows, one row per variant. | Template unit case passed. |
| AC02 | User selects malformed, missing-header, or empty CSV. | Preview parsing runs. | A specific error is shown and another file can be selected. | Parser tests cover malformed/missing/empty; upload UI not E2E-tested. |
| AC03 | CSV has valid rows, including repeated product names. | Preview is shown before confirmation. | Same-name rows combine and no database write happens before confirm. | Parser groups repeated product names; preview UI exists; no persistence assertion. |
| AC04 | CSV has blank names, invalid prices, or duplicate variants. | Parsing/validation runs. | Each error identifies row, field, reason; confirmation is unavailable. | Parser unit cases cover row/field/reason; no UI assertion. |
| AC05 | Owner confirms valid draft import. | Firestore writes run. | Ownership/status are rechecked and all products/variants commit atomically. | Data layer validates owner/status; an invalid product/variant batch Rules integration case passed with no partial writes, but the CSV import service itself is not directly exercised. |
| AC06 | A product name conflicts or any write fails. | Import runs. | Whole import is rejected/rolled back; existing products remain unchanged. | Deterministic IDs and transaction conflicts exist; atomicity test absent. |
| AC07 | Draft is published after preview, or another organizer submits import. | Stale import request is sent. | Rules/transaction reject it and write nothing. | Transaction/Rules check draft and owner; dedicated import/publish race test remains absent. |

## Cross-story acceptance scenarios

These are additional end-to-end scenarios from the source User Story document. The last column was updated on 2026-12-27 from the automated suites. See [current-acceptance.md](./current-acceptance.md) for the runs.

| Scenario | Given | When | Then | Current test status |
|---|---|---|---|---|
| Normal flow | One organizer, two products, two members, open group. | Publish, submit orders, close, summarize, export, mark ordered. | Full data flow remains consistent through all states. | Passed. `group-buy-lifecycle.spec.ts` runs draft, CSV import, publishing, orders from two guest pages, edit, cancellation, close, both exports and vendor progress in one browser test. |
| Amount example | A costs $80; B costs $120; member A orders A×2 and B×1; member B orders A×1. | The organizer views totals, then member B cancels. | Initial total is $360; after cancellation total is $280 and A quantity is 2. | Passed. `group-buy-domain.test.ts` uses these exact amounts: $360, then $280 with an A quantity of 2. The browser lifecycle checks the totals after an edit and a cancellation. |
| Deadline boundary | Member opened the form before cutoff. | They submit at or after deadline. | No write is accepted; UI explains closure. | Passed. A page opened before the deadline stops ordering without a reload. A page left open while the organizer closes the group is refused and keeps its fields. Rules and integration tests reject writes at and after the deadline. |
| Access isolation | Two organizers, public guest, and invalid order token. | Each requests private/public routes. | Only owner/bearer gets the intended private data; public response contains no order data. | Owner/member group-write denial, public/private data separation, private order listing denial, and unknown-token Rules assertions passed. Orders use bearer credentials rather than member login UIDs; a leaked/shared bearer token remains an access risk. `organizer-isolation.spec.ts` confirms that two organizers cannot open each other's pages, and the lifecycle test covers an invalid management link. |
| Retry and stale writes | Same request is retried; two pages hold different versions. | They submit in sequence. | One order exists and old version is rejected. | Passed. Submitting again with the same token keeps one order, and an edit from an outdated page is refused with a request to reload. Covered by the lifecycle and integration tests. |
| Recovery paths | Sign-in cancel, image upload failure, write failure, and export failure. | Each operation errors. | User receives a clear error; no false success is shown. | Passed for sign-in cancellation and disconnection (`auth.spec.ts`), and for rejected images, damaged images and denied writes, which keep the form (`group-buy-lifecycle.spec.ts`). Exports are built in the browser from loaded data and have no separate failure test. |

## 本輪 AC 狀態回算（原 OneDrive 工作目錄）

狀態依 2026-12-26 原工作區的實際證據判定。PASS 需有執行結果與足夠斷言。NOT RUN 表示尚未執行。

| US | PASS | FAIL | BLOCKED | PENDING REVIEW | NOT RUN | N/A | 自動化覆蓋（完整／部分／無） |
|---|---|---|---|---|---|---|---|
| US-01 | AC01、AC02、AC03、AC04、AC05、AC06 | — | — | — | — | — | 完整：AC02、AC03、AC04、AC05、AC06；部分：AC01 |
| US-02 | AC01、AC02、AC03、AC04、AC05、AC06 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06 |
| US-03 | AC01、AC02、AC03、AC04、AC05、AC06、AC07 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06、AC07 |
| US-04 | AC01、AC02、AC03、AC04、AC05、AC06 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06 |
| US-05 | AC01、AC02、AC03、AC04、AC05、AC06 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06 |
| US-06 | AC01、AC02、AC03、AC04、AC05、AC06 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06 |
| US-07 | AC01、AC02、AC03、AC04、AC05、AC06、AC07 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06、AC07 |
| US-08 | AC01、AC02、AC03、AC04、AC05、AC06、AC07 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06、AC07 |
| US-09 | AC01、AC02、AC03、AC04、AC05、AC06、AC07 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06、AC07 |
| US-10 | AC01、AC02、AC03、AC04、AC05、AC06 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06 |
| US-11 | AC01、AC02、AC03、AC04、AC05、AC06、AC07 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06、AC07 |
| US-12 | AC01、AC02、AC03、AC04、AC05、AC06 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06 |
| US-13 | AC01、AC02、AC03、AC04、AC05、AC06、AC07 | — | — | — | — | — | 完整：AC01、AC02、AC03、AC04、AC05、AC06、AC07 |
| **合計** | **84** | **0** | **0** | **0** | **0** | **0** | **完整 83、部分 1、無 0** |

2026-12-25 基準為 PASS 81、NOT RUN 3。2026-12-26 為 PASS 84，完整覆蓋 83、部分 1、無覆蓋 0。組員已在 PR 提出審查意見，最後裁決待確認。


## 本輪逐條證據更新

GitHub Issue 已實際建立與更新，各 US 使用對應連結： [US-01 #1](https://github.com/louis4843894/Ai/issues/1)、[US-02 #2](https://github.com/louis4843894/Ai/issues/2)、[US-03 #3](https://github.com/louis4843894/Ai/issues/3)、[US-04 #4](https://github.com/louis4843894/Ai/issues/4)、[US-05 #5](https://github.com/louis4843894/Ai/issues/5)、[US-06 #6](https://github.com/louis4843894/Ai/issues/6)、[US-07 #7](https://github.com/louis4843894/Ai/issues/7)、[US-08 #8](https://github.com/louis4843894/Ai/issues/8)、[US-09 #9](https://github.com/louis4843894/Ai/issues/9)、[US-10 #10](https://github.com/louis4843894/Ai/issues/10)、[US-11 #11](https://github.com/louis4843894/Ai/issues/11)、[US-12 #12](https://github.com/louis4843894/Ai/issues/12)、[US-13 #13](https://github.com/louis4843894/Ai/issues/13)。對應 [Draft PR #14](https://github.com/louis4843894/Ai/pull/14)。

原有 GWT 與歷史證據保留在上方。以下依已執行的單元、Rules、Integration 及 Playwright 斷言保守判定，NOT RUN 包含已有部分證據但尚缺完整 Then 的項目。實際測試報告見 [本輪驗收](current-acceptance.md)。

| AC | 本輪結果 | 自動覆蓋 | 證據與未完成條件 |
|---|---|---|---|
| US-01 AC01 | PASS | 部分 | Auth Emulator 的 Google popup 驗證取消、斷線仍為登出、成功導向我的團購、重整持久性、登出後拒絕及同帳號重新登入。2026-12-26 本人以 Google 登入成功，截圖顯示「我的團購」與本人的草稿。 |
| US-01 AC02 | PASS | 完整 | auth.spec 實際登出後顯示登入表單。 |
| US-01 AC03 | PASS | 完整 | auth.spec 未登入管理頁提供登入按鈕，Rules 拒絕訪客操作。 |
| US-01 AC04 | PASS | 完整 | auth.spec 實際關閉 Auth Emulator Google popup，檢查錯誤提示與重試可用，再透過合成 Google 身分成功登入；另驗錯誤 Email 密碼登入，以及按 Enter 是登入而不是註冊。 |
| US-01 AC05 | PASS | 完整 | Rules 拒絕私人團購讀取以及跨團長／團員修改。 |
| US-01 AC06 | PASS | 完整 | organizer-isolation 實際使用兩個不同 Auth Context；各自首頁僅顯示自己的團購，直開對方團購管理頁遭拒。 |
| US-02 AC01 | PASS | 完整 | lifecycle 實際保存五項資料，重整後逐一比對。 |
| US-02 AC02 | PASS | 完整 | lifecycle 驗證必填欄位、過期截止輸入後錯誤提示、修正為未來時間並保存；Rules 拒絕過期截止。 |
| US-02 AC03 | PASS | 完整 | Rules 建立草稿並比對 owner、狀態、伺服器時間。 |
| US-02 AC04 | PASS | 完整 | lifecycle 重整後比對團購資料。 |
| US-02 AC05 | PASS | 完整 | lifecycle 拒絕公開草稿；Integration 模擬草稿與過時公開鏡像，拒絕訂單和 Reservation 寫入。2026-12-26 複查發現草稿沒有預覽，已補「預覽團購頁」，lifecycle 核對預覽的名稱、取貨、截止、商品與價格，訪客此時仍看不到。 |
| US-02 AC06 | PASS | 完整 | lifecycle 過期截止儲存失敗，逐一比對五項已填值並修正後成功保存。2026-12-26 組員回報：儲存商品會清掉還沒儲存的團購資訊。已修正，management-page.spec 驗證儲存、匯入、刪除商品與結單後，未儲存的內容都還在。 |
| US-03 AC01 | PASS | 完整 | product-image.spec 在瀏覽器新增、重整、換圖、移除及編輯商品，核對圖片尺寸與顏色，發布後訪客看到同一張圖。Integration 驗證儲存、替換、移除、刪除與非擁有者被拒。圖片壓縮後與商品存在同一筆 Firestore 資料，正式規則已部署，正式網站也已用測試帳號實際上傳。 |
| US-03 AC02 | PASS | 完整 | lifecycle 驗證初始單一規格名稱與最後一個規格不可移除，再成功儲存。 |
| US-03 AC03 | PASS | 完整 | lifecycle 手動 Large／large 重複規格遭拒且未新增商品，domain 及 CSV 驗證相同規則。 |
| US-03 AC04 | PASS | 完整 | lifecycle 實際拒絕空白名稱、負數、小數與超過 9,999,999 元的價格，且未新增商品；零元與正整數儲存成功。Domain、CSV 與 Rules 另驗上限。 |
| US-03 AC05 | PASS | 完整 | unit 驗證三種格式、剛好 5 MB 可用、多 1 byte 與空白檔被拒。lifecycle 顯示對應錯誤且商品未新增。Rules 拒絕其他格式、過長內容與非 HTTPS 網址。 |
| US-03 AC06 | PASS | 完整 | lifecycle 以損壞圖片與被拒絕的寫入重試，兩次都保留所有已填欄位且商品未新增。Integration 與 Rules 拒絕其他團長修改商品圖片。圖片與商品同一次寫入，失敗時不會留下檔案。 |
| US-03 AC07 | PASS | 完整 | Rules 拒絕發布後修改商品、規格及刪除，確認原資料不變。 |
| US-04 AC01 | PASS | 完整 | lifecycle 實際嘗試缺說明、已過截止，均提示錯誤且草稿可編輯，修正才成功發布。management-page.spec 驗證有未儲存的商品時，發布前會先提醒。 |
| US-04 AC02 | PASS | 完整 | 資料層實際以無商品、商品缺規格兩次呼叫 publishGroup 均被拒；查驗公開鏡像未建立，補有效規格後成功。 |
| US-04 AC03 | PASS | 完整 | lifecycle 發布、取得分享連結並公開開啟；Rules 強制原子鏡像一致。 |
| US-04 AC04 | PASS | 完整 | lifecycle 強制剪貼簿拒絕，顯示手動選取提示及正確分享連結，沒有成功訊息。 |
| US-04 AC05 | PASS | 完整 | lifecycle 無登入開啟公開連結；整合測試實際重複呼叫 publishGroup 並確認鏡像及寫入時間相同。 |
| US-04 AC06 | PASS | 完整 | Rules 拒絕發布後價格、商品及截止變更；lifecycle 發布後更新允許的說明、取貨和聯絡，公開頁重整後讀到新值與原截止。 |
| US-05 AC01 | PASS | 完整 | lifecycle 公開頁逐一核對名稱、說明、取貨、聯絡及臺灣時區截止時間。 |
| US-05 AC02 | PASS | 完整 | lifecycle 以真實 Firestore 資料驗證商品圖載入及無圖預設畫面，並核對名稱、說明、規格與價格。圖片位元由測試提供，Firestore 讀寫與瀏覽器渲染皆為實際執行。 |
| US-05 AC03 | PASS | 完整 | lifecycle 驗公開頁開放、逾時／提前結單、已向店家下單，並驗證開頁跨截止後立即顯示已截止。 |
| US-05 AC04 | PASS | 完整 | lifecycle 以不存在的 ID 及未發布草稿開啟公開頁，均確認無法查看；Rules 拒絕私人讀取。 |
| US-05 AC05 | PASS | 完整 | lifecycle 390px 行動版，無水平溢出，實際可選購。phone-order.spec 在 360 px 以很長的名稱與網址走過各頁，沒有左右捲動，加入商品後卡片會顯示已選數量。 |
| US-05 AC06 | PASS | 完整 | Rules 驗證公開鏡像確切欄位，lifecycle 驗證送單後公開頁沒有團員姓名／Email。 |
| US-06 AC01 | PASS | 完整 | unit 驗證同規格合併及不同規格分列；lifecycle 連續加入兩次數量為 2。Integration 送出並修改 60 種商品的訂單，phone-order.spec 在手機尺寸送出 10 種。較早發布的團購仍是最多 7 種，見 [邊界測試](review-evidence.md#組員回報與邊界測試2026-12-26)。 |
| US-06 AC02 | PASS | 完整 | lifecycle 輸入零與小數時保留原數量，實際移除、再加入並可輸入合法正整數；unit 驗證無效數量與溢位。手機的數字欄位沒有增減箭頭，2026-12-26 補上「−／＋」按鈕並由 lifecycle 操作。每張訂單的同一項商品最多 9,999 份：unit 驗證邊界，management-page.spec 輸入超大數字時停在上限，Integration 驗證規則接受 9,999 份、拒絕 10,000 份。 |
| US-06 AC03 | PASS | 完整 | unit 整數運算、瀏覽器訂單修改前後小計及總金額相符。 |
| US-06 AC04 | PASS | 完整 | lifecycle 空清單時停用送單；嘗試送出驗證提示，團長重整後訂單仍為空，明細匯出維持停用。 |
| US-06 AC05 | PASS | 完整 | lifecycle 核對購物車商品、規格、單價、數量、小計與總金額。 |
| US-06 AC06 | PASS | 完整 | lifecycle 使用瀏覽器可控時鐘，已開頁在截止後自動停用送單且重整維持；Rules／Integration 確認伺服器逾期拒收。 |
| US-07 AC01 | PASS | 完整 | lifecycle 驗證缺聯絡方式時錯誤提示及保留姓名，補填後成功送出；透過實際表單核對姓名及數量。phone-order.spec 另驗電子郵件格式錯誤的提示。 |
| US-07 AC02 | PASS | 完整 | Integration 拒絕偽造單價、零數量，以及與發布時價目表不符的商品、名稱或價格；Rules 截止驗證、實際團員依儲存單價送單。 |
| US-07 AC03 | PASS | 完整 | Integration 驗原子訂單、Reservation、價格快照；lifecycle 送單後重新讀取。 |
| US-07 AC04 | PASS | 完整 | lifecycle 成功頁驗證 GB- 格式訂單號、專屬管理連結及妥善保存的提示。2026-12-26 複查發現成功頁缺少訂單內容，已補上並核對姓名、聯絡、備註、品項、單價、數量與總額，資料取自儲存後的訂單。 |
| US-07 AC05 | PASS | 完整 | lifecycle 以相同 submission token 重送，管理連結相同，團長重整只有一筆原訂單且原資料保存。 |
| US-07 AC06 | PASS | 完整 | lifecycle 在另一頁已結單時，原先開啟的表單實際送出遭拒，顯示已截止，保留姓名、Email 和備註；團長重整後沒有失敗訂單。缺欄位也可修正重送。 |
| US-07 AC07 | PASS | 完整 | Rules 拒絕 list 及無效格式、缺少文件不洩露資訊；lifecycle 實際合法／非法管理頁。 |
| US-08 AC01 | PASS | 完整 | lifecycle 驗合法及無效管理連結；Rules 無對應文件時不得取得訂單資料。 |
| US-08 AC02 | PASS | 完整 | Integration 同筆版本化寫入與 lifecycle 修改數量後重整。 |
| US-08 AC03 | PASS | 完整 | Integration 驗版本、單價、小計；lifecycle 驗修改與重整後總額。 |
| US-08 AC04 | PASS | 完整 | Integration 驗取消仍保留快照，lifecycle 驗取消後不列入匯出合計。團長取消團員的訂單時同樣先確認、保留紀錄並排除統計，由 Integration 與 management-page.spec 驗證。 |
| US-08 AC05 | PASS | 完整 | Integration 拒絕恢復已取消訂單；lifecycle 取消後原單不可修改，同聯絡方式可另建新訂單並確認新單有效。 |
| US-08 AC06 | PASS | 完整 | lifecycle 結單後仍可查看、不能修改；Integration 既存訂單在結單後修改與取消遭伺服器拒絕且原資料不變。 |
| US-08 AC07 | PASS | 完整 | lifecycle 兩頁同時編輯，後提交的舊版本顯示重新載入提示；Integration 確認原有效更新與金額不變。 |
| US-09 AC01 | PASS | 完整 | organizer-isolation 實際建立兩位團長各自的草稿，逐一核對首頁名稱、草稿狀態、截止時間與對方資料隔離。 |
| US-09 AC02 | PASS | 完整 | lifecycle 核對團長刷新後同一筆訂單編號、姓名、金額、有效狀態及更新日期。 |
| US-09 AC03 | PASS | 完整 | lifecycle 實際展開聯絡方式、備註、數量與品項明細；Rules 限私人讀取。 |
| US-09 AC04 | PASS | 完整 | lifecycle 搜尋團員並切換取消／全部篩選。 |
| US-09 AC05 | PASS | 完整 | lifecycle 取消另一筆後，團長仍看到 1 筆有效訂單及 270 元，取消紀錄存在且匯出合計不變。 |
| US-09 AC06 | PASS | 完整 | lifecycle 驗空有效訂單提示及公開分享連結。 |
| US-09 AC07 | PASS | 完整 | Rules 拒絕跨團長私人操作及訪客訂單清單。 |
| US-10 AC01 | PASS | 完整 | 原規則及交易驗證截止前可送單、逾期拒絕，測試探針以同次寫入的 serverTimestamp 等於可信 request.time，執行原比較式並斷言 ±1 秒、±1 毫秒與相等。Unit 另驗台灣跨日、跨月、跨年。確切相等以規則運算測試取得，完整下單交易則分開測試。 |
| US-10 AC02 | PASS | 完整 | lifecycle 取消確認維持開放，再確認結單；Rules 驗雙狀態原子關閉。 |
| US-10 AC03 | PASS | 完整 | Integration 驗證伺服器已逾期時，拒絕新增、修改及取消；逐一核對舊訂單和 Reservation 零變更，lifecycle 驗 stale page。結單後團長也不能取消團員的訂單，資料庫規則會拒絕。 |
| US-10 AC04 | PASS | 完整 | lifecycle 驗團長已截止、公開頁停用收單與隱含的過期錯誤；舊頁在真正結單後送出會顯示截止原因且未新增訂單。 |
| US-10 AC05 | PASS | 完整 | Integration 結單與送單並行，若訂單成立其伺服器建立時間不晚於結單；結單後另一筆訂單與 Reservation 不得寫入。 |
| US-10 AC06 | PASS | 完整 | 整合測試實際重複 closeGroup，確認公開鏡像及寫入時間相同；Rules 拒絕延長／重新開團，資料層拒絕再次發布。 |
| US-11 AC01 | PASS | 完整 | lifecycle 逐欄驗採購彙整商品、規格、數量、單價、小計與訂單概況總額；unit 驗分組統計。畫面另有合計列，核對總數量與總額。 |
| US-11 AC02 | PASS | 完整 | unit 取消排除、Integration 保留快照；lifecycle 取消後匯出合計 270。 |
| US-11 AC03 | PASS | 完整 | lifecycle 驗證開放顯示暫定統計、無資料有效總額為零，結單後顯示最終統計。 |
| US-11 AC04 | PASS | 完整 | lifecycle 實際下載採購 CSV，逐字比對欄位及合計。 |
| US-11 AC05 | PASS | 完整 | lifecycle 實際下載訂單明細，驗合成團員資料、品項、數量、金額、狀態與備註。unit 驗證電話與「7-11」這類文字在 Excel 會保持原樣。 |
| US-11 AC06 | PASS | 完整 | unit 引號、逗號、公式防護；瀏覽器實際下載與訂單金額一致。 |
| US-11 AC07 | PASS | 完整 | domain 防止公式注入，含全形符號；Rules 禁止訪客讀私人訂單，匯出固定欄位已驗。 |
| US-12 AC01 | PASS | 完整 | 資料層測試直接在草稿及開放狀態嘗試標記已下單均遭拒，結單後才成功；瀏覽器操作實際出現確認對話框。2026-12-26 複查發現時間到自動截止的團購要先按「提前結單」，已改為可直接標記，Integration 與 group-list.spec 各有一案。 |
| US-12 AC02 | PASS | 完整 | Rules 驗 orderedAt 伺服器時間相等、預計到貨及進度資料保存。管理頁顯示下單時間。 |
| US-12 AC03 | PASS | 完整 | lifecycle 驗訂單管理頁與公開頁最新進度。 |
| US-12 AC04 | PASS | 完整 | lifecycle 比對店家進度更新前後的完整訂單 CSV，品項、數量、價格、金額與取消狀態逐字相同。 |
| US-12 AC05 | PASS | 完整 | lifecycle 實際再次儲存進度且公開頁更新。 |
| US-12 AC06 | PASS | 完整 | Rules 未同步進度寫入遭拒且原資料不變，修正雙鏡像重試成功，orderedAt 不變；lifecycle 再次更新店家進度。 |
| US-13 AC01 | PASS | 完整 | lifecycle 實際下載 UTF-8/BOM 範本，unit 精確比對範本。 |
| US-13 AC02 | PASS | 完整 | lifecycle 實際上傳空檔、缺欄、未結束引號、空白價格並檢查個別提示，之後可重新選擇正確檔案匯入。 |
| US-13 AC03 | PASS | 完整 | lifecycle 同名商品合併預覽，確認前重整證明尚未寫入。unit 驗證只差大小寫的名稱也會合併。 |
| US-13 AC04 | PASS | 完整 | parser 驗列號、欄位與原因，瀏覽器無效檔不能確認。商品名稱超過 100 字、規格超過 50 字也會在預覽時標出。 |
| US-13 AC05 | PASS | 完整 | Integration 驗原子新商品規格、失敗回滾與 Rules 所有權／草稿；lifecycle 真正匯入。 |
| US-13 AC06 | PASS | 完整 | 真實資料層拒絕混合錯誤與同名衝突，讀回確認未增加商品與規格、原單價不變；Integration 驗證失敗交易原子回滾。 |
| US-13 AC07 | PASS | 完整 | 資料層整合測試以另一團長與已發布的舊預覽嘗試批次匯入均遭拒，讀回沒有任何新商品或規格。 |

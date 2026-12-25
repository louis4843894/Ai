# User Story v1.1 Acceptance Matrix

Source: `團購系統_User_Story_v1.1 - 複本.docx`. This matrix contains all 84 ACs from US-01 through US-13 and one Given-When-Then scenario for each AC (84 scenarios, exceeding the requested 39).

**Evidence status:** The scenarios below are acceptance definitions, not claims that all 84 have passed. The latest run in the original OneDrive worktree passed lint, strict typecheck, unit tests, Playwright, and production build; Rules and integration execution were blocked while Firebase CLI read a OneDrive dependency file. The previous temporary-copy results are historical only and are not counted as passes for this worktree. Passing a suite does not cover every AC; see each row, the current status table below, and [acceptance-report.md](./acceptance-report.md).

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

Implementation: `app/groups/[groupId]/page.tsx`, `lib/group-buy-data.ts`, `firestore.rules`, `storage.rules`.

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

These are additional end-to-end scenarios from the source User Story document. They are defined, not yet observed in a successful local/CI run.

| Scenario | Given | When | Then | Current test status |
|---|---|---|---|---|
| Normal flow | One organizer, two products, two members, open group. | Publish, submit orders, close, summarize, export, mark ordered. | Full data flow remains consistent through all states. | No full-flow E2E test. |
| Amount example | A costs $80; B costs $120; member A orders A×2 and B×1; member B orders A×1. | The organizer views totals, then member B cancels. | Initial total is $360; after cancellation total is $280 and A quantity is 2. | Partial pure calculation coverage; full workflow absent. |
| Deadline boundary | Member opened the form before cutoff. | They submit at or after deadline. | No write is accepted; UI explains closure. | Domain equality test and Rules before/at-or-after cases passed in local temporary copy; full stale-page UI test is pending. |
| Access isolation | Two organizers, public guest, and invalid order token. | Each requests private/public routes. | Only owner/bearer gets the intended private data; public response contains no order data. | Owner/member group-write denial, public/private data separation, private order listing denial, and unknown-token Rules assertions passed. Orders use bearer credentials rather than member login UIDs; a leaked/shared bearer token remains an access risk. Full route matrix and E2E remain pending. |
| Retry and stale writes | Same request is retried; two pages hold different versions. | They submit in sequence. | One order exists and old version is rejected. | Token persistence/version code exists; integration test absent. |
| Recovery paths | Sign-in cancel, image upload failure, write failure, and export failure. | Each operation errors. | User receives a clear error; no false success is shown. | Some UI catches exist; fault-injection tests absent. |

## 本輪 AC 狀態回算（原 OneDrive 工作目錄）

狀態代表本輪可取得的驗收證據，不代表功能全貌。PASS 僅限本輪成功執行且斷言涵蓋該 AC 的案例；BLOCKED 表示有部分對應的 Rules／integration 案例，但本輪 Emulator 無法啟動；NOT RUN 表示沒有本輪足以判定該 AC 的執行證據。沒有把暫存副本的結果轉記為本輪 PASS。

| US | PASS | FAIL | BLOCKED | PENDING REVIEW | NOT RUN | N/A | 自動化覆蓋（完整／部分／無） |
|---|---|---|---|---|---|---|---|
| US-01 | — | — | AC05 | — | AC01–04、AC06 | — | 部分：AC05；無：AC01–04、AC06 |
| US-02 | — | — | AC02 | — | AC01、AC03–06 | — | 部分：AC02；無：其餘 |
| US-03 | — | — | AC01 | — | AC02–07 | — | 部分：AC01、AC04；無：AC02、AC03、AC05–07 |
| US-04 | — | — | — | — | AC01–06 | — | 無：AC01–06 |
| US-05 | — | — | — | — | AC01–06 | — | 無：AC01–06 |
| US-06 | — | — | AC06 | — | AC01–05 | — | 部分：AC01、AC02、AC03、AC06；無：AC04、AC05 |
| US-07 | — | — | AC03、AC07 | — | AC01、AC02、AC04–06 | — | 部分：AC03、AC07；無：其餘 |
| US-08 | — | — | — | — | AC01–07 | — | 部分：AC04；無：其餘 |
| US-09 | — | — | — | — | AC01–07 | — | 部分：AC05、AC07；無：其餘 |
| US-10 | — | — | AC01 | — | AC02–06 | — | 部分：AC01；無：其餘 |
| US-11 | — | — | — | — | AC01–07 | — | 部分：AC01、AC02、AC06、AC07；無：AC03–05 |
| US-12 | — | — | — | — | AC01–06 | — | 無：AC01–06 |
| US-13 | — | — | AC05 | — | AC01–04、AC06、AC07 | — | 部分：AC01–05；無：AC06、AC07 |
| **合計** | **0** | **0** | **8** | **0** | **76** | **0** | **完整 0、部分 23、無 61** |

**PASS：0。**純函式案例已執行，但 US-06 AC01 尚缺商品選取 UI 流程，US-13 AC01 尚缺範本下載操作的瀏覽器證據；因此兩者只計為部分自動化覆蓋，AC 狀態仍為 NOT RUN。

**BLOCKED：**US-01 AC05、US-02 AC02、US-03 AC01、US-06 AC06、US-07 AC03／AC07、US-10 AC01、US-13 AC05。對應的部分 Rules／integration 測試未能在本輪執行；Firebase CLI 讀取 OneDrive `node_modules/exegesis/.../json-schema-resolve-ref.js` 時回報 `UNKNOWN: unknown error, read`。這些測試即使在歷史暫存副本通過，也不代表本輪原工作目錄已驗收。

**FAIL：0** 只表示沒有本輪已執行案例回報失敗，不表示未測需求不存在缺陷。**PENDING REVIEW：0** 是 AC 分類；連結分享政策、架構重構決策及真人 PR review 仍須另列人工決策，不屬於可由單元測試自動判定的 AC 狀態。

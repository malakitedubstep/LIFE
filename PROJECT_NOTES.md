# LIFE app — project notes (read this first)

Personal budget / to-do / debt app styled like a cartoon board game. Owner uses it daily on an
Android phone (installed from Chrome as a home-screen app) and plans to use it for life.
**Never lose or reset the owner's data.**

## Where it lives
- **Live app (Claude artifact):** https://claude.ai/artifact/PtoQUXN4Ujug66HNeSNpW5
  - slug `b96494aa-4127-400c-beef-cfbb21b9ca6a`, last published version `1795196507-5d3b` (v1.8)
  - declared capabilities: `{"db":{},"user":{},"downloads":true}`
  - Workflow: owner edits in a network-off project chat, then carries `index.html` to a chat that can
    publish (see "Publishing blocker"). Before editing, compare the live version to the notes.
- **Source:** single self-contained file `index.html` (HTML + CSS + JS, images inlined as base64).
- The owner's real data is stored in the artifact's **db**, not in the HTML. Republishing the
  same slug keeps the data. **A new artifact/link starts EMPTY** — data only moves via
  Settings → Save backup file → Restore from backup.

## How to update safely
1. Edit `index.html` locally (keep it one file). Get the current source with `read_file`
   (paths:["index.html"]) on the slug.
2. Bump `APP_VERSION` (search for `const APP_VERSION`). The version shows at the bottom of Settings
   so the owner can confirm they have the update.
3. Test in headless Chrome at 390×844 with touch (Playwright, `/usr/bin/google-chrome`) — check
   `pageerror` is empty. Page falls back to localStorage when opened as a local file.
4. Republish to the SAME slug with `publish_files` (mode `patch`, `as: index.html`, current
   `base_version` from `get_artifact`). Do not create a new artifact.
5. If a session can't publish to this slug, STOP and tell the owner; don't silently make a new link.

### Publishing blocker (learned 2026-11-20)
A project chat with **network access off** gets HTTP 403 `session_network_off` on
`publish_files` to this slug ("can make new artifacts, not change this one"). Fix: do the work in a
chat **opened from the artifact's own page** on claude.ai (that chat can change it), or turn
network access on. Check by trying the publish early, before doing lots of work.

## Architecture (inside index.html)
- State object `S.state` = { settings, income[], tx[], sections[{items[]}], investments[], tasks[],
  dump[], memories[], taskSections[], labels[], debts[], payments[], logos{}, bills[],
  program, progAccts[], progLog[] }.
- Persistence: `partition()` splits state into docs: `core`, `logos`, and one doc per month
  `m-YYYY-MM` (income, tx, payments, doneTasks, memories, progLog). `assemble()` rebuilds. Docs live at
  `data/users/<userId>/<key>` (private per user). localStorage `life.v1.*` is a cache/fallback.
  `progLog` is only added to a month doc when that month has entries (avoids rewriting every month doc).
- **Cloud snapshots arrive deep-frozen** → `assemble()` JSON-clones first. Never mutate db data directly.
- Views: `vHome`, `vBudget` (tabs overview/expenses/income/invest), `vLine` (category page),
  `vTodo` (tasks/dump/memories), `vDebt` (tabs debts / prog / plan). `render()` rebuilds `#app`.
- Events: one delegated click handler on `[data-act]` → `ACT{}`; forms run via `runForm()` on
  button tap / Enter (the artifact frame can block native submit) → `FORMS{}`; `[data-change]` → `CHANGE{}`.
  `data-fast` buttons fire on pointerdown (Android keyboard closing shifts layout).
- Modals: `modal(title, html)`; confirms: `confirmBox(msg, ok, fn)` (no alert/confirm in the frame).
- Category page moods: none / good (8-bit sky + grass) / close (orange) / over (8-bit lava castle).
- tx fields: `{id,itemId,amount,date,where,note,quick?,billId?,auto?}`. Bills: per-expense monthly
  `{id,itemId,where,amount,autopay,fixed,dueDay,created}`; `autoPost()` logs auto-pay bills each month.
- Smoke overlay triggers on cannabis keywords or a line's `smoke` flag.
- Logos: uploaded images shrunk to 96px, stored in `logos` doc keyed by lowercase name (~230 KB cap).

### Debt resolution program (v1.8)
- `program` (core, null until set up): `{name, deposit, freq(7|14|30), nextDate, startSavings, created}`.
- `progAccts` (core): `{id, creditor, servicer, last4, enrolled, stage, settle, firstPay, plan:[{n,amt}],
  nPay, payAmt, preCount, prePaid, prePaidSet, autoDone?, created}`. `plan` = step schedule (e.g. 6×$5 then
  18×$56.11); `nPay`/`payAmt` are derived on save (v1.8 accounts without `plan` fall back to nPay×payAmt). Stages (`PSTAGES`): review, contacted,
  negotiating, offer, paying, done.
- `progLog` (month docs): `{id, type:'deposit'|'payment'|'fee', date, amount, note, acctId?}`.
- Schedule helpers: `progPlan`, `planCount`, `schedSum(a,k)`, `schedAmt(a,i)` — the LAST payment absorbs
  any gap to the settlement total (matches the program: 11×56.11 vs $617.25 → last is $56.15).
  `prePaidCalc` = sum of the first preCount scheduled payments unless `prePaidSet` overrides.
- `progAcctStats(a)`: paid = prePaid + logged payments; `next` = next scheduled amount; count = preCount + logged; remaining =
  (settle || enrolled) − paid, 0 when done. `progStats()`: enrolled, remaining, saved (enrolled −
  settle), savings = startSavings + deposits − payments − fees.
- `debtStats()` adds program enrolled/remaining/count, so Home ring, DEBT header and debt milestones
  include it. Snowball/avalanche/pace ignore program accounts (program pays them).
- Logging a payment moves the account to `paying`; reaching nPay or the settlement total auto-marks
  `done` (`autoDone`), adds a memory + confetti. Deleting that payment reverts it to `paying`.
- Deposit can also log a budget expense under section "Debt", item flagged `progDeposit`.

## Gotchas learned the hard way
- Class-name collisions break layout (a `.lg` logo class broke `.bar.lg`). Use unique names
  (program UI uses `.pgrid .pbtns .ptl* .pcard`).
- Data URIs in CSS must be quoted: `url("data:...")`.
- Don't use Nintendo/Hasbro characters or game art. The LIFE title image is cropped from the owner's
  own uploaded picture; the spinner is from a product photo (keep the app private).
- Phone screen ~390px wide; keep tap targets big; test with touch emulation.
- Network-off chats can't publish to the existing slug (see Publishing blocker).

## Owner preferences
- Game look: chunky Lilita One font, parchment panels, navy headers, coins = this month's income.
- Words auto-capitalized in name fields; notes/brain dump left as typed.
- Wants concise replies, real testing before saying it works, and no data loss.
- Owner is in a debt resolution program (deposits every 2 weeks; accounts with Synchrony, CommunityAmerica
  CU, Wells Fargo, Synchrony/Lowes, Chase). Enters changes manually.

## Feature list (v1.9)
Home: progress ring, milestones, journey sign with memories. Budget: income (undo/✕), status chart,
custom sections/lines, Quick Bills, category pages with targets, notes, logos, typing autocomplete,
move expense to another category, per-expense auto-pay/fixed bills, investments (manual + Fidelity CSV).
To Do: brain dump, tasks grouped by section then priority, dropdown filter, labels, memories.
Debt: cards/loans, payments, snowball/avalanche/custom plans, pace estimator, milestones + confetti.
Debt → Program tab: debt resolution program — enrolled accounts on a stage timeline, settlement
progress (X of N payments), deposits / creditor payments / fees log, program savings balance, next
deposit date, saved-by-settling. Varying payment plans (steps), optional first payment date, and a
full payment schedule (paid ✓ / upcoming with dates) in each account popup; payment form pre-fills the
next scheduled amount.
Settings: name, income goal, backup save/copy/restore, erase.

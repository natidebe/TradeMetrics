# TradeMetrics UI Design

> **Superseded:** the UI is built from `TradeMetrics UI.pdf` (December 2026). This brief is kept for future changes; update the PDF or this file before redesigning a screen.

This file is the single source for how TradeMetrics looks and behaves on screen. Fill in every **Your design** block (replace the `…` lines, delete hints you don't need, attach sketches or Figma links). Once it is filled in, the UI is built to match it.

- **Fixed** = required by `AGENTS.md`; the design must keep it.
- **Current** = what the Phase 1 build does today; change it freely.
- Phase tags show when a screen or element gets built. Designing ahead is fine; building follows the phases.

---

## 0. Inspiration and mood

Your design:
- Feel (3 words, e.g. calm, precise, dense): …
- Reference apps or screenshots (links): …
- Things to avoid: …

---

## 1. Design tokens

### 1.1 Color

**Fixed:** light and dark follow the system setting; text meets WCAG AA contrast; positive = green, negative = red, zero = grey, and the sign (`+`/`-`) is always shown so color is never the only signal. PWA theme color is `#059669` (change it in the manifest too if you change it here).

| Token | Use | Current light | Current dark | Your light | Your dark |
| --- | --- | --- | --- | --- | --- |
| `--bg` | Page background | `#f4f6f2` | `#10201c` | … | … |
| `--card` | Panels, nav, tiles | `#ffffff` | `#192c26` | … | … |
| `--text` | Body text | `#182e29` | `#edf6ef` | … | … |
| `--muted` | Secondary text | `#52675e` | `#afc4b9` | … | … |
| `--line` | Borders, dividers | `#ccd8cf` | `#40574c` | … | … |
| `--accent` | Buttons, links, focus | `#006647` | `#88dfae` | … | … |
| `--tint` | Quiet buttons, highlights | `#e3f3e8` | `#234536` | … | … |
| `--gain` | Positive numbers | (uses accent) | (uses accent) | … | … |
| `--loss` | Negative numbers, errors | `#ac303a` | `#ffa2a6` | … | … |
| `--flat` | Zero / breakeven | (muted) | (muted) | … | … |
| `--warn` | Warnings (Phase 3–4) | none | none | … | … |

### 1.2 Typography

**Current:** Inter / system-ui, 16 px base, headings weight 650, tight letter spacing.

Your design:
- Font family (UI): …
- Font for numbers (tabular figures?): …
- Scale: H1 … / H2 … / body … / small … / KPI value …
- Weights: …

### 1.3 Spacing, shape, elevation

Your design:
- Spacing unit (e.g. 4 px grid): …
- Corner radius: buttons … / cards … / inputs …
- Shadows or flat borders: …
- Motion (durations, easing). **Fixed:** respect `prefers-reduced-motion`: …

### 1.4 Iconography

**Fixed:** no UI component libraries. An icon set is a new dependency, so name it here and it will be raised as a deviation; inline SVG needs none.

Your design:
- Icon style / source: …

---

## 2. Layout and navigation

**Fixed:**
- Mobile first; must work at **360 px** width and on desktop.
- Phones: **bottom tab bar** with Dashboard, Trades, Analytics, Settings (Analytics arrives in Phase 2).
- Tablet width and up: **side rail**.
- A **floating Add button** on every screen.
- Tap targets ≥ 44 px; respect safe-area insets (notch, home bar).
- Sync status always visible from Phase 3: *Synced (time)*, *Syncing*, *Offline · N pending*, *Failed · Retry*.

**Current:** bottom bar with text links (Dashboard, Trades, Settings); the side rail is not designed yet; the FAB reads "＋ Add trade" and is hidden on the Add screen.

Your design:
- Breakpoints (phone / tablet / desktop): …
- Bottom bar: icons + labels? active state? …
- Side rail: width, collapsed or expanded, brand placement: …
- FAB: position, size, label or icon only, hidden where? …
- Sync status placement (Phase 3): …
- Max content width on desktop: …
- Page header pattern (title, back button, actions): …

Sketch (ASCII, image link or Figma frame):
```
…
```

---

## 3. Screens

For each screen: layout, order of elements, and the **loading**, **empty**, **error** and **success** states.
**Fixed for all screens:** every list and chart has an empty state that says what to do next; every async action shows pending, success and error; no `alert`/`confirm`/`prompt`; destructive actions use an inline two-step button; no placeholder or fake data.

### 3.1 Login (Phase 1)

**Fixed:** email + password only, no sign-up link; visible labels on every input.

Your design:
- Layout: …
- Error state (wrong password, offline): …
- Brand/logo treatment: …

### 3.2 Dashboard (Phase 1 basic, Phase 2 full)

**Fixed content:**
- Period selector: a month (prev / next arrows), a year, or All-time. Default is the latest month with trades. Lives in the URL (`?p=2026-08`, `?p=2026`, `?p=all`). *(Phase 2)*
- 13 tiles: total trades, win % by trade, win % by day, net, expectancy, profit factor, average win, average loss, max drawdown, longest win streak, longest loss streak, best session, days traded. Undefined values show a dash.
- Equity + drawdown chart with an Additive / Compounded toggle (default Additive). *(Phase 2)*
- Calendar for the selected month, **Monday first**; each day shows net % and trade count; a weekly total column; weekends shown only if they hold a trade; tapping a day opens Trades filtered to it. *(Phase 2)*
- Weekly bars (month selected) or monthly bars (year / All-time). *(Phase 2)*
- Session table. *(Phase 2)*
- Last 5 trades.
- Charts need a text summary or table alternative.

**Current:** a hero "All-time net return" plus a grid of 12 tiles and Recent trades.

Your design:
- Order of sections top to bottom on phone: …
- Desktop arrangement (columns): …
- Which tiles are primary (large) vs secondary: …
- Tile anatomy (label, value, sub-text?): …
- Period selector style (segmented control, dropdown, swipe?): …
- Chart style (line/area, colors, drawdown below or overlaid): …
- Calendar cell anatomy at 360 px (what fits): …
- Empty state (no trades at all / no trades in period): …
- Loading skeleton: …

### 3.3 Trades list (Phase 1 symbol filter + paging, Phase 2 full filters)

**Fixed:** newest first, 50 per page. Filters: symbol text, date range, session, setup, emotion, direction, result. Filter state lives in the URL. Each row shows date, symbol, direction, labels and the signed result.

**Current:** symbol filter field + button, simple list rows, Previous / Next links.

Your design:
- Row anatomy: …
- Group by day with day headers? …
- Filter UI on phone (sheet, chips, collapsible panel): …
- Active-filter display and clear: …
- Paging (buttons, "load more"): …
- Empty states (no trades / no matches): …

### 3.4 Add trade and Edit trade (Phase 1; screenshots Phase 3)

**Fixed:** logging must take **under 20 seconds** on a phone.

| Field | Rule |
| --- | --- |
| Date | Defaults to today (device time zone) |
| Symbol | Required, upper case, 1–20 chars, suggestions from past symbols, remembers last used |
| Direction | Long / Short as **two large toggle buttons** |
| Result (%) | Required, −100 to 1000, up to 3 decimals, numeric keyboard; live **Win / Loss / Breakeven** label while typing |
| Session, Setup, Emotion | Optional dropdowns; Session remembers last used |
| Followed the plan? | Yes / No / Not rated |
| Note | Optional, up to 4000 chars |
| Screenshots | Before and after, optional (Phase 3) |

Edit adds **Delete** (inline two-step) followed by a **10-second Undo**.

**Current:** single-column form, native date input, radio toggles, three selects, plan select, note, Save; delete swaps the form for an Undo panel.

Your design:
- Field order (fastest path first): …
- Full page or bottom sheet on phone: …
- Direction toggle style (colors for long / short?): …
- Result input: +/- sign handling, big number display? …
- Live outcome label style: …
- Labels as dropdowns or tappable chips: …
- Save button placement (sticky bottom?): …
- After save: where to go, toast style: …
- Undo UI (toast with countdown? inline banner?): …
- Screenshot picker and thumbnails (Phase 3): …

### 3.5 Trade detail (Phase 1 uses the edit form)

Your design:
- Separate read-only view first, or open straight into edit? …
- Layout: …

### 3.6 Analytics (Phase 2)

**Fixed:** one table per dimension: session, setup, emotion, symbol, direction, weekday, plan followed. Columns: trades, win %, net, average, profit factor, best, worst. Rows with < 10 trades show a **"small sample"** badge. Clear note that these are descriptive statistics and do not prove cause. Tapping a row opens Trades filtered by it. Uses the same period selector.

Your design:
- Tabs per dimension, or stacked tables: …
- Table on 360 px (horizontal scroll, card rows, hide columns?): …
- Small-sample badge style: …
- Optional bar beside each row: …
- Disclaimer placement: …

### 3.7 Settings (Phase 1 partial)

**Fixed:** manage setups, emotions and sessions (add, rename, reorder, archive; archived items stay on old trades). Win/Loss threshold (default 0.2). Export everything. Import from Excel. Sign out; from Phase 3, sign out warns when unsynced trades exist.

**Current:** Journal data (Import, Export JSON), one panel per label list with Add and two-step Archive, Sign out button.

Your design:
- Section order: …
- Label list item (drag handle for reorder? inline rename?): …
- Show archived items (collapsed section?): …
- Threshold input: …
- Sign-out placement and warning: …

### 3.8 Import (Phase 1)

**Fixed:** pick .xlsx → preview table → Import; lists incomplete rows; reports how many were imported and how many duplicates were skipped.

Your design:
- Steps (single page or stepper): …
- Preview table on phone: …
- Error row display: …
- Result summary: …

### 3.9 Offline page (Phase 1; Phase 3 adds a cached app)

Your design: …

### 3.10 Error pages (Phase 5) and Not found

Your design: …

### 3.11 Weekly / monthly review, checklist, tilt warnings (Phase 4)

Design later or sketch now: …

---

## 4. Components

Describe each component once; screens reuse them.

| Component | Used on | Your design (anatomy, variants, states) |
| --- | --- | --- |
| Button: primary / quiet / danger | everywhere | … |
| Two-step destructive button | edit, settings | … |
| Text / number / date input | forms | … |
| Select or chip group | forms, filters | … |
| Toggle (Long / Short) | form, filters | … |
| KPI tile | dashboard | … |
| Signed percent (`+0.60%`) | everywhere | … |
| Outcome badge (Win / Loss / Breakeven) | form, rows | … |
| Trade row | lists | … |
| Period selector | dashboard, analytics | … |
| Calendar grid | dashboard | … |
| Chart + text alternative | dashboard, analytics | … |
| Breakdown table + small-sample badge | analytics | … |
| Toast / inline feedback | actions | … |
| Empty state | all lists, charts | … |
| Skeleton / loading | all data screens | … |
| Sync status pill | layout (Phase 3) | … |

---

## 5. Formatting rules

**Fixed:**
- Percentages: sign + two decimals: `+0.60%`, `-1.10%`, `+0.00%`.
- Undefined ratios: a dash `—`.
- Dates are `YYYY-MM-DD` in storage. Choose the display format below.
- Weeks start Monday.

Your design:
- Date display (e.g. `Mon 3 Aug`, `03/08/2026`): …
- Win % display (`54.55%` or `54.5%`): …
- Profit factor (`1.58`): …
- Direction display (`Long` / `Short`, arrows, colors): …

---

## 6. Accessibility checklist (fixed)

- Every input has a visible label.
- Keyboard operable; visible focus ring.
- WCAG AA contrast in light and dark.
- Color never the only signal.
- Charts have a text or table alternative.
- Respects reduced motion.

Anything extra: …

---

## 7. Open questions for the build

Write anything you are unsure about here; it gets answered before building.

- …

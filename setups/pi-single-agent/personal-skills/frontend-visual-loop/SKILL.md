---
name: frontend-visual-loop
description: >-
  Inspect real rendered UI while developing frontends by taking agent-browser screenshots
  that come back as actual images you can see, alongside console errors and page exceptions.
  Use when editing React/Vue/Svelte/HTML/CSS/JSX, after changing any component, layout, style,
  or route, when the user reports something "looks wrong", "is broken", "overlapping",
  "invisible", "misaligned", "check the page", "does this look right", "test the UI",
  "responsive check", "visual regression", or any request to verify what a browser renders.
  Also use before declaring frontend work complete — script-test each interactive component
  in scope and take one screenshot per component/section for a visual audit. Requires the
  pi-agent-browser-native extension and the agent-browser CLI.
compatibility: Requires agent-browser >= 0.35.0 on PATH and the pi-agent-browser-native package. Chrome for Testing installed via `agent-browser install --with-deps`. A vision-capable model (input includes "image").
metadata:
  verified-on: "agent-browser 0.38.1 / pi 1.0.2 / WSL2 Ubuntu 24.04"
---

# Frontend visual loop

You cannot judge UI from source code. After every meaningful frontend change, render the
page in a real browser and look at it. Screenshots from the `agent_browser` tool arrive as
inline images in the tool result, so you see the actual pixels — a file path alone is not
evidence that you looked.

## The loop

1. **Start or reuse the dev server.** Launch it yourself in the background
   (`npm run dev &`), wait for its ready line, and confirm it answers:
   `curl -s -o /dev/null -w "%{http_code}" http://localhost:5173/`. Never point the browser
   at a server you have not verified returns 200.
2. **Open the page** with `args: ["open", "<url>"]`, then confirm the browser is on it with
   `args: ["get", "url"]` — `about:blank` means the session is broken, not the page.
3. **Capture a checkpoint** (next section) — one call that returns screenshot + console + errors.
4. **Read the image before you judge.** Name the specific defect you see (overflowing text,
   invisible contrast, collapsed spacing, wrong element) and the file:line that causes it.
   If you cannot point at both, you have not diagnosed anything.
5. **Fix, then re-capture the same viewport.** Compare against the prior screenshot rather
   than trusting that your edit worked.
6. **Run the scope coverage audit** before declaring done: script-test every interactive
   component in scope and look at one screenshot per component/section (sections below).
7. **Close when finished**: `args: ["close", "--all"]`. The browser daemon persists between
   calls and will outlive your turn otherwise.

## One call per checkpoint

Do not spend three tool calls on three commands. Batch them, and read the console and page
errors alongside the pixels — a page can look perfect while its script threw:

```json
{ "args": ["batch"], "stdin": "[[\"set\",\"viewport\",\"1280\",\"800\"],[\"open\",\"http://localhost:5173/\"],[\"wait\",\"500\"],[\"screenshot\",\"/abs/path/shot-desktop.png\"],[\"console\"],[\"errors\"]]" }
```

Batch rows and `args` are **argv token arrays, not shell strings**: every word is its own
element. Multi-word subcommands must be split — `["set","viewport","390","844"]`,
`["keyboard","type","hi"]`, `["tab","list"]`, `["network","requests"]`. A combined token
like `["set viewport","390","844"]` fails as an unknown command.

Always pass **absolute** screenshot paths and confirm the file exists where the result
claims. Relative paths have historically resolved against the long-lived browser daemon's
launch directory rather than your shell's cwd, which silently scatters artifacts across the
repo.

For a multi-viewport sweep in one shot, run the bundled script instead of hand-writing the
batch:

```bash
bash <this-skill-dir>/scripts/viewport-sweep.sh http://localhost:5173/ /abs/out-dir
```

It writes `mobile.png` (390x844), `tablet.png` (768x1024), `desktop.png` (1280x800) and
prints console/error output. Then `read` each PNG to actually see them.

## Viewports

| Target | Command | Why |
|---|---|---|
| Phone | `set viewport 390 844` | Catches overflow, unstacked flex rows, tap targets |
| Tablet | `set viewport 768 1024` | Breakpoint seams where grids go wrong |
| Desktop | `set viewport 1280 800` | Default; check before claiming done |
| Real device | `set device "iPhone 15 Pro"` | Adds DPR + UA, closer to hardware |

Desktop-only verification misses the most common frontend defects. Check at least phone and
desktop.

## Which command answers which question

| Question | Command |
|---|---|
| Does it look right? | `screenshot <abs.png>` — then look at the returned image |
| Anything whole-page? | `screenshot --full <abs.png>` |
| Did it break at runtime? | `console` and `errors` |
| Which element is which? | `screenshot --annotate` — overlays `[N]` labels matching `@eN` refs |
| Did my change alter pixels? | `diff screenshot --baseline <abs.png>` |
| What is clickable? | `snapshot -i` |
| Exact assertion (counts, computed style)? | `eval "<js>"` |
| Is it slow? | `vitals <url>` |
| Network failures? | `network requests` |

Use `eval` when a measurement beats eyeballing — `getComputedStyle(el).overflow`,
`document.body.scrollWidth > innerWidth` for horizontal overflow, element counts. It settles
questions a screenshot leaves ambiguous.

For React internals, launch with `open --enable react-devtools`, then `react tree`,
`react inspect <id>`, `react renders start|stop`, `react suspense`.

## Scope inventory first

Before testing, enumerate what is in scope of the work: every page section (hero, nav,
cards, table, footer, …) and every interactive component (forms, buttons, dropdowns,
modals, tabs, toggles, filters, …). Write the list down as a checklist. Both audits below
are per-item of this list — an item you never enumerated is an item you will silently skip.

## Script-test every interactive component in scope

Each interactive component in the inventory gets a real multi-step flow executed with
`batch --bail` — not a single click and a glance:

1. **Exercise the states**: default → interact → expected result, plus the meaningful
   branches (empty/invalid input, open/close, each select option, disabled state).
2. **Assert postconditions after every mutation.** A click/fill receipt proves dispatch
   only, not application change. Follow each action with `wait --text`,
   `is visible|checked|enabled`, `get count|value|text`, or an `eval` predicate that
   proves the state actually changed. Fixed `wait <ms>` is not an assertion.
3. **End every flow with `console` + `errors` rows** — a flow can "pass" while its
   handler threw.
4. **Prefer stable CSS selectors or `find role/label/testid` inside fixed batches**;
   `@ref`s go stale after navigation/rerender, so re-`snapshot -i` before reusing them.

Example — one component (add-item form + list), one call:

```json
{ "args": ["batch", "--bail"], "stdin": "[[\"fill\",\"#name\",\"Bolt\"],[\"select\",\"#cat\",\"beta\"],[\"click\",\"#add\"],[\"wait\",\"--text\",\"1 items\"],[\"get\",\"count\",\".row\"],[\"eval\",\"document.querySelector('#name').value === ''\"],[\"console\"],[\"errors\"]]" }
```

For many components or data-driven cases, loop in a codemode script calling
`tools.agent_browser` per flow against the same persistent browser. Record pass/fail per
inventory item; a component without an executed flow is **untested, not working**.

## One screenshot per component/section in scope

Script tests prove behavior, not looks. After behavior passes, run a visual audit with
**exactly one screenshot per component/section in the inventory**, so every part of the
page in scope gets looked at:

- **Scope the shot to the element**: `screenshot <selector> /abs/out/<component>.png`.
  Element shots are small, cheap, and show detail a downscaled full-page shot hides.
  Reserve `screenshot --full` for one overall page-composition shot.
- **Read every image** and judge it against the checklist: text readable (size, contrast,
  no truncation/overflow), alignment and spacing consistent, nothing overlapping or
  clipped, relevant states rendered (focus/hover/empty/error), design coherent with the
  rest of the page.
- **Name each defect** with the element and the file:line that causes it, fix, then
  re-shoot that one component and compare.
- Page-level shots still follow the viewport sweep (at least phone + desktop);
  per-component detail shots at desktop width suffice unless the component itself is
  responsive-critical — then shoot it at phone width too.

Batch the audit while the DOM is stable: one `batch` with N scoped screenshots +
`console` + `errors`, then `read` the N images. One tool call, N small images.

## Screenshot budget

Images stay in the transcript and are re-sent to the model on every subsequent request, so
checkpoints inflate the cost of all remaining turns. Two phases, two rules:

- **While iterating**: capture sparingly, at decision points — after a component renders,
  after a layout fix — not after every keystroke.
- **Final coverage audit**: one screenshot per component/section in scope is mandatory.
  Keep them cheap: element-scoped shots, and JPEG for large captures
  (`--screenshot-format jpeg --screenshot-quality 80`). Do not substitute a single
  full-page shot for the per-component audit — downscaling hides exactly the readability
  and detail defects the audit exists to catch.

`autoResizeImages` defaults keep oversized shots within provider limits.

## Gotchas

- **One token per array element.** `["set viewport","390","844"]` fails; the command is
  `set` with subcommand `viewport`, so the row is `["set","viewport","390","844"]`. Same
  for `keyboard type`, `tab list`, `network requests`, `diff screenshot`, `react tree`.
  Prose tables show commands as shell-style strings; split them on spaces when building
  `args` or batch rows.
- **Stale daemons screenshot blank pages.** If more than one `agent-browser` daemon is alive
  (common after a working directory is deleted, or when a Windows-side and a WSL-side install
  coexist), `open` and `screenshot` can land on different browsers. You get an all-white PNG
  that looks like a broken app, not a broken session. Symptoms: `[agent-browser] launched
  browser` repeating on every call, and `get url` returning `about:blank` right after a
  successful `open`. Recover with `agent-browser close --all`, then
  `pkill -f 'agent-[b]rowser-linux'`, and confirm with `agent-browser doctor`. Check
  `get url` before trusting any screenshot.
- **Install the CLI inside WSL, not on the Windows side.** A `/mnt/c/...` install runs the CLI
  over interop while Chrome for Testing runs natively, which makes relative paths resolve
  against the daemon's launch directory. `npm install -g agent-browser` from within WSL puts
  the whole toolchain on the Linux side.
- **`errors` prints a bare `✗`** in plain output when an exception has a multi-line stack.
  Add `--json` to get the real text.
- **`--annotate` cannot sit inside a batch step.** Put it in top-level `args` instead.
- **Wrapper version floor.** `pi-agent-browser-native` requires agent-browser >= 0.35.0;
  older CLIs fail until you `npm install -g agent-browser@latest`.
- **Anti-bot sites block you.** Google, httpbin, and many production sites serve CAPTCHAs to
  headless Chrome. Local dev servers and your own staging are unaffected; do not conclude
  your UI is broken when the page is a consent wall.
- **Blank page is usually your bug.** Check `console`/`errors` and the dev server log before
  blaming the browser.
- **No SSRF guard here.** `localhost`, private IPs, and `file://` are the point of this skill;
  for untrusted public browsing use a package with prompt-injection defenses instead.

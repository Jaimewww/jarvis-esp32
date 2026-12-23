# PC control stage c: basic cursor (move, click, scroll)

Closes T15 of `odd/tasks/s2-round2.md` (S10, stage c of D20). Branch `feat/pc-cursor`
(worktree `pi-cursor`). The agent moves, clicks and scrolls the pointer on explicit orders,
without screenshots, through `wlrctl` (wlr-virtual-pointer, implemented by niri since v25.02).

## Specs

- S1 (scope, user choice 2026-12-03): "Básico: mover, clic y scroll (recomendado)" — option
  text: "Es lo más rápido, sin llamar al modelo por cada paso. Las órdenes son explícitas
  (\"clic\", \"bajá\", \"mové a la derecha\") y se puede animar el movimiento para que se vea
  suave." The user asked first: "que es lo mas estetico y rapido?". No vision, no
  screenshots in the cursor path, no extra model call per step. A move is animated: the
  helper splits it into short relative steps so the pointer glides instead of jumping, and
  the whole move stays well under a second.
- S2 (click guard, user choice): "Activar focus-follows-mouse en niri (recomendado)" — option
  text: "Con el foco siguiendo al mouse, la ventana bajo el puntero es la que tiene el foco.
  Así, antes de cada clic se aplica la misma lista de bloqueo que al teclado." So: before every click the
  helper applies `blocked_reason` to the focused window and refuses the click when it is
  blocked; the precondition (`focus-follows-mouse` in the niri `input` block) is documented.
- S3 (D20 guards, `docs/decisiones.md`): "Los resguardos van antes que el control: permiso con
  vencimiento, parada de emergencia, lista de bloqueo y confirmación ante acciones
  irreversibles. Las etapas b y c no se habilitan sin ellos." Every pointer action requires
  the active grant (`_enabled()`), runs under the existing action lock and rate limit, and
  the emergency stop (`jarvis-stop`) also stops a running `wlrctl`.
- S4 (install, user choice): "Lo instalo yo ahora con paru" — `wlrctl` comes from AUR and is
  documented next to `wtype` in `host/README.md`; like `wtype`, no installer checks it (L6).
  The pointer op refuses at runtime with the media tools' "Falta … Pidele al usuario que lo
  instale" message when `wlrctl` is missing, and the test bindir list covers it.
  `wlrctl` syntax (man page v0.2.2): `pointer move <dx> <dy>` (pixels, positive right/down),
  `pointer click [left|right|middle]`, `pointer scroll <dy> <dx>`.
- S5 (click-to-submit guard, user choice on review finding R1-001): "Confirmar el clic si hay
  texto escrito sin enviar (recomendado)" — option text: "Si en ese turno el agente
  escribió en la ventana y no mandó Enter, el siguiente clic ahí pide tu confirmación. El
  resto de los clics siguen igual de rápidos." The click goes through the existing D23
  confirmation (same prompt, same timeout); other clicks keep S2/S3 only.
  Amended by L10 (M2): while ANY window has typed-but-unsent text, every click asks,
  whatever window has focus; the prompt names the window(s) with unsent text; a confirmed
  click clears all marks, a refused one clears none.
- S6 (review findings R3-001, R3-002): a test proves a revoke during a multi-step move stops
  the remaining `wlrctl` steps and the request gets the OFF message; the move-timing test
  stops depending on wall-clock time on a loaded runner.
- S7 (replaces the S2 precondition, L15): the click guard checks the window under the pointer,
  whatever window has the focus and whatever niri's focus mode is. No window there, a blocked
  one or no answer = no click. A refused click, or the D23 prompt, gives the focus back.

## Tasks

- [x] T1 S1-S3 — `pointer` op in `jarvis-input` + `pc_pointer` tool in the Gentle Dot
  extension, guards, tests, docs (host README, D20 stage c, D23 table). Route: gentle-ai-worker.
  Risk: item 2 (permission guard and blocklist for a new input path). Commit: f77d07a
- [x] T2 S3-S4 — runtime "Falta wlrctl" refusal, test bindir list, README; `jarvis-stop` stops
  `wlrctl`. Route: same worker, separate commit. Commit: f77d07a (runtime refusal, bindir,
  README), a0a8e82 (`jarvis-stop`)
- [x] T5 S5 — confirm a click on a window with typed-but-unsent text (D23), tests, D23 row and
  READMEs. Route: gentle-ai-worker. Risk: item 2. Commit: 80f5225. "En ese turno" maps to
  the grant: the helper has no turn notion, so the pending text lasts until an Enter in that
  window, a click there (allowed or refused) or the end of the grant.
- [x] T6 S6 — revoke-mid-move test + OFF message; deterministic timing test. Route: same
  worker, separate commit. Commit: 9b95f08 (tests only: the code already answered OFF)
- [x] T7 S5 — fixes from L9: mark cleared only on a confirmed click or Enter; `key` ops that
  type characters or paste mark unsent unless the sequence ends in Enter; no re-mark after a
  revoke; blocklist re-checked after a confirmed click. Route: same worker. Commit: f49a73f
- [x] T8 S5 (L10) — any click asks while any window has unsent text. Route: same worker.
  Commit: 7573e79
- [x] T9 S5 (L11) — M1 by exclusion: every key without ctrl/alt/logo (altgr allowed) types
  unless it is in an explicit non-typing list; marks cleared only after `wlrctl` clicked; a
  middle click marks the focused window unsent. Route: same worker. Commit: 0a2ca07
- [x] T10 S5 (L12) — XF86Paste counts as a paste; only a bare Enter sends (an Enter with any
  modifier keeps the text unsent). Route: inline. Commit: 4e70df7
- [x] T11 S5-S6 (L13) — follow-ups R1-001, R3-001, R3-002, R3-003. Route: gentle-ai-worker
  (branch `fix/pc-cursor-followups`). Commit: 140d9a3
- [x] T12 S7 — pick the window under the pointer before every click. Route: inline (branch
  `fix/pc-cursor-hover-guard`). Commits: 0dcd1eb, 77a070d
- [ ] T3 S1-S7 — live check on the user's niri session once `wlrctl` is installed: move,
  click on an allowed window, click refused on a blocked window (terminal), scroll,
  `jarvis-stop`. Route: inline with the user. `wlrctl` installed 2026-12-03; the helper half
  passed on a nested niri (L16). Pending: reinstall `jarvis-input`, then the TUI prompt and
  `jarvis-stop` on the real session.
- [x] T4 — independent verify (item 2), RDD assess with escalate, PR, CI. Route: parent.
  Evidence: L7, L13, L14 (PRs #54 and #55 merged).

## Log

- L1 (2026-12-03, user): "si dale, avancemos con lo que dependa de nosotros". Context:
  T15 (cursor, stage c) was open without a spec (s2-round2 L32).
- L2 (2026-12-03, user): scope answer "que es lo mas estetico y rapido?", then chose
  "Básico: mover, clic y scroll (recomendado)".
- L3 (2026-12-03, user): click guard "Activar focus-follows-mouse en niri (recomendado)";
  install "Lo instalo yo ahora con paru".
- L4 (2026-12-03, evidence): niri 26.04 on the user's session; niri implements
  wlr-virtual-pointer since v25.02 (release notes). `niri msg` has no pointer-position query,
  hence S2. `wlrctl` is AUR-only (not in extra). `sudo` needs a password, so the agent cannot
  install it: blocked on the user (`yay -S wlrctl`). `focus-follows-mouse` enabled in
  `~/dotfiles/config/niri/config.kdl.in` (rendered with `bin/theme-render`; `niri validate`
  OK). Plain `focus-follows-mouse` without `max-scroll-amount`, so partially visible windows
  also take focus under the pointer and the guard stays sound.
- L5 (2026-12-03, exploration): tools in `host/gentle-dot/extensions/pc-control.ts` and
  `pc-control-core.ts` (`buildRequest`); helper dispatch `host/input/jarvis_input/server.py`
  `_agent()` (~:408-440), grant `_enabled()` (~:173-260), blocklist
  `host/input/jarvis_input/checks.py` `blocked_reason` (~:208), D23 `confirm_reasons` (~:611),
  `jarvis-stop` in `host/bin/jarvis-stop` (`pkill -x wtype`).
- L6 (2026-12-03, worker evidence): no installer checks `wtype`; the only installer is
  `host/systemd/install.sh` and it checks neither `wtype` nor `grim`. `wtype` is a manual
  install documented in `host/README.md`; media tools check at runtime with `shutil.which`.
  Decision (parent): follow that pattern for `wlrctl` (S4 rewritten), no installer change.
- L7 (2026-12-03, evidence): T1/T2 committed (f77d07a, a0a8e82); independent verify passed
  S1-S4; RDD review (risk, resilience, reliability) approved and closed, lineage
  review-58c9dd8f705da418, 5 advisory findings; PR #54 opened, CI green. Not merged: S5/S6
  first.
- L9 (2026-12-03, verify on 80f5225..99b2094): S6 pass; S5 fail on H1: the unsent mark is
  cleared before asking, so a refused/timed-out/no-TUI click can be repeated without a prompt,
  against D23 "una acción negada no la cambia". Also M1 (text typed through `key` never
  marked; "Return x y" counts as sent), L1 (revoke during typing re-adds the mark), L2 (no
  blocklist re-check after a confirmed click). Parent decision: fix H1, M1, L1, L2 in T7 (S5).
  M2 (keyboard focus moved by `pc_focus_window` while the pointer stays elsewhere, so the
  click checks the wrong window) is an S2 design limit: goes to the user and T3.
- L10 (2026-12-03, user, on M2): chose "Preguntar en cualquier clic si hay texto sin enviar
  (recomendado)" — "Mientras alguna ventana tenga texto sin enviar, todo clic pide
  confirmación, sin importar la ventana. Como es poco común escribir sin Enter, casi nunca
  pregunta de más." T7 (f49a73f) fixed H1, M1 (rule: text typed or pasted after the last
  Enter leaves it unsent), L1, L2.
- L11 (2026-12-03, re-verify on 05c1c85..67eafe3): H1, M2/L10, L1, L2 pass; S5 still fails on
  M1: `keys_leave_unsent` counts a key as typing only if 1 char or in `_CHAR_NAMES`, so
  `KP_1`, `at`, `ntilde`, `aacute`, `parenleft`, `altgr+2` type without marking. Low: marks
  cleared before `wlrctl` runs, lost if it fails; a middle click pastes the primary selection
  unmarked. Parent decision: T9 fixes all three.
- L12 (2026-12-03, verify on 67eafe3..1b116c3): S5 fails on `XF86Paste` (pastes, treated as a
  non-typing XF86 key) and, pre-existing, `x shift+Return` counting as sent although Shift+Enter
  is a new line in most chats. Lows left as is (extra or missing prompt only in edge editors):
  Tab inserting a tab in some editors, `super+v` clipboard history. Parent decision: T10 inline.
- L13 (2026-12-03, evidence): T10 4e70df7 (RED then GREEN; `test_no_prompt_after_enter` moved
  from `ctrl+KP_Enter` to a bare `KP_Enter` per L12). Suites: jarvis-input 295 OK, gentle-dot
  125/125, jarvis-stop 26/26, install 331/331. RDD review of 05c1c85..abfe36d (risk, resilience,
  reliability) approved and closed, lineage review-2aa914dbb16ca707. Advisory follow-ups, not
  blocking: R1-001 a key op with typing then a bare Enter that fails mid-sequence marks nothing
  (should mark); R3-001 the move-timing spy patches the shared `asyncio.sleep`; R3-002 no test
  for failed type/key bookkeeping; R3-003 no test for a middle click with pending marks or a
  failed middle click.
- L14 (2026-12-03, evidence): PR #54 merged (787450f). T11 on fix/pc-cursor-followups (140d9a3):
  independent verify passed R1-001, R3-001..003; suites jarvis-input 301 OK, gentle-dot 125/125,
  jarvis-stop 26/26, install 331/331. RDD review (risk, reliability) approved, lineage
  review-41e21aaeac650472; one advisory (the timing spy only sees pauses equal to the step
  pause), left as is: it is the trade-off R3-001 asked for and no other pause exists today.
- L8 (2026-12-03, user): on R1-001 chose "Confirmar el clic si hay texto escrito sin enviar
  (recomendado)" (S5). R1-002/R3-003 (focus-follows-mouse unchecked at runtime) stay
  documented per S2. R3-001/R3-002 taken by the parent as S6.
- L15 (2026-12-22, user): "en que nos quedamos por aca?", then "has cosas que puedes hacer sin
  necesitarme". Finding (parent): on 2026-12-04 the user made click-to-focus the default in the
  dotfiles (eac61e6), with hover focus as a switch using `max-scroll-amount="0%"`, so the S2
  precondition no longer holds by default. Also, even with hover focus, `pc_focus_window` could
  leave the pointer over a terminal while the guard checked another window. Decision (parent): S7.
- L16 (2026-12-22, evidence): niri 26.04 source and a nested niri with real `wlrctl`:
  `pick-window` plus a `forward` press 50 ms later gave the right window 15/15 times and the app
  got no press; with no wait the press can reach the app, hence the 0.1 s wait and `forward`; an
  abandoned pick swallows the next click, hence the repeated probe. Any press focuses the window
  under the pointer. Helper end to end there, click-to-focus: click over a terminal with an
  editor focused refused, clicks and scroll delivered, gap, no TUI and no grant refused. RED then
  GREEN; jarvis-input 308 OK.
- L17 (2026-12-22, verify on 0dcd1eb): S2, S4-S6 pass; S3 and S7 partial: a revoke could be
  followed by a new pick (Medium), an unanswered pick kept the focus on the target, and a revoke
  while giving the focus back still showed the prompt. Fixed inline with the missing tests (RED
  then GREEN; jarvis-input 310 OK, gentle-dot 125/125) and rechecked on the nested niri. Left as
  is: if every probe fails, a pick can stay open and swallow one click.
- L18 (2026-12-22, evidence): RDD review of main..77a070d (risk, resilience, reliability) approved
  and closed, lineage review-0bbf7c318993d233. Advisories: R3-002 (tests tied to the probe wait)
  and the README claim fixed; R1-001/R3-001/R4-002 (a late niri could let one `forward` press
  reach the app) accepted, niri gives no signal that a pick is ready; R4-001 (failed probes are
  not logged) left open.

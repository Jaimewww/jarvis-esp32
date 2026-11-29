# Latency plan: unblock PR #13 and cut turn time

This doc tracks the approved latency plan from docs/latencia-propuestas.md (P1-P5) and the
work needed to unblock Jaime's review. Branch `feat/latency` (worktree `pi-lat`). The #13 fix
lands on `feat/stt-whisper` (worktree `pi-stt`).

## Specs

- S1 (Jaime, PR #13): "En `backend/app/main.py:251–266` solo se captura `WhisperServerError`.
  Si el transcriptor falla con otra excepción, ya se emitió `turn_started` y el turno puede
  quedar sin evento de cierre. ¿Podés cubrir ese camino con un test que verifique un único
  `turn_error` y ningún `turn_done`?" Agreeing on the STT `502` is deferred to the separate
  C1/C2 update.
- S2: Review Jaime's Piper chain (#30 → #31 → #32). Approve #31/#32. Leave two non-blocking
  notes: `tools/probe-piper.sh:17` `ffmpeg -n` fails on a second run to the same path, and the
  README link pinned to `blob/036a6d1`. Merge order: #13 first, then Jaime rebases his chain.
- S3: Publish the latency proposal (docs/latencia-propuestas.md, without the PDF) as a PR and
  record decisions A-D (L2) in docs/decisiones.md.
- S4 (L2, decisions): A "que viva en el back": the fast path lives in the backend. B "tendiramos
  que probar las cosas basicas o ver que seria lo basico, que abarca": the initial catalog covers
  the basic commands, defined and tested first. C "si acepto": accept composite tools, no
  screenshot by default, and confirmation by action. D "si hagamos medicion": run the local AI
  measurement (P5).
- S5 (Measure first): Time every stage of a whole turn: end of speech, STT, recognition, each
  model call, each tool, first signal, end. Add `python -m jarvis.bench`: a fixed set of 10-15
  requests (catalog commands, short questions, 3 PC tasks) reporting the median and the worst
  case. Warn in the log and the TUI when STT runs on CPU (Jaime measured 14.85 s on CPU vs
  ~350 ms on Vulkan GPU).
- S6 (P1): A phrase recognizer in the backend with no AI, which runs before the agent. When it
  recognizes the phrase it executes directly; otherwise it passes to the agent with no delay.
  Target: "abrí Spotify" ~4.9 s → ~0.5-1 s.
- S7 (P3): Use the fastest model that is good enough for chat, and sol for long tasks. Measure
  the cost of switching models in the shared daemon (D14). Target: short question ~3.7 s →
  ~2.6 s.
- S8 (P4): Play a short sound and light when the user stops speaking (< 0.5 s). Speak the reply
  sentence by sentence through Piper (Jaime's V2). Long tasks get an immediate "Dale, lo hago".
- S9 (P2): Add composite tools `pc_write_in(app, texto)` and `pc_run(app, teclas)`. Take no
  screenshot after each action unless something failed or the user asked. Target: PC task ~48 s
  with 7 calls → ~10-15 s with 2.
- S10 (P2): Confirm by the action, not by words of the intent. This is a security guard: it goes
  in its own PR with desktop e2e tests and native review.
- S10a (L16, user decisions for T11). The jarvis-input helper confirms by the action, never by
  words in the intent or the typed text:
  1. "Solo chat y correo": Return / ctrl+Return (any Return in a key sequence, or a `\n` in
     typed text) asks only in chat and mail apps. Chat/mail includes web chat and mail open in a
     browser, detected by the window title (e.g. WhatsApp, Telegram, Gmail, Outlook, Discord,
     Messenger, Slack). Return in a browser on any other page (search, forms) does not ask.
  2. "No pregunta nunca": typed text with words such as "borrar", "enviar" or "pagar" does not
     ask by itself; the intent is only the text shown in the confirmation prompt.
  3. "Sí, pregunta": clearing all content asks: `ctrl+a` followed by Delete / BackSpace /
     `ctrl+x`, and the Vim clear `g g d shift+g` (AGENTS.md).
  4. "Sí, pregunta": closing a window or app asks: `alt+F4`, `ctrl+w`, `ctrl+q`.
  Unchanged: the terminal and secrets blocklists, the lookalike-character denial, the 30 s
  timeout and deny-on-no-answer, and the prompt in the TUI.
- S11 (P5): Measure 2-3 local 3-4B models (llama.cpp or Ollama) against the same bench, for
  intent with parameters and short chat. Measure only; adopting one is a separate decision.
- S12: Remove merged worktrees and branches (pi-ctl, pi-e2e, pi-rev, pi-key, pi-next, and pi-stt
  after #13).
- S13 (L21, STT hardening; the reviewer's own claims from the native review of the #13 range,
  lineage review-4c361318ab958e14, plus the open S2 note):
  1. R3-001, `backend/app/stt/whisper_server.py:80`: "from_env parses JARVIS_STT_TIMEOUT_S
     with a bare float(). A non-numeric value raises a ValueError whose message does not name
     the variable. Because backend/app/main.py builds the transcriber at import time when
     JARVIS_STT=whisper, the backend then fails to start with an unhelpful traceback. Zero or
     negative values are accepted silently and would make every turn time out. No test covers
     invalid timeout values. Only the unknown-JARVIS_STT path has a clear error and a test."
  2. R3-002, `backend/app/stt/whisper_server.py:85-87`: "httpx applies timeout=self.timeout_s
     separately to each phase (connect, write, read, pool), not as one total deadline per
     transcription. The README describes WhisperServerTimeout as no answer within
     JARVIS_STT_TIMEOUT_S. A server that is slow in several phases, or that sends the response
     in pieces, can keep a turn open longer than the documented limit. The timeout test only
     injects a ReadTimeout, so the total-time behavior is not proved."
  3. R3-003, `backend/app/stt/__main__.py:66-68`: "The CLI quietly changes an explicit --runs
     value of 0 or less to 1 and still exits 0. It neither rejects the value nor warns. This is
     an out-of-domain input to a new developer tool, so it is not a regression, but argparse
     validation would make the option behave as stated."
  4. S2 note: `tools/probe-piper.sh:17` `ffmpeg -n` fails on a second run to the same path.
     Repeating the README command with the same output must succeed.

## Tasks

- [x] T1 S1 — #13: catch any transcriber error and emit exactly one turn_error, with a test. Route: inline (pi-stt). Commit 651496d on feat/stt-whisper (backend 54 passed, 6 skipped; RED observed first). Replied on #13.
- [x] T2 S2 — Review and approve #31/#32 with the two notes. Route: inline (gh). Both approved 2026-11-23.
- [x] T3 S3,S4 — Latency proposal PR with decisions A-D in docs/decisiones.md (D22). Route: inline. Commit eff5b6b, PR #33.
- [ ] T4 S5 — Per-stage turn timing plus `jarvis.bench` baseline. Route: gentle-ai-worker. Code done on feat/turn-timing (turntrace.py, bench.py with 14 fixed requests, PC/desktop behind --include-pc; host 240 passed, 6 skipped). In main since 2026-11-25 (#34, L21). Pending: baseline run with the user (waits for P1, L15).
- [x] T5 S5 — STT CPU-fallback warning. Route: gentle-ai-worker, branch feat/stt-cpu-warning (worktree pi-sttwarn) on feat/stt-whisper, PR #38: c4df873. whisper-server reports its device only on its stderr, so an STT stage slower than JARVIS_STT_SLOW_MS (3000 ms) counts as CPU: one log WARNING per process, an optional `warning` on the slow turn_stage{stt} (additive contract field), and a TUI notification. Backend 60 passed/6 skipped, host 124 passed/4 skipped. Native assess: medium, review not due.
- [x] T6 S4B,S6 — Define the basic catalog: docs/catalogo-basico.md (phrase table = test cases, with "no entran" rows). Route: inline.
- [ ] T7 S6 — P1 fast path in the backend. Route: Jaime (L5); we review.
- [x] T8 S7 — P3 model per request type. Closed by L12/L13: the user stays on OpenAI (ChatGPT), and no OpenAI model or thinking level beats gpt-6.1-sol low; no Claude comparison.
- [ ] T9 S8 — P4 first signal plus sentence TTS on Piper. Route: TBD. Piper is in main since 2026-11-25 (L21). Blocked on a decision by the user and Jaime: how sentence audio reaches the ESP32 (contract change).
- [x] T10 S9 — P2 composite tools, no screenshot by default, clock in the agent context. Route: inline, branch feat/pc-composite (worktree pi-comp, on feat/pc-media), PR #36: af91b89 (pc_write_in/pc_run, AGENTS.md, before_agent_start clock), f84ee4d (review advisories: no unmatched-window fallback, abort). Native review approved (risk+reliability, item 2); node tests 114 passed, test_install 201 passed. Installed live 2026-11-24. In main since 2026-11-25 (#36, L21). Follow-up, tracked by T4/T14: re-bench `question` + `pc` with the user (waits for P1, L15).
- [x] T11 S10 — Confirmation by action (security, own PR, native review). Route: explore → user decisions (L16) → gentle-ai-worker, branch feat/confirm-by-action (worktree pi-confirm) on feat/pc-composite, PR #37: d4f92f6, b6b2990 (D23), 7c8edb1 (L17 hardening). Native review approved both candidates; independent verify PASS on S10a and L17 (a)-(e); helper 247 OK, node 114 pass. Installed live 2026-11-24. Desktop e2e (L18): pi-confirm 17/17 on the rerun. Follow-up: per-window cross-call memory, ctrl+a ctrl+v.
- [ ] T12 S11 — P5 local AI measurement. Route: TBD. Deferred by the user (L19).
- [x] T16 S10a — T11 follow-up: per-window cross-call memory (bounded), and paste/Return/Tab over a pending select-all asks (clear-all). Route: gentle-ai-worker on feat/confirm-by-action (PR #37): a05a8fe (8-window map, 60 s TTL; ctrl+v/shift+Insert/Return/Tab/typed \n \t over select-all ask; tail per wtype run). Native review approved (item 2); independent verify PASS; helper 255 OK, node 114 pass. Pushed and installed live 2026-11-24. Desktop e2e 17/17 (L20).
- [x] T13 S12 — Cleanup of worktrees and branches. Route: inline. 2026-11-24: removed the merged, clean worktrees pi-ctl, pi-e2e, pi-key, pi-next, pi-rev and their branches, plus 7 local branches already merged into origin/main; local main equals origin/main. Kept: pi-stt (#13 open), pi-arch (docs/latency-architecture, unpushed PDF guide), local-only feat/pc-control-stage-b (15 commits not in main by ancestry) and docs/guia-pantalla (1 commit) for the user to decide.
- [ ] T14 S5 — Find out why the bench's catalog and PC tools fail (L6), and make the bench flag a request that did not do its job (failed tool or no tool) as an error. Re-run the PC baseline. Route: gentle-ai-worker. Bench now has a `done k/n` column (53371d7); pc-terminal was replaced by pc-archivos (9443579); host 243 passed, 6 skipped. The flagging is in main since 2026-11-25 (#34, L21): `run_problem` marks a run `error`, `tool failed` or no-tool. Pending: the user re-runs with `/control on`.
- [x] T15 S5,S6 — Add a `pc_media(action)` tool to jarvis-input/pc-control (wpctl/playerctl, needs no focused window), so volume and media work through the agent until P1 lands. Route: gentle-ai-worker, branch feat/pc-media (e9f1933, e53ad62, 6676f69 explicit mute/unmute). Native review approved (risk+reliability, item 2). Pending: live check after reinstall.
- [x] T17 S13 — STT hardening: validate JARVIS_STT_TIMEOUT_S, one total deadline per transcription, reject `--runs` <= 0, and a rerunnable tools/probe-piper.sh. Route: gentle-ai-worker, branch fix/stt-hardening (worktree pi-stt) from main, PR #40: 26461da. RED observed for items 1-3; backend 82 passed, 7 skipped; pyright 0 errors; CI green. Native review approved (item 3, lineage review-3d3069f425f2d0a7); independent verify PASS on S13.1-S13.4 (L23). Follow-up `inf` accepted as a timeout: fixed on chore/stale-tasks-stt-timeout (L24).
- [x] T18 S12 — Cleanup after the 2026-11-25 merges. Route: inline. GitHub had already deleted the merged remote branches; removed the clean worktrees pi-bench, pi-comp, pi-confirm, pi-media, pi-sttwarn and the 7 merged local feat/* branches. Kept: pi-lat and pi-stt (PRs #39, #40 open), pi-arch (3 unpushed commits), feat/pc-control-stage-b and docs/guia-pantalla for the user to decide.

## Log

- L1 (2026-11-23, user): "arma un plan, incuido lo de bajhas la latencia y tiempos, abre el pdf
  para leer mientras armas el plan, termino de leer y veo si apruebo el plan"
- L2 (2026-11-23, user, plan approved): "dale, que viva en el back, b tendiramos que probar las
  cosas basicas o ver que seria lo basico, que abarca, si acepto, y si hagamos medicion"
- L3 (evidence): Today's backend `/converse` (feat/stt-whisper) only does STT. The reply is a
  placeholder ("En orden, señor.") and so is the action (play_pause). The agent is not wired to
  the backend; the TUI talks to the daemon directly.
- L4 (evidence): D21 assigns the fast path and the catalog to S1 (Jaime, `backend/`). T6/T7
  need his agreement, or an explicit handover, before code.
- L5 (2026-11-23, user): basic catalog = multimedia (pausá/seguí/siguiente/anterior), volume
  (subí/bajá/silencio), "abrí X" with a closed list, and "qué hora es"/"qué día es". P1 is
  written by "Jaime, con la lista y los tests que armemos".
- L6 (2026-11-23, baseline, `python -m jarvis.bench --include-pc -n 3`, openai/gpt-6.1-sol
  thinking low, run by the user). Total median / worst, model calls:
  hora 12.08/12.62 (2), dia 10.59/11.56 (2), cuenta 4.83/6.32 (1), traduci 5.02/5.05 (1),
  capital 4.89/5.39 (1), spotify 14.51/15.77 (2), volumen-sube 10.41/14.31 (2),
  volumen-baja 10.89/11.81 (2), pausa 12.34/12.47 (2), siguiente 11.82/12.38 (2),
  navegador 11.58/12.48 (2), pc-vscode 10.76/11.18 (2), pc-buscar 10.31/10.43 (2),
  pc-terminal 5.28/5.29 (1). Human wait 0 everywhere. Findings from the first run of each:
  each model call takes 4-7 s (~5 s); tools take < 0.5 s; daemon echo 0.03-0.55 s; the first
  text arrives ~0.4 s before the end, so nothing is gained from streaming today. hora/dia
  spend one extra call on a `run` tool (the clock). The volume, pausa, siguiente and pc-vscode
  tools end `failed`, and pc-terminal used no tool. The bench reports 0 errors because it only
  counts protocol errors, so the catalog and PC rows do not measure a completed task yet
  (T14).
- L7 (evidence, T14): the PC permission was off during the run. jarvis-input logged `key
  denegado: sin permiso` x12 and `windows denegado: sin permiso` x3 (server.py:417-419), so
  volume, media and pc-vscode failed. There is no volume or media tool, and the agent improvised
  `pc_key XF86Audio*`. pc-terminal is refused by design (checks.py:217-238; pc-control.ts:147).
  `open` needs no permission, which is why spotify, navegador and pc-buscar worked.
- L8 (2026-11-23, second baseline with `/control on`, `-n 3`, /tmp/jarvis-baseline-2.json).
  Total median / worst, model calls, done:
  hora 11.03/12.52 (2) 3/3, dia 14.96/16.15 (2) 3/3, cuenta 5.33/5.51 (1) 3/3,
  traduci 5.13/6.11 (1) 3/3, capital 4.75/6.24 (1) 3/3, spotify 10.42/11.41 (2) 3/3,
  volumen-sube 11.20/14.78 (2) 0/3, volumen-baja 10.54/11.27 (2) 0/3, pausa 10.68/10.78 (2) 0/3,
  siguiente 12.09/13.08 (2) 0/3, navegador 11.47/13.23 (2) 3/3, pc-vscode 56.47/66.60 (4-6) 0/3,
  pc-buscar 11.40/12.24 (2) 3/3, pc-archivos 42.45/54.36 (7-8) 3/3.
  Causes from the jarvis-input journal:
  - The XF86Audio* keys go to the focused window, which was the ghostty terminal running the
    bench, so they were refused by the terminal blocklist (12 times). Media keys must not depend
    on focus (T15).
  - In pc-vscode, a `key` needed a jarvis-input confirmation, which is asked in the TUI and not
    in the bench's y/N. It went unanswered, was denied after ~30 s (3 times), and the bench shows
    wait 0. Until T11, keep the TUI visible during the bench and answer there.
  - pc-archivos takes 7-8 calls and ~42 s for an open-and-navigate task: the P2 target case.
- L9 (2026-11-23, live check of T15 after install.sh, bench `--include-pc --only catalog -n 3`,
  `/control` off): spotify 12.28/15.14 (2) 3/3, volumen-sube 10.51/12.77 (2) 3/3,
  volumen-baja 12.33/13.05 (2) 3/3, pausa 12.38/15.83 (2) 3/3, siguiente 12.75/13.24 (2) 3/3,
  navegador 14.43/14.66 (2) 3/3. pc_media fixes correctness (0/3 → 3/3). Each catalog order still
  costs ~10-15 s, two model calls of ~5-7 s each: only P1 (no model) reaches the 1.5 s goal.
- L10 (2026-11-23, user): "ya no usare openia usare models de claude". P3 compares Claude models
  (Haiku 5.5 for chat, Sonnet 5.5 for PC tasks, Opus 5.5 as reference) instead of gpt-6.1-sol;
  the OpenAI baseline (L8/L9) remains the "before" reference.
- L11 (2026-11-23, user): the daemon offers only OpenAI for now (Anthropic needs an API key; the
  Claude subscription is refused), so "hasta solucionar usemos OPENIA". P3 compares OpenAI
  models first: gpt-6.1-sol low (current), gpt-6-luna off, gpt-6.1-terra off, gpt-5.4-mini off,
  gpt-5.4-nano off. Claude models get the same bench once a key is connected.
- L12 (2026-11-23, P3 bench, `--only question -n 3`, total median s for hora/dia/cuenta/traduci/capital):
  gpt-6.1-sol low 12.26/12.99/7.11/5.41/5.77; gpt-6-luna off 13.18/13.72/4.39/5.61/6.87;
  gpt-6.1-terra off 14.19/12.26/6.71/5.47/6.64. gpt-5.4-mini off and gpt-5.4-nano off failed
  every run in ~1.2 s with "Something went wrong while answering" (probably not served by this
  account; not investigated). Conclusion: with OpenAI, turning thinking off or picking a lighter
  model gains nothing; each call costs ~5 s regardless. P3 stays open for Claude (Haiku) once a
  key is connected. Real wins remain fewer calls: P1, P2, and giving the agent the current date
  and time so hora/dia stop spending an extra call on the clock (~12 s → ~5 s).
- L13 (2026-11-24, user): "seruire usando chatgpt ya nada de claude. asi que continua con el plan".
  L10 is withdrawn: the agent stays on OpenAI (gpt-6.1-sol low). P3 closes with the L12 result;
  latency work continues with fewer calls (T10 P2 next).
- L14 (2026-11-24, T10 bench after installing PR #36, `--include-pc --only question --only pc -n 3`,
  gpt-6.1-sol low). Total median / worst, calls, done: hora 16.81/34.03 (1) 3/3, dia 16.82/27.40 (1)
  3/3, cuenta 12.32/18.10 (1), traduci 13.33/13.58 (1), capital 13.55/19.41 (1), pc-vscode
  55.40/60.29 (4-5) 3/3, pc-buscar 18.02/27.20 (2) 3/3, pc-archivos 41.65/42.09 (4) 3/3.
  Calls dropped as intended: hora/dia 2 → 1 (the clock works), pc-archivos 7-8 → 4. pc-vscode
  did not drop (4-6 → 4-5). But each call now costs ~10-13 s instead of ~5 s, including
  one-call questions with no PC tools (cuenta 5.33 → 12.32), so the totals did not improve.
  Pending: per-call timings (`--json`) to tell provider latency from a T10 side effect.
- L15 (2026-11-24, user): "eso de medicion mejor ahgamolo cuando jaime haga sus cambios. lo
  siguiente si hagamos". The per-call bench waits for P1 (T7); T11 starts now. Jaime was sent
  the P1 request by WhatsApp.
- L16 (2026-11-24, user, T11 decisions): Enter asks in "Solo chat y correo"; risky words in
  typed text: "No pregunta nunca (Recomendado)"; clear all content: "Sí, pregunta
  (Recomendado)"; close window/app (Alt+F4, Ctrl+W, Ctrl+Q): "Sí, pregunta (Recomendado)".
  Agent decisions: web chat/mail in a browser counts as chat/mail by window title, so WhatsApp
  Web or Gmail in Brave still ask on Enter; a `\n` in typed text counts as Enter; the rule
  table lives in code. Recorded as S10a.
- L17 (2026-11-24, evidence, T11): commits d4f92f6 (code+tests) and b6b2990 (docs, D23) on
  feat/confirm-by-action. Native review approved (risk+reliability, item 2) with advisories;
  independent verify PASS on S10a 1-4 and Unchanged (222 helper tests, 114 node tests). Residual
  gaps in the same intent, to harden in a follow-up commit (agent decision, within S10a):
  (a) rules see one call only: `ctrl+a` then `Delete` in the next call, `g g` then `d shift+g`,
  or `ctrl+a` then pc_type over the selection clear with no prompt; (b) typed text "ggdG" or
  ":%d" in Vim normal mode clears with no prompt; (c) the browser title is read once before
  focusing: a tab switch inside the sequence (`ctrl+Tab Return`, `ctrl+2 Return`) or a title
  change before wtype can reach web chat without a prompt; (d) more equivalents: `Tab space` to
  press Send in chat/mail, `ctrl+a KP_Delete`, `ctrl+Home ctrl+shift+End Delete`, `ctrl+F4`,
  and the niri binds `super+w`, `super+shift+e`, `ctrl+alt+Delete` (close/quit); (e) no server
  test proves the target window's title is used; e2e `words_back_to_back` ignores the reply;
  host/README.md:410 still says "las palabras de riesgo". Not changed (fail-safe or user
  choice): common words in the title pattern over-ask; web chats outside the title list
  (Google Chat, LinkedIn) do not ask.
- L18 (2026-11-24, desktop e2e `host/e2e/run.sh`, run by the user): first run on pi-confirm
  16/17. Every T11 case passed (clears asked 5/5 in Vim plus ctrl+a Delete in the browser;
  Return on a plain page, the "sin borrar" intent and typing "borrar todo, enviar y pagar" did
  not ask). The one failure was "vscode+vim: key 'i' then type 'Hola mundo, … ’ — …'":
  "characters typed on non-character keycodes (key/code): Meta/MetaLeft" (typing keycode
  slots; slots.py is unchanged by T11). Rerun: pi-comp (base) 14/14 and pi-confirm 17/17, the
  same case passing on both. The failure is intermittent, not caused by T11; watch it in later
  runs.
- L19 (2026-11-24, user): "dale con los 3 primeros pasos, ia local luego": T5 (STT CPU
  warning), T13 (cleanup), and the T11 follow-up (T16) now; T12 later.
- L20 (2026-11-24, desktop e2e on a05a8fe, run by the user): 17 passed, 0 failed in 35 s.
  Clears asked 5/5 in Vim plus ctrl+a Delete in the browser; Return on a plain page, the "sin
  borrar" intent and typing "borrar todo, enviar y pagar" did not ask. The intermittent
  MetaLeft typing failure (L18) did not reappear.
- L21 (2026-11-25, user): "pero hagamos nosotros todo lo de merge, hazlo en orden y resuleve
  conflictos", then "Sí, todos hasta main". Every open PR was merged to main without Jaime's
  review of #13 and #33-#38: #32 822f551 → #31 9352cbe → #30 d2eeca2 (out of draft) → #13
  fcd8958 → #38 6432d71 (retargeted to main) → #37 dedbe60 → #36 5833915 → #35 66f4116 → #34
  55696cc → #33 df865c3. The only conflict was #13 against Piper in `backend/app/main.py` and
  `backend/README.md`, resolved in e3e182f; that also replaced the README link pinned to
  `blob/036a6d1` (S2) with the same-file anchor. Native review of the #13 range approved
  (lineage review-4c361318ab958e14) with three non-blocking findings, now S13. Independent
  verify PASS on main df865c3: backend 72 passed, 7 skipped; CI green on main after each merge.
- L22 (2026-11-25, user): "armame el plan que puedas hacer en autmotico", then "dale". Approved
  automatic plan: record the merges here, harden STT (S13, T17) in one small PR, clean up
  merged branches and worktrees (T18). Checked against main: the bench already flags a run that
  did not do its job (T14), so no code is left there. Not automatic: the T14 baseline re-run
  (model calls and the user's desktop), T9 (contract decision), pi-arch's unpushed commits.
  PRs stay open for the user to merge.
- L23 (2026-11-25, evidence, T17): independent verify on 26461da (Python 3.14.10): PASS on
  S13.1-S13.4. Differential against df865c3: a response sent in pieces over ~3 s with a 1.0 s
  limit now raises `WhisperServerTimeout` at 1.00 s (before: success after 2.97 s), and
  `/converse` then answers 502 with one `turn_error` and no `turn_done`; outer cancellation is
  not swallowed. Two side effects nobody asked for, neither harmful: a built-in `TimeoutError`
  from a custom transport now maps to `WhisperServerTimeout` (`whisper_server.py:102`), and
  `--runs x` reports "must be an integer of 1 or more" instead of argparse's "invalid int
  value". `inf` is accepted (review advisory R3-002) and ` 5 ` parses as 5.0, as before. Not
  run: the probe with a real Piper voice (run twice with a stand-in: exit 0 both times), and a
  real whisper-server.
- L24 (2026-11-29, user: "armame un plan que puyedes continuar en automatico", then "Hasta
  merge a main"): R3-002 closed. `JARVIS_STT_TIMEOUT_S` now rejects non-finite values (`inf`,
  `-inf`, `nan`) with the same error naming the variable and the value; RED observed on `inf`,
  backend 87 passed, 7 skipped. T10 ticked (code in main; its re-bench stays with T4/T14).
  Stale checkboxes in `odd/tasks/s2-round2.md` (T6, T7, T10, T12-T14, T16-T24) ticked with the
  PR that landed each; T15 (cursor) stays open without a spec.

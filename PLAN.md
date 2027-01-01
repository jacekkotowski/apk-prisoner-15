# Prisoner 15: status and plan

For a stressed person who used to be fit. The aim is that he keeps coming back: the app shows the comeback, forgives a missed day, and never becomes one more demand.

## Status: v1.5.0 (works together with Calm Strength and Calm Run on a Garmin watch; v1.4.2: every-second-day training progresses, strong never less than normal, no session clock on the set screen, squats finished by a tap anywhere; v1.4.1: no clock or open end in any set, squat voice off by default; v1.4.0: one-sided exercises off by default, new repetition planning, larger text; v1.3.1: quieter Record and Setup screens; v1.3.0: every push-up set normal by default, switch to uneven)

Done: rounds 3 to 6 chosen in Setup (odd allowed), exhausted and Sunday as 2 easy rounds that move nothing, strong = one more round, time fitted with a learned pace and 30 s heavy rests, capacity earned on moderate days only and lowered after short sessions or a break, a 90 s guided joint warm-up with our own drawings and voice, the setup sentence on the rest screen, a kinder message line (missed day, Sunday, evening), an optional evening reminder, and on the Run tab: 3-minute warm-up walk, a new plan at 30/30 for 20 minutes, two-tap Stop and Discard, Stop in the notification, a run that ended without Stop restored as Run done, a shorter setup screen with Adjust folded, a battery hint, a notification permission request on the first visit. State v 3; backups v 1-3 load. The review is in `docs/review-2026-11-29.md`.

Not confirmed on a phone: everything new above, especially all the run changes (timer progress, notification Stop, restore after the app is killed, warm-up walk cue), the warm-up voice and drawings, the evening reminder, the migration of the real history (rounds 2 becomes 3).

## v1.4.0: what the planning review found

Simulated over 8 weeks from 22 push-ups (`engine.js` before and after). Before: 22 → 46 for somebody who only ever does what is asked, because light days also raised the numbers; missing every target changed nothing; 30 days off changed nothing; Tuesday-Thursday-Saturday training was always light. After: 22 → 30, down after two short sessions, 70% after 30 days off, moderate and light by what was done. The factors are ours, from general training practice, not from the book.

## v0.6 "Eyes-free" (done)

Spoken cues in Strength: 3, 2, 1 at the end of the warm-up; on each set the round (first set of a round), exercise, side and target; "Rest."; "Done."; the second side of a pair is short ("Right hand. 8."). One tension cue per set on screen, spoken once per exercise per session. Setup has "Voice in workout". Over your music, which is only lowered while the voice speaks. Without an installed English voice it stays silent and the beeps remain.

Cue wording is ours, from general knowledge of the book's techniques, not checked against the book.

## Open now

1. **Phone test** with `docs/run-test.md` (run) and a normal week of sessions (warm-up, rest drawings, rounds cut message, evening reminder). What breaks decides the next build.
2. **Before installing 1.2.0 over an older build:** save a backup in the old version (Setup, Save backup). v1.1.0 and v1.2.0 are published as GitHub Releases.

## Later, only if the owner asks

- 1-2-3 ladders on the light days (cut in v1.1.0).
- Walking and running detection with the step sensor (cut in v1.1.0; it needed the physical-activity permission and its running threshold was a guess).
- 5 km goal on the Run tab; GPS distance and pace (adds the location permission; the steps estimate is what exists now).
- Camera squat counting.

## Not planned

Breathing or meditation screens, badges, points, sharing, more exercises, more settings, anything that punishes a missed day, static back exercises.

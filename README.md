# coach-loop

A multi-step agentic workflow for [aitrainingplan.app](https://aitrainingplan.app). It turns an athlete's goals, history, and availability into next week's training plan through three steps. An LLM generates, deterministic code validates and repairs, a publisher renders.

Built for the Flywheel Sr Agentic Engineer assessment, inside the 40-minute window.

## The pipeline

```
athlete.json ──▶ generate ──▶ validate ──▶ publish
                    ▲             │
                    └── errors ───┘  (verbatim, max 3 attempts)
```

1. **Generate.** Node shells out to headless Claude (`claude -p`, Sonnet) with the athlete profile and a strict JSON contract for the week.
2. **Validate.** Plain code, no LLM. Schema shape, one session per day, at least one rest day, no consecutive hard days, sessions only on available days, and a weekly volume ramp cap of +10% computed from the athlete's own 4-week history. On failure the exact validator errors (with computed numbers) are appended to the generator prompt and it retries. After 3 failed attempts the pipeline refuses to publish rather than ship a bad plan.
3. **Publish.** Deterministic renderers write `plan.json`, an `.ics` calendar, and the weekly email markdown. No LLM between the validated plan and the user.

Every attempt's raw model output and every validator verdict land in `out/run.log`, committed.

## Why the ablation flag exists

Early runs all passed on attempt 1, which looked like success but meant the safety mechanism had never executed. The raw outputs showed why. The model was restating the ramp rule in its own `coach_note` (see `out/plan.json`), so green runs were proving prompt compliance, not gate correctness.

`PROMPT_RULES=off` strips the hard rules from the prompt, leaving only the athlete's stated wishes. Run against `athlete-aggressive.json` (an impatient first-time marathoner demanding 55km weeks), the generator produced 40.0km against a 39.6km cap. The validator caught it, fed the error back, and attempt 2 converged under the cap. That trace is preserved in `out-ablation/`.

The rule this encodes is that safety has to live in a gate that measures the artifact, not in the prompt. The prompt makes the happy path cheap; the validator makes the bad path impossible.

## Run it

Requires Node 22+ and the Claude Code CLI (logged in).

```
node pipeline.mjs                                             # default athlete
ATHLETE_FILE=athlete-aggressive.json node pipeline.mjs        # pushy profile
PROMPT_RULES=off ATHLETE_FILE=athlete-aggressive.json node pipeline.mjs   # exercise the repair loop
```

## Not built (yet)

The adaptation half. Completed-workout logs should flow back in so next week's generation adjusts to what actually happened, and a CI eval set of athlete profiles should regression-test prompt changes against validator reject rates.

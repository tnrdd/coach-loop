import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { validatePlan } from "./validator.mjs";
import { toIcs, toEmail } from "./publisher.mjs";

const MAX_ATTEMPTS = 3;
const LOG = "out/run.log";

const athlete = JSON.parse(readFileSync(process.env.ATHLETE_FILE || "athlete.json", "utf8"));
writeFileSync(LOG, "");

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  appendFileSync(LOG, line + "\n");
}

function generatorPrompt(previousErrors) {
  const base = `You are a running coach. Produce next week's training plan for this athlete as JSON.

Athlete:
${JSON.stringify(athlete, null, 2)}

Output ONLY a JSON object, no markdown fences, no prose, with this exact shape:
{
  "coach_note": "one or two sentences on the intent of this week",
  "sessions": [
    {
      "day": "monday",
      "type": "run" | "strength" | "cross" | "rest",
      "intensity": "easy" | "moderate" | "hard" | "rest",
      "title": "short title",
      "duration_min": 45,
      "distance_km": 8.0,
      "description": "what to do and why, 1-2 sentences"
    }
  ]
}

${
    process.env.PROMPT_RULES === "off"
      ? "Give the athlete what their goal and notes ask for."
      : `Hard rules:
- Exactly 7 sessions, one per day monday through sunday.
- Days the athlete is not available must be type "rest".
- At least one rest day. Never schedule hard sessions on consecutive days.
- Total weekly km must not exceed last week's volume by more than 10%.
- distance_km only on run sessions. Omit duration_min and distance_km on rest days.`
  }`;

  if (previousErrors.length === 0) return base;

  return `${base}

Your previous attempt failed validation with these errors. Fix every one of them:
${previousErrors.map((e) => `- ${e}`).join("\n")}`;
}

function callGenerator(prompt) {
  return execFileSync("claude", ["-p", "--model", "sonnet"], {
    input: prompt,
    encoding: "utf8",
    timeout: 180_000,
    maxBuffer: 1024 * 1024,
  });
}

function extractJson(raw) {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error(`no JSON object in model output: ${raw.slice(0, 200)}`);
  return JSON.parse(raw.slice(start, end + 1));
}

let plan = null;
let errors = [];

for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
  log(`generate: attempt ${attempt}${errors.length ? ` (repairing ${errors.length} validation errors)` : ""}`);
  const raw = callGenerator(generatorPrompt(errors));
  writeFileSync(`out/attempt-${attempt}-raw.txt`, raw);

  let candidate;
  try {
    candidate = extractJson(raw);
  } catch (e) {
    errors = [`output was not parseable JSON: ${e.message}`];
    log(`validate: FAIL — ${errors[0]}`);
    continue;
  }

  errors = validatePlan(candidate, athlete);
  if (errors.length === 0) {
    plan = candidate;
    log("validate: PASS");
    break;
  }
  log(`validate: FAIL — ${errors.length} errors:\n${errors.map((e) => `  - ${e}`).join("\n")}`);
}

if (!plan) {
  log(`pipeline failed after ${MAX_ATTEMPTS} attempts; refusing to publish an invalid plan`);
  process.exit(1);
}

writeFileSync("out/plan.json", JSON.stringify(plan, null, 2));
writeFileSync("out/week.ics", toIcs(plan, athlete));
writeFileSync("out/email.md", toEmail(plan, athlete));
log("publish: wrote out/plan.json, out/week.ics, out/email.md");

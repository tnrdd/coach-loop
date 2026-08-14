const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const TYPES = ["run", "strength", "cross", "rest"];
const INTENSITIES = ["easy", "moderate", "hard", "rest"];
const MAX_WEEKLY_RAMP = 1.10;

export function validatePlan(plan, athlete) {
  const errors = [];

  if (!plan || typeof plan !== "object") return ["plan is not a JSON object"];
  if (!Array.isArray(plan.sessions)) return ["plan.sessions is not an array"];

  if (plan.sessions.length !== 7) {
    errors.push(`expected 7 sessions (one per day), got ${plan.sessions.length}`);
  }

  const seenDays = new Set();
  for (const s of plan.sessions) {
    if (!DAYS.includes(s.day)) errors.push(`invalid day "${s.day}"`);
    else if (seenDays.has(s.day)) errors.push(`duplicate day "${s.day}"`);
    else seenDays.add(s.day);

    if (!TYPES.includes(s.type)) errors.push(`${s.day}: invalid type "${s.type}"`);
    if (!INTENSITIES.includes(s.intensity)) errors.push(`${s.day}: invalid intensity "${s.intensity}"`);
    if (s.type === "rest" && s.intensity !== "rest") errors.push(`${s.day}: rest session must have intensity "rest"`);
    if (s.type !== "rest") {
      if (typeof s.duration_min !== "number" || s.duration_min < 10 || s.duration_min > 180) {
        errors.push(`${s.day}: duration_min must be a number between 10 and 180, got ${s.duration_min}`);
      }
      if (typeof s.title !== "string" || s.title.length === 0) errors.push(`${s.day}: missing title`);
      if (typeof s.description !== "string" || s.description.length === 0) errors.push(`${s.day}: missing description`);
    }
    if (s.type === "run" && (typeof s.distance_km !== "number" || s.distance_km <= 0)) {
      errors.push(`${s.day}: run session needs a positive distance_km`);
    }
  }

  const restDays = plan.sessions.filter((s) => s.type === "rest").length;
  if (restDays < 1) errors.push("plan has no rest day");

  const unavailable = plan.sessions.filter(
    (s) => s.type !== "rest" && !athlete.available_days.includes(s.day)
  );
  for (const s of unavailable) {
    errors.push(`${s.day}: athlete is not available, must be a rest day`);
  }

  const ordered = DAYS.map((d) => plan.sessions.find((s) => s.day === d)).filter(Boolean);
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i].intensity === "hard" && ordered[i - 1].intensity === "hard") {
      errors.push(`${ordered[i].day}: two hard sessions in a row (${ordered[i - 1].day} is already hard)`);
    }
  }

  const weeklyKm = plan.sessions.reduce((sum, s) => sum + (s.distance_km || 0), 0);
  const lastWeekKm = athlete.weekly_km_last_4_weeks.at(-1);
  const cap = Math.round(lastWeekKm * MAX_WEEKLY_RAMP * 10) / 10;
  if (weeklyKm > cap) {
    errors.push(
      `weekly volume ${weeklyKm.toFixed(1)}km exceeds ramp cap of ${cap}km (last week was ${lastWeekKm}km, max +10%)`
    );
  }

  return errors;
}

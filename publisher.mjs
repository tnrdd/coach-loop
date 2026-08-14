const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

function dateForDay(weekStart, day) {
  const start = new Date(`${weekStart}T00:00:00Z`);
  const offset = DAYS.indexOf(day);
  const d = new Date(start);
  d.setUTCDate(start.getUTCDate() + offset);
  return d;
}

function icsDate(d, hour) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(hour)}0000Z`;
}

export function toIcs(plan, athlete) {
  const events = plan.sessions
    .filter((s) => s.type !== "rest")
    .map((s) => {
      const d = dateForDay(athlete.week_start, s.day);
      const endHour = 7 + Math.ceil(s.duration_min / 60);
      return [
        "BEGIN:VEVENT",
        `UID:${athlete.week_start}-${s.day}@coach-loop`,
        `DTSTART:${icsDate(d, 7)}`,
        `DTEND:${icsDate(d, endHour)}`,
        `SUMMARY:${s.title}`,
        `DESCRIPTION:${s.description.replace(/\n/g, "\\n")}`,
        "END:VEVENT",
      ].join("\r\n");
    });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//coach-loop//EN",
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function toEmail(plan, athlete) {
  const weeklyKm = plan.sessions.reduce((sum, s) => sum + (s.distance_km || 0), 0);
  const lines = plan.sessions.map((s) => {
    if (s.type === "rest") return `- **${cap(s.day)}** — Rest`;
    const dist = s.distance_km ? ` · ${s.distance_km}km` : "";
    return `- **${cap(s.day)}** — ${s.title} (${s.duration_min}min${dist})\n  ${s.description}`;
  });

  return [
    `Subject: Your week of ${athlete.week_start} — ${weeklyKm.toFixed(0)}km toward ${athlete.goal}`,
    "",
    `Hi ${athlete.name},`,
    "",
    `Here is your plan for the week. ${plan.coach_note || ""}`.trim(),
    "",
    ...lines,
    "",
    "Log each workout as you complete it and next week's plan will adapt.",
    "",
  ].join("\n");
}

function cap(s) {
  return s[0].toUpperCase() + s.slice(1);
}

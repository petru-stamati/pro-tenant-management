export function formatEUR(amount: number | string) {
  const n = typeof amount === "string" ? Number(amount) : amount;
  return `€${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export function formatRON(amount: number | string) {
  const n = typeof amount === "string" ? Number(amount) : amount;
  return `${n.toLocaleString(undefined, { maximumFractionDigits: 2 })} lei`;
}

export const dateFormatter = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });

export function daysUntil(date: string | Date) {
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000);
}

// ── Tasks & Maintenance redesign ─────────────────────────────────────────

const ROMAN_NUMERAL = /^[IVXL]+$/;

/** Turns SHOUTED words into Title Case and leaves everything else (codes like "S02", "II") alone. */
function unshout(part: string) {
  return part.replace(/\p{L}+/gu, (word) =>
    word.length > 1 && word === word.toUpperCase() && !ROMAN_NUMERAL.test(word) ? word[0] + word.slice(1).toLowerCase() : word,
  );
}

/** "NEW CONFORT CITY — Ap 601" → "New Confort City · Ap 601". Display only — the stored name is untouched. */
export function formatApartment(name: string | null | undefined) {
  if (!name) return "General";
  return name.split(/\s+[—–-]\s+/).map(unshout).join(" · ");
}

/** Separates a trailing flat number ("… Ap 502") from the rest of the name. */
export function splitUnit(name: string | null | undefined) {
  const full = formatApartment(name);
  const match = full.match(/^(.+?)(?:\s*[·,]\s*|\s+)((?:ap|apt)\.?\s*\d+\w*)$/i);
  return match ? { building: match[1], unit: match[2] } : { building: full, unit: null };
}

/** For narrow lines that get cut off: lead with the part that differs between neighbours. */
export function unitFirst(name: string | null | undefined) {
  const { building, unit } = splitUnit(name);
  return unit ? `${unit} · ${building}` : building;
}

/** "475.00 RON" — always two decimals, for Tasks and the maintenance screens. */
export function formatMoneyRON(amount: number | string) {
  return `${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RON`;
}

const shortDateFormatter = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" });

/** "02 Aug" */
export function shortDate(date: string | Date) {
  return shortDateFormatter.format(new Date(date));
}

/** Whole calendar days from `from` to `to`, ignoring the time of day. */
export function calendarDaysBetween(from: string | Date, to: string | Date = new Date()) {
  const a = new Date(from);
  const b = new Date(to);
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000,
  );
}

const OVERDUE_AFTER_DAYS = 30;

/** How long something has been open: "108 d" + "since 02 Aug", flagged once it passes 30 days. */
export function taskAge(createdAt: string | Date) {
  const days = Math.max(0, calendarDaysBetween(createdAt));
  return { days, label: `${days} d`, since: `since ${shortDate(createdAt)}`, overdue: days > OVERDUE_AFTER_DAYS };
}

/** "in 18 days" / "today" / "3 days ago" */
export function relativeDays(date: string | Date) {
  const days = calendarDaysBetween(new Date(), date);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

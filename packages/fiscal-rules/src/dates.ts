const civilDate = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/u;
const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function leap(year: number) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function isCivilDate(value: unknown): value is string {
  if (typeof value !== "string" || !civilDate.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8));
  const maxDay = month === 2 && leap(year) ? 29 : monthLengths[month - 1];
  return year > 0 && maxDay !== undefined && day > 0 && day <= maxDay;
}

export function anniversaries(date: string, years: number): readonly [string, string] {
  const year = Number(date.slice(0, 4)) + years;
  const prefix = String(year).padStart(4, "0");
  if (date.endsWith("-02-29") && !leap(year)) return [`${prefix}-02-28`, `${prefix}-03-01`];
  const anniversary = prefix + date.slice(4);
  return [anniversary, anniversary];
}

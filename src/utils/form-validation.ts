// Keep these rules aligned with the backend DTOs and phone normalization.
export function isValidUzbekPhone(value: string): boolean {
  return normalizeUzbekPhone(value) !== null;
}

export function normalizeUzbekPhone(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 7 || trimmed.length > 32) return null;
  const digits = trimmed.replace(/[\s()-]/g, "").replace(/^\+/, "");
  const national = digits.startsWith("998") ? digits : `998${digits.replace(/^0/, "")}`;
  return /^998\d{9}$/.test(national) ? `+${national}` : null;
}

export function isValidChildName(value: string): boolean {
  const parts = value.trim().split(/\s+/);
  return Boolean(parts[0]) && parts[0].length <= 100 && parts.slice(1).join(" ").length <= 100;
}

export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

import { useState, useEffect } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNow, differenceInYears, parseISO, isValid, isToday, isYesterday } from 'date-fns';
import { uz } from 'date-fns/locale';

// ─── Class Name Utility ───────────────────────────────────

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ─── Currency Formatting ──────────────────────────────────

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('uz-UZ', {
    style: 'currency',
    currency: 'UZS',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);
}

export function formatCurrencyCompact(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(1)} mlrd so'm`;
  }
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)} mln so'm`;
  }
  if (amount >= 1_000) {
    return `${(amount / 1_000).toFixed(0)} ming so'm`;
  }
  return `${amount.toLocaleString('uz-UZ')} so'm`;
}

export function formatAmount(amount: number): string {
  return new Intl.NumberFormat('uz-UZ').format(amount);
}

// ─── Safe Date Helper ─────────────────────────────────────

function toValidDate(date: string | Date | undefined | null): Date | null {
  if (!date) return null;
  const d = typeof date === 'string' ? parseISO(date) : date;
  return isValid(d) ? d : null;
}

// ─── Date Formatting ─────────────────────────────────────

export const CENTER_TIME_ZONE = 'Asia/Tashkent';

function getCenterTimeParts(d: Date): { dateKey: string; time: string } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: CENTER_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value ?? '';
    const m = parts.find((p) => p.type === 'month')?.value ?? '';
    const day = parts.find((p) => p.type === 'day')?.value ?? '';
    const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
    if (y && m && day) {
      return { dateKey: `${y}-${m}-${day}`, time: `${hour}:${minute}` };
    }
  } catch {
    /* Fallback to local formatting */
  }
  return { dateKey: format(d, 'yyyy-MM-dd'), time: format(d, 'HH:mm') };
}

export function getCenterDateString(date: string | Date = new Date()): string {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    return date.trim();
  }
  const d = toValidDate(date);
  if (!d) return '';
  return getCenterTimeParts(d).dateKey;
}

export function formatDate(date: string | Date | undefined | null): string {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    const [y, m, d] = date.trim().split('-');
    return `${d}.${m}.${y}`;
  }
  const d = toValidDate(date);
  if (!d) return '—';
  const [y, m, day] = getCenterTimeParts(d).dateKey.split('-');
  return `${day}.${m}.${y}`;
}

export function formatDateTime(date: string | Date | undefined | null): string {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    return formatDate(date);
  }
  const d = toValidDate(date);
  if (!d) return '—';
  const { dateKey, time } = getCenterTimeParts(d);
  const [y, m, day] = dateKey.split('-');
  return `${day}.${m}.${y} ${time}`;
}

export function formatRelativeTime(date: string | Date | undefined | null): string {
  const d = toValidDate(date);
  if (!d) return '—';
  const todayKey = getCenterDateString(new Date());
  const yesterdayKey = getCenterDateString(new Date(Date.now() - 86_400_000));
  const { dateKey, time } = getCenterTimeParts(d);
  if (dateKey === todayKey || isToday(d)) {
    return formatDistanceToNow(d, { addSuffix: true, locale: uz });
  }
  if (dateKey === yesterdayKey || isYesterday(d)) {
    return `Kecha, ${time}`;
  }
  const [y, m, day] = dateKey.split('-');
  return `${day}.${m}.${y} ${time}`;
}

export function calculateAge(dateOfBirth: string | undefined | null): number {
  const d = toValidDate(dateOfBirth);
  if (!d) return 0;
  return differenceInYears(new Date(), d);
}

export function formatAge(dateOfBirth: string | undefined | null): string {
  if (!dateOfBirth) return '—';
  const age = calculateAge(dateOfBirth);
  if (age === 0) return 'Chaqaloq';
  if (age === 1) return '1 yosh';
  return `${age} yosh`;
}

// ─── String Utilities ─────────────────────────────────────

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

// ─── Color Utilities ──────────────────────────────────────

export function getAvatarColor(name: string): string {
  const colors = [
    'bg-brand-100 text-brand-700',
    'bg-sage-100 text-sage-700',
    'bg-gold-100 text-gold-700',
    'bg-warm-200 text-warm-800',
    'bg-blue-100 text-blue-700',
    'bg-rose-100 text-rose-700',
  ];
  const index = name.charCodeAt(0) % colors.length;
  return colors[index];
}

export function getEntityStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    ACTIVE: 'Faol',
    INACTIVE: 'Nofaol',
    ARCHIVED: 'Arxivlangan',
  };
  return labels[status] ?? status;
}


export function getPaymentMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    CASH: 'Naqd',
    CARD: 'Karta',
    TRANSFER: "Bank o'tkazma",
  };
  return labels[method] ?? method;
}

export function getRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    SUPER_ADMIN: 'Bosh Admin',
    ADMIN: 'Admin',
    SPECIALIST: 'Mutaxassis',
    PARENT: 'Ota-ona',
  };
  return labels[role] ?? role;
}

export function getEntityStatusColor(status: string): string {
  const colors: Record<string, string> = {
    ACTIVE: 'bg-green-100 text-green-700 border-green-200',
    INACTIVE: 'bg-warm-200 text-warm-700 border-warm-300',
    ARCHIVED: 'bg-gray-100 text-gray-500 border-gray-200',
  };
  return colors[status] ?? 'bg-gray-100 text-gray-700';
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ─── Sort Utilities ───────────────────────────────────────

export function sortBy<T>(
  arr: T[],
  key: keyof T,
  order: 'asc' | 'desc' = 'asc'
): T[] {
  return [...arr].sort((a, b) => {
    const aVal = a[key];
    const bVal = b[key];
    if (aVal === bVal) return 0;
    if (aVal === null || aVal === undefined) return 1;
    if (bVal === null || bVal === undefined) return -1;
    const result = aVal < bVal ? -1 : 1;
    return order === 'asc' ? result : -result;
  });
}

// ─── Pagination Utility ──────────────────────────────────

export function paginate<T>(arr: T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize;
  return arr.slice(start, start + pageSize);
}

// ─── Secure Password Generator ───────────────────────────

/**
 * Generates a cryptographically strong password meeting backend criteria:
 * - At least 12 characters (default: 14)
 * - Uppercase, lowercase, numbers, and special characters
 */
export function generateStrongPassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%^&*';
  const all = upper + lower + digits + special;

  const getRandomChar = (charset: string) => {
    const randomBuffer = new Uint32Array(1);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(randomBuffer);
      return charset[randomBuffer[0] % charset.length];
    }
    return charset[Math.floor(Math.random() * charset.length)];
  };

  // Ensure at least one of each required class
  const chars = [
    getRandomChar(upper),
    getRandomChar(lower),
    getRandomChar(digits),
    getRandomChar(special),
  ];

  while (chars.length < length) {
    chars.push(getRandomChar(all));
  }

  // Shuffle array using Fisher-Yates
  for (let i = chars.length - 1; i > 0; i--) {
    const randomBuffer = new Uint32Array(1);
    let j = 0;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(randomBuffer);
      j = randomBuffer[0] % (i + 1);
    } else {
      j = Math.floor(Math.random() * (i + 1));
    }
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}

// ─── Responsive Breakpoint Hook ───────────────────────────

export function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < breakpoint;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const check = () => {
      setIsMobile(window.innerWidth < breakpoint);
    };

    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [breakpoint]);

  return isMobile;
}

/**
 * Normalizes Uzbek text for resilient searching across apostrophe variants
 * (' vs ‘ vs ’ vs ʻ vs `) and case.
 */
export function normalizeUzbekSearch(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/['‘’ʻ`´]/g, "'")
    .trim();
}

/**
 * Safely handles phone clicks without triggering browser's native desktop application prompt.
 * Copies phone to clipboard and triggers in-app toast, opening dialer on real mobile devices.
 */
export function handlePhoneAction(
  e: React.MouseEvent,
  phone: string,
  addToast?: (toast: { type: 'success' | 'info'; title: string; description?: string }) => void
) {
  e.preventDefault();
  e.stopPropagation();

  if (!phone) return;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(phone).catch(() => {});
  }

  const isRealMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (isRealMobile) {
    window.location.href = `tel:${phone}`;
  }

  if (addToast) {
    addToast({
      type: 'info',
      title: "Telefon raqam nusxalandi",
      description: `${phone} buferga nusxalandi`,
    });
  }
}


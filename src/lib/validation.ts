import { wedding } from '../config/wedding';

const limits = wedding.guestbook;

// Same rules as private.guestbook_before_insert() in the database, which has the final word.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;
const INVISIBLE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const LINK =
  /(https?:|\/\/|www\.|[a-z0-9-]+\.(com|net|org|info|biz|io|co|me|dz|fr|ly|xyz|online|site|shop|store|top|link|click|app|dev|ru|cn|tk|gg|tv|cc|uk|de|ma|tn)(?![a-z0-9]))/i;

const strip = (value: string) =>
  value.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(CONTROL, '').replace(INVISIBLE, '');

export function cleanName(value: string): string {
  return strip(value).replace(/\s+/g, ' ').trim();
}

export function cleanMessage(value: string): string {
  const lines = strip(value)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .split('\n');
  if (lines.length <= limits.maxLines) return lines.join('\n');
  const rest = lines
    .slice(limits.maxLines - 1)
    .filter(Boolean)
    .join(' ');
  return [...lines.slice(0, limits.maxLines - 1), rest].join('\n');
}

/** Counts like PostgreSQL char_length: by code point, not UTF-16 unit. */
export const countChars = (value: string) => [...value].length;

export const hasLink = (value: string) => LINK.test(value);

export function nameError(value: string): string | null {
  const name = cleanName(value);
  const length = countChars(name);
  if (length === 0) return 'اكتب اسمك من فضلك.';
  if (length < limits.nameMin)
    return `الاسم قصير، اكتب ${limits.nameMin === 2 ? 'حرفين' : `${limits.nameMin} أحرف`} على الأقل.`;
  if (length > limits.nameMax) return `الاسم طويل، الحد الأقصى ${limits.nameMax} حرفًا.`;
  if (hasLink(name)) return 'لا يمكن وضع روابط في الاسم.';
  return null;
}

export function messageError(value: string): string | null {
  const message = cleanMessage(value);
  const length = countChars(message);
  if (length === 0) return 'اكتب رسالة التهنئة من فضلك.';
  if (length < limits.messageMin) return `الرسالة قصيرة، اكتب ${limits.messageMin} أحرف على الأقل.`;
  if (length > limits.messageMax) return `الرسالة طويلة، الحد الأقصى ${limits.messageMax} حرف.`;
  if (hasLink(message)) return 'لا يمكن وضع روابط في الرسالة.';
  return null;
}

/** True when the form was filled by a script: hidden field touched, or sent faster than a human can type. */
export function looksAutomated(input: { honeypot: string; shownAt: number; now: number }): boolean {
  return input.honeypot.trim() !== '' || input.now - input.shownAt < limits.minFillMs;
}

export function passwordError(
  password: string,
  confirm: string,
  min: number = wedding.admin.minPasswordLength,
): string | null {
  if (countChars(password) < min) return `كلمة المرور قصيرة، اكتب ${min} حرفًا على الأقل.`;
  if (password !== confirm) return 'كلمتا المرور غير متطابقتين.';
  return null;
}

/** 0 (weak) to 3 (strong). Length matters most, then variety. */
export function passwordStrength(password: string): 0 | 1 | 2 | 3 {
  const length = countChars(password);
  if (length < wedding.admin.minPasswordLength || new Set(password).size < 6) return 0;
  const kinds = [/[a-z\u0600-\u06FF]/, /[A-Z]/, /\d/, /[^A-Za-z0-9\u0600-\u06FF]/].filter((r) =>
    r.test(password),
  ).length;
  if (length >= 16 && kinds >= 3) return 3;
  return kinds >= 3 || length >= 16 ? 2 : 1;
}

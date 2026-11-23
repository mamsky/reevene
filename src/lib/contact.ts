export const CONTACT_NAME_MAX = 80;
export const CONTACT_MESSAGE_MAX = 1000;

/** Same shape the settings form enforces: international digits, no `+` or spaces. */
const WA_NUMBER = /^[1-9]\d{7,14}$/;

/**
 * A contact form is a public input surface, so both fields are normalised
 * before they reach a URL. Names collapse to one line because they end up in a
 * mail subject, where a newline would let a visitor forge extra headers.
 */
export function normalizeContactName(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, CONTACT_NAME_MAX);
}

export function normalizeContactMessage(value: string): string {
  return value.trim().slice(0, CONTACT_MESSAGE_MAX);
}

export function isContactFormReady(name: string, message: string): boolean {
  return normalizeContactName(name).length > 0 && normalizeContactMessage(message).length > 0;
}

export type ContactMessageInput = {
  brand: string;
  name: string;
  message: string;
};

export function buildContactMessage(input: ContactMessageInput): string {
  const name = normalizeContactName(input.name);
  const message = normalizeContactMessage(input.message);

  return `Halo ${input.brand}, saya ${name}.\n\n${message}`;
}

/**
 * The embed URL is admin-controlled and rendered into an `src`, so it is
 * validated against an allowlist instead of being trusted: https only, a
 * google.<tld> host, and the `/maps/embed` path.
 */
const MAPS_HOST = /^(?:www\.)?google\.[a-z]{2,}(?:\.[a-z]{2,})?$/;
const MAPS_PATH = "/maps/embed";
const CONTROL_OR_SPACE = /[\u0000-\u0020\u007f]/;

export function isSafeMapsEmbedUrl(value: string | null | undefined): value is string {
  if (!value || value !== value.trim() || CONTROL_OR_SPACE.test(value)) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  if (!MAPS_HOST.test(parsed.hostname)) return false;

  return parsed.pathname.startsWith(MAPS_PATH);
}

/** Display text stays human-formatted; only the href is reduced to dialable characters. */
export function telHref(display: string | null | undefined): string | null {
  if (!display) return null;

  const digits = display.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");

  return digits.replace(/\D/g, "").length > 0 ? `tel:${digits}` : null;
}

export type ContactLinkInput = ContactMessageInput & {
  waNumber: string;
};

export function buildContactWhatsAppLink(input: ContactLinkInput): string | null {
  const number = input.waNumber.trim();
  if (!WA_NUMBER.test(number)) return null;

  return `https://wa.me/${number}?text=${encodeURIComponent(buildContactMessage(input))}`;
}

export type ContactMailInput = ContactMessageInput & {
  email: string | null | undefined;
};

export function buildContactMailtoLink(input: ContactMailInput): string | null {
  const email = input.email?.trim();
  if (!email || !email.includes("@")) return null;

  const name = normalizeContactName(input.name);
  const subject = name ? `Pesan dari ${name}` : `Pesan untuk ${input.brand}`;
  const body = `${buildContactMessage(input)}\n\n— ${name || "Pengunjung"}`;

  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

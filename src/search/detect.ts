export type Kind =
  | "email"
  | "phone"
  | "ip"
  | "domain"
  | "vin"
  | "hash"
  | "tiktok_link"
  | "instagram_link"
  | "discord_id"
  | "username"
  | "name";

export type Candidate = { kind: Kind; value: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6 = /^[0-9a-f:]+$/i;
const HASH_LENGTHS = new Set([32, 40, 64, 128]);
const HEX = /^[0-9a-f]+$/i;
const FORMATTED_PHONE = /^\+?[\d\s().-]+$/;
const DIGITS = /^\d+$/;
const VIN = /^[A-HJ-NPR-Z0-9]{17}$/i;
const DOMAIN = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const USERNAME = /^[A-Za-z0-9_.-]{2,39}$/;
const PERSON_NAME = /^\p{L}[\p{L}'.-]*(\s+\p{L}[\p{L}'.-]*)+$/u;

function fromUrl(text: string): Candidate[] | null {
  if (!/^(https?:\/\/|www\.)/i.test(text)) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const isHost = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (isHost("tiktok.com")) return [{ kind: "tiktok_link", value: text }];
  if (isHost("instagram.com")) return [{ kind: "instagram_link", value: text }];
  return [{ kind: "domain", value: host }];
}

export function detect(input: string): Candidate[] {
  const text = input.trim();
  if (!text) return [];

  const url = fromUrl(text);
  if (url) return url;
  if (EMAIL.test(text)) return [{ kind: "email", value: text.toLowerCase() }];
  if (IPV4.test(text) || (IPV6.test(text) && (text.match(/:/g)?.length ?? 0) >= 2)) return [{ kind: "ip", value: text.toLowerCase() }];
  if (HEX.test(text) && HASH_LENGTHS.has(text.length) && /[a-f]/i.test(text)) return [{ kind: "hash", value: text.toLowerCase() }];

  if (DIGITS.test(text)) {
    if (text.length >= 17 && text.length <= 20) return [{ kind: "discord_id", value: text }, { kind: "username", value: text }];
    if (text.length >= 7 && text.length <= 15) return [{ kind: "phone", value: text }, { kind: "username", value: text }];
  }
  if (FORMATTED_PHONE.test(text)) {
    const digits = text.replace(/\D/g, "");
    if (digits.length >= 7 && digits.length <= 15) return [{ kind: "phone", value: `${text.startsWith("+") ? "+" : ""}${digits}` }];
  }

  if (VIN.test(text) && /\d/.test(text) && /[a-z]/i.test(text)) return [{ kind: "vin", value: text.toUpperCase() }, { kind: "username", value: text }];
  if (DOMAIN.test(text)) return [{ kind: "domain", value: text.toLowerCase() }, { kind: "username", value: text }];
  if (USERNAME.test(text)) return [{ kind: "username", value: text }];
  if (PERSON_NAME.test(text)) return [{ kind: "name", value: text.replace(/\s+/g, " ") }];
  return [];
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createAdmin } from "@/lib/supabase/admin";

// Google Calendar over its web API (no SDK). Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
const clientId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
export const gcalConfigured = Boolean(clientId && clientSecret);

const AUTH = process.env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token";
const API = process.env.GOOGLE_API_BASE || "https://www.googleapis.com/calendar/v3";
export const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.events",
];

export function authUrl(redirectUri: string, state: string) {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH}?${q}`;
}

// Tokens are stored encrypted with a key made from the Google client secret.
const key = () => createHash("sha256").update(`cohab-calendar-token:${clientSecret}`).digest();
export function seal(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}
export function unseal(sealed: string) {
  const [iv, tag, enc] = sealed.split(".").map((s) => Buffer.from(s, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; id_token?: string; error?: string; error_description?: string };

async function token(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...body }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok) throw new GcalError(data.error ?? `HTTP_${res.status}`, data.error_description ?? "Google didn't answer");
  return data;
}

export const exchangeCode = (code: string, redirectUri: string) => token({ code, redirect_uri: redirectUri, grant_type: "authorization_code" });

export class GcalError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export function emailFromIdToken(idToken?: string) {
  try {
    return String(JSON.parse(Buffer.from((idToken ?? "").split(".")[1], "base64url").toString()).email ?? "");
  } catch {
    return "";
  }
}

export type Link = { id: string; home_id: string; user_id: string; google_email: string; refresh_sealed: string; access_sealed: string | null; access_expires: string | null; broken: boolean };

// A fresh access token for a link, refreshing (and saving) it when it's about to run out.
export async function accessFor(link: Link): Promise<string> {
  if (link.access_sealed && link.access_expires && new Date(link.access_expires).getTime() > Date.now() + 60_000) {
    return unseal(link.access_sealed);
  }
  const db = createAdmin();
  try {
    const t = await token({ refresh_token: unseal(link.refresh_sealed), grant_type: "refresh_token" });
    const expires = new Date(Date.now() + (t.expires_in - 30) * 1000).toISOString();
    const patch: Record<string, unknown> = { access_sealed: seal(t.access_token), access_expires: expires, broken: false };
    if (t.refresh_token) patch.refresh_sealed = seal(t.refresh_token);
    await db.from("calendar_links").update(patch).eq("id", link.id);
    link.access_sealed = patch.access_sealed as string;
    link.access_expires = expires;
    return t.access_token;
  } catch (e) {
    if (e instanceof GcalError && e.code === "invalid_grant") await db.from("calendar_links").update({ broken: true }).eq("id", link.id);
    throw e;
  }
}

export async function gapi<T>(access: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: `Bearer ${access}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new GcalError(data?.error?.status ?? `HTTP_${res.status}`, data?.error?.message ?? "Google didn't answer");
  return data as T;
}

// Google's shapes, only the fields used here.
export type GCalendar = { id: string; summary: string; summaryOverride?: string; backgroundColor?: string; accessRole: string; primary?: boolean; timeZone?: string };
export type GTime = { date?: string; dateTime?: string; timeZone?: string };
export type GEvent = { id: string; status?: string; summary?: string; description?: string; location?: string; start: GTime; end: GTime; htmlLink?: string; recurringEventId?: string };

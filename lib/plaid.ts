import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Plaid, called directly over its web API (five calls, no SDK). Needs PLAID_CLIENT_ID and
// PLAID_SECRET; PLAID_ENV is "production" unless set to "sandbox".
const clientId = process.env.PLAID_CLIENT_ID ?? "";
const secret = process.env.PLAID_SECRET ?? "";
export const plaidConfigured = Boolean(clientId && secret);
const base = process.env.PLAID_BASE_URL || (process.env.PLAID_ENV === "sandbox" ? "https://sandbox.plaid.com" : "https://production.plaid.com");

export class PlaidError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export async function plaid<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: clientId, secret, ...body }),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new PlaidError(data.error_code ?? `HTTP_${res.status}`, data.display_message || data.error_message || "Plaid didn't answer");
  return data as T;
}

// The bank access token is stored encrypted, with a key made from the Plaid secret: a copy of
// the database alone can't be used. (Changing the Plaid secret means reconnecting the bank.)
const key = () => createHash("sha256").update(`cohab-bank-token:${secret}`).digest();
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

// Plaid's shapes, only the fields used here.
export type PlaidTxn = { transaction_id: string; account_id: string; date: string; amount: number; name: string; merchant_name?: string | null; pending: boolean; personal_finance_category?: { primary?: string; detailed?: string } | null };
export type SyncResponse = { added: PlaidTxn[]; modified: PlaidTxn[]; removed: { transaction_id: string }[]; next_cursor: string; has_more: boolean; transactions_update_status?: string };
export type Stream = {
  stream_id: string;
  description: string;
  merchant_name?: string | null;
  frequency: string;
  average_amount: { amount: number };
  last_amount: { amount: number };
  last_date: string;
  predicted_next_date?: string | null;
  is_active: boolean;
  status: string;
  transaction_ids: string[];
};

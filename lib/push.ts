import webpush from "web-push";

// Sending notifications to phones and tablets (Web Push). Needs VAPID_PUBLIC_KEY and
// VAPID_PRIVATE_KEY in the environment; without them, nothing is sent and nothing breaks.

export type Target = { endpoint: string; p256dh: string; auth: string };
export type Payload = { title: string; body: string; url?: string; tag?: string; silent?: boolean; close?: boolean; sticky?: boolean };

export const vapidPublicKey = process.env.VAPID_PUBLIC_KEY ?? "";
const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
export const pushConfigured = Boolean(vapidPublicKey && privateKey);

if (pushConfigured) webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://cohabapp.vercel.app", vapidPublicKey, privateKey);

// Sends each payload to its device. Returns the endpoints that are gone for good, so they can
// be forgotten.
export async function sendAll(items: { target: Target; payload: Payload }[]) {
  if (!pushConfigured || !items.length) return { sent: 0, gone: [] as string[] };
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    items.map(async ({ target, payload }) => {
      try {
        await webpush.sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 6, urgency: "normal" });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(target.endpoint);
      }
    }),
  );
  return { sent, gone };
}

// Only paths on this site, so a crafted link can't send someone elsewhere
// ("//evil.example" and "/\evil.example" both leave the site).
export function safeNext(raw: unknown) {
  const next = typeof raw === "string" ? raw : "";
  return /^\/(?![/\\])[^\s\\]*$/.test(next) ? next : "/";
}

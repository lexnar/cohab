import { sky } from "@/lib/weather";

// Small line-drawn weather marks that take the text color, so they suit every theme.
export function SkyIcon({ code, size = 20 }: { code: number; size?: number }) {
  const { kind, label } = sky(code);
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const cloud = <path {...p} d="M7 18h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 11a3.5 3.5 0 0 0 0 7z" />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label} className="sky">
      {kind === "sun" && (
        <>
          <circle {...p} cx="12" cy="12" r="4" />
          <path {...p} d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
        </>
      )}
      {kind === "partly" && (
        <>
          <path {...p} d="M8 5.5A4 4 0 0 1 14.5 8M5 9.5h1M8 2.5v1M3.8 4.3l.8.8" />
          {cloud}
        </>
      )}
      {kind === "cloud" && cloud}
      {kind === "fog" && <path {...p} d="M4 9h16M6 13h12M4 17h16" />}
      {kind === "rain" && (
        <>
          <path {...p} d="M7 15h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 8a3.5 3.5 0 0 0 0 7z" />
          <path {...p} d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5" />
        </>
      )}
      {kind === "snow" && (
        <>
          <path {...p} d="M7 15h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 8a3.5 3.5 0 0 0 0 7z" />
          <path {...p} d="M9 19h.01M13 20h.01M17 19h.01M11 22h.01M15 22h.01" />
        </>
      )}
      {kind === "storm" && (
        <>
          <path {...p} d="M7 15h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 8a3.5 3.5 0 0 0 0 7z" />
          <path {...p} d="M13 15l-2 3.5h3l-2 3.5" />
        </>
      )}
    </svg>
  );
}

import type { Tank } from "@/lib/home";

// A tank drawn in its real proportions: rectangle, bowfront, rimless, all-in-one.
export function TankShape({ tank, max = 120 }: { tank: Pick<Tank, "length_in" | "height_in" | "shape" | "name">; max?: number }) {
  const L = Number(tank.length_in) || 20;
  const H = Number(tank.height_in) || 12;
  const s = max / 48; // a 48" tank fills the width; smaller tanks draw smaller
  const w = Math.max(28, L * s);
  const h = Math.max(20, H * s);
  const pad = 4;
  const water = h * 0.18;
  let body: React.ReactNode;
  if (tank.shape === "bow") body = <path d={`M${pad} ${pad + 6} Q${pad + w / 2} ${pad - 4} ${pad + w} ${pad + 6} V${pad + h} H${pad} Z`} />;
  else if (tank.shape === "aio") body = <><rect x={pad} y={pad} width={w} height={h} rx={4} /><line x1={pad + w * 0.78} x2={pad + w * 0.78} y1={pad} y2={pad + h} /></>;
  else body = <rect x={pad} y={pad} width={w} height={h} rx={tank.shape === "rimless" ? 1 : 3} />;
  return (
    <svg width={w + pad * 2} height={h + pad * 2} viewBox={`0 0 ${w + pad * 2} ${h + pad * 2}`} aria-hidden>
      <rect x={pad + 1.5} y={pad + water} width={w - 3} height={h - water - 1.5} fill="#cfe6de" opacity={0.9} />
      <g fill="none" stroke="var(--ink)" strokeWidth={2.4} strokeLinejoin="round">
        {body}
      </g>
    </svg>
  );
}

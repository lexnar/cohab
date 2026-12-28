import Link from "next/link";

// A painted room (cropped from the house) with the pets in it, each tappable, each with a
// name tag. Positions are in the painting's own coordinates (2576×1449).
export type CrewMember = {
  key: string; // art name in /public/scene, e.g. "prophet"
  name: string;
  href: string;
  waiting: number;
  pose: "stand" | "sit" | "sleep";
  x: number; // left edge of the pet's square art box
  floor: number; // where its feet rest
  size: number; // art box size
  tagAbove?: boolean;
};

// Where each art file's feet sit within its 2048-px square, so pets stand on the floor.
const FEET: Record<string, Partial<Record<"stand" | "sit" | "sleep", number>>> = {
  prophet: { stand: 1851, sit: 1931, sleep: 1544 },
  jude: { stand: 1784, sit: 1783, sleep: 1553 },
  patch: { stand: 1782, sit: 1914, sleep: 1644 },
  bobbit: { stand: 1788, sit: 1792, sleep: 1615 },
  yittle: { stand: 1756, sit: 1888, sleep: 1559 },
  kitten: { stand: 1705, sit: 1904, sleep: 1633 },
  helly: { stand: 1756, sit: 1888, sleep: 1548 },
};

export function CrewScene({ title, crop, members }: { title: string; crop: [number, number, number, number]; members: CrewMember[] }) {
  const [cx, cy, cw, ch] = crop;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <section className="crewscene" aria-label={title} style={{ aspectRatio: `${cw} / ${ch}` }}>
      <svg viewBox={`${cx} ${cy} ${cw} ${ch}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
        <image href="/scene/house.webp" x="0" y="0" width="2576" height="1449" />
      </svg>
      <span className="crewtitle">{title}</span>
      {members.map((m) => {
        const feet = FEET[m.key]?.[m.pose] ?? 1850;
        const top = m.floor - (m.size * feet) / 2048;
        const center = m.x + m.size / 2;
        return (
          <Link key={m.key} href={m.href} className="crewpet" data-petcard={m.key} aria-label={`${m.name}${m.waiting ? `, ${m.waiting} waiting` : ", all set"}`}>
            <img
              src={`/scene/${m.key}-${m.pose}.webp`}
              alt=""
              className={m.pose === "sleep" ? "crewart sleeping" : "crewart"}
              style={{ left: pct(m.x - cx, cw), top: pct(top - cy, ch), width: pct(m.size, cw) }}
            />
            <span className="crewtag" style={{ left: pct(center - cx, cw), top: m.tagAbove ? undefined : pct(m.floor - cy, ch), bottom: m.tagAbove ? pct(ch - (top - cy) - m.size * 0.18, ch) : undefined }}>
              <span className="dot" data-waiting={m.waiting > 0} aria-hidden />
              {m.name}
            </span>
          </Link>
        );
      })}
    </section>
  );
}

// Each pet's portrait on their own page: their room, and where they sit in it, large.
const LIVING: [number, number, number, number] = [1040, 742, 620, 404];
const CATROOM: [number, number, number, number] = [1785, 376, 460, 384];
const BEDROOM: [number, number, number, number] = [1040, 330, 720, 400];
export const PORTRAITS: Record<string, { crop: [number, number, number, number]; x: number; floor: number; size: number }> = {
  prophet: { crop: LIVING, x: 1300, floor: 1104, size: 360 },
  jude: { crop: LIVING, x: 1330, floor: 1106, size: 300 },
  patch: { crop: LIVING, x: 1370, floor: 1104, size: 250 },
  helly: { crop: CATROOM, x: 1960, floor: 732, size: 210 },
  bobbit: { crop: CATROOM, x: 1950, floor: 732, size: 216 },
  yittle: { crop: BEDROOM, x: 1450, floor: 726, size: 236 },
  kitten: { crop: BEDROOM, x: 1450, floor: 726, size: 230 },
};

export function PetPortrait({ artKey, children }: { artKey: string; children: React.ReactNode }) {
  const p = PORTRAITS[artKey];
  if (!p) return null;
  const [cx, cy, cw, ch] = p.crop;
  const feet = FEET[artKey]?.sit ?? 1890;
  const top = p.floor - (p.size * feet) / 2048;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <section className="petportrait" style={{ aspectRatio: `${cw} / ${ch}` }}>
      <svg viewBox={`${cx} ${cy} ${cw} ${ch}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
        <image href="/scene/house.webp" x="0" y="0" width="2576" height="1449" />
      </svg>
      <img src={`/scene/${artKey}-sit.webp`} alt="" className="crewart" style={{ left: pct(p.x - cx, cw), top: pct(top - cy, ch), width: pct(p.size, cw) }} />
      <div className="nameplate">{children}</div>
    </section>
  );
}

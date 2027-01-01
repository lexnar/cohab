"use client";

import "./house-scene.css";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PET_ART } from "./house-scene-art";
import { HouseWeather, WeatherTag, nightOf, useWeatherLook, type SceneWeather } from "./house-weather";

export type SceneSpot = { x: number; y: number; w: number; h: number; href: string; label: string; card?: string; status?: { text: string; calm: boolean }; big?: boolean; litter?: string };

const WIDE = "30 30 2516 1392"; // the whole painting inside its paper edge, for wide screens
const PAN = "150 30 2330 1392"; // phones: full height, swipe sideways across the house
const PAN_START = 1000;
// Full-screen house on big screens: show as much of the painting as the screen's shape allows, so it
// fills the screen from edge to edge and the nav floats on top of it. Narrower screens trim a little
// yard off the sides, never past the garage's mower or the patio's grill, and never any of the house.
const HERO = { y: 46, h: 1372, cx: 1290, minW: 2120, maxW: 2450 };
function heroView(size: { w: number; h: number }) {
  const w = Math.round(Math.min(HERO.maxW, Math.max(HERO.minW, (HERO.h * size.w) / Math.max(1, size.h))));
  return { x: Math.round(HERO.cx - w / 2), y: HERO.y, w, h: HERO.h };
}
// Upright phones: each room becomes a tile cut from the painting (x0, y0, x1, y1), laid out two
// or three to a row and grouped by floor, so the rooms are bigger and you scroll through floors.
const FLOORS: { name: string; rows: [number, number, number, number][][] }[] = [
  { name: "Upstairs", rows: [[[423, 338, 850, 672], [850, 338, 1448, 672]], [[1448, 338, 1864, 672], [1864, 338, 2146, 672]]] },
  { name: "Main floor", rows: [[[428, 703, 1000, 1042], [1000, 703, 1560, 1042]], [[1560, 703, 2146, 1042], [2146, 680, 2480, 1062]]] },
  { name: "Downstairs", rows: [[[428, 1080, 1010, 1354], [1010, 1080, 1467, 1354]], [[1467, 1080, 1797, 1354], [1797, 1080, 2146, 1354], [118, 762, 412, 1092]]] },
];
// Where each pet spends its time (painting units), for putting it in the right phone tile.
const PET_HOME: Record<string, [number, number]> = { prophet: [600, 990], jude: [1700, 1300], patch: [984, 930], yittle: [943, 630], kitten: [1331, 570], helly: [698, 480], bobbit: [2053, 1230] };
type Tile = { sx: number; sy: number; w: number; h: number; dx: number; dy: number; k: number };
const TILE_LAYOUT = (() => {
  const PAD = 22, GAP = 12, LABEL = 60;
  const rowW = (r: [number, number, number, number][]) => r.reduce((t, [a, , c]) => t + c - a, 0) + GAP * (r.length - 1);
  const W = Math.max(...FLOORS.flatMap((f) => f.rows.map(rowW))) + PAD * 2;
  const tiles: Tile[] = [];
  const labels: { name: string; y: number }[] = [];
  let y = 170; // room for the greeting and weather tags
  for (const f of FLOORS) {
    labels.push({ name: f.name, y });
    y += LABEL;
    for (const r of f.rows) {
      // Every row is scaled to the full width, so no row leaves empty space beside it.
      const inner = r.reduce((t, [a, , c]) => t + c - a, 0);
      const k = (W - PAD * 2 - GAP * (r.length - 1)) / inner;
      const rh = Math.max(...r.map(([, b, , d]) => d - b)) * k;
      let x = PAD;
      for (const [a, b, c, d] of r) {
        tiles.push({ sx: a, sy: b, w: c - a, h: d - b, dx: x, dy: y + rh - (d - b) * k, k });
        x += (c - a) * k + GAP;
      }
      y += rh + GAP;
    }
    y += 8;
  }
  return { W, H: y + PAD, tiles, labels };
})();
const PORTRAIT = `0 0 ${TILE_LAYOUT.W} ${TILE_LAYOUT.H}`; // where the phone view opens (living room and front door)
const GLOWS: [number, number, number][] = [[980, 838, 44], [1135, 728, 38], [1060, 452, 30], [1832, 792, 26], [1868, 792, 26], [1935, 786, 26], [665, 1168, 40], [715, 356, 32], [1945, 378, 30], [1170, 390, 30]];

// A small tag over a tank saying how it's doing. Calm green when nothing is waiting, warm amber
// when something is (never red).
function statusTag(s: SceneSpot, k = 1) {
  const st = s.status!;
  // Small tanks sit close together, so they get just the dot (every tank does on upright
  // phones, where words could straddle the cut between halves).
  if (!s.big || k !== 1) {
    const cx = s.x + s.w / 2, cy = s.y - 18 * k;
    return (
      <g className="hs-tag" aria-hidden>
        <circle cx={cx} cy={cy} r={15 * k} fill="#FFFDF6" stroke="#3a2e25" strokeWidth={3} />
        <circle cx={cx} cy={cy} r={8 * k} fill={st.calm ? "#6FA86A" : "#E2A341"} />
      </g>
    );
  }
  const fs = 34;
  const w = Math.round(st.text.length * fs * 0.52 + 74);
  const x = Math.min(Math.max(s.x + s.w / 2 - w / 2, 170), 2460 - w);
  const y = s.y - 58;
  return (
    <g className="hs-tag" aria-hidden>
      <rect x={x} y={y} width={w} height={52} rx={26} fill="#FFFDF6" stroke="#3a2e25" strokeWidth={3} />
      <circle cx={x + 28} cy={y + 26} r={10} fill={st.calm ? "#6FA86A" : "#E2A341"} stroke="#3a2e25" strokeWidth={2} />
      <text x={x + 48} y={y + 37} fontFamily="'Patrick Hand', Nunito, sans-serif" fontSize={fs} fill="#2e241c">
        {st.text}
      </text>
    </g>
  );
}

function minutesLeft(endsAt: string) {
  return Math.max(0, Math.round((new Date(endsAt).getTime() - Date.now()) / 60000));
}

type Run = { endsAt: string; href: string } | null;

export function HouseSceneView({ hero = false, coords, spots, pets, washer, dryer = null, weather = null }: { hero?: boolean; coords?: { lat: number; lon: number }; spots: SceneSpot[]; pets: Record<string, { href: string; label: string } | null>; washer: Run; dryer?: Run; weather?: SceneWeather }) {
  const box = useRef<HTMLDivElement>(null);
  const pan = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(true);
  const [size, setSize] = useState({ w: 400, h: 430 });
  const look = useWeatherLook(weather, coords);
  const router = useRouter();

  // The frame stays on Home all day: pull fresh weather (and tank status) every 20 minutes while
  // the house is on screen.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20 * 60_000);
    return () => clearInterval(id);
  }, [router]);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      setNarrow(e.contentRect.width < 720);
      setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = pan.current;
    if (!el || !narrow) return;
    const [, , vw, vh] = PAN.split(" ").map(Number);
    const unit = el.clientHeight / vh; // screen px per painting unit
    el.scrollLeft = Math.max(0, (PAN_START - 150) * unit - el.clientWidth / 2 + 260 * unit);
    void vw;
  }, [narrow, size.h]);

  const [dryLeft, setDryLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!dryer) return;
    const tick = () => setDryLeft(minutesLeft(dryer.endsAt));
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 20000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [dryer]);

  useEffect(() => {
    if (!washer) return;
    const tick = () => setLeft(minutesLeft(washer.endsAt));
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 20000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [washer]);

  // Tall screens (phones held upright): the rooms as tiles, grouped by floor.
  const portrait = hero && narrow && size.h > size.w * 1.15;
  // Full-screen house: the painting fills the screen and the nav dock floats over its lawn.
  const full = heroView(size);
  const viewBox = portrait ? PORTRAIT : narrow ? PAN : hero ? `${full.x} ${full.y} ${full.w} ${full.h}` : WIDE;
  // What part of the painting is on screen, so the sun and moon land in sky you can see. Phones
  // scroll sideways, so aim for the stretch the view opens on.
  const [vx, vy, vw, vh] = viewBox.split(" ").map(Number);
  const k = Math.max(size.w / vw, size.h / vh) || 1;
  const visible = portrait ? { x: 0, y: 0, w: 2576, h: 1449 } : narrow ? { x: 700, y: vy, w: 1300, h: vh } : hero ? full : { x: vx + (vw - size.w / k) / 2, y: vy + vh - size.h / k, w: size.w / k, h: size.h / k };
  const running = washer && left !== null && left > 0;
  const drying = dryer && dryLeft !== null && dryLeft > 0;
  const petGroup = (name: string) => {
    const link = pets[name];
    const art = <g dangerouslySetInnerHTML={{ __html: PET_ART[name] }} />;
    return link ? (
      <a key={name} href={link.href} className="hs-pet" aria-label={link.label} data-petcard={name}>
        <title>{link.label}</title>
        {art}
      </a>
    ) : (
      <g key={name}>{art}</g>
    );
  };

  // Two stacked layers: the painting and weather underneath (they rarely change), and everything
  // that moves or can be tapped on a light layer on top, so a pet's step only redraws the top.
  const back = (
    <>
      <image href="/scene/house-v2.webp" x="0" y="0" width="2576" height="1449" />
      <HouseWeather look={look} visible={visible} lite={portrait} />
    </>
  );
  // On the phone room tiles each tile draws only what's in its room.
  const front = (tile?: Tile) => {
    const show = (x: number, y: number) => !tile || (x >= tile.sx && x <= tile.sx + tile.w && y >= tile.sy && y <= tile.sy + tile.h);
    return (
      <>
        <g aria-hidden>
          {GLOWS.filter(([x, y]) => show(x, y)).map(([x, y, r], i) => (
            <circle key={i} className="hs-glow" cx={x} cy={y} r={r} fill="url(#hs-lamp)" style={{ animationDelay: `-${(i * 0.7).toFixed(1)}s` }} />
          ))}
        </g>
        {show(1672, 92) && (
          <g aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <circle key={i} className="hs-smoke" cx="1672" cy="92" r="24" fill="url(#hs-smokeg)" style={{ animationDelay: `-${(i * 1.6).toFixed(1)}s` }} />
            ))}
          </g>
        )}
        {show(1560, 1190) && <a href="#laundry" className="hs-spot" aria-label="Washer and dryer: laundry" data-laundrycard="">
          <title>Washer and dryer</title>
          <rect className="hs-hit" x="1512" y="1100" width="96" height="186" rx="10" />
        </a>}
        {running && show(1560, 1240) && (
          <a href={washer.href} className="hs-spot" aria-label={`Washer, ${left} minutes left`} data-laundrycard="">
            <title>{`Washer, ${left} min left`}</title>
            <rect x="1520" y="1194" width="80" height="87" fill="#3A3A3E" />
            <g className="hs-wash">
              <image href="/scene/washer-v2.webp" x="1520" y="1194" width="80" height="87" />
              <path className="hs-drum" d="M1546 1240 a14 14 0 0 1 28 0" fill="none" stroke="#FFFFFF" strokeOpacity=".55" strokeWidth="4" strokeLinecap="round" />
            </g>
            {[1548, 1560, 1572].map((cx, i) => (
              <circle key={cx} className="hs-bub" cx={cx} cy="1194" r={5 - i * 0.7} fill="#FFFFFF" style={{ animationDelay: `-${(i * 0.8).toFixed(1)}s` }} />
            ))}
            <rect x="1518" y="1200" width="84" height="30" rx="15" fill="#2F6F6A" stroke="#FFFDF6" strokeWidth="3" />
            <text x="1560" y="1222" textAnchor="middle" fontFamily="Fredoka, Nunito, sans-serif" fontWeight="600" fontSize="20" fill="#FFFFFF">
              {left} min
            </text>
          </a>
        )}
        {drying && show(1560, 1150) && (
          <a href={dryer.href} className="hs-spot" aria-label={`Dryer, ${dryLeft} minutes left`} data-laundrycard="">
            <title>{`Dryer, ${dryLeft} min left`}</title>
            <rect x="1520" y="1105" width="80" height="91" fill="#3A3A3E" />
            <g className="hs-wash" style={{ animationDuration: ".45s" }}>
              <image href="/scene/dryer-v2.webp" x="1520" y="1105" width="80" height="91" />
            </g>
            {[1542, 1559, 1576].map((x, i) => (
              <path key={x} className="hs-heat" d={`M${x} 1104 q-4 -5 0 -10 q4 -5 0 -10`} fill="none" stroke="#FFD9A0" strokeWidth="3" strokeLinecap="round" style={{ animationDelay: `-${(i * 0.6).toFixed(1)}s` }} />
            ))}
            <rect x="1518" y="1110" width="84" height="30" rx="15" fill="#9A5B2E" stroke="#FFFDF6" strokeWidth="3" />
            <text x="1560" y="1132" textAnchor="middle" fontFamily="Fredoka, Nunito, sans-serif" fontWeight="600" fontSize="20" fill="#FFFFFF">
              {dryLeft} min
            </text>
          </a>
        )}
        {spots.filter((s) => show(s.x + s.w / 2, s.y + s.h / 2)).map((s) => (
          <a key={s.label} href={s.href} className="hs-spot" aria-label={s.status ? `${s.label}: ${s.status.text}` : s.label} data-tankcard={s.card} data-littercard={s.litter}>
            <title>{s.label}</title>
            <rect className="hs-hit" x={s.x} y={s.y} width={s.w} height={s.h} rx="10" />
            {s.status && statusTag(s, portrait ? 1.7 : 1)}
          </a>
        ))}
        {show(...PET_HOME.kitten) && petGroup("kitten")}
        {show(...PET_HOME.yittle) && petGroup("yittle")}
        {show(...PET_HOME.helly) && petGroup("helly")}
        {show(...PET_HOME.bobbit) && petGroup("bobbit")}
        {show(...PET_HOME.patch) && petGroup("patch")}
        {show(...PET_HOME.prophet) && petGroup("prophet")}
        {show(...PET_HOME.jude) && petGroup("jude")}
      </>
    );
  };

  const svgProps = {
    viewBox,
    style: portrait ? { aspectRatio: `${TILE_LAYOUT.W} / ${TILE_LAYOUT.H}`, height: "auto" } : undefined,
    preserveAspectRatio: portrait ? "xMidYMin meet" : narrow ? "xMinYMid meet" : hero ? "xMidYMin meet" : "xMidYMid slice",
  };
  const tiles = (layer: "b" | "f") => (
    <>
      <defs>
        {TILE_LAYOUT.tiles.map((t, i) => (
          <clipPath key={i} id={`hs-tile-${layer}-${i}`}>
            <rect x={t.sx} y={t.sy} width={t.w} height={t.h} rx={14} />
          </clipPath>
        ))}
      </defs>
      {layer === "f" &&
        TILE_LAYOUT.labels.map((l) => (
          <g key={l.name} aria-hidden>
            <rect x="22" y={l.y} width={l.name.length * 19 + 44} height="48" rx="24" fill="#FFF9EC" stroke="#3a2e25" strokeWidth="3" />
            <text x="44" y={l.y + 35} fontFamily="'Patrick Hand', Nunito, sans-serif" fontSize="34" fill="#2e241c">{l.name}</text>
          </g>
        ))}
      {TILE_LAYOUT.tiles.map((t, i) => (
        <g key={i} transform={`translate(${t.dx} ${t.dy}) scale(${t.k}) translate(${-t.sx} ${-t.sy})`}>
          <g clipPath={`url(#hs-tile-${layer}-${i})`}>{layer === "b" ? back : front(t)}</g>
          {layer === "f" && <rect x={t.sx} y={t.sy} width={t.w} height={t.h} rx={14 / t.k} fill="none" stroke="#3a2e25" strokeWidth={3 / t.k} aria-hidden />}
        </g>
      ))}
    </>
  );
  return (
    <div ref={box} style={nightOf(look) > 0.5 ? { background: "linear-gradient(#0B1430, #2A3860 70%)" } : undefined} className={`housescene${narrow && !portrait ? " pan" : ""}${portrait ? " portrait" : ""}`}>
      <div ref={pan} className="hs-pan">
        <div className="hs-stack">
          <svg {...svgProps} aria-hidden className="hs-back">
            {portrait ? tiles("b") : back}
          </svg>
          <svg {...svgProps} className="hs-front" role="group" aria-label="Your house. Tap a pet, a tank, the washer or the cat room.">
            <defs>
          <radialGradient id="hs-lamp">
            <stop offset="0" stopColor="#FFE7A8" stopOpacity=".75" />
            <stop offset="1" stopColor="#FFE7A8" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hs-smokeg">
            <stop offset="0" stopColor="#E9E4EE" stopOpacity=".9" />
            <stop offset="1" stopColor="#E9E4EE" stopOpacity="0" />
          </radialGradient>
        </defs>
            {portrait ? tiles("f") : front()}
          </svg>
        </div>
      </div>
      <WeatherTag look={look} />
    </div>
  );
}

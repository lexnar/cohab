"use client";

import "./house-scene.css";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PET_ART } from "./house-scene-art";
import { HouseWeather, WeatherTag, useWeatherLook, type SceneWeather } from "./house-weather";

export type SceneSpot = { x: number; y: number; w: number; h: number; href: string; label: string; card?: string; status?: { text: string; calm: boolean } };

const WIDE = "500 40 2020 1409"; // the house plus a little yard, for wide screens
const TALL = "1040 130 1220 1314"; // the three floors and the roof with a little sky, for phones
const GLOWS: [number, number, number][] = [[1188, 881, 60], [1410, 808, 55], [1592, 575, 42], [1693, 598, 40], [1862, 850, 42], [1955, 850, 42], [722, 930, 50], [1890, 1150, 48], [965, 925, 36], [1475, 400, 46]];

// A small tag over a tank saying how it's doing. Calm green when nothing is waiting, warm amber
// when something is (never red).
function statusTag(s: SceneSpot) {
  const st = s.status!;
  const fs = 34;
  const w = Math.round(st.text.length * fs * 0.52 + 74);
  const x = Math.min(Math.max(s.x + s.w / 2 - w / 2, 1052), 2248 - w); // stay inside the phone view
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

export function HouseSceneView({ spots, pets, washer, dryer = null, weather = null }: { spots: SceneSpot[]; pets: Record<string, { href: string; label: string } | null>; washer: Run; dryer?: Run; weather?: SceneWeather }) {
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(true);
  const [size, setSize] = useState({ w: 400, h: 430 });
  const look = useWeatherLook(weather);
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

  const viewBox = narrow ? TALL : WIDE;
  // What part of the painting is actually on screen ("slice" crops the top when the box is wide).
  const [vx, vy, vw, vh] = viewBox.split(" ").map(Number);
  const k = Math.max(size.w / vw, size.h / vh) || 1;
  const visible = { x: vx + (vw - size.w / k) / 2, y: vy + vh - size.h / k, w: size.w / k, h: size.h / k };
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

  return (
    <div ref={box} className="housescene">
      <svg viewBox={viewBox} preserveAspectRatio="xMidYMax slice" role="group" aria-label="Your house. Tap a pet, a tank or the cat room.">
        <defs>
          <radialGradient id="hs-lamp">
            <stop offset="0" stopColor="#FFE7A8" stopOpacity=".75" />
            <stop offset="1" stopColor="#FFE7A8" stopOpacity="0" />
          </radialGradient>
          <filter id="hs-soft">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        <image href="/scene/house.webp" x="0" y="0" width="2576" height="1449" />
        <HouseWeather look={look} visible={visible} />
        <g style={{ mixBlendMode: "screen" }} aria-hidden>
          {GLOWS.map(([x, y, r], i) => (
            <circle key={i} className="hs-glow" cx={x} cy={y} r={r} fill="url(#hs-lamp)" style={{ animationDelay: `-${(i * 0.7).toFixed(1)}s` }} />
          ))}
        </g>
        <g filter="url(#hs-soft)" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <circle key={i} className="hs-smoke" cx="2000" cy="160" r="16" fill="#E9E4EE" style={{ animationDelay: `-${(i * 1.6).toFixed(1)}s` }} />
          ))}
        </g>
        <a href="#laundry" className="hs-spot" aria-label="Washer and dryer: laundry" data-laundrycard="">
          <title>Washer and dryer</title>
          <rect className="hs-hit" x="1872" y="1236" width="198" height="114" rx="10" />
        </a>
        {running && (
          <a href={washer.href} className="hs-spot" aria-label={`Washer, ${left} minutes left`} data-laundrycard="">
            <title>{`Washer, ${left} min left`}</title>
            <rect x="1896" y="1238" width="88" height="111" fill="#E8E2D6" />
            <g className="hs-wash">
              <image href="/scene/washer.png" x="1896" y="1238" width="88" height="111" />
              <path className="hs-drum" d="M1925 1296 a16 16 0 0 1 32 0" fill="none" stroke="#FFFFFF" strokeOpacity=".55" strokeWidth="4" strokeLinecap="round" />
            </g>
            {[1930, 1945, 1958].map((cx, i) => (
              <circle key={cx} className="hs-bub" cx={cx} cy="1236" r={5 - i * 0.7} fill="#FFFFFF" style={{ animationDelay: `-${(i * 0.8).toFixed(1)}s` }} />
            ))}
            <rect x="1886" y="1245" width="88" height="34" rx="17" fill="#2F6F6A" stroke="#FFFDF6" strokeWidth="3" />
            <text x="1930" y="1269" textAnchor="middle" fontFamily="Fredoka, Nunito, sans-serif" fontWeight="600" fontSize="22" fill="#FFFFFF">
              {left} min
            </text>
          </a>
        )}
        {drying && (
          <a href={dryer.href} className="hs-spot" aria-label={`Dryer, ${dryLeft} minutes left`} data-laundrycard="">
            <title>{`Dryer, ${dryLeft} min left`}</title>
            <rect x="1979" y="1241" width="87" height="106" fill="#D9D3C8" />
            <g className="hs-wash" style={{ animationDuration: ".45s" }}>
              <image href="/scene/dryer.webp" x="1979" y="1241" width="87" height="106" />
            </g>
            {[2004, 2022, 2040].map((x, i) => (
              <path key={x} className="hs-heat" d={`M${x} 1232 q-6 -10 0 -20 q6 -10 0 -20`} fill="none" stroke="#FFD9A0" strokeWidth="3" strokeLinecap="round" style={{ animationDelay: `-${(i * 0.6).toFixed(1)}s` }} />
            ))}
            <rect x="1981" y="1245" width="82" height="34" rx="17" fill="#9A5B2E" stroke="#FFFDF6" strokeWidth="3" />
            <text x="2022" y="1269" textAnchor="middle" fontFamily="Fredoka, Nunito, sans-serif" fontWeight="600" fontSize="22" fill="#FFFFFF">
              {dryLeft} min
            </text>
          </a>
        )}
        {spots.map((s) => (
          <a key={s.label} href={s.href} className="hs-spot" aria-label={s.status ? `${s.label}: ${s.status.text}` : s.label} data-tankcard={s.card}>
            <title>{s.label}</title>
            <rect className="hs-hit" x={s.x} y={s.y} width={s.w} height={s.h} rx="10" />
            {s.status && statusTag(s)}
          </a>
        ))}
        {petGroup("kitten")}
        {petGroup("yittle")}
        {petGroup("helly")}
        {petGroup("bobbit")}
        {petGroup("patch")}
        {petGroup("prophet")}
        {petGroup("jude")}
      </svg>
      <WeatherTag look={look} />
    </div>
  );
}

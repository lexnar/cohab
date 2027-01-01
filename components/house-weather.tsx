"use client";

import "./house-weather.css";
import { useEffect, useState } from "react";
import type { Now } from "@/lib/weather";
import { sky } from "@/lib/sky";
import { nowFrom, openMeteoUrl, sunFrom } from "@/lib/weather-parse";
import { BODY_SPOTS, ROOMS, SKYLINE } from "./house-weather-art";

// Live weather over the painted house: the sky follows the sun (day, dusk, night), the moon shows
// its real phase, clouds drift with the wind, and rain, snow, fog and storms fall outside while the
// rooms stay warm. Snow on the ground settles on the roofs, trees, fence and lawn. Everything sits
// in painting units (2576×1449) behind the pets.
//
// For a look at any weather: add ?sky=snow (clear, partly, cloudy, drizzle, rain, heavyrain, snow,
// heavysnow, storm, fog) and/or &time=day|dusk|night, &moon=0.5, &temp=20, &ground=snow to Home.

export type SceneWeather = { now: Now | null; sun: { rise: number; set: number } | null } | null;

const SYNODIC = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
const MIN = 60_000;
const TWILIGHT = 40 * MIN; // how long dusk and dawn take to fade either side of sunset and sunrise

function moonPhase(t: number) {
  const p = ((t - NEW_MOON) / 86_400_000 / SYNODIC) % 1;
  return p < 0 ? p + 1 : p;
}

// The lit part of the moon as a path: the bright limb, then the terminator back.
function moonLit(cx: number, cy: number, r: number, p: number) {
  const rx = Math.abs(Math.cos(2 * Math.PI * p)) * r;
  const waxing = p < 0.5;
  const crescent = p < 0.25 || p > 0.75;
  const limb = waxing ? 1 : 0;
  const term = waxing ? (crescent ? 0 : 1) : crescent ? 1 : 0;
  return `M${cx} ${cy - r} A${r} ${r} 0 0 ${limb} ${cx} ${cy + r} A${rx.toFixed(1)} ${r} 0 0 ${term} ${cx} ${cy - r} Z`;
}

const mix = (a: string, b: string, k: number) => {
  const pa = a.match(/\w\w/g)!.map((h) => parseInt(h, 16));
  const pb = b.match(/\w\w/g)!.map((h) => parseInt(h, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, "0")).join("");
};

type Look = { now: Now; sun: { rise: number; set: number }; time: number; moon: number; ground: boolean };

const FAKE: Record<string, Partial<Now>> = {
  clear: { code: 0, cloud: 5 },
  partly: { code: 2, cloud: 45 },
  cloudy: { code: 3, cloud: 95 },
  drizzle: { code: 53, cloud: 90, rain: 0.3 },
  rain: { code: 63, cloud: 100, rain: 2 },
  heavyrain: { code: 65, cloud: 100, rain: 8, wind: 18 },
  snow: { code: 73, cloud: 100, snow: 0.8, snowDepth: 0.05 },
  heavysnow: { code: 75, cloud: 100, snow: 2.5, snowDepth: 0.15, wind: 12 },
  storm: { code: 95, cloud: 100, rain: 6, wind: 22 },
  fog: { code: 45, cloud: 100 },
};

function todaySun(t: number) {
  const d = new Date(t);
  const at = (h: number, m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
  return { rise: at(7, 15), set: at(16, 45) };
}

function lookFrom(w: SceneWeather, t: number): Look | null {
  const q = new URLSearchParams(window.location.search);
  const fake = q.get("sky");
  const base: Now = w?.now ?? { temp: 40, code: 0, cloud: 10, rain: 0, snow: 0, wind: 4, snowDepth: 0 };
  if (!w?.now && !fake && !q.get("time")) return null;
  const now: Now = { ...base, ...(fake && FAKE[fake] ? { rain: 0, snow: 0, wind: 6, snowDepth: 0, ...FAKE[fake] } : {}) };
  if (q.get("temp")) now.temp = Number(q.get("temp"));
  let sun = w?.sun ?? todaySun(t);
  // Sun times are for today; past midnight they still describe the coming morning well enough.
  let time = t;
  const forced = q.get("time");
  if (forced) {
    sun = todaySun(t);
    time = forced === "day" ? sun.rise + 5 * 3600_000 : forced === "dusk" ? sun.set : sun.set + 4 * 3600_000;
  }
  const moon = q.get("moon") ? Number(q.get("moon")) : moonPhase(t);
  return { now, sun, time, moon, ground: q.get("ground") === "snow" };
}

export function useWeatherLook(weather: SceneWeather, coords?: { lat: number; lon: number }) {
  const [look, setLook] = useState<Look | null>(null);
  // If the server couldn't get the weather, ask for it from this device instead (every 20 min).
  const [direct, setDirect] = useState<SceneWeather>(null);
  const needDirect = !weather?.now && !!coords;
  useEffect(() => {
    if (!needDirect || !coords) return;
    let gone = false;
    const get = () =>
      fetch(openMeteoUrl(coords.lat, coords.lon))
        .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
        .then((d) => { if (!gone) setDirect({ now: nowFrom(d), sun: sunFrom(d) }); })
        .catch((e) => console.warn("house weather: direct request failed", e));
    get();
    const id = setInterval(get, 20 * MIN);
    return () => { gone = true; clearInterval(id); };
  }, [needDirect, coords?.lat, coords?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  const w = weather?.now ? weather : direct;
  useEffect(() => {
    const tick = () => setLook(lookFrom(w, Date.now()));
    const first = setTimeout(tick, 0); // after hydration: time of day only exists in the browser
    const id = setInterval(tick, MIN);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [w]);
  return look;
}

// How night it is (0 day … 1 full night), for colouring the space around the painting.
export function nightOf(look: Look | null): number {
  if (!look) return 0;
  const { sun, time } = look;
  const tw = Math.max(0, 1 - Math.abs(time - sun.rise) / TWILIGHT, 1 - Math.abs(time - sun.set) / TWILIGHT);
  return time > sun.rise && time < sun.set ? 0 : 1 - tw;
}

export type Visible = { x: number; y: number; w: number; h: number }; // the part of the painting on screen

// The sun or moon goes in the highest, furthest-right open patch of sky that's on screen.
function bodySpot(v: Visible) {
  let best: [number, number] = [2165, 250];
  let score = -Infinity;
  for (let i = 0; i < BODY_SPOTS.length; i += 2) {
    const x = BODY_SPOTS[i], y = BODY_SPOTS[i + 1];
    if (x < v.x + 70 || x > v.x + v.w - 70 || y < v.y + 70 || y > v.y + v.h * 0.55) continue;
    if (y < v.y + 200 && (x > v.x + v.w - 420 || x < v.x + 620)) continue; // keep clear of the corner tags
    const sc = x - v.x - 2.2 * (y - v.y);
    if (sc > score) { score = sc; best = [x, y]; }
  }
  return score === -Infinity ? null : { x: best[0], y: best[1], r: 44 };
}

// The temperature and sky in words, pinned to the corner of the house so it's always in view.
export function WeatherTag({ look }: { look: Look | null }) {
  if (!look) return null;
  return (
    <div className="hw-tag" aria-label={`${look.now.temp} degrees, ${sky(look.now.code).label}`}>
      {look.now.temp}° {sky(look.now.code).label}
    </div>
  );
}

export function HouseWeather({ look, visible, lite = false }: { look: Look | null; visible: Visible; lite?: boolean }) {
  if (!look) return null;
  const { now, sun, time, moon } = look;
  const kind = sky(now.code).kind;

  // Light: 1 = full day or full night; near sunrise and sunset the painting's own dusk shows through.
  const tw = Math.max(0, 1 - Math.abs(time - sun.rise) / TWILIGHT, 1 - Math.abs(time - sun.set) / TWILIGHT);
  const isDay = time > sun.rise && time < sun.set;
  const dayW = isDay ? 1 - tw : 0;
  const nightW = isDay ? 0 : 1 - tw;

  const wet = kind === "rain" || kind === "storm";
  const snowing = kind === "snow";
  const grey = Math.min(1, Math.max(now.cloud / 100, wet || snowing || kind === "fog" ? 0.9 : kind === "cloud" ? 0.8 : 0));
  const dayTop = mix("5E9FD8", "8E9AA7", grey), dayBot = mix("C4E0F2", "C9CFD6", grey);
  const nightTop = mix("0B1430", "1C212C", grey), nightBot = mix("2A3860", "353B48", grey);

  const rainLevel = !wet ? 0 : now.rain >= 4 || kind === "storm" ? 3 : now.rain >= 0.6 || now.code >= 61 ? 2 : 1;
  const snowLevel = !snowing ? 0 : now.snow >= 1.5 || now.code === 75 || now.code === 86 ? 3 : now.snow >= 0.3 || now.code === 73 ? 2 : 1;
  const settled = look.ground || now.snowDepth >= 0.01 || snowLevel >= 2;
  const lean = Math.min(24, 4 + now.wind * 0.8); // rain angle, degrees
  const cloudCount = Math.round((kind === "sun" ? Math.min(now.cloud, 30) : Math.max(now.cloud, kind === "partly" ? 40 : 70)) / 100 * 9);
  const drift = Math.max(70, 320 - now.wind * 10); // seconds for a cloud to cross

  const cloudFill = mix(isDay ? "FFFFFF" : "3A4462", isDay ? "B8C1CB" : "2B303C", grey * 0.9);
  const cloudShade = mix(isDay ? "DCE5EF" : "2C3550", isDay ? "9AA4AF" : "222630", grey * 0.9);
  const body = bodySpot(visible);
  const rainInk = isDay ? "#6F8296" : "#C9D9EA";

  const skyRects = (o: number) => (
    <>
      <rect width="2576" height="1449" fill="url(#hw-day)" opacity={dayW * o} />
      <rect width="2576" height="1449" fill="url(#hw-night)" opacity={nightW * o} />
    </>
  );

  return (
    <g className="hw" aria-hidden>
      <defs>
        <mask id="hw-sky" maskUnits="userSpaceOnUse" x="0" y="0" width="2576" height="1449">
          <image href="/scene/sky-mask-v3.png" width="2576" height="1449" preserveAspectRatio="none" />
        </mask>
        <mask id="hw-paper" maskUnits="userSpaceOnUse" x="0" y="0" width="2576" height="1449">
          <image href="/scene/paper-mask-v2.png" width="2576" height="1449" preserveAspectRatio="none" />
        </mask>
        <mask id="hw-win" maskUnits="userSpaceOnUse" x="0" y="0" width="2576" height="1449">
          <image href="/scene/window-mask-v3.png" width="2576" height="1449" preserveAspectRatio="none" />
        </mask>
        <mask id="hw-ground" maskUnits="userSpaceOnUse" x="0" y="0" width="2576" height="1449">
          <image href="/scene/ground-mask-v3.png" width="2576" height="1449" preserveAspectRatio="none" />
        </mask>
        <mask id="hw-out" maskUnits="userSpaceOnUse" x="0" y="0" width="2576" height="1449">
          <rect width="2576" height="1449" fill="#fff" />
          {ROOMS.map((p) => <polygon key={p} points={p} fill="#000" />)}
        </mask>
        <linearGradient id="hw-day" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={dayTop} />
          <stop offset="0.7" stopColor={dayBot} />
        </linearGradient>
        <linearGradient id="hw-night" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={nightTop} />
          <stop offset="0.7" stopColor={nightBot} />
        </linearGradient>
        <radialGradient id="hw-glow">
          <stop offset="0" stopColor="#FFF6D8" stopOpacity=".55" />
          <stop offset="1" stopColor="#FFF6D8" stopOpacity="0" />
        </radialGradient>
        <pattern id="hw-rain" width="120" height="240" patternUnits="userSpaceOnUse">
          {[[10, 20], [52, 120], [88, 60], [30, 180], [104, 200], [70, 0]].map(([x, y], i) => (
            <line key={i} x1={x} y1={y} x2={x} y2={y + 34} stroke={rainInk} strokeWidth="2.6" strokeLinecap="round" opacity=".7" />
          ))}
        </pattern>
        <pattern id="hw-snow" width="200" height="200" patternUnits="userSpaceOnUse">
          {[[20, 30, 3.6], [90, 10, 2.8], [150, 60, 4.2], [60, 110, 3.2], [130, 150, 3.6], [180, 120, 2.6], [30, 170, 3], [100, 80, 2.4]].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill="#FFFFFF" opacity=".92" />
          ))}
        </pattern>
        <radialGradient id="hw-fogd"><stop offset="0" stopColor="#F2F4F6" /><stop offset="1" stopColor="#F2F4F6" stopOpacity="0" /></radialGradient>
        <radialGradient id="hw-fogn"><stop offset="0" stopColor="#8E96A6" /><stop offset="1" stopColor="#8E96A6" stopOpacity="0" /></radialGradient>
      </defs>

      {/* Outside light: darker at night, brighter in the day. The lit rooms are left alone. */}
      <g mask="url(#hw-out)">
        {/* Plain tints rather than blend modes: they look nearly the same and cost far less to draw. */}
        <rect width="2576" height="1449" fill="#0E1428" opacity={0.46 * nightW} />
        <rect width="2576" height="1449" fill="#FFF6DE" opacity={0.16 * dayW * (1 - 0.5 * grey)} />
        <rect width="2576" height="1449" fill="#7E8793" opacity={0.16 * dayW * grey} />
      </g>

      {/* At night the paper edge goes night-blue too, so the painting melts into the screen. */}
      {nightW > 0 && <rect width="2576" height="1449" fill="url(#hw-night)" mask="url(#hw-paper)" opacity={nightW} />}

      {/* The sky, behind the roof and the trees (not shown on the phone room tiles). */}
      {!lite && (
      <g mask="url(#hw-sky)">
        {skyRects(1)}
        {nightW > 0 && grey < 0.8 && (
          <g opacity={nightW * (1 - grey)}>
            {STARS.map(([x, y, r], i) => (
              <circle key={i} className="hw-twinkle hw-anim" cx={x} cy={y} r={r} fill="#FFFBEA" style={{ animationDelay: `-${(i * 0.37) % 4}s` }} />
            ))}
          </g>
        )}
        {body && nightW > 0 && (
          <g opacity={nightW * (1 - 0.75 * grey)}>
            <circle cx={body.x} cy={body.y} r={body.r * 3} fill="url(#hw-glow)" opacity={0.35 + 0.65 * Math.sin(Math.PI * moon)} />
            <circle cx={body.x} cy={body.y} r={body.r} fill="#2E3858" opacity=".7" />
            <path d={moonLit(body.x, body.y, body.r, moon)} fill="#F4EED9" />
          </g>
        )}
        {body && dayW > 0 && (
          <g opacity={dayW * (1 - 0.8 * grey)}>
            <circle cx={body.x} cy={body.y} r={body.r * 3.2} fill="url(#hw-glow)" />
            <circle cx={body.x} cy={body.y} r={body.r} fill="#FFE59C" stroke="#F7CF6B" strokeWidth="3" />
          </g>
        )}
        {Array.from({ length: cloudCount }, (_, i) => {
          const y = 110 + ((i * 97) % 300);
          const s = 0.7 + ((i * 53) % 60) / 100;
          return (
            <g key={i} className="hw-drift hw-anim" style={{ animationDuration: `${drift * (1 + (i % 3) * 0.25)}s`, animationDelay: `-${(i * drift) / Math.max(1, cloudCount)}s` }}>
              <Cloud y={y} s={s} fill={cloudFill} shade={cloudShade} />
            </g>
          );
        })}
        {kind === "storm" && <rect className="hw-flash hw-anim" width="2576" height="1449" fill="#EEF1FF" opacity="0" />}
      </g>
      )}

      {/* The same sky through the windows. */}
      <g mask="url(#hw-win)">
        {skyRects(0.55)}
        {rainLevel > 0 && (
          <g transform={`skewX(-${lean})`}>
            <g className="hw-fall hw-anim" style={{ animationDuration: "0.55s" }}>
              <rect x="-400" y="-480" width="3400" height="2400" fill="url(#hw-rain)" />
            </g>
          </g>
        )}
        {snowLevel > 0 && (
          <g className="hw-fall-snow hw-anim" style={{ animationDuration: "9s" }}>
            <rect x="0" y="-400" width="2576" height="2200" fill="url(#hw-snow)" />
          </g>
        )}
      </g>

      {/* Snow that has settled: along the roofs, chimney, trees and fence, and over the lawn. */}
      {settled && (
        <g>
          <rect width="2576" height="1449" fill="#F3F6FA" mask="url(#hw-ground)" opacity={snowLevel >= 3 || now.snowDepth > 0.08 ? 0.95 : 0.8} />
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            {SKYLINE.map((d) => (
              <path key={d} d={d} transform="translate(0 9)" stroke="#BFCCDD" strokeWidth="15" opacity=".6" />
            ))}
            {SKYLINE.map((d) => (
              <path key={d + "w"} d={d} transform="translate(0 5)" stroke="#F8FAFD" strokeWidth="13" />
            ))}
          </g>
        </g>
      )}

      {/* Falling rain and snow, outside only. */}
      <g mask="url(#hw-out)">
        {rainLevel > 0 && (
          <g transform={`skewX(-${lean})`}>
            <g className="hw-fall hw-anim" style={{ animationDuration: "0.6s" }}>
              <rect x="-400" y="-480" width="3400" height="2400" fill="url(#hw-rain)" />
            </g>
            {rainLevel >= 2 && (
              <g transform="translate(60 0) scale(1.4)">
                <g className="hw-fall hw-anim" style={{ animationDuration: "0.45s" }}>
                  <rect x="-400" y="-480" width="2600" height="1800" fill="url(#hw-rain)" />
                </g>
              </g>
            )}
            {rainLevel >= 3 && (
              <g transform="translate(25 40) scale(0.8)">
                <g className="hw-fall hw-anim" style={{ animationDuration: "0.5s" }}>
                  <rect x="-400" y="-480" width="4000" height="2600" fill="url(#hw-rain)" />
                </g>
              </g>
            )}
          </g>
        )}
        {snowLevel > 0 && (
          <g transform={`skewX(-${Math.min(14, now.wind * 0.6)})`}>
            <g className="hw-sway hw-anim">
              <g className="hw-fall-snow hw-anim" style={{ animationDuration: "11s" }}>
                <rect x="-200" y="-400" width="3000" height="2200" fill="url(#hw-snow)" />
              </g>
            </g>
            {snowLevel >= 2 && (
              <g transform="translate(70 30) scale(1.5)" className="hw-sway hw-anim" style={{ animationDelay: "-2s" }}>
                <g className="hw-fall-snow hw-anim" style={{ animationDuration: "15s" }}>
                  <rect x="-200" y="-400" width="2000" height="1500" fill="url(#hw-snow)" opacity=".85" />
                </g>
              </g>
            )}
            {snowLevel >= 3 && (
              <g transform="translate(30 90) scale(0.7)">
                <g className="hw-fall-snow hw-anim" style={{ animationDuration: "7s" }}>
                  <rect x="-200" y="-400" width="4000" height="2800" fill="url(#hw-snow)" opacity=".8" />
                </g>
              </g>
            )}
          </g>
        )}
        {kind === "fog" && (
          <g opacity=".55">
            {[[300, 1050, 700], [1300, 1180, 800], [2200, 1000, 650], [900, 760, 600]].map(([x, y, w], i) => (
              <g key={i} className="hw-fog hw-anim" style={{ animationDelay: `-${i * 9}s` }}>
                <ellipse cx={x} cy={y} rx={w} ry={150} fill={isDay ? "url(#hw-fogd)" : "url(#hw-fogn)"} />
              </g>
            ))}
          </g>
        )}
      </g>

    </g>
  );
}

function Cloud({ y, s, fill, shade }: { y: number; s: number; fill: string; shade: string }) {
  // A puffy storybook cloud: a flat-ish base, round tops, a soft shadow along the bottom.
  return (
    <g transform={`translate(0 ${y}) scale(${s})`}>
      <path d="M0 60 C-6 36 18 22 40 30 C48 6 84 -4 104 16 C120 -2 158 2 166 30 C190 24 212 40 206 62 Z" fill={shade} transform="translate(4 8)" opacity=".9" />
      <path d="M0 60 C-6 36 18 22 40 30 C48 6 84 -4 104 16 C120 -2 158 2 166 30 C190 24 212 40 206 62 Z" fill={fill} />
      <path d="M44 32 C54 14 80 8 98 22" fill="none" stroke="#FFFFFF" strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" />
    </g>
  );
}

// Stars scattered across the sky (only where the sky shows, thanks to the mask).
const STARS: [number, number, number][] = Array.from({ length: 70 }, (_, i) => {
  const x = (i * 379) % 2576;
  const y = 20 + ((i * 211) % 520);
  return [x, y, 1.6 + ((i * 7) % 5) * 0.5];
});

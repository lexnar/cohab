"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { logPetTask } from "@/app/actions";
import { clearCountdown } from "@/app/countdown-actions";
import { handToApp } from "@/lib/in-app";
import type { LaundryCardData } from "@/lib/laundry";
import { LAUNDRY_CROP } from "@/lib/house-map";
import type { LitterCardData, PetCardData, TankCardData } from "@/lib/pet-cards";
import { PetPortrait, PORTRAITS } from "./crew-scene";

// Quick cards for the pets. Anything on the page marked data-petcard="<name>" (the pets in the
// house, the crew scenes) opens that pet's card instead of loading their page. The card grows
// out of the spot that was tapped and shrinks back into it when closed. Their full page is one
// tap away inside the card.
type Opened = { kind: "pet" | "tank" | "laundry" | "litter"; id: string; from: DOMRect };

export function PetCards({ data, tanks = [], laundry = null, litter = [] }: { data: PetCardData[]; tanks?: TankCardData[]; laundry?: LaundryCardData | null; litter?: LitterCardData[] }) {
  const [open, setOpen] = useState<Opened | null>(null);
  const trigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const el = (e.target as Element | null)?.closest?.("[data-petcard],[data-tankcard],[data-laundrycard],[data-littercard]") as HTMLElement | null;
      if (!el) return;
      let next: Opened | null = null;
      if (el.dataset.petcard) {
        const pet = data.find((p) => p.key === el.dataset.petcard);
        if (pet) next = { kind: "pet", id: pet.id, from: el.getBoundingClientRect() };
      } else if (el.dataset.littercard) {
        const box = litter.find((l) => l.key === el.dataset.littercard);
        if (box) next = { kind: "litter", id: box.key, from: el.getBoundingClientRect() };
      } else if (el.dataset.laundrycard !== undefined) {
        if (laundry) next = { kind: "laundry", id: "laundry", from: el.getBoundingClientRect() };
      } else if (el.dataset.tankcard) {
        const tank = tanks.find((t) => t.id === el.dataset.tankcard);
        if (tank) next = { kind: "tank", id: tank.id, from: el.getBoundingClientRect() };
      }
      if (!next) return;
      e.preventDefault();
      trigger.current = el;
      setOpen(next);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [data, tanks, laundry, litter]);

  if (!open) return null;
  const onClosed = () => {
    setOpen(null);
    trigger.current?.focus?.();
  };
  if (open.kind === "litter") {
    const box = litter.find((l) => l.key === open.id);
    return box ? <LitterCard box={box} from={open.from} onClosed={onClosed} /> : null;
  }
  if (open.kind === "laundry") return laundry ? <LaundryCard laundry={laundry} from={open.from} onClosed={onClosed} /> : null;
  if (open.kind === "tank") {
    const tank = tanks.find((t) => t.id === open.id);
    return tank ? <TankCard tank={tank} from={open.from} onClosed={onClosed} /> : null;
  }
  const pet = data.find((p) => p.id === open.id);
  return pet ? <PetCard pet={pet} from={open.from} onClosed={onClosed} /> : null;
}

function useSheet(from: DOMRect, onClosed: () => void) {
  const sheet = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);

  const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fromTransform = useCallback(() => {
    const el = sheet.current;
    if (!el) return "none";
    const r = el.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (r.left + r.width / 2);
    const dy = from.top + from.height / 2 - (r.top + r.height / 2);
    return `translate(${dx}px, ${dy}px) scale(0.2)`;
  }, [from]);

  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const quiet = still();
    el.animate(quiet ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: fromTransform(), opacity: 0.3, borderRadius: "40px" }, { transform: "none", opacity: 1 }], { duration: quiet ? 150 : 340, easing: "cubic-bezier(.2,.9,.25,1)" });
    shade.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    closeBtn.current?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [fromTransform]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const el = sheet.current;
    const quiet = still();
    shade.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" });
    const a = el?.animate(quiet ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: "none", opacity: 1 }, { transform: fromTransform(), opacity: 0 }], { duration: quiet ? 120 : 240, easing: "cubic-bezier(.4,0,.8,.4)", fill: "forwards" });
    if (a) a.onfinish = onClosed;
    else onClosed();
  }, [fromTransform, onClosed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab" && sheet.current) {
        const f = sheet.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  return { sheet, shade, closeBtn, close };
}

function useChecks() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const check = (id: string) => {
    setTicked((t) => ({ ...t, [id]: true }));
    start(async () => {
      await logPetTask(id);
      router.refresh();
    });
  };
  return { pending, ticked, check };
}

type SheetParts = ReturnType<typeof useSheet>;
function Frame({ sheet, shade, closeBtn, close, titleId, children }: SheetParts & { titleId: string; children: React.ReactNode }) {
  return (
    <div className="petcard-layer">
      <div ref={shade} className="petcard-shade" onClick={close} aria-hidden />
      <div ref={sheet} className="petcard" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <button ref={closeBtn} type="button" className="petcard-close" onClick={close} aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {children}
      </div>
    </div>
  );
}

const CheckIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

function PetCard({ pet, from, onClosed }: { pet: PetCardData; from: DOMRect; onClosed: () => void }) {
  const { sheet, shade, closeBtn, close } = useSheet(from, onClosed);
  const { pending, ticked, check } = useChecks();
  const titleId = `petcard-${pet.id}`;
  const open = pet.tasks.filter((t) => !t.done && !ticked[t.id]).length;
  return (
    <Frame sheet={sheet} shade={shade} closeBtn={closeBtn} close={close} titleId={titleId}>
        {PORTRAITS[pet.key] ? (
          <PetPortrait artKey={pet.key}>
            <h2 id={titleId}>{pet.name}</h2>
            {pet.facts && <span className="np-sub">{pet.facts}</span>}
          </PetPortrait>
        ) : (
          <div className="row" style={{ gap: 12, padding: "16px 16px 0" }}>
            {pet.photo && <img src={pet.photo} alt="" width={64} height={64} style={{ borderRadius: "50%", objectFit: "cover" }} />}
            <div className="stack" style={{ gap: 2 }}>
              <h2 id={titleId} style={{ margin: 0 }}>{pet.name}</h2>
              {pet.facts && <span className="muted small">{pet.facts}</span>}
            </div>
          </div>
        )}
        <div className="petcard-body">
          {pet.chips.length > 0 && (
            <div className="petcard-chips">
              {pet.chips.map((c) => <span key={c}>{c}</span>)}
            </div>
          )}
          <span className="sec">{pet.tasks.length ? (open ? `Today · ${open} to go` : "Today · all done") : "Today"}</span>
          {pet.tasks.length === 0 && <p className="muted small" style={{ margin: 0 }}>Nothing on {pet.name}&apos;s list today.</p>}
          {pet.tasks.map((t) => {
            const done = t.done || ticked[t.id];
            return (
              <div key={t.id} className={`petcard-task${done ? " done" : ""}`}>
                <span className="stack" style={{ gap: 1, minWidth: 0 }}>
                  <span className="name">{t.label}</span>
                  {t.sub && <span className="small muted">{t.sub}</span>}
                  {t.twice && <span className="small muted">Morning {t.am ? "done" : "not yet"} · evening {t.pm ? "done" : "not yet"}</span>}
                </span>
                <button type="button" className={`check${done ? " done" : ""}`} onClick={() => check(t.id)} disabled={done || pending} aria-label={done ? `${t.label}: done` : `Mark ${t.label} done`}>
                  <CheckIcon />
                </button>
              </div>
            );
          })}
          {pet.shared && (
            <Link href="/pets/cats" className="petcard-shared">
              Shared with the other cats: {pet.shared.open ? `${pet.shared.open} of ${pet.shared.count} to go` : "all done"}
            </Link>
          )}
          <Link href={`/pet/${pet.id}`} className="btn petcard-open">Open {pet.name}&apos;s page</Link>
        </div>
    </Frame>
  );
}

function TankCard({ tank, from, onClosed }: { tank: TankCardData; from: DOMRect; onClosed: () => void }) {
  const { sheet, shade, closeBtn, close } = useSheet(from, onClosed);
  const { pending, ticked, check } = useChecks();
  const titleId = `tankcard-${tank.id}`;
  const c = tank.crop;
  return (
    <Frame sheet={sheet} shade={shade} closeBtn={closeBtn} close={close} titleId={titleId}>
      <div
        className={`tankportrait${c ? "" : " plain"}`}
        style={c ? { aspectRatio: `${c[2]} / ${c[3]}`, backgroundSize: `${(2576 / c[2]) * 100}% auto`, backgroundPosition: `${(c[0] / (2576 - c[2])) * 100}% ${(c[1] / (1449 - c[3])) * 100}%` } : undefined}
      >
        <div className="nameplate">
          <h2 id={titleId}>{tank.name}</h2>
          {tank.facts && <span className="np-sub">{tank.facts}</span>}
        </div>
      </div>
      <div className="petcard-body">
        {tank.stock.length > 0 && (
          <>
            <span className="sec">Living here</span>
            <div className="petcard-chips">
              {tank.stock.map((x) => <span key={x}>{x}</span>)}
            </div>
          </>
        )}
        <span className="sec">Care</span>
        {tank.tasks.length === 0 && <p className="muted small" style={{ margin: 0 }}>No care set up for this tank yet.</p>}
        {tank.tasks.map((t) => {
          const done = !!ticked[t.id];
          return (
            <div key={t.id} className={`petcard-task${done ? " done" : ""}`}>
              <span className="stack" style={{ gap: 1, minWidth: 0 }}>
                <span className="name">{t.label}</span>
                <span className="small muted">{done ? "Just now" : t.last}</span>
              </span>
              <button type="button" className={`check${done ? " done" : ""}`} onClick={() => check(t.id)} disabled={done || pending} aria-label={done ? `${t.label}: logged` : `Log ${t.label} now`}>
                <CheckIcon />
              </button>
            </div>
          );
        })}
        <Link href={`/tank/${tank.id}`} className="btn petcard-open">Open the {tank.name} page</Link>
      </div>
    </Frame>
  );
}

const clockAt = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

function LaundryCard({ laundry, from, onClosed }: { laundry: LaundryCardData; from: DOMRect; onClosed: () => void }) {
  const { sheet, shade, closeBtn, close } = useSheet(from, onClosed);
  const { pending, ticked, check } = useChecks();
  const router = useRouter();
  const [now, setNow] = useState(0);
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const start = (id: string, minutes: number | null) => {
    if (minutes) handToApp(id); // the app shows the live countdown in the shade
    check(id);
  };
  const clear = async (id: string) => {
    setCleared((c) => ({ ...c, [id]: true }));
    await clearCountdown(id);
    router.refresh();
  };
  const runs = laundry.running.filter((r) => !cleared[r.id]);
  const c = LAUNDRY_CROP;
  return (
    <Frame sheet={sheet} shade={shade} closeBtn={closeBtn} close={close} titleId="laundrycard">
      <div className="tankportrait" style={{ aspectRatio: `${c[2]} / ${c[3]}`, backgroundSize: `${(2576 / c[2]) * 100}% auto`, backgroundPosition: `${(c[0] / (2576 - c[2])) * 100}% ${(c[1] / (1449 - c[3])) * 100}%` }}>
        <div className="nameplate">
          <h2 id="laundrycard">Laundry</h2>
          <span className="np-sub">{runs.length ? runs.map((r) => r.label).join(" and ") + " running" : "Nothing running"}</span>
        </div>
      </div>
      <div className="petcard-body">
        {runs.length > 0 && <span className="sec">Running now</span>}
        {now > 0 &&
          runs.map((r) => {
            const left = Math.round((Date.parse(r.endsAt) - now) / 60_000);
            return (
              <div key={r.id} className="laundry-run">
                <span className="stack" style={{ gap: 1, minWidth: 0 }}>
                  <span className="name">{left > 0 ? `${r.label} · ${left} min left` : `${r.label} is done`}</span>
                  <span className="small muted">
                    {left > 0 ? `Done around ${clockAt(r.endsAt)}` : `Since ${clockAt(r.endsAt)}`}
                    {r.next ? ` · then ${r.next}` : ""}
                  </span>
                </span>
                <span className="row" style={{ gap: 6, marginLeft: "auto", flex: "none" }}>
                  {left <= 0 && r.nextId && (
                    <button type="button" className="btn small primary" disabled={pending || ticked[r.nextId]} onClick={() => start(r.nextId!, 1)}>
                      {ticked[r.nextId] ? "Started" : r.next}
                    </button>
                  )}
                  <button type="button" className="btn small outline" onClick={() => clear(r.id)}>
                    {left > 0 ? "Done early" : "Got it"}
                  </button>
                </span>
              </div>
            );
          })}
        <span className="sec">Laundry steps</span>
        {laundry.tasks.length === 0 && <p className="muted small" style={{ margin: 0 }}>No laundry steps set up yet.</p>}
        {laundry.tasks.map((t) => {
          const done = !!ticked[t.id];
          return (
            <div key={t.id} className={`petcard-task${done ? " done" : ""}`}>
              <span className="stack" style={{ gap: 1, minWidth: 0 }}>
                <span className="name">{t.label}</span>
                <span className="small muted">{done ? (t.minutes ? `Started · ${t.minutes} min` : "Just now") : [t.minutes ? `Runs ${t.minutes} min` : "", t.last].filter(Boolean).join(" · ")}</span>
              </span>
              <button type="button" className={`check${done ? " done" : ""}`} onClick={() => start(t.id, t.minutes)} disabled={done || pending} aria-label={done ? `${t.label}: logged` : `Log ${t.label} now`}>
                <CheckIcon />
              </button>
            </div>
          );
        })}
        {laundry.tasks[0] && (
          <Link href={`/chore/${laundry.tasks[0].id}`} className="btn petcard-open">
            Change times and steps
          </Link>
        )}
      </div>
    </Frame>
  );
}

function LitterCard({ box, from, onClosed }: { box: LitterCardData; from: DOMRect; onClosed: () => void }) {
  const { sheet, shade, closeBtn, close } = useSheet(from, onClosed);
  const { pending, ticked, check } = useChecks();
  const c = box.crop;
  const titleId = `littercard-${box.key}`;
  return (
    <Frame sheet={sheet} shade={shade} closeBtn={closeBtn} close={close} titleId={titleId}>
      <div className="tankportrait" style={{ aspectRatio: `${c[2]} / ${c[3]}`, backgroundSize: `${(2576 / c[2]) * 100}% auto`, backgroundPosition: `${(c[0] / (2576 - c[2])) * 100}% ${(c[1] / (1449 - c[3])) * 100}%` }}>
        <div className="nameplate">
          <h2 id={titleId}>{box.title}</h2>
          <span className="np-sub">{box.sub}</span>
        </div>
      </div>
      <div className="petcard-body">
        <span className="sec">Litter</span>
        {box.tasks.map((t) => {
          const done = !!ticked[t.id];
          return (
            <div key={t.id} className={`petcard-task${done ? " done" : ""}`}>
              <span className="stack" style={{ gap: 1, minWidth: 0 }}>
                <span className="name">{t.label}</span>
                <span className="small muted">{done ? "Just now" : t.last}</span>
              </span>
              <button type="button" className={`check${done ? " done" : ""}`} onClick={() => check(t.id)} disabled={done || pending} aria-label={done ? `${t.label}: logged` : `Log ${t.label} now`}>
                <CheckIcon />
              </button>
            </div>
          );
        })}
        <Link href={`/chore/${box.tasks[0].id}`} className="btn petcard-open">
          Change how often
        </Link>
      </div>
    </Frame>
  );
}

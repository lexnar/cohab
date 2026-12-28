"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { logPetTask } from "@/app/actions";
import type { PetCardData } from "@/lib/pet-cards";
import { PetPortrait, PORTRAITS } from "./crew-scene";

// Quick cards for the pets. Anything on the page marked data-petcard="<name>" (the pets in the
// house, the crew scenes) opens that pet's card instead of loading their page. The card grows
// out of the spot that was tapped and shrinks back into it when closed. Their full page is one
// tap away inside the card.
export function PetCards({ data }: { data: PetCardData[] }) {
  const [open, setOpen] = useState<{ pet: PetCardData; from: DOMRect } | null>(null);
  const trigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const el = (e.target as Element | null)?.closest?.("[data-petcard]") as HTMLElement | null;
      if (!el) return;
      const pet = data.find((p) => p.key === el.dataset.petcard);
      if (!pet) return;
      e.preventDefault();
      trigger.current = el;
      setOpen({ pet, from: el.getBoundingClientRect() });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [data]);

  if (!open) return null;
  const fresh = data.find((p) => p.id === open.pet.id) ?? open.pet; // picks up checks after a refresh
  return (
    <PetCard
      pet={fresh}
      from={open.from}
      onClosed={() => {
        setOpen(null);
        trigger.current?.focus?.();
      }}
    />
  );
}

function PetCard({ pet, from, onClosed }: { pet: PetCardData; from: DOMRect; onClosed: () => void }) {
  const sheet = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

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

  const check = (id: string) => {
    setTicked((t) => ({ ...t, [id]: true }));
    start(async () => {
      await logPetTask(id);
      router.refresh();
    });
  };

  const titleId = `petcard-${pet.id}`;
  const open = pet.tasks.filter((t) => !t.done && !ticked[t.id]).length;
  return (
    <div className="petcard-layer">
      <div ref={shade} className="petcard-shade" onClick={close} aria-hidden />
      <div ref={sheet} className="petcard" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <button ref={closeBtn} type="button" className="petcard-close" onClick={close} aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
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
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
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
      </div>
    </div>
  );
}

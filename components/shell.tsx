import { VERSION } from "@/lib/version";
import Link from "next/link";
import { loadMe, loadNotesFor } from "@/lib/home";
import { InstallPrompt, RefreshOnFocus, TweakButton } from "./client";
import { ServiceWorker } from "./push";
import { Handoff } from "./handoff";
import { BankAutoSync } from "./bank";
import { TimerBar } from "./timer-bar";
import { plaidConfigured } from "@/lib/plaid";
import { personColor } from "@/lib/themes";
import { AccountSwitcher, SharedDisplaySync } from "./accounts";
import { BillIcon, CalendarIcon, HomeIcon, HouseIcon, NotesIcon, PawIcon, TuneIcon } from "./icons";

type Tab = "home" | "calendar" | "house" | "pets" | "bills" | "notes" | "tune" | null;

// The frame around every signed-in screen: nav (bottom on phones, a rail on tablets and
// laptops), the tweak button, and refreshing when you come back to the app.
export async function Shell({ active, wide, hero, children }: { active: Tab; wide?: boolean; hero?: React.ReactNode; children: React.ReactNode }) {
  const { home, user, me, members } = await loadMe();
  const person = (p: { id: string; display_name: string; color: string }) => ({ id: p.id, display_name: p.display_name, color: p.color });
  const notes = home && user ? await loadNotesFor(home.id, user.id) : null;
  const notesDot = Boolean(notes && notes.ready.length);
  const item = (tab: Tab, href: string, label: string, icon: React.ReactNode, dot = false) => (
    <Link href={href} aria-current={active === tab ? "page" : undefined}>
      {icon}
      {label}
      {dot && <span className="dot" aria-label="something new" />}
    </Link>
  );
  return (
    <div className={`app${hero ? " has-hero" : ""}`}>
      {VERSION.test && <div className="testbuild">Test build</div>}
      <nav className="nav" aria-label="Main">
        <span className="brand" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-v2.png" alt="" width={56} height={56} />
        </span>
        {item("home", "/", "Home", <HomeIcon size={26} />)}
        {item("calendar", "/calendar", "Calendar", <CalendarIcon size={26} />)}
        {item("house", "/house", "House", <HouseIcon size={26} />)}
        {item("pets", "/pets", "Pets", <PawIcon size={26} />)}
        {item("bills", "/bills", "Bills", <BillIcon size={26} />)}
        {item("notes", "/notes", "Notes", <NotesIcon size={26} />, notesDot)}
        {item("tune", "/tune", "Tune", <TuneIcon size={26} />)}
        {me && home && <AccountSwitcher me={person(me)} members={members.map(person)} colorOf={Object.fromEntries(members.map((m) => [m.id, personColor(m.color)]))} />}
      </nav>
      {hero}
      <main id="main" className={`main${wide ? " wide" : ""}`}>
        {user && <TimerBar userId={user.id} />}
        {children}
      </main>
      {home && <TweakButton />}
      <RefreshOnFocus />
      {me && <SharedDisplaySync me={person(me)} />}
      <ServiceWorker />
      <Handoff />
      {plaidConfigured && <BankAutoSync />}
      {home && <InstallPrompt />}
    </div>
  );
}

export function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="link row" style={{ alignSelf: "flex-start", minHeight: 44, fontWeight: 500 }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
        <path d="M15 6l-6 6 6 6" />
      </svg>
      {label}
    </Link>
  );
}

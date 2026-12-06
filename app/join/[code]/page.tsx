import { redirect } from "next/navigation";
import { JoinForm } from "@/components/join";
import { SignInForm } from "@/components/sign-in";
import { loadMe } from "@/lib/home";

export const metadata = { title: "Join a home · CoHab" };

// Where the QR code on someone's Settings page leads. Joining always takes a tap, so
// opening the link alone never adds anyone.
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const { user, home } = await loadMe();
  if (home) redirect("/");
  return (
    <main className="main">
      <div className="stack" style={{ gap: 6, marginTop: 24 }}>
        <h1>Join a home on CoHab</h1>
        <p className="muted">{user ? "One tap and you're in." : "Sign in first, then you'll join right after."}</p>
      </div>
      {user ? (
        <div className="card">
          <JoinForm code={clean} />
        </div>
      ) : (
        <SignInForm google next={`/join/${clean}`} />
      )}
    </main>
  );
}

import { redirect } from "next/navigation";
import { markFeedback } from "../actions";
import { CopyButton } from "@/components/client";
import { Back, Shell } from "@/components/shell";
import { loadMe, nameOf } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { lastDoneLabel } from "@/lib/time";

export const metadata = { title: "Tweaks · CoHab" };

// Everything suggested with "Suggest a tweak". "Copy all" makes a block to paste to Claude.
export default async function FeedbackPage() {
  const { user, home, members } = await loadMe();
  if (!user || !home) redirect("/");
  const supabase = await createClient();
  const { data } = await supabase.from("feedback").select("id, user_id, page, body, status, created_at").eq("home_id", home.id).order("created_at", { ascending: false });
  const items = data ?? [];
  const open = items.filter((f) => f.status === "open");
  const done = items.filter((f) => f.status === "done");
  const forClaude = open.map((f) => `- [${nameOf(members, f.user_id)} on ${f.page || "/"}, ${f.created_at.slice(0, 10)}] ${f.body}`).join("\n");

  const list = (rows: typeof items) =>
    rows.map((f) => (
      <div key={f.id} className="card" style={{ gap: 6 }}>
        <span className="muted small">
          {nameOf(members, f.user_id, user.id) === "you" ? "You" : nameOf(members, f.user_id)} · {f.page || "/"} · {lastDoneLabel(f.created_at)}
        </span>
        <p style={{ whiteSpace: "pre-wrap" }}>{f.body}</p>
        <form action={markFeedback.bind(null, f.id, f.status !== "done")}>
          <button type="submit" className="link small">
            {f.status === "done" ? "Move back to open" : "Mark as handled"}
          </button>
        </form>
      </div>
    ));

  return (
    <Shell active={null}>
      <Back href="/settings" label="Settings" />
      <div className="row between wrap">
        <h1>Tweaks</h1>
        {open.length > 0 && <CopyButton text={`CoHab tweaks to work on:\n${forClaude}`} label="Copy all for Claude" />}
      </div>
      <p className="muted">Paste the copied list into your chat with Claude and the changes get made.</p>
      {open.length ? list(open) : <p className="muted">Nothing open. Tap &ldquo;Suggest a tweak&rdquo; on any screen to add one.</p>}
      {done.length > 0 && (
        <details>
          <summary className="fold">
            <span>{done.length} handled</span>
          </summary>
          <div className="stack" style={{ marginTop: 10 }}>
            {list(done)}
          </div>
        </details>
      )}
    </Shell>
  );
}

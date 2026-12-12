import { MediaPicker } from "@/components/signs";
import { Submit } from "@/components/client";
import { ORIGINS, type Sign } from "@/lib/signs";
import type { Pet } from "@/lib/home";

// Adding and editing a sign use the same form.
export function SignForm({ action, homeId, pets, sign, who, kind, mediaUrl, submit }: {
  action: (fd: FormData) => Promise<void>;
  homeId: string;
  pets: Pet[];
  sign?: Sign;
  who: string;
  kind?: string;
  mediaUrl?: string | null;
  submit: string;
}) {
  const individuals = pets.filter((p) => p.species !== "Group");
  return (
    <form action={action} className="form">
      <label className="stack" style={{ gap: 4 }}>
        <span className="label">What it means</span>
        <input name="meaning" className="field" required maxLength={60} defaultValue={sign?.meaning} placeholder="Sit, outside, dinner, gentle…" />
      </label>
      <label className="stack" style={{ gap: 4 }}>
        <span className="label">Who it&rsquo;s for</span>
        <select name="pet" className="field" defaultValue={sign ? (sign.pet_id ?? "ours") : who}>
          {individuals.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value="ours">Us (ASL we&rsquo;re learning)</option>
        </select>
      </label>
      <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
        <legend className="label">Where it comes from</legend>
        <div className="chips">
          {ORIGINS.map((o) => (
            <label key={o.id} title={o.hint}>
              <input type="radio" name="origin" value={o.id} defaultChecked={(sign?.origin ?? "asl") === o.id} className="sr" />
              <span className="chip">{o.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="stack" style={{ gap: 4 }}>
        <span className="label">ASL word it&rsquo;s based on (optional)</span>
        <input name="asl_word" className="field" maxLength={40} defaultValue={sign?.asl_word} placeholder="TOILET for potty" style={{ textTransform: "uppercase" }} />
      </label>
      <label className="stack" style={{ gap: 4 }}>
        <span className="label">How to do it</span>
        <textarea name="how" className="field" maxLength={600} defaultValue={sign?.how} placeholder="Handshape, which way the palm faces, the motion. Note if one of you does it differently." />
      </label>
      <MediaPicker homeId={homeId} url={mediaUrl} kind={sign?.media_kind} />
      <details open={kind === "cue" || undefined}>
        <summary className="link small">More</summary>
        <div className="form" style={{ marginTop: 8 }}>
          <label className="row" style={{ gap: 8 }}>
            <input type="checkbox" name="kind" value="cue" defaultChecked={sign ? sign.kind === "cue" : kind === "cue"} />
            <span>It&rsquo;s a way to get attention, not a sign (a stomp, a light flash, a tap on the shoulder)</span>
          </label>
          <label className="stack" style={{ gap: 4 }}>
            <span className="label">Reference link (optional)</span>
            <input name="ref_url" type="url" className="field" maxLength={300} defaultValue={sign?.ref_url} placeholder="https://www.lifeprint.com/…" />
          </label>
        </div>
      </details>
      <Submit pendingText="Saving…">{submit}</Submit>
    </form>
  );
}

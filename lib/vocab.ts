// Words for "what you do", so naming a chore is two picks instead of typing.
export const VERBS = [
  "Water change", "Feed", "Clean the filter", "Trim plants", "Top off",
  "Scoop", "Change litter", "Change pads",
  "Give meds", "Brush", "Walk", "Bath",
  "Clean", "Wipe down", "Vacuum", "Sweep", "Mop", "Dust",
  "Take out", "Empty", "Refill", "Restock", "Wash", "Water", "Check",
];

// The verb part of a name like "Water change · 33 Long".
export const verbOf = (name: string) => (name.includes(" · ") ? name.split(" · ")[0].trim() : null);

export const choreName = (verb: string, thing: string) => (thing ? `${verb.trim()} · ${thing.trim()}` : verb.trim()).slice(0, 80);

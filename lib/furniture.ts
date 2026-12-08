// Furniture and other things with a real size on the floor plan (inches, like the rooms):
// couches, appliances, litter boxes, tanks, beds. Drawn as soft shapes so the plan stays calm.

export type ItemKind = { kind: string; label: string; hue: string };
export const ITEM_KINDS: ItemKind[] = [
  { kind: "furniture", label: "Furniture", hue: "#8a6a4a" },
  { kind: "appliance", label: "Appliance", hue: "#5f7387" },
  { kind: "litter", label: "Litter box", hue: "#c98500" },
  { kind: "tank", label: "Tank", hue: "#2a78d6" },
  { kind: "bed", label: "Bed or crate", hue: "#6250d6" },
  { kind: "storage", label: "Storage", hue: "#7a7a6a" },
  { kind: "plant", label: "Plants", hue: "#3a9a4a" },
  { kind: "other", label: "Something else", hue: "#6e7f7a" },
];
export const itemKind = (k: string) => ITEM_KINDS.find((x) => x.kind === k) ?? ITEM_KINDS[ITEM_KINDS.length - 1];
export const itemFill = (k: string) => `color-mix(in srgb, ${itemKind(k).hue} 20%, var(--surface))`;
export const itemStroke = (k: string) => `color-mix(in srgb, ${itemKind(k).hue} 70%, var(--ink))`;

// Typical sizes to start from (width x depth, inches); resize to match the real thing.
export const PRESETS: { label: string; kind: string; w: number; h: number }[] = [
  { label: "Couch", kind: "furniture", w: 84, h: 36 },
  { label: "Loveseat", kind: "furniture", w: 60, h: 36 },
  { label: "Armchair", kind: "furniture", w: 34, h: 34 },
  { label: "Coffee table", kind: "furniture", w: 48, h: 24 },
  { label: "TV stand", kind: "furniture", w: 60, h: 18 },
  { label: "Dining table", kind: "furniture", w: 60, h: 36 },
  { label: "Desk", kind: "furniture", w: 48, h: 24 },
  { label: "Dresser", kind: "furniture", w: 60, h: 20 },
  { label: "Bookshelf", kind: "storage", w: 36, h: 12 },
  { label: "Queen bed", kind: "bed", w: 60, h: 80 },
  { label: "King bed", kind: "bed", w: 76, h: 80 },
  { label: "Dog crate", kind: "bed", w: 42, h: 28 },
  { label: "Dog bed", kind: "bed", w: 36, h: 28 },
  { label: "Cat tree", kind: "furniture", w: 24, h: 24 },
  { label: "Fridge", kind: "appliance", w: 36, h: 30 },
  { label: "Stove", kind: "appliance", w: 30, h: 26 },
  { label: "Dishwasher", kind: "appliance", w: 24, h: 24 },
  { label: "Sink", kind: "appliance", w: 33, h: 22 },
  { label: "Washer", kind: "appliance", w: 27, h: 30 },
  { label: "Dryer", kind: "appliance", w: 27, h: 30 },
  { label: "Breeze box", kind: "litter", w: 24, h: 16 },
  { label: "Breeze XL", kind: "litter", w: 27, h: 18 },
  { label: "Tank", kind: "tank", w: 30, h: 12 },
  { label: "Plants", kind: "plant", w: 24, h: 24 },
];

export type ItemRow = { id: string; floor_id: string; kind: string; label: string; x: number; y: number; w: number; h: number; link: string; notes: string };

// 27 -> 2′3″
export const feet = (inches: number) => {
  const i = Math.round(inches);
  const f = Math.floor(i / 12);
  return f ? `${f}′${i % 12 ? `${i % 12}″` : ""}` : `${i}″`;
};

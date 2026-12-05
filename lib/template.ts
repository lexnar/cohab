// Floor plans a new home can start from. Rooms are rectangles on a 350-wide grid.
// "traced" is Alex and Jenn's house, traced from their floor plan and sketch; rooms are
// numbered until they're named in the app.

export type RoomSeed = { number?: number; name?: string; kind?: "room" | "stairs" | "entry" | "roof"; x: number; y: number; w: number; h: number };
export type FloorSeed = { name: string; width: number; height: number; rooms: RoomSeed[] };

export const TEMPLATES: Record<string, { label: string; floors: FloorSeed[] }> = {
  traced: {
    label: "Our floor plan (traced)",
    floors: [
      {
        name: "Main floor",
        width: 350,
        height: 377,
        rooms: [
          { number: 1, x: 0, y: 0, w: 295, h: 57 },
          { number: 2, x: 0, y: 54, w: 84, h: 165 },
          { kind: "stairs", name: "Stairs", x: 81, y: 54, w: 126, h: 165 },
          { number: 3, x: 204, y: 54, w: 91, h: 165 },
          { number: 4, x: 0, y: 216, w: 207, h: 137 },
          { number: 5, x: 204, y: 216, w: 146, h: 161 },
          { kind: "entry", name: "Entry", x: 107, y: 326, w: 72, h: 51 },
        ],
      },
      {
        name: "Upstairs",
        width: 350,
        height: 242,
        rooms: [
          { kind: "roof", name: "Roof", x: 0, y: 0, w: 350, h: 60 },
          { number: 6, x: 0, y: 57, w: 192, h: 120 },
          { number: 7, x: 189, y: 57, w: 161, h: 122 },
          { kind: "stairs", name: "Hall", x: 158, y: 174, w: 71, h: 68 },
          { number: 8, x: 0, y: 174, w: 161, h: 68 },
          { number: 9, x: 226, y: 176, w: 124, h: 66 },
        ],
      },
      { name: "Basement", width: 350, height: 240, rooms: [{ name: "Basement", x: 0, y: 0, w: 350, h: 240 }] },
    ],
  },
  simple: {
    label: "A simple layout to rename",
    floors: [
      {
        name: "Main floor",
        width: 350,
        height: 300,
        rooms: [
          { name: "Living room", x: 0, y: 0, w: 203, h: 160 },
          { name: "Kitchen", x: 200, y: 0, w: 150, h: 160 },
          { name: "Bedroom", x: 0, y: 157, w: 203, h: 143 },
          { name: "Bathroom", x: 200, y: 157, w: 150, h: 143 },
        ],
      },
    ],
  },
};

// Chores a new home can tick to start with. kind obligation = must happen (pets).
export const STARTER_CHORES: { name: string; kind: "chore" | "obligation"; every_days: number | null; level: number; on: boolean }[] = [
  { name: "Feed the cats", kind: "obligation", every_days: 1, level: 1, on: true },
  { name: "Feed the dogs", kind: "obligation", every_days: 1, level: 1, on: true },
  { name: "Feed the tanks", kind: "obligation", every_days: 1, level: 1, on: true },
  { name: "Load or unload the dishwasher", kind: "chore", every_days: 1, level: 2, on: true },
  { name: "Scoop the litter boxes", kind: "chore", every_days: 1, level: 2, on: true },
  { name: "Trash out", kind: "chore", every_days: 7, level: 2, on: true },
  { name: "Recycling out", kind: "chore", every_days: 7, level: 1, on: true },
  { name: "Vacuum", kind: "chore", every_days: 3, level: 3, on: true },
  { name: "Tank water changes", kind: "chore", every_days: 7, level: 4, on: true },
  { name: "Full litter change", kind: "chore", every_days: 14, level: 4, on: false },
  { name: "Laundry", kind: "chore", every_days: 4, level: 3, on: false },
  { name: "Change the sheets", kind: "chore", every_days: 14, level: 3, on: false },
  { name: "Wipe the counters", kind: "chore", every_days: 2, level: 1, on: false },
  { name: "Clean the bathroom", kind: "chore", every_days: 7, level: 3, on: false },
];

export const INTERVALS: { days: number | null; label: string }[] = [
  { days: 1, label: "Every day" },
  { days: 2, label: "Every 2 days" },
  { days: 3, label: "Every 3 days" },
  { days: 7, label: "Every week" },
  { days: 14, label: "Every 2 weeks" },
  { days: 30, label: "Every month" },
  { days: null, label: "Whenever it's needed" },
];
export const intervalLabel = (d: number | null) => INTERVALS.find((i) => i.days === d)?.label ?? `Every ${d} days`;

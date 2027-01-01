// Where things are in the painted house (public/scene/house-v2.webp, 2576×1449 painting units).
// Shared by the house on Home and the quick cards, so a repaint only needs updating here.

export type TankSpot = { match: RegExp; x: number; y: number; w: number; h: number; where: string; big?: boolean }; // big: room for a worded tag

// Matched against tank names in order; the first tank that matches takes the spot.
export const TANK_SPOTS: TankSpot[] = [
  { match: /\b60\b|breeder/i, x: 925, y: 528, w: 100, h: 62, where: "bedroom", big: true },
  { match: /evo|13\.5/i, x: 1303, y: 543, w: 49, h: 30, where: "bedroom" },
  { match: /\b14\b|cube/i, x: 1375, y: 572, w: 47, h: 40, where: "bedroom" },
  { match: /^45\b|\b45 ?gal/i, x: 622, y: 838, w: 86, h: 58, where: "living room" },
  { match: /3\.6|imagitarium/i, x: 722, y: 876, w: 44, h: 40, where: "living room" },
  { match: /viv|frog|dart/i, x: 445, y: 885, w: 76, h: 82, where: "living room" },
  { match: /\b36\b|bow/i, x: 1335, y: 828, w: 86, h: 78, where: "dining room" },
  { match: /\b33\b|long/i, x: 1428, y: 815, w: 125, h: 55, where: "dining room", big: true },
  { match: /\b10\b/i, x: 1430, y: 918, w: 122, h: 68, where: "dining room" },
  { match: /\b24\b|lifegard/i, x: 805, y: 1172, w: 92, h: 55, where: "basement", big: true },
];

export const CAT_ROOM = { x: 425, y: 338, w: 420, h: 330 };
export const CAT_ROOM_CROP: [number, number, number, number] = [425, 335, 420, 330];
// Litter boxes: x, y, w, h.
export const LITTER_SPOTS: { entry: [number, number, number, number]; catroom: [number, number, number, number] } = {
  entry: [1022, 936, 66, 66],
  catroom: [452, 602, 192, 64],
};
export const LAUNDRY = { x: 1512, y: 1100, w: 96, h: 186 }; // the stacked washer and dryer
export const LAUNDRY_CROP: [number, number, number, number] = [1440, 1086, 440, 262];

// A card header crop centred on a spot, kept inside the painting.
export function cropAround(x: number, y: number, w: number, h: number): [number, number, number, number] {
  const cw = 520, ch = 300;
  const cx = Math.min(Math.max(x + w / 2 - cw / 2, 0), 2576 - cw);
  const cy = Math.min(Math.max(y + h / 2 - ch / 2 - 20, 0), 1449 - ch);
  return [Math.round(cx), Math.round(cy), cw, ch];
}

// Things you can mark on the floor plan. Each has a simple icon (24×24 stroke paths) and a
// color group so related things look related: devices blue, safety warm, pets green.

export type MarkerKind = { kind: string; label: string; group: "device" | "safety" | "pets" | "other"; path: string };

export const MARKER_KINDS: MarkerKind[] = [
  { kind: "camera", label: "Camera", group: "device", path: "M3 8h12v8H3zM15 11l6-3v8l-6-3" },
  { kind: "switch", label: "Smart switch", group: "device", path: "M7 3h10v18H7zM12 7v5" },
  { kind: "plug", label: "Smart plug", group: "device", path: "M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3" },
  { kind: "light", label: "Light", group: "device", path: "M9 18h6M10 21h4M12 3a6 6 0 0 1 4 10.5V16H8v-2.5A6 6 0 0 1 12 3z" },
  { kind: "speaker", label: "Speaker", group: "device", path: "M6 3h12v18H6zM12 14m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 7v.01" },
  { kind: "wifi", label: "Router or Wi-Fi", group: "device", path: "M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.01" },
  { kind: "thermostat", label: "Thermostat", group: "device", path: "M12 3a2 2 0 0 1 2 2v9a4 4 0 1 1-4 0V5a2 2 0 0 1 2-2z" },
  { kind: "sensor", label: "Sensor", group: "device", path: "M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10" },
  { kind: "nfc", label: "NFC tag", group: "other", path: "M6 4h12v16H6zM9.5 9a4 4 0 0 1 0 6M12 7.5a6.5 6.5 0 0 1 0 9M14.5 6a9 9 0 0 1 0 12" },
  { kind: "water", label: "Water shutoff", group: "safety", path: "M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" },
  { kind: "breaker", label: "Breaker panel", group: "safety", path: "M5 3h14v18H5zM13 6l-3 6h4l-3 6" },
  { kind: "extinguisher", label: "Fire extinguisher", group: "safety", path: "M9 8h6v13H9zM12 8V5M12 5h4l2 2M10 3h4" },
  { kind: "firstaid", label: "First aid", group: "safety", path: "M4 6h16v13H4zM12 9v7M8.5 12.5h7M9 6V4h6v2" },
  { kind: "key", label: "Spare key", group: "safety", path: "M8 14m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0M11 11l9-9M17 5l2 2M15 7l2 2" },
  { kind: "meds", label: "Pet meds", group: "pets", path: "M8 3h8v4H8zM6 7h12v14H6zM12 11v6M9 14h6" },
  { kind: "food", label: "Pet food", group: "pets", path: "M4 12h16l-2 8H6zM8 12V7a4 4 0 0 1 8 0v5" },
  { kind: "bowl", label: "Bowls", group: "pets", path: "M3 12h18a9 6 0 0 1-18 0zM8 9c0-2 8-2 8 0" },
  { kind: "litter", label: "Litter box", group: "pets", path: "M3 10h18v9H3zM6 10V7h12v3" },
  { kind: "crate", label: "Crate or bed", group: "pets", path: "M3 6h18v14H3zM7 6v14M11 6v14M15 6v14" },
  { kind: "leash", label: "Leashes", group: "pets", path: "M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 9c0 6-6 6-6 12M12 9c0 6 6 6 6 12" },
  { kind: "other", label: "Something else", group: "other", path: "M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 8v5M12 16v.01" },
];

export const GROUP_COLORS: Record<MarkerKind["group"], string> = { device: "#2e5c8a", safety: "#b4581f", pets: "#2f8550", other: "#4e625d" };
export const NFC_COLOR = "#7a4fb3";
export const markerColor = (kind: string) => (kind === "nfc" ? NFC_COLOR : GROUP_COLORS[kindOf(kind).group]);
export const kindOf = (k: string) => MARKER_KINDS.find((m) => m.kind === k) ?? MARKER_KINDS[MARKER_KINDS.length - 1];

export type MarkerRow = { id: string; floor_id: string; kind: string; label: string; notes: string; target: string; x: number; y: number };
export type Target = { href: string; label: string };

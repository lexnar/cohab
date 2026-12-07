// Each person's theme: the whole palette, light and dark. The full set of colors lives in
// globals.css; these are the few needed outside CSS (previews, status bar, name colors).
export type ThemeColors = { bg: string; surface: string; ink: string; accent: string; soft: string };
export type Theme = { v: string; name: string; light: ThemeColors; dark: ThemeColors };

export const THEMES: Theme[] = [
  { v: "teal", name: "Sea glass", light: {"bg": "#f2f7f5", "surface": "#ffffff", "ink": "#16302b", "accent": "#1f7a72", "soft": "#dcefec"}, dark: {"bg": "#101816", "surface": "#18231f", "ink": "#e6efec", "accent": "#4fb3a8", "soft": "#1d3a36"} },
  { v: "cream", name: "Cream", light: {"bg": "#f3ebd6", "surface": "#fffaf0", "ink": "#33291a", "accent": "#4f7a4a", "soft": "#e1ead6"}, dark: {"bg": "#1b1812", "surface": "#252118", "ink": "#f1e9d6", "accent": "#9cc08f", "soft": "#2c3a26"} },
  { v: "purple", name: "Lavender", light: {"bg": "#f4f2fa", "surface": "#ffffff", "ink": "#231d3d", "accent": "#5a49a8", "soft": "#e9e4f6"}, dark: {"bg": "#15131f", "surface": "#1e1b2c", "ink": "#ece9f6", "accent": "#a497e6", "soft": "#2c2747"} },
  { v: "rose", name: "Rose", light: {"bg": "#fbf2f3", "surface": "#ffffff", "ink": "#3a1d24", "accent": "#a3435e", "soft": "#f7e1e7"}, dark: {"bg": "#1d1316", "surface": "#281b1f", "ink": "#f5e6ea", "accent": "#e98ea7", "soft": "#42242d"} },
  { v: "rust", name: "Terracotta", light: {"bg": "#faf3ee", "surface": "#fffbf8", "ink": "#3a2219", "accent": "#a5492c", "soft": "#f6e3dc"}, dark: {"bg": "#1c1411", "surface": "#261b17", "ink": "#f3e6de", "accent": "#e08a67", "soft": "#42291f"} },
  { v: "blue", name: "Lake", light: {"bg": "#f1f5fa", "surface": "#ffffff", "ink": "#172739", "accent": "#2e5c8a", "soft": "#e0eaf4"}, dark: {"bg": "#0f1620", "surface": "#172130", "ink": "#e5edf6", "accent": "#7aa9da", "soft": "#1f3550"} },
  { v: "charcoal", name: "Graphite", light: {"bg": "#f4f4f2", "surface": "#ffffff", "ink": "#1d1d1b", "accent": "#2b2b2b", "soft": "#e6e6e3"}, dark: {"bg": "#121212", "surface": "#1c1c1b", "ink": "#ececea", "accent": "#dcdcd8", "soft": "#2f2f2d"} },
];
export const THEME_IDS = THEMES.map((t) => t.v);
export const themeOf = (v?: string | null) => THEMES.find((t) => t.v === v) ?? THEMES[0];
// A person's color as a dot or name tag (always the light version's highlight).
export const personColor = (v?: string | null) => themeOf(v).light.accent;

export type Mode = "auto" | "light" | "dark";
export const MODES: { v: Mode; name: string }[] = [
  { v: "auto", name: "Match the device" },
  { v: "light", name: "Always light" },
  { v: "dark", name: "Always dark" },
];

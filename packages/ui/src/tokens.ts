// Design tokens — dark-first unified system (defaults for web + extension).
// Keep surfaces cool-teal tinted; accents stay one family for cohesiveness.

export const colors = {
  background: "#0b0d12",
  backgroundPanic: "#0e1015",
  /** Sidebar, sticky bars, recessed strips */
  surface: "#131722",
  surfaceElevated: "#1a1f2d",
  text: "#edf0f7",
  textMuted: "#a0a8bc",

  accent: "#2dd4bf",
  accentMuted: "#1a9e8f",

  coral: "#f08078",
  green: "#4ade93",
  amber: "#e8bd5c",

  border: "#2e3445",
  borderSubtle: "#242a3a",

  cardBg: "#121724",
  cardBorder: "#30374b",

  /** Inputs, nested wells */
  inputBg: "#101521",
  /** Text/icons on accent-filled CTAs */
  onAccent: "#031016",
  /** Modal scrims */
  overlay: "rgba(8, 10, 16, 0.76)",
} as const;

export const typography = {
  serif: '"DM Serif Display", Georgia, serif',
  sans: 'Inter, -apple-system, system-ui, sans-serif',

  sizes: {
    hero: "48px",
    h1: "36px",
    h2: "24px",
    body: "16px",
    small: "14px",
    tiny: "12px",
  },
} as const;

export const spacing = {
  xs: "4px",
  sm: "8px",
  md: "16px",
  lg: "24px",
  xl: "32px",
  xxl: "48px",
} as const;

export const radii = {
  sm: "8px",
  md: "12px",
  lg: "16px",
  xl: "24px",
  pill: "9999px",
} as const;

export const shadows = {
  card: "inset 0 1px 0 rgba(255,255,255,0.06), 0 14px 40px rgba(0,0,0,0.4)",
  popover: "0 30px 90px rgba(0,0,0,0.48)",
  floatingButton: "0 10px 36px rgba(45,212,191,0.28)",
} as const;

/** Same steps as the health verdict in the engine: 80 is strong, 70 is good, lower is worth a look. */
export function fitScoreColor(score: number): string {
  if (score >= 80) return colors.green;
  if (score >= 70) return colors.accent;
  return colors.amber;
}

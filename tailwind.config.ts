import type { Config } from "tailwindcss";
import palette from "tailwindcss/colors";

/**
 * A color the admin can swap. Everywhere on the site it's exactly the hex given here; inside .adm
 * (the admin, see globals.css) the variable is set and the same class turns light. That's how every
 * admin screen, and any shared component used on one, follows the light theme without its own classes.
 */
const swap = (name: string, hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(var(--adm-${name}, ${n >> 16} ${(n >> 8) & 255} ${n & 255}) / <alpha-value>)`;
};
const swapAll = <T extends Record<string, string>>(prefix: string, shades: T) =>
  Object.fromEntries(Object.entries(shades).map(([k, hex]) => [k, swap(`${prefix}-${k}`, hex)])) as T;
/** The pale shades (50 to 400) are for text on the dark theme, so those are the ones that swap. */
const pale = (name: string, shades: Record<string, string>) => ({
  ...shades,
  ...Object.fromEntries(["50", "100", "200", "300", "400"].filter((k) => shades[k]).map((k) => [k, swap(`${name}-text`, shades[k])])),
});

const ocean = {
  950: "#020b18",
  900: "#041525",
  800: "#072236",
  700: "#0a3352",
  600: "#0e4a76",
  500: "#1264a0",
  400: "#1a82cc",
  300: "#3aa3e8",
  200: "#7dc4f0",
  100: "#c2e4fa",
  50:  "#edf7fe",
};

const coral = { 500: "#ff6b47", 400: "#ff8a6b", 300: "#ffaa91" };

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // Class names kept in shared style maps (Society theme, trophy tiers).
    "./src/lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ocean: swapAll("ocean", ocean),
        brine: {
          900: "#0d1f1a",
          800: "#1a3d32",
          700: "#235043",
          600: "#2e6857",
          500: "#3a836e",
          400: "#4da08a",
          300: "#6bbda7",
          200: "#99d4c4",
          100: "#cceae3",
        },
        coral,
        sand: {
          900: "#1a1510",
          800: "#2e2518",
          700: "#4a3d28",
          200: "#d4c4a0",
          100: "#ece4d0",
          50:  "#faf7f0",
        },
      },
      // Text only: saturated blue on near-black is hard to read, so the shades
      // used for secondary text are lifted and softened. They still step down
      // 300 > 400 > 500 > 600 so muted text looks muted. ocean-400 (secondary
      // text across the site) goes from 4.0:1 to 8.8:1 contrast on cards.
      // Backgrounds, borders and buttons keep the original palette above.
      textColor: {
        ocean: swapAll("ink", {
          ...ocean,
          300: "#8ec8f0",
          400: "#a3c3de",
          500: "#83aed2",
          600: "#6f9cc0",
        }),
        white: swap("white", "#ffffff"),
        amber: pale("amber", palette.amber),
        emerald: pale("emerald", palette.emerald),
        sky: pale("sky", palette.sky),
        red: pale("red", palette.red),
        rose: pale("rose", palette.rose),
        violet: pale("violet", palette.violet),
        orange: pale("orange", palette.orange),
        coral: pale("coral", coral),
      },
      // Fades keep the plain colors: Tailwind can't work out the see-through end of a variable.
      gradientColorStops: { ocean },
      // Hairlines are white at 5 to 15% on the dark theme.
      borderColor: { white: swap("line", "#ffffff") },
      divideColor: { white: swap("line", "#ffffff") },
      ringColor: { white: swap("line", "#ffffff") },
      fontFamily: {
        display: ["var(--font-display)"],
        body: ["var(--font-body)"],
        serif: ["var(--font-serif)"],
        mono: ["var(--font-mono)"],
      },
      backgroundImage: {
        "ocean-gradient": "linear-gradient(135deg, #020b18 0%, #041525 40%, #072236 100%)",
        "brine-gradient": "linear-gradient(135deg, #041525 0%, #0a3352 100%)",
      },
      animation: {
        "float": "float 6s ease-in-out infinite",
        "shimmer": "shimmer 2.5s linear infinite",
        "fade-up": "fadeUp 0.6s ease forwards",
        "bubble": "bubble 4s ease-in-out infinite",
        "glow-pulse": "glowPulse 3s ease-in-out infinite",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-12px)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(24px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        bubble: {
          "0%": { transform: "translateY(0) scale(1)", opacity: "0.6" },
          "50%": { transform: "translateY(-20px) scale(1.05)", opacity: "0.9" },
          "100%": { transform: "translateY(-40px) scale(0.8)", opacity: "0" },
        },
        glowPulse: {
          "0%, 100%": { boxShadow: "0 0 20px rgba(26,130,204,0.3)" },
          "50%": { boxShadow: "0 0 40px rgba(26,130,204,0.6)" },
        },
      },
    },
  },
  plugins: [],
};
export default config;

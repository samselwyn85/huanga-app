/** @type {import('tailwindcss').Config} */
// Utilities read from the same custom properties as tokens.css, so there is
// one source of truth for the palette and it keeps working across themes.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ground: "var(--ground)",
        sheet: "var(--sheet)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        faint: "var(--faint)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        accent: "var(--accent)",
        "accent-tint": "var(--accent-tint)",
        "accent-ink": "var(--accent-ink)",
      },
      fontFamily: {
        ui: "var(--font-ui)",
        money: "var(--font-money)",
      },
      borderRadius: { DEFAULT: "var(--radius)" },
      boxShadow: { soft: "var(--shadow)" },
    },
  },
  plugins: [],
};

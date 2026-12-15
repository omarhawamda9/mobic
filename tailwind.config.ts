import type { Config } from "tailwindcss";

export default {
  darkMode: ["variant", ["[data-theme=\"dark\"] &", "[data-theme=\"contrast\"] &"]],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#050505",
        panel: "#0C0D10",
        line: "#1C1E24",
        ink: "#F4F4F5",
        muted: "#8B8E98",
        faint: "#525560",
        ice: "#38BDF8",
        ok: "rgb(var(--m-ok-rgb, 34 197 94) / <alpha-value>)",
        mark: "rgb(var(--m-mark-rgb, 198 40 40) / <alpha-value>)",
        primary: { DEFAULT: "rgb(var(--m-primary-rgb, 99 102 241) / <alpha-value>)", light: "rgb(var(--m-primary-light-rgb, 122 146 240) / <alpha-value>)" },
      },
    },
  },
  plugins: [],
} satisfies Config;

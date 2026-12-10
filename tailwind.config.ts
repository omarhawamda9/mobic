import type { Config } from "tailwindcss";

export default {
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
        ok: "#22C55E",
        mark: "#E5484D",
        primary: { DEFAULT: "rgb(var(--m-primary-rgb, 99 102 241) / <alpha-value>)", light: "rgb(var(--m-primary-light-rgb, 122 146 240) / <alpha-value>)" },
      },
    },
  },
  plugins: [],
} satisfies Config;

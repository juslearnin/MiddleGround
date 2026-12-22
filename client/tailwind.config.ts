import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "Plus Jakarta Sans",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      colors: {
        mg: {
          base: "var(--mg-bg-base)",
          elevated: "var(--mg-bg-elevated)",
          violet: "var(--mg-accent-violet)",
          cyan: "var(--mg-accent-cyan)",
          emerald: "var(--mg-accent-emerald)",
          pink: "var(--mg-accent-pink)",
        },
      },
      borderRadius: {
        "mg-sm": "var(--mg-radius-sm)",
        "mg-md": "var(--mg-radius-md)",
        "mg-lg": "var(--mg-radius-lg)",
      },
    },
  },
  plugins: [],
};

export default config;

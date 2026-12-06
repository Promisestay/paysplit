import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    fontFamily: {
      sans: ["var(--font-inter)", "system-ui", "sans-serif"],
    },
    fontSize: {
      "hero-lg": ["4rem", { lineHeight: "1.08", fontWeight: "600", letterSpacing: "-0.02em" }],
      hero: ["3.5rem", { lineHeight: "1.1", fontWeight: "600", letterSpacing: "-0.02em" }],
      kpi: ["1.875rem", { lineHeight: "1.2", fontWeight: "600", letterSpacing: "-0.01em" }],
      "page-title": ["1.5rem", { lineHeight: "1.3", fontWeight: "500", letterSpacing: "-0.01em" }],
      "modal-title": ["1.25rem", { lineHeight: "1.35", fontWeight: "500" }],
      "body-lg": ["1rem", { lineHeight: "1.5", fontWeight: "400" }],
      "card-title": ["0.875rem", { lineHeight: "1.4", fontWeight: "500" }],
      body: ["0.875rem", { lineHeight: "1.5", fontWeight: "400" }],
      button: ["0.875rem", { lineHeight: "1.25", fontWeight: "500" }],
      "button-sm": ["0.75rem", { lineHeight: "1.25", fontWeight: "500" }],
      label: ["0.75rem", { lineHeight: "1.35", fontWeight: "500" }],
      "table-header": ["0.75rem", { lineHeight: "1.35", fontWeight: "500" }],
      "table-cell": ["0.75rem", { lineHeight: "1.4", fontWeight: "400" }],
      badge: ["0.75rem", { lineHeight: "1.3", fontWeight: "500" }],
      caption: ["0.75rem", { lineHeight: "1.4", fontWeight: "400" }],
    },
    extend: {
      colors: {
        primary: {
          DEFAULT: "#33A7F5",
          hover: "#2296E4",
          foreground: "#0A0A0A",
          text: "#0F62A8",
          tint: "#EAF4FF",
        },
        ink: "#0F0F10",
        surface: "#FFFFFF",
        background: "#F8FAFC",
        border: "#E5E7EB",
        text: {
          primary: "#111111",
          secondary: "#4B5563",
        },
        hero: {
          start: "#0A0F1A",
          end: "#0E2A4A",
        },
        status: {
          success: "#15803D",
          successBg: "#DCFCE7",
          error: "#B91C1C",
          errorBg: "#FEE2E2",
          warning: "#B45309",
          warningBg: "#FEF3C7",
          info: "#0F62A8",
          infoBg: "#E0F2FE",
          neutral: "#4B5563",
          neutralBg: "#F3F4F6",
        },
        wallet: {
          greenBg: "#EAFBEF",
          greenText: "#15803D",
          orangeBg: "#FDECE8",
          orangeText: "#C2410C",
          purpleBg: "#F1E8FD",
          purpleText: "#6D28D9",
          blueBg: "#EAF4FF",
          blueText: "#1479C8",
          redBg: "#FEE2E2",
          redText: "#DC2626",
          yellowBg: "#FEF9C3",
          yellowText: "#A16207",
          tealBg: "#CCFBF1",
          tealText: "#0F766E",
          pinkBg: "#FCE7F3",
          pinkText: "#BE185D",
        },
      },
      borderRadius: {
        control: "8px",
        card: "16px",
        modal: "16px",
        pill: "999px",
      },
      maxWidth: {
        container: "1200px",
      },
      boxShadow: {
        card: "0 1px 3px 0 rgba(15, 15, 16, 0.06), 0 1px 2px -1px rgba(15, 15, 16, 0.04)",
        modal: "0 20px 25px -5px rgba(10, 15, 26, 0.14), 0 8px 10px -6px rgba(10, 15, 26, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;

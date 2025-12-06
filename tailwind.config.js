/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        mint: {
          50: "#e8fbf7",
          100: "#c7f6eb",
          200: "#8ee7d4",
          300: "#5fd7c0",
          400: "#35c8ad",
          500: "#1fb499",
          600: "#12937e",
          700: "#0f7564",
          800: "#0d5e51",
          900: "#0c4c43",
        },
        midnight: {
          900: "#05080f",
          800: "#0b1120",
          700: "#111827",
          600: "#1f2937",
        },
      },
      fontFamily: {
        sans: ["'Nunito'", "'Space Grotesk'", "'Manrope'", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glow: "0 0 25px rgba(31, 180, 153, 0.35)",
      },
      backdropBlur: {
        xs: "2px",
      },
    },
  },
  plugins: [],
};

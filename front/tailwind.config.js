/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Public Sans Variable"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ['"Source Serif 4 Variable"', "Georgia", "Cambria", "serif"],
      },
      colors: {
        // Petróleo: cor institucional principal (ações, navegação, foco)
        brand: {
          50: "#eef6f7",
          100: "#d5e9ec",
          200: "#aed4da",
          300: "#7cb7c0",
          400: "#4a939e",
          500: "#2f7782",
          600: "#225f6a",
          700: "#1d4d57",
          800: "#1a3f48",
          900: "#15323a",
          950: "#0c2026",
        },
        // Ocre/caju: acento discreto (destaques, marca)
        accent: {
          50: "#fdf7ec",
          100: "#f9e9cb",
          200: "#f2d193",
          300: "#e9b45a",
          400: "#e09c35",
          500: "#c8801f",
          600: "#a66217",
          700: "#844816",
          800: "#6c3a18",
          900: "#5a3117",
        },
        // Neutros levemente quentes ("papel")
        ink: {
          25: "#fcfbf9",
          50: "#f7f6f3",
          100: "#efede8",
          200: "#e2dfd8",
          300: "#cdc9bf",
          400: "#a39e92",
          500: "#6f6a5f",
          600: "#5d594f",
          700: "#48453d",
          800: "#302e29",
          900: "#1f1d1a",
          950: "#12110f",
        },
      },
      borderRadius: {
        DEFAULT: "0.375rem",
        lg: "0.625rem",
        xl: "0.875rem",
      },
      boxShadow: {
        xs: "0 1px 1px rgb(31 29 26 / 0.04)",
        card: "0 1px 2px rgb(31 29 26 / 0.05), 0 1px 1px rgb(31 29 26 / 0.03)",
        pop: "0 12px 32px -8px rgb(21 50 58 / 0.22), 0 4px 8px -4px rgb(21 50 58 / 0.12)",
        focus: "0 0 0 3px rgb(47 119 130 / 0.35)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "scale-in": {
          from: { opacity: "0", transform: "translateY(8px) scale(0.98)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "slide-in-left": { from: { transform: "translateX(-100%)" }, to: { transform: "translateX(0)" } },
        "toast-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 320ms cubic-bezier(0.2, 0.7, 0.2, 1) both",
        "fade-in": "fade-in 200ms ease-out both",
        "scale-in": "scale-in 220ms cubic-bezier(0.2, 0.7, 0.2, 1) both",
        "slide-in-left": "slide-in-left 240ms cubic-bezier(0.2, 0.7, 0.2, 1) both",
        "toast-in": "toast-in 220ms cubic-bezier(0.2, 0.7, 0.2, 1) both",
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        astro: {
          bg: "#0B0D12",
          sidebar: "#191B20",
          surface: "#20232A",
          elevated: "#272B33",
          text: "#E8EAF0",
          secondary: "#A1A6B3",
          muted: "#737987",
          border: "#303540",
          accent: "#8B9CFF",
        },
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#0B1120",
        card: "#111827",
        borderDark: "#1F2937",
      },
    },
  },
  plugins: [],
};

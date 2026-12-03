export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        abyss: "var(--abyss)",
        deep: "var(--deep)",
        dark: "var(--dark)",
        "mid-dark": "var(--mid-dark)",
        ocean: "var(--ocean)",
        shallow: "var(--shallow)",
        foam: "var(--foam)",
        surface: "var(--bg-surface)",
        card: "var(--bg-card)",
        elevated: "var(--bg-elevated)",
        success: "var(--status-success)",
        warning: "var(--status-warning)",
        error: "var(--status-error)",
      },
    },
  },
  plugins: [],
};

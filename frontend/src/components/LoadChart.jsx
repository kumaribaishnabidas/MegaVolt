import { useMemo } from "react";
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  Tooltip, Legend, Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

function themeColor(value) {
  if (typeof value !== "string") return value;
  const styles = getComputedStyle(document.documentElement);
  const variable = value.match(/^var\((--[\w-]+)\)$/);
  if (variable) return styles.getPropertyValue(variable[1]).trim();
  const mix = value.match(/^color-mix\(in srgb,\s*var\((--[\w-]+)\)\s+([\d.]+)%,\s*transparent\)$/);
  if (mix) {
    const hex = styles.getPropertyValue(mix[1]).trim().match(/^#([0-9a-f]{6})$/i);
    if (hex) {
      const number = Number.parseInt(hex[1], 16);
      return `rgba(${(number >> 16) & 255}, ${(number >> 8) & 255}, ${number & 255}, ${Number(mix[2]) / 100})`;
    }
  }
  return value;
}

export default function LoadChart({ labels, series, title = "Load profile" }) {
  const activeTheme = document.documentElement.dataset.theme || "dark";
  const data = useMemo(() => ({
    labels,
    datasets: series.map((item) => ({
      label: item.label,
      data: item.data,
      borderColor: themeColor(item.color),
      backgroundColor: themeColor(item.fill || item.color),
      borderDash: item.dash || [],
      borderWidth: 2,
      pointRadius: 0,
      pointHitRadius: 10,
      tension: 0.3,
      fill: Boolean(item.fill),
    })),
  }), [labels, series, activeTheme]);

  const styles = getComputedStyle(document.documentElement);
  const textPrimary = styles.getPropertyValue("--text-primary").trim();
  const textMuted = styles.getPropertyValue("--text-muted").trim();
  const gridSoft = styles.getPropertyValue("--chart-grid-soft").trim();
  const gridStrong = styles.getPropertyValue("--chart-grid-strong").trim();
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      title: { display: Boolean(title), text: title, color: textPrimary, align: "start", padding: { bottom: 18 }, font: { size: 14, weight: "600" } },
      legend: { labels: { color: textPrimary, usePointStyle: true, boxWidth: 8 } },
    },
    scales: {
      x: { ticks: { color: textMuted, maxTicksLimit: 12 }, grid: { color: gridSoft } },
      y: { beginAtZero: true, title: { display: true, text: "Power (kW)", color: textMuted }, ticks: { color: textMuted }, grid: { color: gridStrong } },
    },
  };

  return <div className="h-80 w-full"><Line data={data} options={options} role="img" aria-label={title} /></div>;
}

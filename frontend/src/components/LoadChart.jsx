import { useMemo } from "react";
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  Tooltip, Legend, Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);\n\nfunction resolveThemeColor(value) {\n  const match = typeof value === "string" ? value.match(/^var\\((--[\\w-]+)\\)$/) : null;\n  return match ? getComputedStyle(document.documentElement).getPropertyValue(match[1]).trim() : value;\n}

export default function LoadChart({ labels, series, title = "Load profile" }) {
  const data = useMemo(() => ({
    labels,
    datasets: series.map((item) => ({
      label: item.label,
      data: item.data,
      borderColor: item.color,
      backgroundColor: item.fill || item.color,
      borderDash: item.dash || [],
      borderWidth: 2,
      pointRadius: 0,
      pointHitRadius: 10,
      tension: 0.3,
      fill: Boolean(item.fill),
    })),
  }), [labels, series]);

  const themeText = getComputedStyle(document.documentElement).getPropertyValue("--text-primary").trim();\n  const themeMuted = getComputedStyle(document.documentElement).getPropertyValue("--text-muted").trim();\n  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      title: { display: Boolean(title), text: title, color: themeText, align: "start", padding: { bottom: 18 }, font: { size: 14, weight: "600" } },
      legend: { labels: { color: "var(--text-primary)", usePointStyle: true, boxWidth: 8 } },
    },
    scales: {
      x: { ticks: { color: themeMuted, maxTicksLimit: 12 }, grid: { color: "rgba(101,167,194,.16)" } },
      y: { beginAtZero: true, title: { display: true, text: "Power (kW)", color: "var(--text-muted)" }, ticks: { color: "var(--text-muted)" }, grid: { color: "rgba(101,167,194,.24)" } },
    },
  };

  return <div className="h-80 w-full"><Line data={data} options={options} role="img" aria-label={title} /></div>;
}

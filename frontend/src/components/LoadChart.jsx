import { useMemo } from "react";
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  Tooltip, Legend, Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

function themeColor(value) {
  const match = typeof value === "string" ? value.match(/^var\\((--[\\w-]+)\\)$/) : null;
  return match ? getComputedStyle(document.documentElement).getPropertyValue(match[1]).trim() : value;
}

export default function LoadChart({ labels, series, title = "Load profile" }) {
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
  }), [labels, series]);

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

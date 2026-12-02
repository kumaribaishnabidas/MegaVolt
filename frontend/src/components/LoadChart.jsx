import { useMemo } from "react";
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  Tooltip, Legend, Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler);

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

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      title: { display: Boolean(title), text: title, color: "#e2e8f0", align: "start", padding: { bottom: 18 }, font: { size: 14, weight: "600" } },
      legend: { labels: { color: "#cbd5e1", usePointStyle: true, boxWidth: 8 } },
    },
    scales: {
      x: { ticks: { color: "#94a3b8", maxTicksLimit: 12 }, grid: { color: "#ffffff0b" } },
      y: { beginAtZero: true, title: { display: true, text: "Power (kW)", color: "#94a3b8" }, ticks: { color: "#94a3b8" }, grid: { color: "#ffffff12" } },
    },
  };

  return <div className="h-80 w-full"><Line data={data} options={options} role="img" aria-label={title} /></div>;
}

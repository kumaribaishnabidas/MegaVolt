import { useState } from "react";
import Dashboard from "./pages/Dashboard";
import EVManagement from "./pages/EVManagement";
import LoadProfile from "./pages/LoadProfile";
import Simulation from "./pages/Simulation";

const navigation = [
  { id: "dashboard", label: "Dashboard", icon: "◫" },
  { id: "evs", label: "EV Management", icon: "▣" },
  { id: "load", label: "Load Profile", icon: "⌁" },
  { id: "simulation", label: "Simulation", icon: "⏵" },
];

export default function App() {
  const [active, setActive] = useState("dashboard");
  const [latestSimulation, setLatestSimulation] = useState(null);

  return (
    <main className="mx-auto min-h-screen max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-300/10 text-2xl text-cyan-300">ϟ</div>
          <div><p className="text-xs font-bold tracking-[0.24em] text-cyan-300">SMART GRID • EV INFRASTRUCTURE</p><h1 className="text-3xl font-bold tracking-tight text-white">Mega<span className="text-cyan-300">Volt</span></h1></div>
        </div>
        <div className="text-right"><p className="text-sm font-semibold text-slate-200">EV Charging Load Coordination</p><p className="mt-1 text-xs text-slate-500">TX-ELE-03 · Electrical Engineering</p></div>
      </header>

      <nav className="mb-7 flex gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/70 p-2">
        {navigation.map((item) => <button key={item.id} onClick={() => setActive(item.id)} className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition ${active === item.id ? "bg-cyan-300 text-slate-950 shadow-lg shadow-cyan-950/30" : "text-slate-400 hover:bg-white/5 hover:text-white"}`}><span aria-hidden="true">{item.icon}</span>{item.label}</button>)}
      </nav>

      {active === "dashboard" && <Dashboard simulation={latestSimulation} />}
      {active === "evs" && <EVManagement />}
      {active === "load" && <LoadProfile />}
      {active === "simulation" && <Simulation onResult={setLatestSimulation} />}

      <footer className="mt-10 border-t border-white/10 py-6 text-center text-xs text-slate-500">MegaVolt · React.js · FastAPI · PostgreSQL · Google OR-Tools</footer>
    </main>
  );
}

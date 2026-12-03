import { useEffect, useMemo, useState } from "react";

const SITE = { latitude: 20.2961, longitude: 85.8245, label: "Bhubaneswar, Odisha" };
const DEMAND = [0.42,0.38,0.36,0.34,0.32,0.38,0.48,0.62,0.78,0.82,0.75,0.72,0.68,0.66,0.65,0.70,0.76,0.88,1.02,1.14,1.18,1.06,0.86,0.62];
const SESSION_PATTERN = [
  { id:"EV-01", arrival:17, departure:21, energy:14, max_kw:7.2 },
  { id:"EV-02", arrival:17, departure:22, energy:18, max_kw:7.2 },
  { id:"EV-03", arrival:18, departure:22, energy:12, max_kw:3.6 },
  { id:"EV-04", arrival:18, departure:23, energy:20, max_kw:7.2 },
  { id:"EV-05", arrival:19, departure:23, energy:16, max_kw:3.6 },
  { id:"EV-06", arrival:19, departure:24, energy:22, max_kw:7.2 },
];
const LIMIT = 1.55;

function fmtHour(hour) { return `${String(hour%24).padStart(2,"0")}:00`; }
function schedule(slot, weather) {
  const base = DEMAND[slot%24] * (weather?.hot ? 1.08 : 1);
  const active = SESSION_PATTERN.filter(e => e.arrival <= slot && e.departure > slot);
  const managed = active.reduce((sum,e)=>sum+Math.min(e.max_kw/1000,Math.max(0,LIMIT-base)/Math.max(active.length,1)),0);
  return { base, managed:Math.min(managed,Math.max(0,LIMIT-base)), active:active.length };
}

export default function LiveCoordination() {
  const [weather,setWeather] = useState(null);
  const [weatherStatus,setWeatherStatus] = useState("Loading weather");
  const [hour,setHour] = useState(17);
  const [playing,setPlaying] = useState(false);
  const [speed,setSpeed] = useState(1500);
  const [started,setStarted] = useState(false);
  useEffect(()=>{
    let cancelled=false;
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${SITE.latitude}&longitude=${SITE.longitude}&current=temperature_2m,relative_humidity_2m&hourly=temperature_2m&forecast_days=1&timezone=Asia%2FKolkata`)
      .then(r=>{if(!r.ok) throw new Error("Weather unavailable");return r.json();})
      .then(data=>{if(!cancelled){setWeather({temperature:data.current?.temperature_2m,humidity:data.current?.relative_humidity_2m,hot:(data.current?.temperature_2m??0)>32});setWeatherStatus("Live · Open-Meteo");}})
      .catch(()=>{if(!cancelled)setWeatherStatus("Unavailable · baseline scenario used");});
    return ()=>{cancelled=true;};
  },[]);
  useEffect(()=>{
    if(!playing)return;
    const timer=setInterval(()=>setHour(h=>h>=23?17:h+1),speed);
    return ()=>clearInterval(timer);
  },[playing,speed]);
  const metrics=useMemo(()=>schedule(hour,weather),[hour,weather]);
  const current=sessionPatternFor(hour);
  function sessionPatternFor(h){return SESSION_PATTERN.filter(e=>e.arrival<=h&&e.departure>h);}
  const start=()=>{setHour(17);setStarted(true);setPlaying(true);};
  const stop=()=>setPlaying(false);
  const next=()=>{setStarted(true);setHour(h=>h>=23?17:h+1);};
  const reset=()=>{setPlaying(false);setStarted(false);setHour(17);};
  return <section className="space-y-5">
    <div className="panel p-5 sm:p-7">
      <p className="eyebrow">REAL-TIME COORDINATION DEMO</p>
      <h2 className="section-title">Live evening simulation</h2>
      <p className="muted mt-2">A time-stepped scenario replays an illustrative evening EV-arrival pattern. Weather is fetched live when available; EV session data in this prototype is synthetic and not an ACN-data import.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-[var(--bg-card)]/5 p-4"><p className="text-xs text-slate-400">Weather · Bhubaneswar</p><strong className="mt-2 block text-xl">{weather?.temperature!=null?`${weather.temperature}°C`:"—"}</strong><small className="text-slate-500">{weatherStatus}</small></div>
        <div className="rounded-xl border border-white/10 bg-[var(--bg-card)]/5 p-4"><p className="text-xs text-slate-400">Relative humidity</p><strong className="mt-2 block text-xl">{weather?.humidity!=null?`${weather.humidity}%`:"—"}</strong><small className="text-slate-500">Live weather snapshot</small></div>
        <div className="rounded-xl border border-white/10 bg-[var(--bg-card)]/5 p-4"><p className="text-xs text-slate-400">Scenario time</p><strong className="mt-2 block text-xl">{fmtHour(hour)} IST</strong><small className="text-slate-500">Replay interval: one simulated hour</small></div>
      </div>
    </div>
    <div className="panel p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">COORDINATOR</p><h3 className="mt-2 text-lg font-bold">Replanning scenario</h3></div><span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1 text-xs text-amber-100">Replay · not connected to chargers</span></div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 p-4"><p className="text-xs text-slate-400">Baseline site demand</p><strong className="text-2xl">{metrics.base.toFixed(2)} MW</strong></div>
        <div className="rounded-xl border border-white/10 p-4"><p className="text-xs text-slate-400">Illustrative managed EV load</p><strong className="text-2xl">{metrics.managed.toFixed(2)} MW</strong></div>
        <div className="rounded-xl border border-white/10 p-4"><p className="text-xs text-slate-400">Vehicles in scenario</p><strong className="text-2xl">{current.length} / {SESSION_PATTERN.length}</strong></div>
      </div>
      <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-700/70"><div className="h-full rounded-full bg-cyan-400 transition-all" style={{width:`${Math.min(100,(metrics.base+metrics.managed)/LIMIT*100)}%`}}/></div><p className="mt-2 text-xs text-slate-400">Illustrative feeder envelope: {LIMIT.toFixed(2)} MW · Combined modeled load {Math.min(metrics.base+metrics.managed,LIMIT).toFixed(2)} MW of {LIMIT.toFixed(2)} MW</p>
      <div className="mt-5 flex flex-wrap gap-2"><button className="primary-button" onClick={start} disabled={playing}>Start evening</button><button className="secondary-button" onClick={next}>Next interval</button><button className="secondary-button" onClick={stop}>Pause</button><button className="secondary-button" onClick={reset}>Reset</button><label className="field-label min-w-36">Replay speed<select className="field-input" value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value={2500}>Slow</option><option value={1500}>Normal</option><option value={700}>Fast</option></select></label></div>
      <p className="muted mt-4">{started?playing?"Replay running: scenario advances automatically.":"Replay paused. Advance manually or restart.":"Start to advance the scenario from 17:00 IST."}</p>
    </div>
    <div className="panel p-5 sm:p-7"><p className="eyebrow">EV SESSION PATTERN</p><h3 className="mt-2 text-lg font-bold">Illustrative vehicle arrivals</h3><div className="mt-4 overflow-x-auto"><table className="data-table min-w-full"><thead><tr><th>Vehicle</th><th>Arrival</th><th>Departure</th><th>Energy</th><th>Status</th></tr></thead><tbody>{SESSION_PATTERN.map(e=><tr key={e.id}><td>{e.id}</td><td>{fmtHour(e.arrival)}</td><td>{fmtHour(e.departure%24)}</td><td>{e.energy} kWh</td><td>{e.arrival<=hour&&e.departure>hour?"Active":hour>=e.departure?"Departed":"Expected"}</td></tr>)}</tbody></table></div><p className="muted mt-3">These session values are fabricated for the demo. The dashboard does not currently import ACN-Data or control physical chargers.</p></div>
  </section>;
}

function formatTime(slot, slotMinutes) {
  const totalMinutes = slot * slotMinutes;
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function formatPower(value) {
  return Number(value).toFixed(2).replace(/\\.?0+$/, "");
}

export default function ChargingTimeline({ result }) {
  const schedules = Object.entries(result?.ev_charge_kw || {});
  const slotMinutes = result?.slot_minutes ?? 60;
  const horizon = result?.building_load_kw?.length ?? 0;

  if (!horizon || schedules.length === 0) {
    return (
      <section className="panel p-5 md:p-6">
        <h3 className="font-semibold text-white">EV charging timeline</h3>
        <p className="muted mt-2">No EV charging allocations are available for this result.</p>
      </section>
    );
  }

  const slotWidth = 52;
  const totalWidth = horizon * slotWidth;
  const activeCount = schedules.filter(([, slots]) => slots.some((power) => power > 0)).length;

  return (
    <section className="panel space-y-5 p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">SLOT-LEVEL ALLOCATION</p>
          <h3 className="text-lg font-semibold text-white">EV charging timeline</h3>
          <p className="muted mt-1">Each filled block represents scheduled charging power in that time slot.</p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-slate-400">
          <span>{horizon} slots</span>
          <span>{slotMinutes}-minute resolution</span>
          <span>{activeCount} EVs scheduled</span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <div style={{ minWidth: `${totalWidth + 176}px` }}>
          <div className="grid border-b border-white/10 bg-white/[0.025]" style={{ gridTemplateColumns: `176px ${totalWidth}px` }}>
            <div className="sticky left-0 z-10 bg-[#101d2d] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Vehicle</div>
            <div className="flex">
              {Array.from({ length: horizon }, (_, slot) => (
                <div key={slot} className="shrink-0 border-l border-white/[0.06] px-1 py-3 text-center text-[10px] tabular-nums text-slate-400" style={{ width: slotWidth }}>
                  {formatTime(slot, slotMinutes)}
                </div>
              ))}
            </div>
          </div>

          {schedules.map(([evId, slots]) => {
            const first = slots.findIndex((power) => power > 0);
            const last = slots.findLastIndex((power) => power > 0);
            const delivered = result.ev_energy_delivered_kwh?.[evId] ?? 0;
            const unmet = result.ev_energy_unmet_kwh?.[evId] ?? 0;
            const maxPower = Math.max(...slots, 0);

            return (
              <div key={evId} className="grid border-b border-white/[0.06] last:border-b-0" style={{ gridTemplateColumns: `176px ${totalWidth}px` }}>
                <div className="sticky left-0 z-10 flex flex-col justify-center bg-[#101d2d] px-4 py-3">
                  <span className="truncate text-sm font-semibold text-white" title={evId}>{evId}</span>
                  <span className="mt-1 text-[10px] text-slate-500">{first < 0 ? "Not scheduled" : `${formatTime(first, slotMinutes)}–${formatTime(last + 1, slotMinutes)}`}</span>
                  <span className="text-[10px] text-emerald-300">{delivered.toFixed(2)} kWh delivered</span>
                  {unmet > 0.0001 && <span className="text-[10px] text-amber-300">{unmet.toFixed(2)} kWh unmet</span>}
                </div>
                <div className="flex">
                  {slots.map((power, slot) => {
                    const active = power > 0;
                    const intensity = maxPower > 0 ? 0.22 + (power / maxPower) * 0.68 : 0;
                    return (
                      <div
                        key={slot}
                        title={` ${evId} · ${formatTime(slot, slotMinutes)}–${formatTime(slot + 1, slotMinutes)} · ${formatPower(power)} kW`}
                        aria-label={`${evId}, slot ${slot + 1}, ${formatPower(power)} kilowatts`}
                        className={`flex shrink-0 items-center justify-center border-l border-white/[0.06] text-[10px] tabular-nums ${active ? "font-semibold text-cyan-50" : "text-slate-700"}`}
                        style={{ width: slotWidth, minHeight: 62, backgroundColor: active ? `rgba(34, 211, 238, ${intensity})` : "rgba(255,255,255,0.012)" }}
                      >
                        {active ? `${formatPower(power)}` : "—"}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <span><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm bg-cyan-400 align-middle" />Charging allocation (kW shown per slot)</span>
        <span>Slot intervals are start-inclusive and end-exclusive.</span>
      </div>
      <p className="text-xs text-slate-500">This is the optimizer's planned software schedule, not confirmation that a physical charger operated or delivered energy.</p>
    </section>
  );
}

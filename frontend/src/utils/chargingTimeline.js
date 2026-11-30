export function formatSlotTime(slot, slotMinutes) {
  const totalMinutes = slot * slotMinutes;
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function formatPower(value) {
  return Number(value).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function buildTimelineRows(result) {
  const schedules = Object.entries(result?.ev_charge_kw || {});
  return schedules.map(([evId, rawSlots]) => {
    const slots = Array.isArray(rawSlots) ? rawSlots : [];
    const activeSlots = slots.reduce((indices, power, index) => {
      if (Number(power) > 0) indices.push(index);
      return indices;
    }, []);
    return {
      evId,
      slots,
      firstActiveSlot: activeSlots.length ? activeSlots[0] : -1,
      lastActiveSlot: activeSlots.length ? activeSlots[activeSlots.length - 1] : -1,
      delivered: Number(result?.ev_energy_delivered_kwh?.[evId] ?? 0),
      unmet: Number(result?.ev_energy_unmet_kwh?.[evId] ?? 0),
      maxPower: Math.max(0, ...slots.map((value) => Number(value) || 0)),
    };
  });
}

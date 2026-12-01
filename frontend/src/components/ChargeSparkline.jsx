import { formatPower, formatSlotTime } from "../utils/chargingTimeline";
export default function ChargeSparkline({ evId, slots, slotMinutes = 60, arrivalSlot, departureSlot, maxPowerKw }) {
  const count = slots.length; if (!count) return <span className="text-xs text-slate-500">No slots</span>;
  const width = 240, height = 40, gap = 1, barWidth = width / count - gap;
  const peak = Math.max(maxPowerKw || 0, ...slots.map((v) => Number(v) || 0), 0.001);
  const hasWindow = Number.isInteger(arrivalSlot) && Number.isInteger(departureSlot);
  return <figure className="charge-sparkline m-0"><svg viewBox={`0 0 ${width} ${height + 12}`} width={width} height={height + 12} role="img" aria-label={`${evId} charging profile`}>
    {hasWindow && <rect className="charge-sparkline-window" x={arrivalSlot/count*width} y="0" width={(departureSlot-arrivalSlot)/count*width} height={height} rx="3"/>}
    <line className="charge-sparkline-axis" x1="0" x2={width} y1={height+.5} y2={height+.5}/>
    {slots.map((raw,slot)=>{const v=Number(raw)||0;if(v<=0)return null;const h=Math.max(2,v/peak*(height-4));return <rect key={slot} className="charge-sparkline-bar" x={slot*(barWidth+gap)} y={height-h} width={Math.max(1,barWidth)} height={h} rx="1"><title>{formatSlotTime(slot,slotMinutes)} · {formatPower(v)} kW</title></rect>;})}
    {[0,Math.floor(count/2),count].map(slot=><text key={slot} className="charge-sparkline-label" x={Math.min(width-1,Math.max(1,slot/count*width))} y={height+11} textAnchor={slot===0?"start":slot===count?"end":"middle"}>{formatSlotTime(slot,slotMinutes)}</text>)}
  </svg></figure>;
}

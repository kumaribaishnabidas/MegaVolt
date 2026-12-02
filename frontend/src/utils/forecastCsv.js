export function parseForecastCsv(text) {
  if (typeof text !== "string") throw new Error("The selected CSV could not be read as text.");
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell.trim()); cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell.trim()); cell = "";
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  if (rows.length < 2) throw new Error("Add a header row and at least 15 timestamped observations.");
  const headers = rows[0].map((value) => value.toLowerCase().replace(/^\uFEFF/, ""));
  const timestampIndex = headers.indexOf("timestamp");
  const loadIndex = headers.indexOf("load_kw");
  if (timestampIndex < 0 || loadIndex < 0) throw new Error("CSV headers must include timestamp and load_kw.");
  const timestamps = [], load_kw = [];
  rows.slice(1).forEach((values, index) => {
    const timestamp = values[timestampIndex];
    const rawLoad = values[loadIndex];
    const load = Number(rawLoad);
    if (!timestamp || rawLoad === "" || !Number.isFinite(load) || load < 0) {
      throw new Error(`Invalid timestamp or non-negative load_kw value on CSV data row ${index + 2}.`);
    }
    timestamps.push(timestamp);
    load_kw.push(load);
  });
  if (timestamps.length < 15) throw new Error("At least 15 observations are required.");
  if (timestamps.length > 100000) throw new Error("The CSV exceeds the 100,000 observation limit.");
  return { timestamps, load_kw };
}

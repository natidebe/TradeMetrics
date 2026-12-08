const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** +0.60%, -1.10%, +0.00%; null shows a dash. */
export function signed(n: number | null) {
  return n === null ? "—" : (n < 0 ? "-" : "+") + Math.abs(n).toFixed(2) + "%";
}
/** A fraction as a percentage without a sign: 0.5455 -> 54.55%. */
export function percent(n: number | null) {
  return n === null ? "—" : (n * 100).toFixed(2) + "%";
}
/** A plain ratio such as profit factor: 1.58. */
export function ratio(n: number | null) {
  return n === null ? "—" : n.toFixed(2);
}
/** CSS class for a signed number: green, red or grey. */
export function tone(n: number | null) {
  return n === null || n === 0 ? "muted" : n > 0 ? "gain" : "danger";
}
/** 2026-08-03 -> Mon 3 Aug (UTC, so the day never shifts). */
export function shortDate(date: string) {
  const d = new Date(date + "T00:00:00Z");
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
/** 2026-08-01 -> Aug 2026 */
export function monthName(date: string) {
  return `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
}
export function deviceDate() {
  const now = new Date();
  return [
    String(now.getFullYear()),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}
/** 1 trade, 2 trades. Pass the plural when it is not the singular plus "s". */
export function plural(n: number, one: string, many = one + "s") {
  return `${n} ${n === 1 ? one : many}`;
}
/** A drawdown as a fall: 0.00% when there is none, else -1.10%. */
export function drawdown(n: number) {
  return n === 0 ? "0.00%" : signed(-n);
}

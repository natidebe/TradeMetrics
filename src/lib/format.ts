export function signed(n: number | null) {
  return n === null ? "—" : (n < 0 ? "-" : "+") + Math.abs(n).toFixed(2) + "%";
}
export function deviceDate() {
  const now = new Date();
  return [
    String(now.getFullYear()),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

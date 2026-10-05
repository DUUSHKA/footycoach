// Paste into the old app and call it from a button or the console on the phone.
// Collects every localStorage key starting with "footycoach_" (raw string values)
// into one object and downloads it as footycoach-legacy-YYYY-MM-DD.json.
export function exportLegacy(): void {
  const dump: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith("footycoach_")) dump[key] = localStorage.getItem(key) ?? "";
  }
  const day = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `footycoach-legacy-${day}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking straight after click() cancels the download in iOS Safari.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

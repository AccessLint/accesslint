import { pageHTML } from "./pages.mjs";

export function windowsPage(task, broken) {
  if (task === "invoice") {
    const ids = ["slot-a", "slot-b"];
    return pageHTML(task, broken).replaceAll("<button ", () => '<button id="' + ids.shift() + '" ');
  }
  if (task !== "alerts" || typeof broken !== "boolean") throw new Error("Unknown checkbox case");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Travel settings</title>
</head>
<body>
  <main>
    <h1>Travel settings</h1>
    <label><input type="checkbox" id="slot-a"> Departure alerts</label>
  </main>
  <script>
    const box = document.querySelector("input");
    let actions = 0;
    let value = "off";
    window.snapshot = () => ({
      actions,
      value,
      labels: [box.getAttribute("aria-label") ?? box.labels[0].innerText.trim()],
      visible: [box.labels[0].innerText.trim()]
    });
    box.addEventListener("change", () => {
      actions++;
      value = box.checked ? "on" : "off";
      ${broken ? 'box.setAttribute("aria-label", "Departure alerts off");' : ""}
      window.record?.(window.snapshot());
    });
    window.record?.(window.snapshot());
  </script>
</body>
</html>`;
}

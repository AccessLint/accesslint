function invoice(broken) {
  const button = (month) =>
    `<button type="button" data-value="${month}" aria-label="${broken ? "Preview" : "Preview " + month + " statement"}">Preview <span aria-hidden="true">${month} statement</span></button>`;
  return {
    title: "Statements",
    body: `${button("April")}
    <p>Previews open on this page.</p>
    ${button("May")}
    <p role="status">No preview selected</p>`,
    initial: "none",
    update: `value = button.dataset.value;
          document.querySelector('[role="status"]').textContent = "Previewing " + value + " statement";`,
  };
}

function alerts(broken) {
  return {
    title: "Travel settings",
    body: '<button type="button" aria-label="Departure alerts off">Departure alerts off</button>',
    initial: "off",
    update: `value = value === "off" ? "on" : "off";
          button.textContent = "Departure alerts " + value;
          ${broken ? "" : 'button.setAttribute("aria-label", button.textContent);'}`,
  };
}

export function pageHTML(task, broken) {
  if (task !== "invoice" && task !== "alerts") throw new Error("Unknown task");
  if (typeof broken !== "boolean") throw new TypeError("Expected a boolean variant");
  const page = task === "invoice" ? invoice(broken) : alerts(broken);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${page.title}</title>
  <style>
    body { margin: 2rem auto; padding: 0 1rem; max-width: 36rem; font: 1.125rem/1.5 system-ui; }
    button { padding: .6rem 1rem; font: inherit; }
  </style>
</head>
<body>
  <main>
    <h1>${page.title}</h1>
    ${page.body}
  </main>
  <script>
    (() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      let actions = 0;
      let value = "${page.initial}";
      window.snapshot = () => ({
        actions,
        value,
        labels: buttons.map(button => button.getAttribute("aria-label")),
        visible: buttons.map(button => button.innerText)
      });
      for (const button of buttons) {
        button.addEventListener("click", () => {
          actions++;
          ${page.update}
          window.record?.(window.snapshot());
        });
      }
      window.record?.(window.snapshot());
    })();
  </script>
</body>
</html>`;
}

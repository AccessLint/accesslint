const nameInput = document.querySelector("#name");
const copyButton = document.querySelector("#copy-link");
const attribute = document.querySelector("#attribute");
const status = document.querySelector('[role="status"]');

function updateName() {
  const name = nameInput.value.trim();
  if (name) copyButton.setAttribute("aria-label", name);
  else copyButton.removeAttribute("aria-label");
  attribute.hidden = !name;
  attribute.querySelector("i").textContent = `"${name}"`;
}

nameInput.addEventListener("input", updateName);
document.querySelector("#reset").addEventListener("click", () => {
  nameInput.value = "";
  updateName();
  status.textContent = "";
});
copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    status.textContent = "Link copied";
  } catch {
    status.textContent = "Could not copy link";
  }
});

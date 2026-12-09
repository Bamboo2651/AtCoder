const vscode = acquireVsCodeApi();
const form = document.querySelector("#installer");
const url = document.querySelector("#contest-url");
const filename = document.querySelector("#filename");
const install = document.querySelector("#install");
const status = document.querySelector("#status");
const open = document.querySelector("#open");
const log = document.querySelector("#log");

const draft = vscode.getState();
if (draft) {
  url.value = draft.url;
  filename.value = draft.filename;
}

form.addEventListener("input", () => {
  vscode.setState({ url: url.value, filename: filename.value });
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  install.disabled = true;
  vscode.postMessage({ type: "install", url: url.value, filename: filename.value });
});
open.addEventListener("click", () => vscode.postMessage({ type: "open" }));
log.addEventListener("click", () => vscode.postMessage({ type: "log" }));

window.addEventListener("message", ({ data }) => {
  const busy = data.phase === "busy";
  install.disabled = busy;
  url.disabled = busy;
  filename.disabled = busy;
  status.textContent = data.message ?? "";
  status.hidden = !data.message;
  status.dataset.phase = data.phase;
  open.hidden = data.phase !== "done";
  log.hidden = !data.log;
});
vscode.postMessage({ type: "ready" });

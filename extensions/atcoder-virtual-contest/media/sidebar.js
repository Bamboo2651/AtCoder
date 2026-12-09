const vscode = acquireVsCodeApi();
const form = document.querySelector("#installer");
const url = document.querySelector("#contest-url");
const folderName = document.querySelector("#folder-name");
const outputRoot = document.querySelector("#output-root");
const install = document.querySelector("#install");
const status = document.querySelector("#status");
const destination = document.querySelector("#destination");
const open = document.querySelector("#open");
const log = document.querySelector("#log");

const draft = vscode.getState();
if (draft) {
  url.value = draft.url;
  folderName.value = draft.folderName ?? "";
  outputRoot.value = draft.outputRoot ?? "";
}

form.addEventListener("input", () => {
  vscode.setState({ url: url.value, folderName: folderName.value, outputRoot: outputRoot.value });
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  install.disabled = true;
  vscode.postMessage({ type: "install", url: url.value, folderName: folderName.value, outputRoot: outputRoot.value });
});
open.addEventListener("click", () => vscode.postMessage({ type: "open" }));
log.addEventListener("click", () => vscode.postMessage({ type: "log" }));

window.addEventListener("message", ({ data }) => {
  const busy = data.phase === "busy";
  install.disabled = busy;
  url.disabled = busy;
  folderName.disabled = busy;
  outputRoot.disabled = busy;
  status.textContent = data.message ?? "";
  status.hidden = !data.message;
  status.dataset.phase = data.phase;
  destination.textContent = data.destination ?? "";
  destination.hidden = !data.destination;
  open.hidden = data.phase !== "done";
  log.hidden = !data.log;
});
vscode.postMessage({ type: "ready" });

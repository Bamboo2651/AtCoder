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
const checkSetup = document.querySelector("#check-setup");
const setupStatus = document.querySelector("#setup-status");
const setupResults = document.querySelector("#setup-results");
const openSetupGuide = document.querySelector("#open-setup-guide");

const setupLabels = {
  project: "AtCoderプロジェクト",
  acc: "acc（atcoder-cli）",
  template: "Pythonテンプレート",
  python: "Python（myenv）",
  oj: "oj（online-judge-tools）",
  accLogin: "accのログイン",
  ojLogin: "ojのログイン",
};
const setupStatuses = {
  missing: "要セットアップ",
  "signed-out": "ログインが必要",
  unknown: "確認できません",
  skipped: "先にツールを設定",
};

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
checkSetup.addEventListener("click", () => {
  checkSetup.disabled = true;
  vscode.postMessage({ type: "checkSetup" });
});
openSetupGuide.addEventListener("click", () => vscode.postMessage({ type: "openSetupGuide" }));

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

  const setup = data.setup;
  checkSetup.disabled = setup.phase === "busy";
  setupStatus.textContent = setup.message ?? "";
  setupStatus.hidden = !setup.message;
  setupStatus.dataset.phase = setup.phase;
  openSetupGuide.hidden = !setup.guide;
  setupResults.replaceChildren();
  setupResults.hidden = !setup.checks;
  if (setup.checks) {
    for (const [key, label] of Object.entries(setupLabels)) {
      const value = setup.checks[key];
      const term = document.createElement("dt");
      term.textContent = label;
      const detail = document.createElement("dd");
      detail.dataset.state = value;
      detail.textContent = value === "ok"
        ? (key.endsWith("Login") ? "ログイン済み" : "利用可能")
        : setupStatuses[value] ?? "確認できません";
      setupResults.append(term, detail);
    }
  }
});
vscode.postMessage({ type: "ready" });

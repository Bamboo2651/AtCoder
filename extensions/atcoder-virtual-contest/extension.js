const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");

const viewId = "atcoderVirtualContest.installer";
const scriptPath = path.join(".vscode", "atcoder-virtual-contest.ps1");
const contestUrl = /^https:\/\/kenkoooo\.com\/atcoder\/#\/contest\/show\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:\?[^\s]*)?$/i;
const officialUrl = /^https:\/\/atcoder\.jp\/contests\/[a-z0-9][a-z0-9_-]*(?:[/?#][^\s]*)?$/i;
const officialId = /^[a-z0-9][a-z0-9_-]*$/i;
function runPowerShell(workspacePath, args, { prefix, errorMessage, output, timeout }) {
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", [
      "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
      "-File", ...args,
    ], { cwd: workspacePath, windowsHide: true, timeout });

    let stdout = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
      output?.append(chunk);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => output?.append(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      const result = stdout.split(/\r?\n/).find((line) => line.startsWith(prefix));
      if (code !== 0 || !result) {
        reject(new Error(errorMessage));
        return;
      }
      try {
        resolve(JSON.parse(result.slice(prefix.length)));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function download(workspacePath, url, folderName, outputRoot, output) {
  const args = [path.join(workspacePath, scriptPath), "-Url", url, "-PassThru"];
  if (folderName) args.push(`-FolderName:${folderName}`);
  if (outputRoot) args.push("-OutputRoot", path.resolve(workspacePath, outputRoot));
  return runPowerShell(workspacePath, args, {
    prefix: "ATCODER_VIRTUAL_RESULT=",
    errorMessage: "問題をダウンロードできませんでした。",
    output,
  });
}

function getHtml(webview, media) {
  const stylesheet = webview.asWebviewUri(vscode.Uri.joinPath(media, "sidebar.css"));
  const script = webview.asWebviewUri(vscode.Uri.joinPath(media, "sidebar.js"));
  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src ${webview.cspSource};">
  <link rel="stylesheet" href="${stylesheet}">
  <title>コンテストをインストール</title>
</head>
<body>
  <form id="installer">
    <label for="contest-url">コンテストのURL・大会ID</label>
    <input id="contest-url" type="text" placeholder="https://atcoder.jp/contests/abc208" spellcheck="false" required>
    <label for="folder-name">コンテストフォルダ名</label>
    <input id="folder-name" type="text" placeholder="空欄ならコンテスト名" spellcheck="false">
    <label for="output-root">保存場所</label>
    <input id="output-root" type="text" placeholder="空欄なら現在のプロジェクト" spellcheck="false">
    <button id="install" type="submit">インストール</button>
  </form>
  <p id="status" role="status" aria-live="polite" hidden></p>
  <p id="destination" hidden></p>
  <button id="open" type="button" class="secondary" hidden>最初の問題を開く</button>
  <button id="log" type="button" class="secondary" hidden>ログを表示</button>
  <section id="setup">
    <button id="check-setup" type="button" class="secondary">セットアップを確認</button>
    <p id="setup-status" role="status" aria-live="polite" hidden></p>
    <dl id="setup-results" hidden></dl>
    <button id="open-setup-guide" type="button" class="secondary" hidden>セットアップ手順を開く</button>
  </section>
  <script src="${script}"></script>
</body>
</html>`;
}

function activate(context) {
  const output = vscode.window.createOutputChannel("AtCoder Virtual Contest");
  const media = vscode.Uri.joinPath(context.extensionUri, "media");
  const setupChecker = vscode.Uri.joinPath(context.extensionUri, "scripts", "check-setup.ps1").fsPath;
  let state = { phase: "idle" };
  let setup = { phase: "idle" };
  let firstFile;
  let currentWebview;
  const sendState = () => currentWebview?.postMessage({ ...state, setup });
  const getWorkspaces = () => vscode.workspace.workspaceFolders?.filter(({ uri }) => uri.scheme === "file") ?? [];
  const getAtCoderWorkspace = () => getWorkspaces().find(({ uri }) => existsSync(path.join(uri.fsPath, scriptPath)));

  const provider = {
    resolveWebviewView(view) {
      const webview = view.webview;
      currentWebview = webview;
      webview.options = { enableScripts: true, localResourceRoots: [media] };
      const listener = webview.onDidReceiveMessage(async (message) => {
        if (message.type === "ready") {
          await sendState();
        } else if (message.type === "checkSetup" && setup.phase !== "busy") {
          const workspace = getAtCoderWorkspace() ?? getWorkspaces()[0];
          if (!workspace || process.platform !== "win32") {
            setup = { phase: "error", message: "WindowsのVS CodeでAtCoderの作業フォルダを開いてください。" };
          } else {
            const workspacePath = workspace.uri.fsPath;
            const guide = existsSync(path.join(workspacePath, "SETUP.md"));
            setup = { phase: "busy", message: "環境とログイン状態を確認しています…" };
            await sendState();
            try {
              const checks = await runPowerShell(workspacePath, [setupChecker, "-Workspace", workspacePath], {
                prefix: "ATCODER_SETUP_RESULT=",
                errorMessage: "セットアップを確認できませんでした。",
                timeout: 45000,
              });
              setup = { phase: "done", checks, guide };
            } catch (error) {
              setup = { phase: "error", message: error.message, guide };
            }
          }
          await sendState();
        } else if (message.type === "openSetupGuide" && setup.guide) {
          const workspace = getAtCoderWorkspace() ?? getWorkspaces()[0];
          const guide = workspace && path.join(workspace.uri.fsPath, "SETUP.md");
          if (guide && existsSync(guide)) {
            try {
              await vscode.window.showTextDocument(vscode.Uri.file(guide));
            } catch (error) {
              await vscode.window.showErrorMessage(`セットアップ手順を開けませんでした。 ${error.message}`);
            }
          }
        } else if (message.type === "log") {
          output.show();
        } else if (message.type === "open" && firstFile) {
          try {
            await vscode.window.showTextDocument(vscode.Uri.file(firstFile));
          } catch (error) {
            await vscode.window.showErrorMessage(`ファイルを開けませんでした。 ${error.message}`);
          }
        } else if (message.type === "install" && state.phase !== "busy") {
          firstFile = undefined;
          const url = typeof message.url === "string" ? message.url.trim() : "";
          const folderName = typeof message.folderName === "string" ? message.folderName.trim() : "";
          const outputRoot = typeof message.outputRoot === "string" ? message.outputRoot.trim() : "";
          const workspace = getAtCoderWorkspace();
          if (!contestUrl.test(url) && !officialUrl.test(url) && !officialId.test(url)) {
            state = { phase: "error", message: "AtCoderの大会ID、またはAtCoder・AtCoder ProblemsのコンテストURLを入力してください。" };
          } else if (/[<>:"/\\|?*\x00-\x1f]|\.$/.test(folderName)
              || /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9]|CONIN\$|CONOUT\$)(?:\.|$)/i.test(folderName)) {
            state = { phase: "error", message: "コンテストフォルダ名にはパスを含めず、フォルダ名だけを入力してください。" };
          } else if (!workspace || process.platform !== "win32") {
            state = { phase: "error", message: "WindowsのVS CodeでAtCoderの作業フォルダを開いてください。" };
          } else {
            output.clear();
            state = { phase: "busy", message: "問題とサンプルをダウンロードしています…" };
            await sendState();
            try {
              const result = await download(workspace.uri.fsPath, url, folderName, outputRoot, output);
              firstFile = result.firstFile;
              state = {
                phase: "done",
                message: `${result.count}問のインストールが完了しました。`,
                destination: result.folder,
              };
            } catch (error) {
              output.appendLine(String(error));
              state = { phase: "error", message: error.message, log: true };
            }
          }
          await sendState();
        }
      });
      view.onDidDispose(() => {
        listener.dispose();
        if (currentWebview === webview) currentWebview = undefined;
      });
      webview.html = getHtml(webview, media);
    },
  };

  context.subscriptions.push(
    output,
    vscode.window.registerWebviewViewProvider(viewId, provider),
    vscode.commands.registerCommand("atcoderVirtualContest.prepare", () =>
      vscode.commands.executeCommand(`${viewId}.focus`)
    ),
  );
}

module.exports = { activate };

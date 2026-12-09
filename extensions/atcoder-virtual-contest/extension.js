const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");

const viewId = "atcoderVirtualContest.installer";
const scriptPath = path.join(".vscode", "atcoder-virtual-contest.ps1");
const contestUrl = /^https:\/\/kenkoooo\.com\/atcoder\/#\/contest\/show\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:\?[^\s]*)?$/i;
const resultPrefix = "ATCODER_VIRTUAL_RESULT=";

function download(workspacePath, url, filename, output) {
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", [
      "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
      "-File", path.join(workspacePath, scriptPath), "-Url", url,
      "-SolutionFile", filename, "-PassThru",
    ], { cwd: workspacePath, windowsHide: true });

    let stdout = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
      output.append(chunk);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => output.append(chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      const result = stdout.split(/\r?\n/).find((line) => line.startsWith(resultPrefix));
      if (code !== 0 || !result) {
        reject(new Error("問題をダウンロードできませんでした。"));
        return;
      }
      try {
        resolve(JSON.parse(result.slice(resultPrefix.length)));
      } catch (error) {
        reject(error);
      }
    });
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
  <title>バーチャルコンテスト</title>
</head>
<body>
  <form id="installer">
    <label for="contest-url">コンテストのURL</label>
    <input id="contest-url" type="url" placeholder="https://kenkoooo.com/atcoder/#/contest/show/…" spellcheck="false" required>
    <label for="filename">保存するファイル名</label>
    <input id="filename" type="text" value="main.py" spellcheck="false" required>
    <button id="install" type="submit">インストール</button>
  </form>
  <p id="status" role="status" aria-live="polite" hidden></p>
  <button id="open" type="button" class="secondary" hidden>最初の問題を開く</button>
  <button id="log" type="button" class="secondary" hidden>ログを表示</button>
  <script src="${script}"></script>
</body>
</html>`;
}

function activate(context) {
  const output = vscode.window.createOutputChannel("AtCoder Virtual Contest");
  const media = vscode.Uri.joinPath(context.extensionUri, "media");
  let state = { phase: "idle" };
  let firstFile;
  let currentWebview;
  const sendState = () => currentWebview?.postMessage(state);

  const provider = {
    resolveWebviewView(view) {
      const webview = view.webview;
      currentWebview = webview;
      webview.options = { enableScripts: true, localResourceRoots: [media] };
      const listener = webview.onDidReceiveMessage(async (message) => {
        if (message.type === "ready") {
          await sendState();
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
          const filename = typeof message.filename === "string" ? message.filename.trim() : "";
          const workspace = vscode.workspace.workspaceFolders?.find(({ uri }) =>
            uri.scheme === "file" && existsSync(path.join(uri.fsPath, scriptPath))
          );
          if (!contestUrl.test(url)) {
            state = { phase: "error", message: "AtCoder ProblemsのバーチャルコンテストのURLを入力してください。" };
          } else if (!/^[^-].*\.py$/i.test(filename) || /[<>:"/\\|?*\x00-\x1f]/.test(filename)
              || /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9]|CONIN\$|CONOUT\$)\./i.test(filename)) {
            state = { phase: "error", message: "ファイル名を main.py のように .py で終わる名前にしてください。" };
          } else if (!workspace || process.platform !== "win32") {
            state = { phase: "error", message: "WindowsのVS CodeでAtCoderの作業フォルダを開いてください。" };
          } else {
            output.clear();
            state = { phase: "busy", message: "問題とサンプルをダウンロードしています…" };
            await sendState();
            try {
              const result = await download(workspace.uri.fsPath, url, filename, output);
              firstFile = result.firstFile;
              state = { phase: "done", message: `${result.count}問のインストールが完了しました。` };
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

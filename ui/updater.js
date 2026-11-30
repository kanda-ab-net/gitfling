// ---------- 自動アップデート ----------
// GitHub Releases の latest.json を確認し、新しいバージョンがあれば右下にパネルを出す。
// ダウンロードしたアプリは tauri.conf.json の pubkey で署名検証されてから差し替えられる。
// 適用後の再起動はユーザーに任せる（アップロード中に勝手に再起動しないため）。
import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { getVersion } from "@tauri-apps/api/app";

// 起動直後のプロファイル読み込み・差分計算と競合しないよう、少し待ってから確認する
const STARTUP_CHECK_DELAY_MS = 3000;

let busy = false;
let currentVersion = "";
let installedVersion = null; // 適用済みで再起動待ちのバージョン

const panel = document.createElement("div");
panel.className = "update-panel glass-panel-strong";
panel.setAttribute("role", "status");
panel.setAttribute("aria-live", "polite");
panel.hidden = true;
panel.innerHTML = `
  <div class="update-title"></div>
  <div class="update-text"></div>
  <div class="update-notes" hidden></div>
  <div class="update-progress" hidden>
    <div class="progress"><div class="progress-bar"></div></div>
    <span class="update-progress-text"></span>
  </div>
  <div class="update-actions"></div>
`;
document.body.appendChild(panel);

const ui = {
  title: panel.querySelector(".update-title"),
  text: panel.querySelector(".update-text"),
  notes: panel.querySelector(".update-notes"),
  progress: panel.querySelector(".update-progress"),
  bar: panel.querySelector(".progress-bar"),
  progressText: panel.querySelector(".update-progress-text"),
  actions: panel.querySelector(".update-actions"),
};

const hide = () => {
  panel.hidden = true;
};
const closeAction = { label: "閉じる", onClick: hide };

function show({ title, text = "", notes = "", actions = [] }) {
  ui.title.textContent = title;
  ui.text.textContent = text;
  ui.notes.textContent = notes;
  ui.notes.hidden = !notes;
  ui.progress.hidden = true;
  ui.actions.replaceChildren(
    ...actions.map(({ label, primary, onClick }) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = primary ? "glass-btn primary" : "glass-btn";
      b.textContent = label;
      b.addEventListener("click", onClick);
      return b;
    })
  );
  panel.hidden = false;
}

function showRestartPrompt() {
  show({
    title: "アップデートを適用しました",
    text: `再起動すると v${installedVersion} になります。アップロード中の場合は、完了してから再起動してください。`,
    actions: [
      { label: "あとで", onClick: hide },
      { label: "今すぐ再起動", primary: true, onClick: () => relaunch() },
    ],
  });
}

function setProgress(received, total) {
  if (total > 0) {
    const pct = Math.min(100, Math.round((received / total) * 100));
    ui.bar.style.width = `${pct}%`;
    ui.progressText.textContent = `${pct}%`;
  } else {
    // サイズ不明のときは受信量だけ出す
    ui.bar.style.width = "100%";
    ui.progressText.textContent = `${(received / 1024 / 1024).toFixed(1)} MB`;
  }
}

async function install(update) {
  if (busy) return;
  busy = true;
  show({ title: `v${update.version} をダウンロード中…` });
  ui.progress.hidden = false;
  setProgress(0, 0);
  let total = 0;
  let received = 0;
  try {
    await update.downloadAndInstall((ev) => {
      if (ev.event === "Started") {
        total = ev.data.contentLength ?? 0;
      } else if (ev.event === "Progress") {
        received += ev.data.chunkLength;
        setProgress(received, total);
      }
    });
    installedVersion = update.version;
    showRestartPrompt();
  } catch (e) {
    console.error("update install failed:", e);
    show({ title: "アップデートに失敗しました", text: String(e), actions: [closeAction] });
  } finally {
    busy = false;
  }
}

async function checkForUpdate({ manual }) {
  if (busy) return;
  if (installedVersion) {
    if (manual) showRestartPrompt();
    return;
  }
  busy = true;
  try {
    if (manual) show({ title: "アップデートを確認中…" });
    const update = await check();
    if (!update) {
      if (manual) {
        show({
          title: "最新バージョンです",
          text: `GitFling v${currentVersion} は最新です。`,
          actions: [closeAction],
        });
      }
      return;
    }
    show({
      title: "アップデートがあります",
      text: `GitFling v${update.version} が利用できます（現在 v${update.currentVersion}）。`,
      notes: (update.body ?? "").trim(),
      actions: [
        { label: "あとで", onClick: hide },
        // install() は busy を見るので、確認処理の finally が走ってから呼ばれる
        { label: "今すぐ更新", primary: true, onClick: () => install(update) },
      ],
    });
  } catch (e) {
    // 起動時の自動確認はオフラインなどで失敗しても黙っておく
    console.warn("update check failed:", e);
    if (manual) {
      show({ title: "アップデートを確認できませんでした", text: String(e), actions: [closeAction] });
    }
  } finally {
    busy = false;
  }
}

// タイトルバーにバージョン表示（クリックで手動確認）
async function mountVersionChip() {
  currentVersion = await getVersion();
  const title = document.querySelector(".titlebar-title");
  if (!title) return;
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "version-chip";
  chip.textContent = `v${currentVersion}`;
  chip.title = "クリックでアップデートを確認";
  chip.addEventListener("click", () => checkForUpdate({ manual: true }));
  // タイトルバーのダブルクリック（最大化トグル）に巻き込まれないようにする
  chip.addEventListener("dblclick", (e) => e.stopPropagation());
  title.appendChild(chip);
}

mountVersionChip().catch((e) => console.warn("getVersion failed:", e));
// 開発時（vite dev server）はリリース版との比較になってしまうので自動確認しない
if (!import.meta.env.DEV) {
  setTimeout(() => checkForUpdate({ manual: false }), STARTUP_CHECK_DELAY_MS);
}

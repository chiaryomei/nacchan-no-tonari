// 台本で使う道具（record.py が台本の前に読み込む）
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (s) => document.querySelector(s);
const act = (a) => { const b = q(`[data-action="${a}"]`); b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); b.click(); };
const idle = async () => { await sl(500); while (!q("[data-loading]").hidden || q("#fade").classList.contains("is-blocking")) await sl(50); };
const lineText = () => q("[data-line-body]")?.textContent || "";
const tap = () => q(".line-tap").click();
// セーブを書き込んで「つづきから」でそのシナリオを始める
async function boot(state, resume) {
  localStorage["nacchan-tonari-save"] = JSON.stringify({ state, resume, savedAt: "x" });
  act("notice-next"); await idle(); await sl(300); act("continue"); await idle();
}
// その文字を含むセリフが出るまでタップで進める（選択肢は pick の文字を含むボタン、なければ最初のボタン）
async function until(str, pick = "") {
  for (let i = 0; i < 800; i++) {
    if (lineText().includes(str)) return;
    const ch = q("[data-choice-window]");
    if (ch && !ch.hidden) {
      const bs = [...ch.querySelectorAll("button:not([disabled])")];
      (bs.find((b) => pick && b.textContent.includes(pick)) || bs[0])?.click();
      await sl(500); continue;
    }
    tap(); await sl(80);
  }
  throw new Error("見つからない：" + str);
}

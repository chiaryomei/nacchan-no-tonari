// タイトル画面（ボタンなし）が2倍からドーンと通常のサイズになる
act("notice-next"); await idle(); await sl(800);
q(".title-sns").style.visibility = "hidden";
q(".title-menu").style.visibility = "hidden";
q('[data-title-photo="1"]').hidden = false;
q('[data-title-photo="2"]').hidden = true;
document.documentElement.style.background = "#000";
document.body.style.transformOrigin = "50% 45%";
document.body.style.transform = "scale(2)";
document.body.style.opacity = "0";
await sl(200);
//---RECORD---
// 録画の時計（performance.now）で動かす。2倍に寄った状態から、0.5秒でドーンと通常のサイズへ（少し行きすぎて戻る）
const t0 = performance.now();
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const tick = () => {
  const t = (performance.now() - t0) / 1000;
  let s;
  if (t < 0.5) s = 2 + (0.96 - 2) * easeOut(t / 0.5);
  else if (t < 0.75) s = 0.96 + (1 - 0.96) * easeInOut((t - 0.5) / 0.25);
  else s = 1;
  document.body.style.transform = `scale(${s})`;
  document.body.style.opacity = String(Math.min(1, t / 0.12));
  if (t < 1) setTimeout(tick, 8);
};
tick();

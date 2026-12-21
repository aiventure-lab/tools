// note 見出し画像（1280×670）の配置計算と描画。計算部分は Node でテストできるよう分けている
(function (root) {
  "use strict";

  const W = 1280, H = 670;
  // note の見出し画像は、一覧などで中央の正方形に切り抜かれて表示される場合がある（推奨サイズは note 公式ヘルプ）
  const CROP = { x: (W - H) / 2, y: 0, w: H, h: H };
  const FONT = 'system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Meiryo", sans-serif';

  /**
   * 文字が最大幅に収まる最大のフォントサイズを返す。measure(text, size) は描画幅を返す関数
   */
  function fitFontSize(text, maxWidth, maxSize, minSize, measure) {
    for (let s = maxSize; s > minSize; s -= 2) if (measure(text, s) <= maxWidth) return s;
    return minSize;
  }

  /** 入力値から、各行の文字・サイズ・y 座標を決める */
  function layout(opt, measure) {
    const lines = [opt.title1, opt.title2].map((t) => (t || "").trim()).filter(Boolean);
    const maxW = W - 160;
    const titleSize = Math.min(...lines.map((t) => fitFontSize(t, maxW, 110, 40, (x, s) => measure(x, s, true))), 110);
    const subSize = opt.subtitle ? fitFontSize(opt.subtitle, maxW, 40, 20, (x, s) => measure(x, s, false)) : 0;
    const gap = titleSize * 0.3;
    const blockH = lines.length * titleSize + (lines.length - 1) * gap + (subSize ? subSize + 50 : 0);
    let y = (H - blockH) / 2;
    const items = lines.map((t, i) => {
      const it = { text: t, size: titleSize, bold: true, y: y, accent: i === 1 };
      y += titleSize + gap;
      return it;
    });
    if (subSize) items.push({ text: opt.subtitle, size: subSize, bold: false, y: y - gap + 50, accent: false });
    return items;
  }

  /** canvas に描画する（ブラウザ専用） */
  function draw(ctx, opt) {
    const measure = (t, s, bold) => { ctx.font = `${bold ? "700 " : ""}${s}px ${FONT}`; return ctx.measureText(t).width; };
    ctx.fillStyle = opt.bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = opt.accent; ctx.strokeStyle = opt.accent;
    if (opt.shape === "bar") ctx.fillRect(0, 0, 24, H);
    if (opt.shape === "frame") { ctx.lineWidth = 16; ctx.strokeRect(32, 32, W - 64, H - 64); }
    if (opt.shape === "circle") { ctx.globalAlpha = 0.18; ctx.beginPath(); ctx.arc(W - 140, 120, 260, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.textBaseline = "top"; ctx.textAlign = "center";
    for (const it of layout(opt, measure)) {
      ctx.font = `${it.bold ? "700 " : ""}${it.size}px ${FONT}`;
      ctx.fillStyle = it.accent ? opt.accent : it.bold ? opt.fg : opt.sub;
      ctx.fillText(it.text, W / 2, it.y);
    }
  }

  const api = { W, H, CROP, fitFontSize, layout, draw };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NoteHeader = api;
})(this);

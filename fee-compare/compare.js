// 販路別の手取りを比べる計算（ブラウザと Node の両方で使う）
(function (root) {
  "use strict";

  // 浮動小数点の誤差で1円少なく切り捨てないよう、わずかに足してから切り捨てる
  const floorYen = (x) => Math.floor(x + 1e-9);

  /**
   * 1つの販路の手取りを計算する。端数は切り捨て（note 公式ヘルプの扱い。ほかの販路では目安）。
   * 手数料1（率）は価格に、手数料2（率）は「価格 − 手数料1」にかかる。固定額は1件ごとに引く。
   * 未入力（null）の項目があれば null を返し、画面では「未入力」と表示する。
   * @param {{rate1:number|null, fixed:number|null, rate2:number|null, transfer:number|null}} row
   */
  function calcRow(price, qty, row) {
    if ([row.rate1, row.fixed, row.rate2, row.transfer].some((v) => v === null || Number.isNaN(v))) return null;
    const fee1 = floorYen(price * row.rate1 / 100);
    const fee2 = floorYen((price - fee1) * row.rate2 / 100);
    const perUnit = price - fee1 - row.fixed - fee2;
    const total = perUnit * qty;
    return { fee1, fee2, fixed: row.fixed, perUnit, total, afterTransfer: total - row.transfer };
  }

  // 初期値：公式ページで確認できた値だけを入れる。確認できていない販路は空欄にして、利用者が入力する
  const PRESETS = [
    { id: "note", label: "note（有料記事・クレジットカード）", rate1: 5, fixed: 0, rate2: 10, transfer: 270,
      source: "https://www.help-note.com/hc/ja/articles/360011358873", checked: "2026-12-21" },
    { id: "booth", label: "BOOTH（ダウンロード商品）", rate1: null, fixed: null, rate2: null, transfer: null,
      source: "https://booth.pm/", checked: null },
    { id: "zenn", label: "Zenn（有料本・有料記事）", rate1: null, fixed: null, rate2: null, transfer: null,
      source: "https://zenn.dev/terms/transaction-law", checked: null },
    { id: "custom", label: "自由入力", rate1: null, fixed: null, rate2: null, transfer: null, source: null, checked: null },
  ];

  const api = { calcRow, PRESETS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FeeCompare = api;
})(this);

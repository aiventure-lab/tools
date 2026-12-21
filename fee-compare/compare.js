// 販路別の手取りを比べる計算（ブラウザと Node の両方で使う）
(function (root) {
  "use strict";

  // 浮動小数点の誤差で1円少なく切り捨てないよう、わずかに足してから切り捨てる
  const floorYen = (x) => Math.floor(x + 1e-9);
  const ceilYen = (x) => Math.ceil(x - 1e-9);

  /**
   * 1つの販路の手取りを計算する。手数料1の端数は row.round1（"floor" 切り捨て／"ceil" 切り上げ）、手数料2は切り捨て。
   * 手数料1（率）は価格に、手数料2（率）は「価格 − 手数料1」にかかる。固定額は1件ごとに引く。
   * 手数料の項目が未入力（null）なら null を返し、画面では「未入力」と表示する。
   * 振込手数料だけが未入力の場合は、振込後の額だけを null にする（未確認の販路でも1件あたりは比べられるように）。
   * @param {{rate1:number|null, fixed:number|null, rate2:number|null, transfer:number|null}} row
   */
  function calcRow(price, qty, row) {
    const blank = (v) => v === null || v === undefined || Number.isNaN(v);
    if ([row.rate1, row.fixed, row.rate2].some(blank)) return null;
    const fee1 = (row.round1 === "ceil" ? ceilYen : floorYen)(price * row.rate1 / 100);
    const fee2 = floorYen((price - fee1) * row.rate2 / 100);
    const perUnit = price - fee1 - row.fixed - fee2;
    const total = perUnit * qty;
    return { fee1, fee2, fixed: row.fixed, perUnit, total, afterTransfer: blank(row.transfer) ? null : total - row.transfer };
  }

  // 初期値：公式ページで確認できた値だけを入れる。確認できていない販路は空欄にして、利用者が入力する
  const PRESETS = [
    { id: "note", label: "note（有料記事・クレジットカード）", rate1: 5, round1: "floor", fixed: 0, rate2: 10, transfer: 270,
      source: "https://www.help-note.com/hc/ja/articles/360011358873", checked: "2026-12-21" },
    // BOOTH：サービス利用料 5.6%＋45円（2025-10-28 13時以降の注文）、小数点以下切り上げ。
    // 切り上げを率の部分に適用するか合計に適用するかは原文で明示されていないため、「5.6%部分を切り上げ＋45円」で計算する（目安）。振込手数料は未確認のため空欄
    { id: "booth", label: "BOOTH（サービス利用料）", rate1: 5.6, round1: "ceil", fixed: 45, rate2: 0, transfer: null,
      source: "https://booth.pm/announcements/832", checked: "2026-12-21" },
    // Zenn：決済手数料3.6%、プラットフォーム手数料（販売対価 − 決済手数料）×10%、現金での出金手数料は1回350円（Zenn 規約）。端数処理は未確認
    { id: "zenn", label: "Zenn（有料本・有料記事）", rate1: 3.6, fixed: 0, rate2: 10, transfer: 350,
      source: "https://zenn.dev/terms/transaction-law", checked: "2026-12-21" },
    { id: "custom", label: "自由入力", rate1: null, fixed: null, rate2: null, transfer: null, source: null, checked: null },
  ];

  const api = { calcRow, PRESETS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FeeCompare = api;
})(this);

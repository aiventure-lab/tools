// note 有料記事の手取りを計算する（ブラウザと Node の両方で使えるようにしている）
(function (root) {
  "use strict";

  /**
   * 手取りを計算する。端数は「目安」として1件あたりの額を四捨五入する。
   * @param {{price:number, payRate:number, platformRate:number, transferFee:number, qty:number}} p
   *   payRate・platformRate は % 単位（5 なら 5%）
   */
  function calcNoteFee(p) {
    const payFee = p.price * p.payRate / 100;
    const rest = p.price - payFee;
    // 利用料は「決済手数料を引いた残り」にかかる（note 公式ヘルプの計算方法）
    const platformFee = rest * p.platformRate / 100;
    const perUnit = Math.round(rest - platformFee);
    const total = perUnit * p.qty;
    // 振込手数料は記事ごとではなく振込1回ごとにかかるため、1回分だけ引く
    const totalAfterTransfer = total - p.transferFee;
    return {
      payFee: Math.round(payFee),
      platformFee: Math.round(platformFee),
      perUnit: perUnit,
      total: total,
      totalAfterTransfer: totalAfterTransfer,
    };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { calcNoteFee };
  else root.calcNoteFee = calcNoteFee;
})(this);

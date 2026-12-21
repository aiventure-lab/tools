// note 有料記事の手取りを計算する（ブラウザと Node の両方で使えるようにしている）
(function (root) {
  "use strict";

  // 決済手段ごとの事務手数料率（%）。出典：note 公式ヘルプ（2026-12-21 確認）
  const PAY_METHODS = [
    { id: "card", label: "クレジットカード", rate: 5 },
    { id: "carrier", label: "携帯キャリア決済", rate: 15 },
    { id: "paypay", label: "PayPay", rate: 7 },
    { id: "amazonpay", label: "Amazon Pay", rate: 7 },
    { id: "point", label: "noteポイント", rate: 10 },
    { id: "paypal", label: "PayPal", rate: 6.5 },
  ];

  // 浮動小数点の誤差（例：0.1×3）で1円少なく切り捨てないよう、わずかに足してから切り捨てる
  const floorYen = (x) => Math.floor(x + 1e-9);

  /**
   * 手取りを計算する。note 公式ヘルプに合わせ、事務手数料と利用料はそれぞれ小数点以下を切り捨てる。
   * @param {{price:number, payRate:number, platformRate:number, transferFee:number, qty:number}} p
   *   payRate・platformRate は % 単位（5 なら 5%）
   */
  function calcNoteFee(p) {
    const payFee = floorYen(p.price * p.payRate / 100);
    // 利用料は「売上 − 事務手数料」にかかる
    const platformFee = floorYen((p.price - payFee) * p.platformRate / 100);
    const perUnit = p.price - payFee - platformFee;
    const total = perUnit * p.qty;
    // 振込手数料は記事ごとではなく振込1回ごとにかかるため、1回分だけ引く
    const totalAfterTransfer = total - p.transferFee;
    return { payFee, platformFee, perUnit, total, totalAfterTransfer };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { calcNoteFee, PAY_METHODS };
  else { root.calcNoteFee = calcNoteFee; root.NOTE_PAY_METHODS = PAY_METHODS; }
})(this);

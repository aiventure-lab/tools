// テスト：node tests/run-tests.js で実行する（外部パッケージ不要）
"use strict";
const fs = require("fs");
const path = require("path");
const { calcNoteFee } = require("../note-fee/calc.js");
const { countWeight } = require("../x-count/count.js");

let fail = 0;
function check(name, got, want) {
  const ok = got === want;
  if (!ok) fail++;
  console.log(`${ok ? "OK  " : "NG  "} ${name}: ${got}${ok ? "" : `（期待値 ${want}）`}`);
}

// 1. 手取り計算機：note 公式ヘルプの例（1,000円・5%・10%・270円・1件）
const r = calcNoteFee({ price: 1000, payRate: 5, platformRate: 10, transferFee: 270, qty: 1 });
check("事務手数料（公式の例）", r.payFee, 50);
check("利用料（公式の例）", r.platformFee, 95);
check("1件あたり", r.perUnit, 855);
check("振込手数料を引いた額", r.totalAfterTransfer, 585);
const r3 = calcNoteFee({ price: 300, payRate: 5, platformRate: 10, transferFee: 270, qty: 3 });
check("300円×3件の合計", r3.total, 771); // 300 − 事務手数料15 − 利用料 floor(28.5)=28 → 257、×3
const { PAY_METHODS } = require("../note-fee/calc.js");
check("決済手段は6種類", PAY_METHODS.length, 6);
// 切り捨ての確認：PayPal 6.5%、333円 → 事務手数料 floor(21.645)=21、利用料 floor(31.2)=31、手取り281
check("PayPal 333円", calcNoteFee({ price: 333, payRate: 6.5, platformRate: 10, transferFee: 270, qty: 1 }).perUnit, 281);
check("キャリア決済 1,000円", calcNoteFee({ price: 1000, payRate: 15, platformRate: 10, transferFee: 270, qty: 1 }).perUnit, 765);
check("定期購読マガジン 20%", calcNoteFee({ price: 1000, payRate: 5, platformRate: 20, transferFee: 270, qty: 1 }).perUnit, 760);

// 2. 文字数チェッカーの基本
check("ASCII 5文字", countWeight("hello").weight, 5);
check("日本語 3文字", countWeight("日本語").weight, 6);
check("URL は23", countWeight("https://example.com/very/long/path?x=1").weight, 23);
check("URL＋日本語の句点", countWeight("見て https://a.jp/x。").weight, 4 + 1 + 23 + 2);
check("絵文字1つ", countWeight("😀").weight, 2);
check("ZWJ 結合絵文字", countWeight("👨‍👩‍👧").weight, 2);
check("国旗", countWeight("🇯🇵").weight, 2);
check("全角ダッシュ類（U+2014）は1", countWeight("\u2014").weight, 1);
check("NFC 正規化（が＝か＋濁点）", countWeight("\u304b\u3099").weight, 2);

// 3. テスト専用の架空の例文13本（期待値は twitter-text v3 の数え方で手計算したもの）と突き合わせる
//    「…」(U+2026) は重み1の範囲（U+2010〜U+201F）の外なので重み2、「“ ”」「—」「′」は重み1
const samples = JSON.parse(fs.readFileSync(path.join(__dirname, "x-post-samples.json"), "utf8"));
for (const s of samples) check(s.id, countWeight(s.text).weight, s.weight);
check("例文の本数", samples.length, 13);
check("280超えの判定", countWeight(samples[12].text).over, true);

console.log(fail ? `\n失敗 ${fail} 件` : "\nすべて成功");
process.exit(fail ? 1 : 0);

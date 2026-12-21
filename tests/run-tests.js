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

// 3. 承認済み X 投稿13本：記録値（簡易計算）と突き合わせる
const dir = path.join(__dirname, "..", "..", "x-posts");
const diffs = [];
let n = 0;
for (const f of fs.readdirSync(dir).filter((x) => /^day-\d+\.md$/.test(x)).sort()) {
  const md = fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n");
  const re = /```text\n([\s\S]*?)\n```\n（文字数の重み：(\d+)／280）/g;
  for (const m of md.matchAll(re)) {
    n++;
    const got = countWeight(m[1]).weight;
    const want = Number(m[2]);
    check(`${f} #${n}`, got, want);
    if (got !== want) diffs.push({ f, text: m[1], got, want });
  }
}
check("突き合わせた投稿の本数", n, 13);
for (const d of diffs) console.log(`--- ずれ ${d.f}: 本実装 ${d.got} / 記録 ${d.want}\n${d.text}`);

console.log(fail ? `\n失敗 ${fail} 件` : "\nすべて成功");
process.exit(fail ? 1 : 0);

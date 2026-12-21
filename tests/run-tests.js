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

// 4. Markdown 貼り付け変換
const { mdToNote } = require("../md-to-note/convert.js");
const md = (x) => mdToNote(x).html;
check("# は大見出し", md("# 題"), "<h2>題</h2>");
check("## は大見出し", md("## 題"), "<h2>題</h2>");
check("### は小見出し", md("### 題"), "<h3>題</h3>");
check("太字とリンク", md("**強調**と[例](https://example.com)"), '<p><strong>強調</strong>と<a href="https://example.com">例</a></p>');
check("javascript: のリンクは無効", md("[x](javascript:alert(1))"), "<p>[x](javascript:alert(1))</p>");
check("data: のリンクも無効", md("[x](data:text/html,a)"), "<p>[x](data:text/html,a)</p>");
check("URL 内の引用符で属性を抜けられない", md('[x](https://a.jp/"onmouseover="alert(1))'), '<p><a href="https://a.jp/&quot;onmouseover=&quot;alert(1">x</a>)</p>');
check("見出し内の HTML もエスケープ", md("## <img src=x onerror=alert(1)>"), "<h2>&lt;img src=x onerror=alert(1)&gt;</h2>");
check("コードブロック内の HTML もエスケープ", md("```\n<b>\n```"), "<pre><code>&lt;b&gt;</code></pre>");
check("HTML はエスケープ", md("<script>a</script>"), "<p>&lt;script&gt;a&lt;/script&gt;</p>");
check("箇条書き", md("- a\n- b"), "<ul><li>a</li><li>b</li></ul>");
check("番号付き", md("1. a\n2. b"), "<ol><li>a</li><li>b</li></ol>");
check("引用", md("> a\n> b"), "<blockquote><p>a<br>b</p></blockquote>");
check("コードブロック", md("```js\nif (a < b) {}\n```"), "<pre><code>if (a &lt; b) {}</code></pre>");
check("区切り線", md("---"), "<hr>");
check("1行1段落", md("一\n二"), "<p>一</p>\n<p>二</p>");
check("表は注意を出す", mdToNote("| a | b |\n|---|---|\n| 1 | 2 |").warnings.length, 1);
check("インラインコードは記号を外す", md("`npm test` を実行"), "<p>npm test を実行</p>");

// 5. 販路別の手取り比較
const { calcRow, PRESETS } = require("../fee-compare/compare.js");
const noteRow = PRESETS.find((p) => p.id === "note");
const n1 = calcRow(1000, 1, noteRow);
check("note 公式の例（1件あたり）", n1.perUnit, 855);
check("note 公式の例（振込後）", n1.afterTransfer, 585);
check("固定額つき（価格500・5%・30円・0%）", calcRow(500, 2, { rate1: 5, fixed: 30, rate2: 0, transfer: 0 }).total, 890);
check("手数料が未入力なら null", calcRow(500, 1, { rate1: null, fixed: 0, rate2: 0, transfer: 0 }), null);
check("振込手数料だけ未入力なら振込後のみ null", calcRow(500, 1, { rate1: 5, fixed: 0, rate2: 0, transfer: null }).afterTransfer, null);
const booth = PRESETS.find((p) => p.id === "booth"), zenn = PRESETS.find((p) => p.id === "zenn");
check("BOOTH 1,000円（56＋45円）", calcRow(1000, 1, booth).perUnit, 899);
check("BOOTH 333円（18.648→切り上げ19＋45円）", calcRow(333, 1, booth).perUnit, 269);
check("BOOTH 500円×2件", calcRow(500, 2, booth).total, 854);
check("Zenn 1,000円（36、964×10%→96）", calcRow(1000, 1, zenn).perUnit, 868);
check("BOOTH の振込手数料は未確認のため空欄", booth.transfer, null);
check("Zenn 1,000円の出金後（868−350）", calcRow(1000, 1, zenn).afterTransfer, 518);
check("自由入力の初期値は空", PRESETS.find((p) => p.id === "custom").rate1, null);

// 6. 見出し画像メーカーの配置計算（文字幅は「1文字＝サイズ×1」の仮の測り方で確かめる）
const NH = require("../note-header/layout.js");
check("中央の正方形の左端", NH.CROP.x, 305);
const fake = (t, s) => [...t].length * s;
check("長い文字は縮む", NH.fitFontSize("あ".repeat(20), 1120, 110, 40, fake), 56);
check("短い文字は最大", NH.fitFontSize("短い", 1120, 110, 40, fake), 110);
const items = NH.layout({ title1: "一行目", title2: "二行目", subtitle: "サブ" }, fake);
check("行数（タイトル2＋サブ1）", items.length, 3);
check("2行目はアクセント色", items[1].accent, true);
check("縦方向に収まる", items.every((it) => it.y >= 0 && it.y + it.size <= NH.H), true);

// 7. 検索・共有用の情報（説明文、canonical、OGP、サイトマップ、関連ツールのリンク）
const BASE = "https://aiventure-lab.github.io/tools/";
const root = path.join(__dirname, "..");
const sitemap = fs.readFileSync(path.join(root, "sitemap.xml"), "utf8");
const pages = ["", "note-fee/", "fee-compare/", "x-count/", "md-to-note/", "note-header/", "csv-invoice/"];
check("サイトマップのページ数", (sitemap.match(/<loc>/g) || []).length, pages.length);
for (const pg of pages) {
  const h = fs.readFileSync(path.join(root, pg, "index.html"), "utf8");
  const name = pg || "トップ";
  const desc = (h.match(/<meta name="description" content="([^"]*)">/) || [])[1] || "";
  check(`${name}：説明文が50〜160字`, desc.length >= 50 && desc.length <= 160, true);
  check(`${name}：canonical がサイトマップにある`, sitemap.includes(`<loc>${BASE}${pg}</loc>`) && h.includes(`<link rel="canonical" href="${BASE}${pg}">`), true);
  const og = (h.match(/<meta property="og:image" content="([^"]*)">/) || [])[1] || "";
  check(`${name}：OGP 画像が絶対 URL で、ファイルがある`, og.startsWith(BASE) && fs.existsSync(path.join(root, og.slice(BASE.length))), true);
  // 相対リンク（関連ツールなど）の行き先にページがあること
  const rel = [...h.matchAll(/href="(\.\.\/[^"#]*|[a-z-]+\/)"/g)].map((m) => m[1]);
  check(`${name}：相対リンクの行き先がある`, rel.every((r) => fs.existsSync(path.join(root, pg, r, r.endsWith("/") ? "index.html" : ""))), true);
}

// 9. note 記事へのリンク：有料記事には「有料」と明記し、各ツールに無料で読める記事か有料の表示があること
const PAID = ["nc194141997a1", "n3329f17c8cf4", "n3385179b8cf4", "n0f921917ffb4", "n1b9b9bd1fae9"];
for (const pg of ["", "note-fee/", "fee-compare/", "x-count/", "md-to-note/", "note-header/"]) {
  const h = fs.readFileSync(path.join(root, pg, "index.html"), "utf8");
  const name = pg || "トップ";
  // 有料記事のリンクは、同じ行に「有料」の表示があること（利用者が知らずに有料ページへ移らないように）
  const lines = h.split("\n").filter((l) => PAID.some((id) => l.includes(id)));
  check(`${name}：有料記事のリンクに「有料」の表示`, lines.every((l) => l.includes("有料）")), true);
}
for (const pg of ["note-fee/", "fee-compare/", "x-count/", "md-to-note/"]) {
  const h = fs.readFileSync(path.join(root, pg, "index.html"), "utf8");
  check(`${pg}：無料で読める記事へのリンクがある`, h.includes("無料で読める記事：<a href=\"https://note.com/aiventure_lab/n/"), true);
}

// 10. CSV 一括請求書メーカー（無料版）：公開するのは無料版だけ。有料版の処理が混ざっていたら失敗にする
const inv = fs.readFileSync(path.join(root, "csv-invoice/index.html"), "utf8");
check("csv-invoice：無料版として動く", inv.includes('const EDITION = "free";'), true);
check("csv-invoice：有料版の処理が入っていない", /Infinity|pro:start|name: "pro"/.test(inv), false);
check("csv-invoice：外部のファイルを読み込まない", /<script[^>]+src=|<link[^>]+stylesheet|fetch\(|XMLHttpRequest/.test(inv), false);
check("csv-invoice：税務の助言をしない旨の表示", inv.includes("税務の判断や助言は行いません"), true);
check("csv-invoice：サンプル CSV がある", ["sample-utf8.csv", "sample-sjis.csv"].every((f) => fs.existsSync(path.join(root, "csv-invoice/sample", f))), true);

console.log(fail ? `\n失敗 ${fail} 件` : "\nすべて成功");
process.exit(fail ? 1 : 0);

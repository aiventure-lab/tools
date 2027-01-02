// テスト：node tests/run-tests.js で実行する（外部パッケージ不要）
"use strict";
const fs = require("fs");
const path = require("path");
const { calcNoteFee } = require("../note-fee/calc.js");
const { countWeight } = require("../x-count/count.js");

let fail = 0;
const pending = []; // 非同期の確認（画面の処理）。最後にすべて待ってから結果を出す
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
const pages = ["", "note-fee/", "fee-compare/", "x-count/", "md-to-note/", "note-header/", "csv-invoice/", "invoice-tax-check/", "excel-csv-merge/", "static-qr-labels/", "table-diff/", "photo-report/", "pdf-split-by-list/"];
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

// 8. 検索エンジンの所有権の確認用タグ（承認012②）：トップページだけ・決まった名前だけ・値は英数字と _- だけ
for (const pg of pages) {
  const h = fs.readFileSync(path.join(root, pg, "index.html"), "utf8");
  const name = pg || "トップ";
  const tags = [...h.matchAll(/<meta name="(google-site-verification|msvalidate\.01)" content="([^"]*)">/g)];
  if (pg !== "") {
    check(`${name}：確認用タグはトップページ以外に置かない`, tags.length, 0);
  } else {
    check("トップ：確認用タグの値の形式", tags.every((m) => /^[A-Za-z0-9_\-]{10,100}$/.test(m[2])), true);
    check("トップ：確認用タグは名前ごとに1つまで", new Set(tags.map((m) => m[1])).size, tags.length);
  }
}

// 9. note 記事へのリンク：有料記事には「有料」と明記し、各ツールに無料で読める記事か有料の表示があること
const PAID = ["nc194141997a1", "n3329f17c8cf4", "n3385179b8cf4", "n0f921917ffb4", "n1b9b9bd1fae9"];
for (const pg of ["", "note-fee/", "fee-compare/", "x-count/", "md-to-note/", "note-header/", "invoice-tax-check/"]) {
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

// 11. csv-invoice の集客と購入への導線（scripts/csv_invoice_web.py が足す部分）
{
  // 販売ページは BOOTH（2026-12-23）。Polar が再び決済不可になったら BOOTH だけに戻す
  const PRO_URL = "https://aiventure-lab.booth.pm/items/9474673";
  // 2026-12-23 19:30 に Polar の決済が有効と確かめたので併記する。UTM は承認013 ④（2026-12-24 オーナー承認）の固定の3語だけ
  const POLAR_URL = "https://buy.polar.sh/polar_cl_2zyk44ckbs48rNih0ntvebnFqnSVRtY96vucW4QiDiF";
  const UTM = "?utm_source=aivl-tools&utm_medium=free-page&utm_campaign=a1";
  const POLAR_BUY = POLAR_URL + UTM.replace(/&/g, "&amp;"); // HTML の属性での書き方
  const MADO_URL = "https://forest.watch.impress.co.jp/docs/digest/2167108.html";
  // 計測のコードは Polar の判定にホスト名 buy.polar.sh を持つので、リンクの数は計測のコードを除いて数える
  check("csv-invoice：Polar へのリンクは3か所で、どれも 013 ④の UTM 付き", inv.replace(/<script>\n\s*\/\/ 利用回数の計測[\s\S]*?<\/script>/, "").split("buy.polar.sh").length - 1 === 3 && inv.split('href="' + POLAR_BUY + '"').length - 1 === 3 && !inv.includes(POLAR_URL + '"'), true);
  // UTM（クエリ）が付くのは Polar の3本だけ。BOOTH・掲載記事などほかのリンクには付けない（013 ④の対象外）
  const queryHrefs = [...inv.matchAll(/href="(https?:\/\/[^"]*\?[^"]*)"/g)].map((m) => m[1]);
  check("csv-invoice：クエリ付きのリンクは Polar の3本だけ", queryHrefs.length === 3 && queryHrefs.every((h) => h === POLAR_BUY), true);
  check("csv-invoice：utm_ の語は Polar のリンクの中だけ（3本×3語）", inv.split("utm_").length - 1, 9);
  check("csv-invoice：BOOTH のリンクに UTM を付けない", inv.includes(PRO_URL + "?"), false);
  // 異常系：UTM の値は固定の3語だけで、利用者を識別する値や入力値を含まない
  const utmVals = new URL(POLAR_BUY.replace(/&amp;/g, "&")).searchParams;
  check("UTM：キーと値は 013 ④の3組だけ", [...utmVals].map(([k, v]) => k + "=" + v).join("&"), "utm_source=aivl-tools&utm_medium=free-page&utm_campaign=a1");
  // 購入ボタン：上部（比較表の下）・上限到達時（集計文の下）・下部（有料版の案内）の3か所。どれも BOOTH が先、Polar が後で、Polar は英語の画面と添える
  const BUTTONS = `<a class="buy" href="${PRO_URL}" rel="noopener">BOOTH で購入</a> <a class="buy alt" href="${POLAR_BUY}" rel="noopener">Polar で購入（決済画面は英語）</a>`;
  check("csv-invoice：購入ボタンが3か所（同じ並び）", inv.split(BUTTONS).length - 1, 3);
  const buyRows = [...inv.matchAll(/<p class="buyRow"( id="(\w+)")?[^>]*>[^\n]*<\/p>/g)];
  check("csv-invoice：購入ボタンの行は上部・上限到達時・下部", buyRows.map((m) => m[2] || "bottom").join(","), "buyTop,limitBuy,bottom");
  check("csv-invoice：購入ボタンの行はどれもボタンを含む", buyRows.every((m) => m[0].includes(BUTTONS)), true);
  const at = (s) => inv.indexOf(s);
  check("csv-invoice：上部の購入ボタンは比較表のすぐ下で、入力欄より上", at('class="cmp"') < at('id="buyTop"') && at('id="buyTop"') < at("<h2>1. 発行者の情報"), true);
  check("csv-invoice：上限到達時の購入ボタンは集計文のすぐ下で、最初は隠す", /<div id="summary" class="hint"><\/div>\n {4}<p class="buyRow" id="limitBuy" hidden>/.test(inv), true);
  check("csv-invoice：下部の購入ボタンは有料版の案内の中", at('id="proLink"') < at('<p class="buyRow">有料版の販売ページ') && at('<p class="buyRow">有料版の販売ページ') < at("返金："), true);
  // 購入ボタン（class="buy"）の行き先は BOOTH と Polar（UTM 付き）だけ
  const buyHrefs = [...inv.matchAll(/<a class="buy[^"]*" href="([^"]+)"/g)].map((m) => m[1]);
  check("csv-invoice：購入ボタンの行き先は BOOTH と Polar（UTM 付き）だけ", buyHrefs.length === 6 && buyHrefs.every((h, i) => h === (i % 2 ? POLAR_BUY : PRO_URL)), true);
  // 返金の文は compliance の確定文（2026-12-23）と一字も違わないこと
  check("csv-invoice：返金の方針（compliance の確定文）", inv.includes('<p class="hint">返金：デジタル商品のため、お客様のご都合による返品・返金は原則としてお受けしていません。ファイルが開けない、計算が説明と違うなどの不具合がある場合は、購入したサービスの問い合わせ先（BOOTH はメッセージ機能、Polar は購入時に Polar から届く注文確認メールへの返信）からご連絡ください。確認のうえ、修正版をお渡しするか、返金で対応します。決済に関する手続きは、各販売サービスの規約に従います。この記載は、法令上のお客様の権利を制限するものではありません。</p>'), true);
  // ご要望の受付（T046、compliance 2026-12-24）：返金の段落のすぐ次に1段落だけ。窓口は増やさない（新しいリンクやメールアドレスを足さない）
  const REQ = '<p class="hint">ご要望：有料版をご購入の方は、欲しい機能や使いにくい点も、上と同じ問い合わせ先からお知らせください。次に何を作るかを決める参考にします。すべてのご要望への対応や、個別の回答をお約束するものではありません。ご連絡の際は、取引先の名前や請求の内容など、個人や会社が特定できる情報を書かないでください。</p>';
  check("csv-invoice：ご要望の段落は返金の段落のすぐ次で、有料版の案内の中に1つだけ", inv.includes('この記載は、法令上のお客様の権利を制限するものではありません。</p>\n    ' + REQ + '\n  </div>') && inv.split("ご要望：").length - 1 === 1, true);
  check("csv-invoice：ご要望の段落にリンク・メールアドレスがない", /<a |@|https?:/.test(REQ), false);
  // 窓の杜の掲載実績：compliance 確認済みの確定文（listing-madonomori.md ①）を一字も変えずに、フッターの前に1行。記事へのリンクは1本、ロゴ・画像なし
  const MADO = `  <p class="hint">掲載：2026年12月22日、窓の杜のニュース記事（ダイジェスト）で、このページ（無料版）が紹介されました。<a href="${MADO_URL}" rel="noopener noreferrer">記事を開く（窓の杜）</a>　※窓の杜は株式会社インプレスが運営するサイトです。当社とは提携などの関係はありません。</p>\n`;
  check("掲載実績：確定文とリンク（1本）がフッターの前にある", inv.includes(MADO + '  <p class="hint"><a href="../">AI Venture Lab の無料ツール</a>') && inv.split("forest.watch.impress.co.jp").length - 1 === 1 && !/<img|<iframe/.test(inv.replace(/<script[\s\S]*?<\/script>/g, "")), true);
  const title = (inv.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  const h1 = (inv.match(/<h1[^>]*>([^<]*)<\/h1>/) || [])[1] || "";
  check("csv-invoice：title に狙う語（請求書・一括作成・CSV）", ["請求書", "一括作成", "CSV"].every((w) => title.includes(w)), true);
  check("csv-invoice：h1 に「請求書」と「CSV」", h1.includes("請求書") && h1.includes("CSV"), true);
  // 表示の条件（a1-gtm.md 3.1）：日本語のページには円だけを書き、ドルを並べない
  const visible = inv.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ");
  check("csv-invoice：価格は 1,980円（税込を付けない）", visible.includes("1,980円") && !visible.includes("1,980円（税込）") && !visible.includes("1,980円・税込"), true);
  check("csv-invoice：ドルの表示がない", /USD|ドル|\$\s?\d/.test(visible), false);
  // 誤認させない表示：期限のある体験版のように書かない、未検証の「無制限」を書かない、確認前の「インボイス対応」を使わない
  check("csv-invoice：誤認のおそれのある言葉がない", /体験版|お試し期間|無制限|インボイス対応|今だけ|期間限定/.test(visible), false);
  // 推薦・認定と誤認させない：掲載実績の文に「推薦」「認定」「公式」がなく、ページの表示にも「推薦」「認定」がない。
  // ページの「公式」は既存の否定の表示（非公式・公式の連携機能ではありません）だけ（処理の中のコメントは表示されないので除く）
  check("掲載実績：「推薦」「認定」「公式」の語がない", /推薦|認定|公式|おすすめ|お墨付き/.test(MADO) || /推薦|認定|おすすめ|お墨付き/.test(visible) || /公式/.test(visible.replace(/非公式|公式の連携機能ではありません/g, "")), false);
  check("csv-invoice：取引先ごとに PDF を分ける機能を書いていない", /取引先ごとに(別の)?\s?PDF/.test(visible), false);
  // 購入のリンクは3か所だけ（押し売りにしない。a1-funnel-review.md 改善案2）
  check("csv-invoice：BOOTH へのリンクは3か所", inv.split(PRO_URL).length - 1, 3);
  const proAt = inv.indexOf('id="proLink"'), printAt = inv.indexOf('id="print"');
  check("csv-invoice：有料版の案内は操作欄より下", proAt > printAt && printAt > 0, true);
  // 2026-12-24：サンプルで試す欄をリード文のすぐ下に移した（最初の画面で試せるように）。誤認させないための条件は次の3つで守る：
  // 無料版の上限（3枚）を試す欄より前のリード文に書く／免責の文を試す欄のすぐ下に残す／比較表を入力欄より上に残す
  check("csv-invoice：サンプルで試す欄はリード文のすぐ下で、欄の先頭がボタン", /無料版は1回に3枚までです。<\/p>\n {2}<div class="card try" id="tryBox">\n {4}<h2>まずはサンプルで試す<\/h2>\n {4}<p><button id="trySample" type="button">/.test(inv), true);
  check("csv-invoice：免責の文は試す欄のすぐ下", /自動で選ばれます。<\/p>\n {2}<\/div>\n {2}<p class="hint"[^>]*>このツールは、入力された内容から請求書の書式を作る道具です。税務の判断や助言は行いません。/.test(inv) && inv.split('id="tryBox"').length - 1 === 1 && inv.indexOf("税務の判断や助言は行いません") < inv.indexOf('class="cmp"'), true);
  // 透かしの注意は上部の購入ボタンのすぐ下（compliance の指摘 2026-12-24：並びを厳密に確かめる）
  check("csv-invoice：透かしの注意は上部の購入ボタンのすぐ下", /<p class="buyRow" id="buyTop">[^\n]*<\/p>\n {4}<p class="warn" id="freeNote">/.test(inv) && /<\/table>\n {4}<p class="buyRow" id="buyTop">/.test(inv), true);
  check("csv-invoice：無料版と有料版の比較表が入力欄より上にある", inv.indexOf('class="cmp"') > inv.indexOf('id="tryBox"') && inv.indexOf('class="cmp"') < inv.indexOf("<h2>1. 発行者の情報"), true);
  // 外部への通信なし：外に向くリンク・読み込みは、canonical・OGP（自サイト）と販売ページだけ
  const ext = [...inv.matchAll(/(?:href|src|content)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith(BASE) && u !== PRO_URL && u !== POLAR_BUY && u !== MADO_URL);
  check("csv-invoice：自サイト・販売ページ・掲載記事以外の外部 URL がない", ext.join(" "), "");
  // 外部への通信は、利用回数の計測（承認013 ①）の Worker 1つだけ。計測のコードを除いた残りには、送信の処理が1つもないこと
  const COUNT_ENDPOINT = "https://aivl-count.aiventurelab-2026.workers.dev/e";
  const countSrc = (inv.match(/<script>\n(\s*\/\/ 利用回数の計測[\s\S]*?)<\/script>/) || [])[1] || "";
  check("計測：コードがページに1つだけあり、scripts/csv_invoice_count.js と同じ", inv.split("// 利用回数の計測").length - 1 === 1 && countSrc.length > 0 && countSrc === fs.readFileSync(path.join(root, "scripts/csv_invoice_count.js"), "utf8").replace(/\r\n/g, "\n"), true);
  check("計測：scripts/csv_invoice_count.js は products/aivl-count/page/count-snippet.js の複写（手元にあるときだけ）", (() => { const p = path.join(root, "..", "aivl-count", "page", "count-snippet.js"); return !fs.existsSync(p) || fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n") === countSrc; })(), true);
  check("計測：画面の処理とは別の script で、body の最後にある", /<\/script>\n<script>\n\s*\/\/ 利用回数の計測[\s\S]*?<\/script>\n<\/body>/.test(inv), true);
  check("csv-invoice：計測のコード以外に、外部への送信の処理がない", /sendBeacon|new Image\(|WebSocket|EventSource|<iframe|<img[^>]+src="https?:|url\(\s*["']?https?:/.test(inv.replace(countSrc, "")), false);
  check("計測：送信は sendBeacon の1か所だけ", countSrc.split("sendBeacon(").length - 1, 1);
  check("計測：送り先は計測の Worker の1つだけ", (countSrc.match(/https?:\/\/[^"'\s]+/g) || []).join(","), COUNT_ENDPOINT);
  check("計測：Cookie・保存領域・入力値・ファイルの名前や中身に触れない", /document\.cookie|localStorage|sessionStorage|indexedDB|\bfetch\(|XMLHttpRequest|\.value\b|\.name\b|\.size\b|textContent|innerHTML|arrayBuffer|\.text\(/.test(countSrc), false);
  check("csv-invoice：Cookie・保存領域を使わない", /document\.cookie|localStorage|sessionStorage|indexedDB/.test(inv), false);
  // スマートフォン：幅の狭い画面で入力欄を1列にし、請求書の見本を横スクロールにする
  check("csv-invoice：viewport の指定", inv.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), true);
  // 2026-12-24（T099）：スマートフォンで来た人への案内。幅の狭い画面だけに出し、試す欄のボタンの段落と手順の間に1つだけ。
  // 動作環境はページ下の文と同じ事実（Windows 11 の Microsoft Edge、スマートフォンの印刷は未確認）だけを書く。URL のコピーは端末の中だけで、送信しない
  check("csv-invoice：スマートフォン向けの案内は試す欄に1つだけ（ボタンの段落と手順の間）", /Shift_JIS 版<\/a><\/span><\/p>\n {4}<p class="pcNote" id="pcNote">スマートフォンでご覧の方へ：[^\n]*<button class="sub" id="copyUrl" type="button">このページの URL をコピー<\/button><span id="copyDone" class="hint" aria-live="polite"><\/span><\/p>\n {4}<ol class="steps">/.test(inv) && inv.split('id="pcNote"').length - 1 === 1, true);
  check("csv-invoice：スマートフォン向けの案内は PC では隠し、狭い画面だけに出す", /\n {2}\.pcNote \{ display: none;[^\n]*\}\n {2}@media screen and \(max-width: 640px\) \{\n {4}\.pcNote \{ display: block; \}/.test(inv), true);
  check("csv-invoice：スマートフォン向けの案内の動作環境はページ下の文と同じ事実", inv.includes("動作を確かめた環境は PC（Windows 11 の Microsoft Edge）で、スマートフォンでの印刷（PDF に保存）は確かめていません。") && inv.includes("動作を確かめた環境は Windows 11 の Microsoft Edge です。スマートフォンでは画面の幅に合わせて表示しますが、印刷（PDF に保存）は確かめていません。"), true);
  check("csv-invoice：URL のコピーは自サイトのこのページの URL だけをクリップボードに書く", inv.split("navigator.clipboard").length - 1 === 1 && inv.includes('const url = "' + BASE + 'csv-invoice/";\n    try { await navigator.clipboard.writeText(url);') && !/clipboard\.read|navigator\.share/.test(inv), true);
  check("csv-invoice：狭い画面の表示の指定",/@media screen and \(max-width: 640px\)[\s\S]*?\.grid \{ grid-template-columns: 1fr; \}[\s\S]*?#preview \{ overflow-x: auto; \}/.test(inv), true);

  // サンプルで試す：ボタンとダウンロードのリンクがあり、埋め込んだサンプルがファイルと同じ中身であること
  check("csv-invoice：サンプルで試すボタン", inv.includes('<button id="trySample" type="button">'), true);
  check("csv-invoice：サンプル CSV のダウンロードが試す欄にある", /id="tryBox"[\s\S]*?href="sample\/sample-utf8\.csv" download[\s\S]*?href="sample\/sample-sjis\.csv" download[\s\S]*?<h2>1\. 発行者の情報/.test(inv), true);
  const sm = inv.match(/const SAMPLE_CSV = (".*");\n/);
  const sampleText = sm ? JSON.parse(sm[1]) : "";
  const sampleFile = fs.readFileSync(path.join(root, "csv-invoice/sample/sample-utf8.csv"), "utf8").replace(/\r\n/g, "\n");
  check("csv-invoice：埋め込みのサンプルがファイルと同じ", sampleText === sampleFile && sampleText.length > 0, true);
  check("csv-invoice：Shift_JIS 版のサンプルも同じ行数", require("util").TextDecoder ? new (require("util").TextDecoder)("shift_jis").decode(fs.readFileSync(path.join(root, "csv-invoice/sample/sample-sjis.csv"))).replace(/\r\n/g, "\n").trim().split("\n").length : -1, sampleFile.trim().split("\n").length);

  // ページに埋め込まれた中核の処理を取り出して、サンプルで実際に請求書ができることを確かめる
  const coreSrc = (inv.match(/<script>\n(\/\/ CSV 一括請求書メーカー[\s\S]*?)<\/script>/) || [])[1] || "";
  const mod = { exports: {} };
  new Function("module", coreSrc)(mod);
  const C = mod.exports;
  check("csv-invoice：中核の処理を読み込める", typeof C.buildInvoices, "function");
  const settings = { issuer: { name: "サンプル発行者（架空）" } };
  const runCsv = (text) => {
    const p = C.parseCsv(text);
    const n = C.normalizeRows(p.rows, p.lineNos, "standard", settings);
    const b = C.buildInvoices(n.rows, n.lineNos, C.guessMapping(n.rows[0]), settings, "free");
    return { ...b, blockers: C.printBlockers(b.invoices, settings, { errorCount: b.errors.length }) };
  };
  // 正常系：サンプルだけで、3枚・エラーなし・印刷を止める理由なし（初めての人がそのまま PDF にできる）
  // 埋め込みがない（古いページ）ときも落ちずに NG を出せるよう、ファイルの中身で処理を確かめる（一致は上で確かめている）
  const sampleForRun = sampleText || sampleFile;
  const ok = runCsv(sampleForRun);
  check("サンプル：請求書3枚", ok.invoices.length, 3);
  check("サンプル：エラー0件", ok.errors.length, 0);
  check("サンプル：3枚の上限で切れていない", ok.truncated, 0);
  check("サンプル：印刷を止める理由がない", ok.blockers.length, 0);
  check("サンプル：INV-0001 の合計（30,000＋税10%、1,080＋税8%）", ok.invoices[0].total, 30000 + 3000 + 1080 + 86);
  check("サンプル：無料版の透かしが入る", C.renderInvoice(ok.invoices[0], settings, "free").includes('<div class="wm">無料版</div>'), true);
  // 異常系：4枚目があると、無料版は3枚で止まり、残りの枚数を知らせる
  const four = runCsv(sampleForRun + "INV-0004,追加の取引先（架空）,2027-01-31,2027-02-28,保守,1,1000,10,,2027-01-31\n");
  check("4枚の CSV：無料版は3枚まで", four.invoices.length, 3);
  check("4枚の CSV：残り1枚", four.truncated, 1);
  check("上限を超えたときの表示", inv.includes("（残り ${r.truncated} 枚。有料版には枚数の制限がありません）"), true);
  // 異常系：数でない単価の行があると、行番号つきのエラーになり、印刷できない
  const bad = runCsv(sampleForRun + "INV-0009,誤りのある取引先（架空）,2027-01-31,2027-02-28,保守,1,千円,10,,2027-01-31\n");
  check("誤りのある CSV：エラー1件（7行目）", bad.errors.length === 1 && bad.errors[0].line === 7, true);
  check("誤りのある CSV：印刷を止める", bad.blockers.length > 0, true);

  // 画面の処理：最小限の DOM の代わりを作り、ページの操作用のスクリプトを動かす（外部パッケージを使わないため）
  const uiSrc = (inv.match(/<script>\n(\s*\/\/ 版（無料版・有料版）[\s\S]*?)<\/script>/) || [])[1] || "";
  const els = {};
  let scrolledTo = ""; // サンプルで試したときのスクロール先
  const mkEl = (tag, id) => {
    const el = { tag, id, value: "", checked: false, hidden: false, disabled: false, title: "", innerHTML: "", dataset: {}, files: [], options: [], children: [], listeners: {},
      addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
      appendChild(c) { this.children.push(c); return c; }, append(...cs) { this.children.push(...cs); },
      add(o) { this.options.push(o); }, scrollIntoView() { scrolledTo = this.id; }, click() {}, dispatchEvent() {} };
    let text = "";
    Object.defineProperty(el, "textContent", { get: () => text, set: (v) => { text = String(v); el.children = []; } });
    return el;
  };
  const defaults = { enc: "auto", preset: "auto", "s-basis": "exclusive", "s-round": "floor" };
  const document = {
    getElementById(id) {
      if (!els[id]) { els[id] = mkEl("div", id); if (id in defaults) els[id].value = defaults[id]; }
      if (id === "preset" && !els[id].options.length) for (const v of ["auto", "standard", "misoca", "moneyforward"]) els[id].options.push({ value: v, remove() { els.preset.options = els.preset.options.filter((o) => o !== this); } });
      return els[id];
    },
    createElement: (tag) => mkEl(tag),
    querySelectorAll(sel) {
      if (sel !== "#mapping select") return [];
      const out = [], walk = (e) => { for (const c of e.children) { if (c.tag === "select") out.push(c); walk(c); } };
      walk(document.getElementById("mapping")); return out;
    },
  };
  function Option(text, value) { return { text, value }; }
  let uiOk = true;
  try { new Function("document", "InvoiceCore", "Option", "Event", "window", "URL", "Blob", "alert", uiSrc)(document, C, Option, function () {}, {}, {}, function () {}, () => {}); }
  catch (e) { uiOk = false; console.log(e.message); }
  check("画面：操作用のスクリプトを動かせる", uiOk && uiSrc.length > 0, true);
  const fire = (id, type) => Promise.all(((els[id] && els[id].listeners[type]) || []).map((fn) => fn()));
  // 正常系：サンプルで試すと、架空の発行者名が入り、3枚ができて印刷できる
  fire("trySample", "click");
  check("画面：サンプルで発行者名に架空の名前が入る", document.getElementById("s-name").value, "サンプル発行者（架空）");
  check("画面：サンプルで3枚になり印刷できる", document.getElementById("summary").textContent.startsWith("請求書 3 枚") && document.getElementById("print").disabled === false, true);
  check("画面：サンプルのあと請求書の見本の直前へスクロールする", scrolledTo === "previewHead" && document.getElementById("previewHead").hidden === false, true);
  check("画面：サンプル（3枚）では上限の購入ボタンを出さない", document.getElementById("limitBuy").hidden, true);
  // サンプルのあとに自分の CSV を読み込むと、架空の発行者名は消える（架空の名前のまま本物の請求書を作らないため）
  const ownCsv = Buffer.from("取引先,発行日,品目,数量,単価,税率,取引年月日\n自社の取引先,2027-02-28,保守,1,5000,10,2027-02-28\n", "utf8");
  document.getElementById("csv").files = [{ arrayBuffer: async () => ownCsv.buffer.slice(ownCsv.byteOffset, ownCsv.byteOffset + ownCsv.length) }];
  const afterOwn = fire("csv", "change").then(() => {
    check("画面：サンプルのあとに自分の CSV を読むと発行者名が空に戻る", document.getElementById("s-name").value, "");
    check("画面：自分の CSV で1枚になる", document.getElementById("summary").textContent.startsWith("請求書 1 枚"), true);
    // 利用者が自分で入れた発行者名は、CSV を読み込んでも消さない
    document.getElementById("s-name").value = "自社（架空）";
    return fire("csv", "change");
  }).then(() => {
    check("画面：自分で入れた発行者名は残る", document.getElementById("s-name").value, "自社（架空）");
    // 4枚の CSV：上限に達したので、集計文の下に購入ボタンを出す
    const fourCsv = Buffer.from(sampleFile + "INV-0004,追加の取引先（架空）,2027-01-31,2027-02-28,保守,1,1000,10,,2027-01-31\n", "utf8");
    document.getElementById("csv").files = [{ arrayBuffer: async () => fourCsv.buffer.slice(fourCsv.byteOffset, fourCsv.byteOffset + fourCsv.length) }];
    return fire("csv", "change");
  }).then(() => {
    check("画面：4枚の CSV で上限の購入ボタンを出す", document.getElementById("limitBuy").hidden === false && document.getElementById("summary").textContent.includes("残り 1 枚"), true);
    // 異常系：読み込みに失敗したら、上限の購入ボタンも見本の案内も隠す
    document.getElementById("csv").files = [{ arrayBuffer: async () => { throw new Error("読み込みの失敗（テスト）"); } }];
    return fire("csv", "change");
  }).then(() => check("画面：読み込みに失敗したら購入ボタンと見本の案内を隠す", document.getElementById("limitBuy").hidden === true && document.getElementById("previewHead").hidden === true, true));
  pending.push(afterOwn);

  // 利用回数の計測：偽物の document・navigator で送信のコードを動かす
  const POLAR_HREF = POLAR_URL + UTM; // ブラウザの a.href は &amp; を & に戻した値になる
  const runCount = ({ hash = "", referrer = "", beacon = true } = {}) => {
    const sent = [], cels = {}, docL = {}, st = { mo: null };
    const mk = (id) => ({ id, hidden: id === "limitBuy", value: "", files: [], listeners: {}, addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); } });
    const doc = { referrer, getElementById: (id) => cels[id] || (cels[id] = mk(id)), addEventListener(t, fn) { (docL[t] = docL[t] || []).push(fn); } };
    class MO { constructor(cb) { this.cb = cb; st.mo = this; } observe() {} }
    const nav = beacon ? { sendBeacon(...a) { sent.push(a); return true; } } : {};
    new Function("document", "navigator", "location", "URL", "MutationObserver", countSrc)(doc, nav, { hash }, URL, MO);
    const fireC = (id, type, ev) => (cels[id].listeners[type] || []).forEach((fn) => fn(ev));
    const buy = (href) => (docL.click || []).forEach((fn) => fn({ target: { closest: (s) => (s === "a.buy" ? { href } : null) } }));
    return { sent, cels, st, fireC, buy, urls: () => sent.map((a) => a[0]) };
  };
  const all = (c) => {
    c.fireC("trySample", "click", {});
    // 入力欄の値と同じ形の秘密の値を置いても、送る値に出ないこと
    c.cels.csv.files = [{ name: "取引先一覧_秘密.csv", size: 98765, text: async () => "請求番号,取引先\nINV-1,株式会社ヒミツ" }]; c.cels.csv.value = "C:\\fakepath\\取引先一覧_秘密.csv";
    c.fireC("csv", "change", { isTrusted: true });
    c.fireC("csv", "change", { isTrusted: false }); // 文字コードを変えたときの読み直しは数えない
    c.fireC("print", "click", {});
    c.buy(PRO_URL); c.buy(POLAR_HREF); c.buy("https://example.com/"); c.buy("not a url");
    c.cels.limitBuy.hidden = false; c.st.mo.cb(); c.st.mo.cb();
    return c;
  };
  const cnt = all(runCount({ referrer: "https://forest.watch.impress.co.jp/docs/digest/2167108.html?q=secret" }));
  const tail = "&p=csv-invoice&r=forest.watch.impress.co.jp";
  check("計測：決まった出来事を1回ずつ、決まった形の URL で送る", cnt.urls().join(" "), ["pv", "sample", "own_csv", "print", "buy_booth", "buy_polar", "limit"].map((n) => `${COUNT_ENDPOINT}?n=${n}${tail}`).join(" "));
  check("計測：本文を付けない（sendBeacon の引数は URL だけ）", cnt.sent.every((a) => a.length === 1), true);
  check("計測：CSV・ファイル名・入力値・参照元のパスや検索語句を送らない", /秘密|ヒミツ|INV-|fakepath|98765|secret|2167108|\.csv|%|utm_/.test(cnt.urls().join(" ")), false);
  check("計測：送る URL のキーは n・p・r の3つだけ", cnt.urls().every((u) => [...new URL(u).searchParams.keys()].join(",") === "n,p,r"), true);
  check("計測：触れる要素は4つだけ（入力欄に触れない）", Object.keys(runCount().cels).sort().join(","), "csv,limitBuy,print,trySample");
  check("計測：#nocount では何も送らない", all(runCount({ hash: "#nocount" })).sent.length, 0);
  check("計測：ファイルが選ばれていない change は数えない", (() => { const c = runCount(); c.fireC("csv", "change", { isTrusted: true }); return c.urls().length; })(), 1);
  check("計測：参照元がなければ空で送る", runCount().urls().join(" "), `${COUNT_ENDPOINT}?n=pv&p=csv-invoice&r=`);
  check("計測：参照元が URL として読めなければ空で送る", runCount({ referrer: "::bad::" }).urls().join(" "), `${COUNT_ENDPOINT}?n=pv&p=csv-invoice&r=`);
  check("計測：sendBeacon のないブラウザでも止まらず、何も送らない", (() => { try { all(runCount({ beacon: false })); return true; } catch (e) { return false; } })(), true);

  // プライバシーの説明（013 2章の確定文）。古い文が残っていないこと
  check("計測：上部の説明（確定文）", inv.includes("アカウント不要・データは PC から出ません（CSV や入力した内容はブラウザの中だけで処理し、どこにも送信・保存しません。ページの利用回数の計測については、ページの下に書いています）。") && !inv.includes("このファイルはブラウザの中だけで動き"), true);
  check("計測：フッターの説明（確定文）", inv.includes("／ このページは、使われ方の回数を数えるため、決まった出来事の名前（ページを開いた・サンプルで試すを押した・自分の CSV を読み込んだ・3枚の上限に達した・印刷を押した・販売ページへのリンクを押した）と、どのサイトから来たか（サイト名だけ）を、当社が Cloudflare 社のサービス上で動かしている集計用のプログラムに送ります。CSV・入力した内容・ファイル名は送りません。Cookie は使いません。IP アドレスは通信の仕組み上 Cloudflare 社に届きますが、当社は記録しません。広告や外部のアクセス解析サービスは使っていません。Claude は Anthropic 社の商標です。</p>") && !inv.includes("外部への通信、アクセス解析、Cookie は使っていません。"), true);
  check("計測：トップページの説明（確定文）", fs.readFileSync(path.join(root, "index.html"), "utf8").includes("このページでは、外部への通信、アクセス解析、Cookie は使っていません（csv-invoice のページだけ、利用回数の計測があります）。"), true);
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  check("計測：README の説明（確定文）", readme.includes("外部ライブラリ、アクセス解析サービス、Cookie は使っていません。外部への通信は、csv-invoice/ のページの利用回数の計測（出来事の種類と参照元のサイト名だけ。CSV や入力内容は送らない）だけです。") && !readme.includes("外部ライブラリ、外部への通信、アクセス解析、Cookie は使っていません。"), true);
  // 計測は csv-invoice の1ページだけ。ほかのページには送信のコードも送り先もないこと
  for (const pg of ["", "note-fee/", "fee-compare/", "x-count/", "md-to-note/", "note-header/", "privacy/", "threads-callback/", "invoice-tax-check/"]) {
    const h = fs.readFileSync(path.join(root, pg, "index.html"), "utf8");
    check(`${pg || "トップ"}：計測のコードがない`, /sendBeacon|aivl-count|workers\.dev/.test(h), false);
  }
  for (const js of ["note-fee/calc.js", "x-count/count.js", "md-to-note/convert.js", "fee-compare/compare.js", "note-header/layout.js", "invoice-tax-check/check.js"]) {
    const p = path.join(root, js);
    if (fs.existsSync(p)) check(`${js}：計測のコードがない`, /sendBeacon|aivl-count|workers\.dev/.test(fs.readFileSync(p, "utf8")), false);
  }
  // 有料版・配布版（別のフォルダ。公開リポジトリには含まれないので、手元にあるときだけ確かめる）
  const a1 = path.join(root, "..", "tools-a1-invoice");
  for (const f of ["index.html", "core.js", "dist/pro/csv-invoice-maker.html", "dist/free/csv-invoice-maker.html"]) {
    const p = path.join(a1, f);
    if (fs.existsSync(p)) check(`有料版・配布版 ${f}：計測のコードがない`, /sendBeacon|aivl-count|workers\.dev/.test(fs.readFileSync(p, "utf8")), false);
  }
}

// 9. Threads 連携の認可コードの受け口（承認015 2.2）：外部への通信をしない・コードだけを表示する・検索に出さない
{
  const vm = require("vm");
  const h = fs.readFileSync(path.join(root, "threads-callback", "index.html"), "utf8");
  check("受け口：外部のスクリプト・画像・スタイルを読み込まない", /<(script|img|link|iframe)[^>]+(src|href)=/i.test(h), false);
  check("受け口：通信・Cookie・保存の API を使わない", /fetch\(|XMLHttpRequest|sendBeacon|document\.cookie|localStorage|sessionStorage|WebSocket|innerHTML/.test(h), false);
  check("受け口：CSP で外部への接続を禁止する", h.includes("default-src 'none'") && h.includes("connect-src 'none'"), true);
  check("受け口：Referer を送らない・検索に出さない", h.includes('name="referrer" content="no-referrer"') && h.includes('name="robots" content="noindex, nofollow"'), true);
  check("受け口：サイトマップに入れない", sitemap.includes("threads-callback"), false);
  // ページのスクリプトを document のない環境で読み、extractCode だけを確かめる
  const js = h.match(/<script>([\s\S]*?)<\/script>/)[1];
  const ctx = { URLSearchParams };
  vm.runInNewContext(js, ctx);
  check("受け口：code を取り出す", ctx.extractCode("?code=AQBx_y-z.123456&state=abc", "").code, "AQBx_y-z.123456");
  check("受け口：末尾の #_ を取り除く", ctx.extractCode("?code=AQBx123456%23_", "#_").code, "AQBx123456");
  check("受け口：code がなければエラー", !!ctx.extractCode("", "").error, true);
  check("受け口：拒否されたらエラー", !!ctx.extractCode("?error=access_denied&error_reason=user_denied", "").error, true);
  check("受け口：想定外の文字を含む値は表示しない", !!ctx.extractCode("?code=%3Cscript%3Ealert(1)%3C%2Fscript%3E", "").error, true);
  const pv = fs.readFileSync(path.join(root, "privacy", "index.html"), "utf8");
  // 外部の「読み込み」（スクリプト・画像・埋め込み・外部 CSS）がないこと。問い合わせ先への普通のリンク（<a>）は読み込みではないので許す
  check("プライバシーポリシー：外部の読み込みがない", /<(script|img|iframe)\b/i.test(pv) || /<link[^>]+href="https?:/i.test(pv), false);
  check("プライバシーポリシー：外部へのリンクは問い合わせ先の BOOTH だけ", (pv.match(/<a [^>]*href="https?:\/\/[^"]+"/g) || []).every((a) => a.includes('href="https://aiventure-lab.booth.pm/"')), true);
  check("プライバシーポリシー：未記入の欄がない", /【[^】]*】/.test(pv), false);
}

// 12. インボイスの消費税 端数処理の検算（invoice-tax-check/）：csv-invoice と同じ計算・送信なし・税務の助言をしない旨
{
  const T = require("../invoice-tax-check/check.js");
  const tc = fs.readFileSync(path.join(root, "invoice-tax-check/index.html"), "utf8");
  // csv-invoice のページに埋め込まれた中核の処理（公開中の計算そのもの）と比べる
  const invPage = fs.readFileSync(path.join(root, "csv-invoice/index.html"), "utf8");
  const coreSrc2 = (invPage.match(/<script>\n(\/\/ CSV 一括請求書メーカー[\s\S]*?)<\/script>/) || [])[1] || "";
  const m2 = { exports: {} };
  new Function("module", coreSrc2)(m2);
  const C2 = m2.exports;
  for (const fn of ["toNumber", "parseTaxRate", "roundBy", "computeTotals"]) {
    check(`端数検算：${fn} の文面が csv-invoice と同じ`, typeof C2[fn] === "function" && T[fn].toString() === C2[fn].toString(), true);
  }
  // 元の core.js（公開リポジトリには含まれないので、手元にあるときだけ確かめる）
  const corePath = path.join(root, "..", "tools-a1-invoice", "core.js");
  check("端数検算：core.js とも同じ文面（手元にあるときだけ）", !fs.existsSync(corePath) || ["toNumber", "parseTaxRate", "roundBy", "computeTotals"].every((fn) => require(corePath)[fn].toString() === T[fn].toString()), true);

  // 正常系：例の明細（1円未満の端数・8%と10%の混在・値引きの行）。手計算の期待値と比べる
  const SAMPLE = (tc.match(/const SAMPLE = (".*");\n/) || [])[1];
  const sample = SAMPLE ? JSON.parse(SAMPLE) : "";
  const s1 = T.checkInvoice(sample, { stated: { 10: "652", 8: "114" } });
  const r10 = s1.ok && s1.rates.find((r) => r.rate === 10), r8 = s1.ok && s1.rates.find((r) => r.rate === 8);
  check("端数検算：例は見出しを除いて6行", s1.ok && s1.lines.length === 6 && s1.skipped.join() === "1", true);
  check("端数検算：10%の合計（1,234＋2,345＋3,456−500）", r10 && r10.base, 6535);
  check("端数検算：10% 税率ごとに1回（653.5 → 切り捨て653・四捨五入654・切り上げ654）", r10 && [r10.once.floor, r10.once.round, r10.once.ceil].join(), "653,654,654");
  check("端数検算：10% 明細ごとの合計（参考：652・654・655）", r10 && [r10.perLine.floor, r10.perLine.round, r10.perLine.ceil].join(), "652,654,655");
  check("端数検算：10% 記載652は明細ごとの切り捨てと一致（差 −1円）", r10 && r10.verdict.kind === "perLine" && r10.verdict.diff === -1, true);
  check("端数検算：明細ごとの判定の文", r10 && T.verdictText(r10), "注意：明細ごとに端数処理（切り捨て）して合計した額と同じです（税率ごとに1回・切り捨ての額との差 -1円）");
  check("端数検算：8% 1,431×8%＝114.48 → 114・114・115", r8 && [r8.once.floor, r8.once.round, r8.once.ceil].join(), "114,114,115");
  check("端数検算：8% 記載114は切り捨て・四捨五入と一致", r8 && T.verdictText(r8), "一致：税率ごとに1回の切り捨て・四捨五入の額と同じです");
  check("端数検算：値引きを含む印", r10 && r10.hasNegative === true && r8.hasNegative === false, true);
  check("端数検算：税率は高い順（10%→8%）", s1.ok && s1.rates.map((r) => r.rate).join(), "10,8");
  // 1円未満の端数：9円の10%＝0.9円
  const tiny = T.checkInvoice("小物 9 10", {}).rates[0];
  check("端数検算：0.9円は切り捨て0・四捨五入1・切り上げ1", [tiny.once.floor, tiny.once.round, tiny.once.ceil].join(), "0,1,1");
  check("端数検算：0.5円ちょうどは四捨五入で1（浮動小数点の誤差で0にならない）", T.checkInvoice("a 5 10").rates[0].once.round, 1);
  check("端数検算：3×11＝33 の10%＝3.3 は切り捨てで3", T.checkInvoice("a 3 11 10").rates[0].once.floor, 3);
  check("端数検算：記載額が未入力なら判定しない", T.verdictText(tiny), "請求書の記載額が未入力です");
  // 税込の場合：1,100円（10%）→100円、1,000円（8%）→74.07…円
  const inc = T.checkInvoice("A\t1100\t10\nB\t1000\t8", { priceBasis: "inclusive", stated: { 10: 100, 8: 75 } });
  check("端数検算：税込 10%は1,100×10/110＝100", inc.rates[0].once.floor, 100);
  check("端数検算：税込 8%は1,000×8/108 → 74・74・75", [inc.rates[1].once.floor, inc.rates[1].once.round, inc.rates[1].once.ceil].join(), "74,74,75");
  check("端数検算：税込 8% 記載75は切り上げと一致", inc.rates[1].verdict.kind === "match" && inc.rates[1].verdict.modes.join() === "ceil", true);
  // いろいろな書き方：カンマ区切り・▲・全角・％・軽減・※
  const fmt = T.checkInvoice("作業費,1000,10\n値引き ▲１００ １０％\n食品 2 ¥540 軽減8%\n菓子\t1\t100\t8※\n調整 −50 10", { stated: { 10: "８５" } });
  check("端数検算：区切りと書き方の違いを読める", fmt.ok && fmt.lines.map((l) => l.amount + "@" + l.rate).join(), "1000@10,-100@10,1080@8,100@8,-50@10");
  check("端数検算：全角の記載額も読める（850×10%＝85）", fmt.ok && fmt.rates[0].verdict.kind, "match");
  const miss = T.checkInvoice("a 1000 10", { stated: { 10: "99" } }).rates[0];
  check("端数検算：どの方法とも違えば不一致（切り捨てとの差）", T.verdictText(miss), "不一致：どの方法の額とも違います（切り捨ての額との差 -1円）");
  check("端数検算：明細のない税率の記載額は比べられないと知らせる", T.checkInvoice("a 1000 10", { stated: { 8: "5" } }).notes.join(), "8% の明細がないため、8% の記載額とは比べられません");

  // csv-invoice の請求書作成の処理（CSV → 請求書）と、税率ごとの税額が同じになることを、決まった乱数の例で確かめる
  let seed = 20261224;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let same = 0, cases = 0;
  const HEAD = "請求番号,取引先,発行日,支払期限,品目,数量,単価,税率,備考,取引年月日\n";
  for (let k = 0; k < 120; k++) {
    const priceBasis = k % 2 ? "inclusive" : "exclusive", rounding = ["floor", "round", "ceil"][k % 3];
    const rows = [];
    const n = 1 + rnd(6);
    for (let i = 0; i < n; i++) rows.push({ qty: 1 + rnd(9), price: 1 + rnd(99999), rate: rnd(2) ? 10 : 8 });
    if (rnd(3) === 0) rows.push({ qty: 1, price: -(1 + rnd(50)), rate: rows[0].rate }); // 値引きの行
    const csv = HEAD + rows.map((r, i) => `INV-1,取引先（架空）,2027-01-31,2027-02-28,品目${i},${r.qty},${r.price},${r.rate},,2027-01-31`).join("\n") + "\n";
    const p = C2.parseCsv(csv), nr = C2.normalizeRows(p.rows, p.lineNos, "standard", {});
    const b = C2.buildInvoices(nr.rows, nr.lineNos, C2.guessMapping(nr.rows[0]), { issuer: { name: "架空" }, priceBasis, rounding }, "free");
    if (!b.invoices.length) continue; // 税率ごとの合計が負になる例は両方とも作らない（下の異常系で確かめる）
    cases++;
    const mine = T.checkInvoice(rows.map((r, i) => `品目${i}\t${r.qty}\t${r.price}\t${r.rate}`).join("\n"), { priceBasis });
    const a = b.invoices[0].breakdown.map((x) => x.rate + ":" + x.tax).join();
    const c = mine.ok ? mine.rates.map((x) => x.rate + ":" + x.once[rounding]).join() : "NG";
    if (a === c) same++;
  }
  check("端数検算：csv-invoice で作った請求書と税額が同じ（乱数の例すべて）", cases >= 100 && same === cases, true);

  // 異常系
  const e1 = T.checkInvoice("品目 数量 単価 税率\n\n作業費 1 1000 5\n値引き 10\n小物 3 33.3 10\n端数 100.5 10");
  check("端数検算：誤りは行番号つき（空行も数える）", e1.ok === false && e1.errors.map((e) => e.line).join(), "3,4,5,6");
  check("端数検算：税率 5% は受け付けない", /10 か 8/.test(e1.errors[0].message), true);
  check("端数検算：金額のない行", /金額/.test(e1.errors[1].message), true);
  check("端数検算：数量×単価に1円未満が出る行は受け付けない", /1円未満/.test(e1.errors[2].message) && /1円未満/.test(e1.errors[3].message), true);
  check("端数検算：誤りがあれば結果を出さない", e1.rates.length, 0);
  check("端数検算：空の入力", T.checkInvoice("   \n").errors[0].message, "明細を1行以上貼り付けてください");
  check("端数検算：見出しは最初の行だけ読み飛ばす（途中の文字だけの行は誤り）", T.checkInvoice("a 100 10\n品目 税率").ok, false);
  check("端数検算：記載額が数でなければ誤り", T.checkInvoice("a 100 10", { stated: { 10: "十円" } }).errors[0].message, "10% の消費税額（請求書の記載）は整数の円で入れてください");
  check("端数検算：記載額に小数は不可", T.checkInvoice("a 100 10", { stated: { 8: "1.5" } }).ok, false);
  check("端数検算：税率ごとの合計が負なら対象外", /負の値/.test(T.checkInvoice("a 100 10\n値引き -200 10").errors[0].message), true);
  check("端数検算：金額が大きすぎる行は受け付けない", T.checkInvoice("a 2000000000000 10").ok, false);
  check("端数検算：行数の上限", T.checkInvoice(Array(T.MAX_LINES + 1).fill("a 1 10").join("\n")).errors.some((e) => e.line === T.MAX_LINES + 1), true);
  check("端数検算：null や数でない入力でも止まらない", (() => { try { return T.checkInvoice(null).ok === false && T.checkInvoice(12345).ok === false; } catch (e) { return false; } })(), true);

  // ページの作り：送信なし・Cookie なし・外部の読み込みなし・CSP・税務の助言をしない旨・出典と確認日・csv-invoice への案内
  const js = fs.readFileSync(path.join(root, "invoice-tax-check/check.js"), "utf8");
  check("端数検算：通信・Cookie・保存の API を使わない", /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|document\.cookie|localStorage|sessionStorage|indexedDB|new Image\(|<iframe/.test(tc + js), false);
  check("端数検算：外部のスクリプト・画像・スタイルを読み込まない", /<(script|img|iframe)[^>]+src="https?:|<link[^>]+href="https?:\/\/(?!aiventure-lab\.github\.io)/.test(tc), false);
  check("端数検算：CSP で外部への接続を禁止する", tc.includes("default-src 'none'") && tc.includes("connect-src 'none'") && tc.includes("form-action 'none'"), true);
  check("端数検算：入力を innerHTML に入れない", /innerHTML|insertAdjacentHTML|document\.write/.test(tc + js), false);
  check("端数検算：税務の判断や助言をしない旨", tc.includes("税務の判断や助言は行いません") && tc.indexOf("税務の判断や助言は行いません") < tc.indexOf('id="lines"'), true);
  check("端数検算：出典は国税庁の問57（URL と確認日）", tc.includes('href="https://www.nta.go.jp/taxes/shiraberu/zeimokubetsu/shohi/keigenzeiritsu/pdf/qa/57.pdf"') && tc.includes("確認日：2026-12-25"), true);
  const extTc = [...tc.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith(BASE) && !u.startsWith("https://www.nta.go.jp/") && !/^https:\/\/note\.com\/aiventure_lab(\/|$)/.test(u));
  check("端数検算：外部リンクは国税庁と自社の note だけ", extTc.join(" "), "");
  check("端数検算：結果のすぐ下に csv-invoice への案内（UTM なし）", tc.indexOf('id="result"') < tc.indexOf('id="cta"') && tc.includes('<a href="../csv-invoice/"><strong>') && !/utm_|\?/.test((tc.match(/id="cta"[\s\S]*?<\/div>/) || [""])[0]), true);
  check("端数検算：誤認のおそれのある言葉がない", /インボイス対応|国税庁公認|認定|保証します|今だけ|期間限定/.test(tc.replace(/<[^>]+>/g, "")), false);
  check("端数検算：title に狙う語（インボイス・端数処理）", /<title>[^<]*インボイス[^<]*端数処理[^<]*<\/title>/.test(tc), true);
  check("端数検算：トップの一覧にある", fs.readFileSync(path.join(root, "index.html"), "utf8").includes('<a href="invoice-tax-check/"><strong>'), true);
  check("端数検算：README の一覧にある", fs.readFileSync(path.join(root, "README.md"), "utf8").includes("| `invoice-tax-check/` |"), true);

  // 画面の処理：最小限の DOM の代わりで、例を入れると結果が出ることを確かめる
  const uiSrc2 = (tc.match(/<script>\n(\s*\/\/ 画面の処理[\s\S]*?)<\/script>/) || [])[1] || "";
  const els2 = {};
  const mk = (tag, id) => {
    const el = { tag, id, value: "", className: "", children: [], listeners: {},
      addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
      appendChild(c) { this.children.push(c); return c; } };
    let text = "";
    Object.defineProperty(el, "textContent", { get: () => text + el.children.map((c) => c.textContent).join(" "), set: (v) => { text = String(v); el.children = []; } });
    return el;
  };
  const doc2 = { getElementById: (id) => (els2[id] = els2[id] || mk("div", id)), createElement: (tag) => mk(tag) };
  els2.basis = mk("select", "basis"); els2.basis.value = "exclusive";
  let ui2 = true;
  try { new Function("document", "InvoiceTaxCheck", uiSrc2)(doc2, T); } catch (e) { ui2 = false; console.log(e.message); }
  check("端数検算 画面：操作用のスクリプトを動かせる", ui2 && uiSrc2.length > 0, true);
  els2.sample.listeners.click.forEach((fn) => fn());
  check("端数検算 画面：例を入れると2つの税率の結果が出る", els2.result.children.length, 2);
  check("端数検算 画面：明細ごとの端数処理の注意が出る", els2.result.textContent.includes("注意：明細ごとに端数処理（切り捨て）") && els2.result.children[0].children[2].className === "warn", true);
  els2.lines.value = "a 1000 5"; els2.lines.listeners.input.forEach((fn) => fn());
  check("端数検算 画面：誤りは行番号つきで出し、結果を消す", els2.errors.textContent.startsWith("1行目：") && els2.result.children.length === 0, true);
  els2.lines.value = "a 1000 <b>x</b>"; els2.lines.listeners.input.forEach((fn) => fn());
  check("端数検算 画面：入力は textContent で文字として出すだけ", els2.errors.children[0].tag === "li" && els2.errors.children[0].textContent.includes("「<b>x</b>」"), true);
  els2.clear.listeners.click.forEach((fn) => fn());
  check("端数検算 画面：消すと最初の案内に戻る", els2.summary.textContent, "明細を貼り付けると、ここに結果が出ます。");
}

// 13. Excel・CSV まとめて集計（excel-csv-merge/、無料版）：scripts/excel_csv_merge_web.py が products/tools-t5-1-merge/dist/free から作る
//     計測なし・CSP で通信を禁止・外部のファイルを読まない・購入は文字のリンク（Polar）・販売文は free-page-ja.md の文のまま
{
  const MG = path.join(root, "excel-csv-merge");
  const mg = fs.readFileSync(path.join(MG, "index.html"), "utf8");
  const POLAR = "https://buy.polar.sh/polar_cl_wzYhvyIA6ybUW3B2RjWdLo4B5JLiXNhPYXeZY0E3VKM";
  const POLAR_BUY = POLAR + "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-1";
  const csp = (mg.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1] || "";
  check("まとめ集計：CSP があり、既定は none・connect-src 'none'", /(^|; )default-src 'none'(;|$)/.test(csp) && /(^|; )connect-src 'none'(;|$)/.test(csp), true);
  check("まとめ集計：CSP は1つだけで、head の中にある", mg.split('http-equiv="Content-Security-Policy"').length - 1 === 1 && mg.indexOf("Content-Security-Policy") < mg.indexOf("</head>"), true);
  check("まとめ集計：外部の script・stylesheet・iframe を読み込まない", /<script[^>]+src=|<link[^>]+stylesheet|<iframe|<img[^>]+src="https?:|url\(\s*["']?https?:/.test(mg), false);
  check("まとめ集計：__POLAR_URL__ が残っていない", mg.includes("__POLAR_URL__"), false);
  check("まとめ集計：無料版である", mg.includes('<span class="edition">無料版 v1.0</span>'), true);
  // SheetJS の部分（第三者のコード、CSP で通信は止まる）を除いた自前のコードに、送信の処理と計測がない
  const own = mg.replace(/\/\*__SHEETJS_BEGIN__\*\/[\s\S]*?\/\*__SHEETJS_END__\*\//, "");
  check("まとめ集計：SheetJS の範囲を1つだけ含む", mg.split("/*__SHEETJS_BEGIN__*/").length - 1 === 1 && own.length < mg.length, true);
  check("まとめ集計：自前のコードに送信・計測の処理がない", /sendBeacon|\bfetch\(|XMLHttpRequest|WebSocket|EventSource|new Image\(|aivl-count|workers\.dev/.test(own), false);
  check("まとめ集計：Cookie・保存領域を使わない", /document\.cookie|localStorage|sessionStorage|indexedDB/.test(mg), false);
  check("まとめ集計：計測なしの1行と、UTM の説明がある（compliance 必須、2026-12-27）", mg.includes("このページには計測を入れていません（外部への通信なし）。有料版の購入ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。"), true);
  check("まとめ集計：購入リンクの文字に決済画面が英語であることを書く・「円で払える」と書かない", mg.split(">有料版の購入ページ（Polar・決済画面は英語）</a>").length - 1 === 2 && !mg.includes("円で払える"), true);
  // 外に向く URL は自サイト（canonical・OGP）と Polar の購入ページ（UTM つき）だけ
  const ext = [...mg.matchAll(/(?:href|src|content)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith(BASE) && u !== POLAR_BUY);
  check("まとめ集計：自サイトと購入ページ以外の外部 URL がない", ext.join(" "), "");
  check("まとめ集計：購入ページは文字のリンクで2か所（上部の案内・機能差の表の下）、どれも UTM つき", (mg.match(/href="https:\/\/buy\.polar\.sh\/[^"]*"/g) || []).join("|"), [1, 2].map(() => `href="${POLAR_BUY}"`).join("|"));
  check("まとめ集計：購入ページの URL を文字のまま出していない", mg.split(POLAR).length - 1, 2);
  check("まとめ集計：Web ページで「インターネットに接続せず」と書かない", mg.includes("インターネットに接続せず"), false);
  check("まとめ集計：窓の杜の掲載実績（A1 のもの）を載せない", /窓の杜|forest\.watch/.test(mg), false);
  // ライセンス：footer からリンクし、ファイルを同じフォルダに置く
  const foot = (mg.match(/<footer[\s\S]*?<\/footer>/) || [""])[0];
  check("まとめ集計：footer から LICENSE-SheetJS.txt へリンク", foot.includes('<a href="LICENSE-SheetJS.txt">LICENSE-SheetJS.txt</a>'), true);
  const lic = path.join(MG, "LICENSE-SheetJS.txt");
  check("まとめ集計：LICENSE-SheetJS.txt があり、Apache License 2.0 の全文", fs.existsSync(lic) && /Apache License\s+Version 2\.0/.test(fs.readFileSync(lic, "utf8")) && fs.readFileSync(lic, "utf8").length > 9000, true);
  check("まとめ集計：ツール集のトップへのリンク", foot.includes('<a href="../">AI Venture Lab の無料ツール</a>'), true);
  check("まとめ集計：viewport の指定", mg.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), true);
  // 元（dist/free）が手元にあるときだけ：script の中身が一字も変わっていないこと（ページ化で処理を変えていない）と、LICENSE が同じこと
  const SRC = path.join(root, "..", "tools-t5-1-merge", "dist", "free");
  if (fs.existsSync(path.join(SRC, "excel-csv-merge.html"))) {
    const src = fs.readFileSync(path.join(SRC, "excel-csv-merge.html"), "utf8");
    const scripts = (h) => [...h.matchAll(/<script>[\s\S]*?<\/script>/g)].map((m) => m[0]);
    const a = scripts(mg), b = scripts(src);
    check("まとめ集計：script は元の無料版と同じ（数と中身）", a.length === b.length && a.length > 0 && a.every((x, i) => x === b[i]), true);
    check("まとめ集計：CSP は元の無料版と同じ", src.includes(`content="${csp}"`), true);
    check("まとめ集計：LICENSE-SheetJS.txt は元と同じ", fs.readFileSync(lic, "utf8") === fs.readFileSync(path.join(SRC, "LICENSE-SheetJS.txt"), "utf8"), true);
  }
  // 販売文の事実を広げない：free-page-ja.md（手元にあるときだけ）の本文の各行が、ページの文字にそのまま入っていること
  const COPY = path.join(root, "..", "tools-t5-1-merge", "copy", "free-page-ja.md");
  if (fs.existsSync(COPY)) {
    const text = mg.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
    const lines = fs.readFileSync(COPY, "utf8").replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?-->/, "").split("\n")
      .map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && !l.includes("{PRO_URL}") && !/^\|[-| ]+\|$/.test(l));
    const missing = [];
    for (const l of lines) {
      if (l.startsWith("|")) {
        // 表は行ごとに、セルの並びまで同じであること（見出しの行は th、ほかは td）
        const cells = l.split("|").slice(1, -1).map((c) => c.trim());
        const tag = cells[0] === "" ? "th" : "td";
        const row = "<tr>" + cells.map((c) => `<${tag}>${c}</${tag}>`).join("") + "</tr>";
        if (!mg.includes(row)) missing.push(cells.join("|"));
      } else {
        const body = l.replace(/^(- |\d+\. )/, "");
        if (!text.includes(body)) missing.push(body.slice(0, 30));
      }
    }
    check("まとめ集計：free-page-ja.md の文と表がすべてそのまま入っている", missing.join(" / "), "");
  }
  check("まとめ集計：一覧ページからリンクがある", fs.readFileSync(path.join(root, "index.html"), "utf8").includes('<a href="excel-csv-merge/">'), true);
  check("まとめ集計：サイトマップの日付は追加した日", sitemap.includes(`<loc>${BASE}excel-csv-merge/</loc><lastmod>2026-12-27</lastmod>`), true);
}

// 14. Static QR Batch & Labels（static-qr-labels/、無料版。2026-12-27 に有料版の販売開始）：scripts/static_qr_labels_web.py が products/tools-t5-4-qr/dist/web から作る
//     ツールのスクリプトは元のまま・計測なし・購入リンクは Polar（UTM つき）だけ・準備中の文と仮置きなし・説明は free-page-*.md の A の節の文のまま
{
  const QD = path.join(root, "static-qr-labels");
  const qp = fs.readFileSync(path.join(QD, "index.html"), "utf8");
  const sha = (b) => require("crypto").createHash("sha256").update(b).digest("hex");
  const csp = (qp.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1] || "";
  check("QR：CSP があり、既定は none・connect-src 'none'", /(^|; )default-src 'none'(;|$)/.test(csp) && /(^|; )connect-src 'none'(;|$)/.test(csp), true);
  check("QR：CSP は1つだけで、head の中にある", qp.split('http-equiv="Content-Security-Policy"').length - 1 === 1 && qp.indexOf("Content-Security-Policy") < qp.indexOf("</head>"), true);
  check("QR：外部の script・stylesheet・iframe・画像を読み込まない", /<script[^>]+src=|<link[^>]+stylesheet|<iframe|<img[^>]+src="https?:|url\(\s*["']?https?:/.test(qp), false);
  check("QR：販売開始後の無料版である（準備中の欄がない）", qp.includes('const EDITION = "free";') && !qp.includes('id="pro-pending"') && qp.includes('<a id="pro-link" href="'), true);
  // 準備中の文と仮置きは、ページの文と属性（スクリプトの外）に1件もない。スクリプトの中の未使用の訳語（proPending など）は元のまま残る
  const markup = qp.replace(/<script>[\s\S]*?<\/script>/g, "");
  check("QR：「準備中」「not on sale」が0件（スクリプトの外）", (markup.match(/準備中|not on sale/g) || []).length, 0);
  check("QR：__POLAR_URL__・{PRO_URL} が0件", (qp.match(/__POLAR_URL__|\{PRO_URL\}/g) || []).length, 0);
  check("QR：ドルの価格を書かない（英語の本文に価格なし）", /USD|\$[0-9]/.test(markup), false);
  // 購入リンクは3か所（ツールの画面・英語の説明・日本語の説明）で、すべて同じ Polar の購入用リンクに固定の UTM（t5-4）
  const QR_UTM = "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-4";
  const qbuy = [...markup.matchAll(/href="(https:\/\/buy\.polar\.sh\/[^"]*)"/g)].map((m) => m[1]);
  check("QR：購入リンクは3か所・同じ URL・どれも UTM つき", qbuy.length === 3 && new Set(qbuy).size === 1 && /^https:\/\/buy\.polar\.sh\/[A-Za-z0-9_\-]+\?/.test(qbuy[0]) && qbuy[0].endsWith(QR_UTM), true);
  check("QR：ツールの画面の購入リンクにも UTM", markup.includes(`<a id="pro-link" href="${qbuy[0]}" rel="noopener"`), true);
  const own = qp.replace(/\/\*__QRCODE_BEGIN__\*\/[\s\S]*?\/\*__QRCODE_END__\*\//, "");
  check("QR：qrcode-generator の範囲を1つだけ含む", qp.split("/*__QRCODE_BEGIN__*/").length - 1 === 1 && own.length < qp.length, true);
  check("QR：自前のコードに送信・計測の処理がない", /sendBeacon|\bfetch\(|XMLHttpRequest|WebSocket|EventSource|new Image\(|aivl-count|workers\.dev/.test(own), false);
  check("QR：Cookie・保存領域を使わない", /document\.cookie|localStorage|sessionStorage|indexedDB/.test(qp), false);
  check("QR：計測なしの1行の直後に UTM の説明（英日）", qp.includes("No analytics on this page (no network access). The link to the paid version's sales page carries fixed text (utm_source and similar) showing that the visit came from this page. It contains no information that identifies you.") && qp.includes("このページには計測を入れていません（外部への通信なし）。有料版の販売ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。"), true);
  const ext = [...markup.matchAll(/(?:href|src|content)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith(BASE) && u !== qbuy[0]);
  check("QR：自サイトと購入ページ以外の外部 URL がない", ext.join(" "), "");
  const foot = (qp.match(/<footer>[\s\S]*?<\/footer>/) || [""])[0];
  check("QR：footer から LICENSES.txt へ相対リンク", foot.includes('<a href="LICENSES.txt">LICENSES.txt</a>'), true);
  check("QR：footer はツールの画面（#app）の中で、印刷では隠れる", qp.indexOf("<footer>") > qp.indexOf('<div id="app">') && qp.indexOf("</footer>") < qp.indexOf('<div id="print-root">'), true);
  check("QR：ツール集のトップへのリンク", foot.includes('<a href="../" lang="ja">AI Venture Lab の無料ツール</a>'), true);
  check("QR：フォルダには index.html と LICENSES.txt だけ（.md を置かない）", fs.readdirSync(QD).sort().join(","), "LICENSES.txt,index.html");
  const lic = fs.readFileSync(path.join(QD, "LICENSES.txt"));
  check("QR：LICENSES.txt は指定の版（SHA-256 22ccc633…）", sha(lic).startsWith("22ccc633"), true);
  // 商標の表示と、動的 QR ができない旨：元の画面の文（スクリプト内の文言）と、足した説明の英日の両方に残す
  check("QR：DENSO WAVE の商標の表示（画面・英語の説明・日本語の説明）", qp.includes("trademark: 'QR Code is a registered trademark of DENSO WAVE INCORPORATED.'") && markup.includes("QR Code is a registered trademark of DENSO WAVE INCORPORATED.") && markup.includes("QR コードは株式会社デンソーウェーブの登録商標です。") && qp.includes('<p class="muted" data-i18n="trademark"></p>'), true);
  check("QR：動的 QR ができない旨（画面・英語の説明・日本語の説明）", qp.includes('<li data-i18n="aboutNoDynamic"></li>') && markup.includes("This tool cannot make dynamic QR codes") && markup.includes("無料版でも有料版でも作れません"), true);
  check("QR：viewport の指定", qp.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), true);
  check("QR：日本語の説明への移動先がある", qp.includes('<a href="#ja">') && qp.includes('<div id="ja" lang="ja">'), true);
  // 元（dist/web）が手元にあるときだけ：スクリプトが1字も変わっていないこと、足した部分を除くと元と同じであること
  const SRC = path.join(root, "..", "tools-t5-4-qr", "dist", "web");
  if (fs.existsSync(path.join(SRC, "index.html"))) {
    const srcBuf = fs.readFileSync(path.join(SRC, "index.html"));
    const src = srcBuf.toString("utf8");
    check("QR：元の index.html は指定の版（SHA-256 cf6e015b…、販売開始後の --pro-url の版）", sha(srcBuf).startsWith("cf6e015b"), true);
    const scripts = (h) => [...h.matchAll(/<script>[\s\S]*?<\/script>/g)].map((m) => m[0]);
    const a = scripts(qp), b = scripts(src);
    check("QR：script は元と同じ（数と中身）", a.length === b.length && a.length > 0 && a.every((x, i) => x === b[i]), true);
    // 足した部分（検索向けの head・説明の section・日本語の説明・footer・追加の CSS）を取り除くと、元と同じになる
    // 元は LF と CRLF の行が混ざっている（script の一致は上で改行まで含めて確かめた）。ここでは改行を LF にそろえて比べる
    const stripped = qp.replace(/\r\n/g, "\n")
      .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->\n/, "")
      .replace(/<footer>[\s\S]*?<\/footer>\n/, "")
      .replace(/ {2}<div id="ja" lang="ja">\n[\s\S]*?\n {2}<\/div>\n/, "")
      .replace(/ {2}<section class="about doc">[\s\S]*?<\/section>\n/g, "")
      .replace(/ {2}\/\* 公開ページで足した説明と footer[\s\S]*?(?=<\/style>)/, "");
    const norm = (h) => h.replace(/\n\s*\n/g, "\n");
    // 元に当てる置き換えは、ツールの購入リンクに UTM を付ける1か所だけ
    const srcExpected = src.replace(/\r\n/g, "\n").replace(/(<a id="pro-link" href="https:\/\/buy\.polar\.sh\/[A-Za-z0-9_\-]+)(" rel="noopener")/, `$1${QR_UTM}$2`);
    check("QR：足した部分を除くと、元の index.html に購入リンクの UTM を足しただけ（画面の要素・CSP を変えていない）", norm(stripped) === norm(srcExpected), true);
    check("QR：LICENSES.txt は元と同じ", lic.equals(fs.readFileSync(path.join(SRC, "LICENSES.txt"))), true);
  }
  // 販売文の事実を広げない：free-page-en.md・free-page-ja.md の A の節（手元にあるときだけ）の各行が、そのままページに入っていること
  for (const f of ["free-page-en.md", "free-page-ja.md"]) {
    const COPY = path.join(root, "..", "tools-t5-4-qr", "copy", f);
    if (!fs.existsSync(COPY)) continue;
    const t = fs.readFileSync(COPY, "utf8").replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?-->/, "");
    const secA = (t.match(/^# A\..*?\n([\s\S]*?)\n---\n\s*\n# /m) || [])[1] || "";
    const text = markup.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const missing = [];
    const lines = secA.split("\n").map((l) => l.trim()).filter((l) => l && !/^\|[-| ]+\|$/.test(l));
    for (const l of lines) {
      if (l.startsWith("|")) {
        const cells = l.split("|").slice(1, -1).map((c) => c.trim().replace(/&/g, "&amp;"));
        const tag = cells[0] === "" ? "th" : "td";
        const row = "<tr>" + cells.map((c) => `<${tag}>${c}</${tag}>`).join("") + "</tr>";
        if (!markup.includes(row)) missing.push(cells.join("|"));
      } else {
        // 購入リンクの行（「ラベル: URL」）は、ラベルの文字をリンクにして載せる（URL はリンク先として一致を確かめる）
        const bm = l.match(/^(Sales page \(Polar; the checkout page is in English\)|販売ページ（Polar・決済画面は英語）)(?:: |：)(https:\/\/\S+)$/);
        if (bm) {
          if (!markup.includes(`<a href="${bm[2].replace(/&/g, "&amp;")}" rel="noopener">${bm[1]}</a>`)) missing.push(bm[1]);
          continue;
        }
        const body = l.replace(/^(#{1,2} |- |\d+\. )/, "").replace(/\*\*/g, "");
        if (!text.includes(body)) missing.push(body.slice(0, 30));
      }
    }
    check(`QR：${f} の A の節の文と表がすべてそのまま入っている`, secA.length > 0 && missing.length === 0 ? "" : missing.join(" / ") || "A の節がない", "");
  }
  check("QR：一覧ページからリンクがある", fs.readFileSync(path.join(root, "index.html"), "utf8").includes('<a href="static-qr-labels/">'), true);
  check("QR：サイトマップの日付は追加した日", sitemap.includes(`<loc>${BASE}static-qr-labels/</loc><lastmod>2026-12-27</lastmod>`), true);
  check("QR：og:locale は英語（ほかのページは日本語のまま）", qp.includes('<meta property="og:locale" content="en_US">') && fs.readFileSync(path.join(root, "excel-csv-merge/index.html"), "utf8").includes('<meta property="og:locale" content="ja_JP">'), true);
}

// 15. 新旧の表の差分チェッカー（table-diff/、無料版）：scripts/table_diff_web.py が products/tools-t5-3-diff/dist/free から作る
//     計測なし・CSP で通信を禁止・ツールのスクリプトは元のまま・購入は文字のリンク（Polar、UTM つき）・販売文は free-page-ja.md の文のまま
{
  const TD = path.join(root, "table-diff");
  const td = fs.readFileSync(path.join(TD, "index.html"), "utf8");
  const UTM = "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-3";
  const LINK_TEXT = "販売ページ（Polar・決済画面は英語）";
  const csp = (td.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1] || "";
  check("差分：CSP があり、既定は none・connect-src 'none'", /(^|; )default-src 'none'(;|$)/.test(csp) && /(^|; )connect-src 'none'(;|$)/.test(csp), true);
  check("差分：CSP は1つだけで、head の中にある", td.split('http-equiv="Content-Security-Policy"').length - 1 === 1 && td.indexOf("Content-Security-Policy") < td.indexOf("</head>"), true);
  check("差分：外部の script・stylesheet・iframe・画像を読み込まない", /<script[^>]+src=|<link[^>]+stylesheet|<iframe|<img[^>]+src="https?:|url\(\s*["']?https?:/.test(td), false);
  check("差分：無料版である", td.includes("var EDITION = /*__EDITION__*/'free'"), true);
  const own = td.replace(/\/\*__SHEETJS_BEGIN__\*\/[\s\S]*?\/\*__SHEETJS_END__\*\//, "");
  check("差分：SheetJS の範囲を1つだけ含む", td.split("/*__SHEETJS_BEGIN__*/").length - 1 === 1 && own.length < td.length, true);
  check("差分：自前のコードに送信・計測の処理がない", /sendBeacon|\bfetch\(|XMLHttpRequest|WebSocket|EventSource|new Image\(|aivl-count|workers\.dev/.test(own), false);
  check("差分：Cookie・保存領域を使わない", /document\.cookie|localStorage|sessionStorage|indexedDB/.test(td), false);
  check("差分：計測なしの1行と UTM の説明がある", td.includes("このページには計測を入れていません（外部への通信なし）。有料版の購入ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。"), true);
  check("差分：Web ページで「インターネットに接続せず」と書かない（有料版の zip の説明を除く）", td.replace("（インターネットに接続しない）", "").includes("インターネットに接続"), false);
  check("差分：窓の杜の掲載実績（A1 のもの）を載せない", /窓の杜|forest\.watch/.test(td), false);
  check("差分：画面の表の「README に記載」を Web 向けに直した", td.includes("README に記載") === false && td.includes("<td>上限なし（当社で確かめた量は1万行×20列）</td>"), true);
  // 購入リンク：2か所（画面の機能差の欄・説明の機能差の表の下）で同じ URL、どれも UTM つき。URL が未定の間は __POLAR_URL__ のまま（保留）
  const hrefs = [...td.matchAll(/<a href="([^"]*)" rel="noopener">([^<]*)<\/a>/g)].filter((m) => m[2] === LINK_TEXT).map((m) => m[1]);
  const pending = td.includes("__POLAR_URL__");
  check("差分：購入リンクは2か所で、同じ URL・UTM つき・文字は「" + LINK_TEXT + "」", hrefs.length === 2 && hrefs[0] === hrefs[1] && hrefs[0].endsWith(UTM), true);
  check("差分：購入リンクの先は Polar の購入用リンクか、未定の間の __POLAR_URL__", /^(https:\/\/buy\.polar\.sh\/[A-Za-z0-9_\-]+|__POLAR_URL__)\?/.test(hrefs[0] || ""), true);
  check("差分：__POLAR_URL__ は購入リンクの2か所のほかにない", td.split("__POLAR_URL__").length - 1, pending ? 2 : 0);
  if (pending) console.log("保留 差分：購入 URL が未定のため __POLAR_URL__ のまま。公開の前に python scripts/table_diff_web.py --pro-url <URL> で作り直す");
  const ext = [...td.replace(/<script>[\s\S]*?<\/script>/g, "").matchAll(/(?:href|src|content)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith(BASE) && u !== hrefs[0]);
  check("差分：自サイトと購入ページ以外の外部 URL がない", ext.join(" "), "");
  const foot = (td.match(/<footer[\s\S]*?<\/footer>/) || [""])[0];
  check("差分：footer から LICENSE-SheetJS.txt へリンクし、SheetJS の帰属表示がある", foot.includes('<a href="LICENSE-SheetJS.txt">LICENSE-SheetJS.txt</a>') && foot.includes("SheetJS Community Edition 0.20.3（Apache License 2.0、Copyright (C) 2012-present SheetJS LLC）を無改変で使用"), true);
  check("差分：ツール集のトップへのリンク", foot.includes('<a href="../">AI Venture Lab の無料ツール</a>'), true);
  check("差分：フォルダには index.html と LICENSE-SheetJS.txt だけ（.md・未確認の zip を置かない）", fs.readdirSync(TD).sort().join(","), "LICENSE-SheetJS.txt,index.html");
  const lic = fs.readFileSync(path.join(TD, "LICENSE-SheetJS.txt"), "utf8");
  check("差分：LICENSE-SheetJS.txt は Apache License 2.0 の全文", /Apache License\s+Version 2\.0/.test(lic) && lic.length > 9000, true);
  check("差分：viewport の指定", td.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), true);
  const SRC = path.join(root, "..", "tools-t5-3-diff", "dist", "free");
  if (fs.existsSync(path.join(SRC, "table-diff.html"))) {
    const src = fs.readFileSync(path.join(SRC, "table-diff.html"), "utf8");
    const scripts = (h) => [...h.matchAll(/<script>[\s\S]*?<\/script>/g)].map((m) => m[0]);
    const a = scripts(td), b = scripts(src);
    check("差分：script は元の無料版と同じ（数と中身）", a.length === b.length && a.length > 0 && a.every((x, i) => x === b[i]), true);
    check("差分：CSP は元の無料版と同じ", src.includes(`content="${csp}"`), true);
    check("差分：LICENSE-SheetJS.txt は元と同じ", lic === fs.readFileSync(path.join(SRC, "LICENSE-SheetJS.txt"), "utf8"), true);
    // 画面の要素（id）は元と同じものがすべて残っている
    const ids = (h) => [...h.replace(/<script>[\s\S]*?<\/script>/g, "").matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    check("差分：画面の要素（id）は元と同じ", JSON.stringify(ids(td)), JSON.stringify(ids(src)));
    // 足した部分（検索向けの head・説明の section・footer の追記・追加の CSS）を除き、決めた4か所の置き換えを元に当てると、元と同じになる
    const stripped = td
      .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->\n/, "")
      .replace(/ {2}<section class="doc">[\s\S]*?<\/section>\n/g, "")
      .replace(/ {2}\/\* 公開ページで足した説明と footer[\s\S]*?(?=<\/style>)/, "")
      .replace(/<br>\n<a href="\.\.\/">AI Venture Lab の無料ツール<\/a> ／ [^\n]*<\/footer>/, "</footer>");
    const expected = src
      .replace("このツールはインターネットに接続せず、読み込んだファイルをどこにも送信・保存しません（処理はこのブラウザの中だけで行います）。", "読み込んだファイルは外部に送信・保存しません（処理はこのブラウザの中だけで行います）。")
      .replace(/<a href="[^"]*" rel="noopener">販売ページ<\/a>/, `<a href="${hrefs[0]}" rel="noopener">${LINK_TEXT}</a>`)
      .replace("<td>上限なし（動作を確かめた量は README に記載）</td>", "<td>上限なし（当社で確かめた量は1万行×20列）</td>")
      .replace("ライセンス全文は同梱の LICENSE-SheetJS.txt。", '<a href="LICENSE-SheetJS.txt">LICENSE-SheetJS.txt</a>'.replace(/^/, "ライセンス全文は ") + "。");
    const norm = (h) => h.replace(/\n\s*\n/g, "\n");
    check("差分：足した部分を除くと、元の無料版に決めた4か所の置き換えを当てたものと同じ", norm(stripped) === norm(expected), true);
  }
  const COPY = path.join(root, "..", "tools-t5-3-diff", "copy", "free-page-ja.md");
  if (fs.existsSync(COPY)) {
    const text = td.replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const lines = fs.readFileSync(COPY, "utf8").replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?-->/, "").split("\n")
      .map((l) => l.trim()).filter((l) => l && !/^\|[-| ]+\|$/.test(l));
    const missing = [];
    for (const l of lines) {
      if (l.startsWith("|")) {
        const cells = l.split("|").slice(1, -1).map((c) => c.trim());
        const tag = cells[0] === "" ? "th" : "td";
        const row = "<tr>" + cells.map((c) => `<${tag}>${c}</${tag}>`).join("") + "</tr>";
        if (!td.includes(row)) missing.push(cells.join("|"));
      } else {
        const body = l.replace(/^(#{1,2} |- |\d+\. )/, "").replace(/\*\*/g, "").replace("[販売ページ（Polar）]({PRO_URL})", LINK_TEXT);
        if (!text.includes(body)) missing.push(body.slice(0, 30));
      }
    }
    check("差分：free-page-ja.md の文と表がすべてそのまま入っている", missing.join(" / "), "");
  }
  check("差分：一覧ページからリンクがある", fs.readFileSync(path.join(root, "index.html"), "utf8").includes('<a href="table-diff/">'), true);
  check("差分：サイトマップの日付は追加した日", sitemap.includes(`<loc>${BASE}table-diff/</loc><lastmod>2026-12-27</lastmod>`), true);
}

// 16. 写真台帳メーカー（photo-report/、無料版）：scripts/photo_report_web.py が products/tools-t5-5-photo/dist/free から作る
//     計測なし・CSP で通信を禁止・ツールのスクリプトは元のまま・購入は文字のリンク（Polar、UTM つき）・販売文は free-page-ja.md の文のまま
{
  const PD = path.join(root, "photo-report");
  const pr = fs.readFileSync(path.join(PD, "index.html"), "utf8");
  const UTM = "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-5";
  const TOOL_LINK = "販売ページ（Polar・決済画面は英語）", COPY_LINK = "購入ページ（Polar・決済画面は英語）";
  const SEND = "写真はこのブラウザの中だけで扱い、どこにも送信・保存しません（ページに外部への通信を禁止する設定〔Content-Security-Policy〕を入れています）。";
  const csp = (pr.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1] || "";
  check("写真台帳：CSP があり、既定は none・connect-src 'none'", /(^|; )default-src 'none'(;|$)/.test(csp) && /(^|; )connect-src 'none'(;|$)/.test(csp), true);
  check("写真台帳：CSP は1つだけで、head の中にある", pr.split('http-equiv="Content-Security-Policy"').length - 1 === 1 && pr.indexOf("Content-Security-Policy") < pr.indexOf("</head>"), true);
  check("写真台帳：外部の script・stylesheet・iframe・画像を読み込まない", /<script[^>]+src=|<link[^>]+stylesheet|<iframe|<img[^>]+src="https?:|url\(\s*["']?https?:/.test(pr), false);
  check("写真台帳：無料版である", pr.includes('free: { label: "無料版", maxPhotos: 6') && pr.includes('id="freeNote"'), true);
  check("写真台帳：送信・計測の処理がない", /sendBeacon|\bfetch\(|XMLHttpRequest|WebSocket|EventSource|aivl-count|workers\.dev/.test(pr), false);
  // 写真の縮小に new Image() を使う（読み込んだファイルの blob: URL）。画像の読み込み先は CSP で data: と blob: だけに限られている
  check("写真台帳：画像の読み込み先は CSP で data: と blob: だけ", /(^|; )img-src data: blob:(;|$)/.test(csp), true);
  check("写真台帳：Cookie・保存領域を使わない", /document\.cookie|localStorage|sessionStorage|indexedDB/.test(pr), false);
  check("写真台帳：計測なしの1行と UTM の説明がある", pr.includes("このページには計測を入れていません（外部への通信なし）。有料版の購入ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。"), true);
  // 写真を送らないことは、CSP の裏付けの範囲で書く（画面の上部の文と説明の文）。Web ページで「オフライン」「インターネットに接続しません」と書かない
  check("写真台帳：送信しない旨は CSP を根拠にした文", pr.includes(SEND) && pr.includes("読み込んだ写真は、このブラウザの中だけで扱い、どこにも送信・保存しません（ページに外部への通信を禁止する設定〔Content-Security-Policy〕を入れています）。"), true);
  check("写真台帳：「オフライン版」「インターネットに接続しません」と書かない（有料版の zip の説明を除く）", /オフライン版|インターネットに接続しません/.test(pr.replace("（インターネットに接続しない）", "")), false);
  check("写真台帳：「回避できない」「動作確認済み」と書かない", /回避できない|回避できません|動作確認済み/.test(pr), false);
  check("写真台帳：人による印刷画面・フォルダ選択の操作は未確認、の記載がある", pr.includes("次のことは確かめていません：印刷の画面とファイル選択・フォルダ選択の画面の人による操作"), true);
  check("写真台帳：透かし入りの台帳をそのまま提出しない旨がある", pr.includes("<strong>透かし入りの台帳は、そのまま提出しないでください。</strong>"), true);
  check("写真台帳：窓の杜の掲載実績（A1 のもの）を載せない", /窓の杜|forest\.watch/.test(pr), false);
  const hrefs = [...pr.matchAll(/<a href="([^"]*)" rel="noopener">([^<]*)<\/a>/g)].filter((m) => m[2] === TOOL_LINK || m[2] === COPY_LINK).map((m) => m[1]);
  const pend = pr.includes("__POLAR_URL__");
  check("写真台帳：購入リンクは2か所（画面の欄・説明の表の下）で、同じ URL・UTM つき", hrefs.length === 2 && hrefs[0] === hrefs[1] && hrefs[0].endsWith(UTM), true);
  check("写真台帳：購入リンクの先は Polar の購入用リンクか、未定の間の __POLAR_URL__", /^(https:\/\/buy\.polar\.sh\/[A-Za-z0-9_\-]+|__POLAR_URL__)\?/.test(hrefs[0] || ""), true);
  check("写真台帳：__POLAR_URL__ は購入リンクの2か所のほかにない", pr.split("__POLAR_URL__").length - 1, pend ? 2 : 0);
  if (pend) console.log("保留 写真台帳：購入 URL が未定のため __POLAR_URL__ のまま。公開の前に build.py --pro-url で元を作り直し、python scripts/photo_report_web.py で作り直す");
  const ext = [...pr.replace(/<script>[\s\S]*?<\/script>/g, "").matchAll(/(?:href|src|content)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith(BASE) && u !== hrefs[0]);
  check("写真台帳：自サイトと購入ページ以外の外部 URL がない", ext.join(" "), "");
  // 説明と footer は .app の中（印刷では .app が隠れ、台帳の PDF に出ない）
  const appEnd = pr.indexOf('</div>\n<div id="preview"></div>');
  check("写真台帳：説明と footer は .app の中にある（印刷に出ない）", pr.indexOf('<div class="app">') < pr.indexOf('<section class="card doc">') && pr.lastIndexOf("</footer>") < appEnd && appEnd > 0 && pr.includes("    .app { display: none; }"), true);
  check("写真台帳：footer にツール集のトップへのリンク", /<footer class="hint">\n {4}<a href="\.\.\/">AI Venture Lab の無料ツール<\/a>/.test(pr), true);
  check("写真台帳：フォルダには index.html だけ（.md・未確認の zip を置かない）", fs.readdirSync(PD).join(","), "index.html");
  check("写真台帳：viewport の指定", pr.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), true);
  const SRC = path.join(root, "..", "tools-t5-5-photo", "dist", "free", "photo-ledger-maker.html");
  if (fs.existsSync(SRC)) {
    const src = fs.readFileSync(SRC, "utf8");
    const scripts = (h) => [...h.matchAll(/<script>[\s\S]*?<\/script>/g)].map((m) => m[0]);
    const a = scripts(pr), b = scripts(src);
    check("写真台帳：script は元の無料版と同じ（数と中身）", a.length === b.length && a.length > 0 && a.every((x, i) => x === b[i]), true);
    check("写真台帳：CSP は元の無料版と同じ", src.includes(`content="${csp}"`), true);
    const ids = (h) => [...h.replace(/<script>[\s\S]*?<\/script>/g, "").matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    check("写真台帳：画面の要素（id）は元と同じ", JSON.stringify(ids(pr)), JSON.stringify(ids(src)));
    // 足した部分（検索向けの head・説明の section・footer・追加の CSS）を除き、決めた4か所の置き換えを元に当てると、元と同じになる
    const stripped = pr
      .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->\n/, "")
      .replace(/ {2}<section class="card doc">[\s\S]*?<\/section>\n/g, "")
      .replace(/ {2}<footer class="hint">[\s\S]*?<\/footer>\n/, "")
      .replace(/ {2}\/\* 公開ページで足した説明と footer[\s\S]*?(?=<\/style>)/, "");
    const expected = src
      .replace(/写真台帳メーカー（オフライン版）/g, "写真台帳メーカー（無料版）")
      .replace("写真はこのパソコンのブラウザの中だけで扱い、どこにも送信・保存しません（インターネットに接続しません）。", SEND)
      .replace(/<a href="[^"]*" rel="noopener">販売ページ<\/a>/, `<a href="${hrefs[0]}" rel="noopener">${TOOL_LINK}</a>`);
    const norm = (h) => h.replace(/\n\s*\n/g, "\n");
    check("写真台帳：足した部分を除くと、元の無料版に決めた置き換えを当てたものと同じ", norm(stripped) === norm(expected), true);
  }
  const COPY = path.join(root, "..", "tools-t5-5-photo", "copy", "free-page-ja.md");
  if (fs.existsSync(COPY)) {
    const text = pr.replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const lines = fs.readFileSync(COPY, "utf8").replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?-->/, "").split("\n")
      .map((l) => l.trim()).filter((l) => l && !/^\|[-| ]+\|$/.test(l));
    const missing = [];
    for (const l of lines) {
      if (l.startsWith("|")) {
        const cells = l.split("|").slice(1, -1).map((c) => c.trim());
        const tag = cells[0] === "" ? "th" : "td";
        const row = "<tr>" + cells.map((c) => `<${tag}>${c}</${tag}>`).join("") + "</tr>";
        if (!pr.includes(row)) missing.push(cells.join("|"));
      } else {
        const body = l.replace(/^(#{1,2} |- |\d+\. )/, "").replace(/\*\*/g, "").replace("[購入ページ（Polar）]({PRO_URL})", COPY_LINK);
        if (!text.includes(body)) missing.push(body.slice(0, 30));
      }
    }
    check("写真台帳：free-page-ja.md の文と表がすべてそのまま入っている", missing.join(" / "), "");
  }
  check("写真台帳：一覧ページからリンクがある", fs.readFileSync(path.join(root, "index.html"), "utf8").includes('<a href="photo-report/">'), true);
  check("写真台帳：サイトマップの日付は追加した日", sitemap.includes(`<loc>${BASE}photo-report/</loc><lastmod>2026-12-27</lastmod>`), true);
}

// 17. 名簿で名前を付けて PDF を分割（pdf-split-by-list/、無料版・販売開始後）：scripts/pdf_split_web.py が products/tools-t5-2-pdfsplit/dist/web から作る
//     ツールのスクリプト・CSP は元のまま・計測なし・購入リンクは Polar（UTM つき）だけ・準備中の文と仮置きなし・説明は free-page-*.md の文のまま・ライセンスの .txt を同じフォルダに
{
  const SD = path.join(root, "pdf-split-by-list");
  const sp = fs.readFileSync(path.join(SD, "index.html"), "utf8");
  const markup = sp.replace(/<script>[\s\S]*?<\/script>/g, "");
  const UTM = "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-2";
  const LIC = ["LICENSE-Apache-2.0.txt", "LICENSE-pako.txt", "LICENSE-pdf-lib.txt", "LICENSE-standard-fonts.txt", "LICENSE-upng.txt", "LICENSES.txt", "pako-zlib-README.txt"];
  const csp = (sp.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/) || [])[1] || "";
  check("PDF分割：CSP があり、既定は none・connect-src 'none'", /(^|; )default-src 'none'(;|$)/.test(csp) && /(^|; )connect-src 'none'(;|$)/.test(csp), true);
  check("PDF分割：CSP は1つだけで、head の中にある", sp.split('http-equiv="Content-Security-Policy"').length - 1 === 1 && sp.indexOf("Content-Security-Policy") < sp.indexOf("</head>"), true);
  check("PDF分割：外部の script・stylesheet・iframe・画像を読み込まない", /<script[^>]+src=|<link[^>]+stylesheet|<iframe|<img[^>]+src="https?:|url\(\s*["']?https?:/.test(sp), false);
  const own = sp.replace(/\/\*__PDFLIB_BEGIN__\*\/[\s\S]*?\/\*__PDFLIB_END__\*\//, "");
  check("PDF分割：pdf-lib の範囲を1つだけ含み、無料版に JSZip を同梱しない", sp.split("/*__PDFLIB_BEGIN__*/").length - 1 === 1 && own.length < sp.length && /\/\*__JSZIP_BEGIN__\*\/\n\/\* 無料版には JSZip を同梱しない \*\/\n\/\*__JSZIP_END__\*\//.test(sp), true);
  check("PDF分割：自前のコードに送信・計測の処理がない", /sendBeacon|\bfetch\(|XMLHttpRequest|WebSocket|EventSource|new Image\(|aivl-count|workers\.dev/.test(own), false);
  check("PDF分割：Cookie・保存領域を使わない", /document\.cookie|localStorage|sessionStorage|indexedDB/.test(own), false);
  check("PDF分割：上部の文は Web 用（privacyWeb：読み込んだ後は外部と通信できない）", markup.includes('<p data-i18n="privacyWeb"></p>') && !markup.includes('data-i18n="privacy"') && sp.includes("読み込んだ後は、このページは外部と通信できません（Content Security Policy で禁止）。"), true);
  check("PDF分割：スクリプトの外に「オフライン」「インターネットに接続せず」「回避できない」を書かない", /オフライン|offline|インターネットに接続せず|回避でき|cannot be bypassed|cannot be circumvented/i.test(markup), false);
  check("PDF分割：「準備中」「not on sale」・仮置きが0件（スクリプトの外）", (markup.match(/準備中|not on sale|__POLAR_URL__|\{PRO_URL\}/g) || []).length, 0);
  check("PDF分割：ドルの価格を書かない", /USD|\$[0-9]/.test(markup), false);
  const sbuy = [...markup.matchAll(/href="(https:\/\/buy\.polar\.sh\/[^"]*)"/g)].map((m) => m[1]);
  check("PDF分割：購入リンクは3か所（画面・英語の説明・日本語の説明）・同じ URL・どれも UTM つき", sbuy.length === 3 && new Set(sbuy).size === 1 && /^https:\/\/buy\.polar\.sh\/[A-Za-z0-9_\-]+\?/.test(sbuy[0]) && sbuy[0].endsWith(UTM), true);
  check("PDF分割：画面の購入リンクにも UTM", markup.includes(`<a id="proLink" href="${sbuy[0]}" target="_blank" rel="noopener noreferrer"`), true);
  const ext = [...markup.matchAll(/(?:href|src|content)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith(BASE) && u !== sbuy[0]);
  check("PDF分割：自サイトと購入ページ以外の外部 URL がない", ext.join(" "), "");
  const foot = (sp.match(/<footer>[\s\S]*?<\/footer>/) || [""])[0];
  check("PDF分割：footer から LICENSES.txt へ相対リンク", foot.includes('<a href="LICENSES.txt">LICENSES.txt</a>'), true);
  check("PDF分割：footer に計測なしの1行と UTM の説明（英日）とツール集へのリンク", foot.includes("No analytics on this page (no network access). The link to the paid version's sales page carries fixed text (utm_source and similar) showing that the visit came from this page. It contains no information that identifies you.") && foot.includes("このページには計測を入れていません（外部への通信なし）。有料版の販売ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。") && foot.includes('<a href="../" lang="ja">AI Venture Lab の無料ツール</a>'), true);
  check("PDF分割：フォルダには index.html とライセンスの .txt 7つだけ（.md を置かない）", fs.readdirSync(SD).sort().join(","), ["index.html", ...LIC].sort().join(","));
  check("PDF分割：日本語の説明への移動先がある", sp.includes('<a href="#ja">') && sp.includes('<div id="ja" lang="ja">'), true);
  check("PDF分割：viewport の指定", sp.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'), true);
  check("PDF分割：og:locale は英語", sp.includes('<meta property="og:locale" content="en_US">'), true);
  const SRC = path.join(root, "..", "tools-t5-2-pdfsplit", "dist", "web");
  if (fs.existsSync(path.join(SRC, "list-pdf-splitter.html"))) {
    const src = fs.readFileSync(path.join(SRC, "list-pdf-splitter.html"), "utf8");
    const scripts = (h) => [...h.matchAll(/<script>[\s\S]*?<\/script>/g)].map((m) => m[0]);
    const a = scripts(sp), b = scripts(src);
    check("PDF分割：script は元と同じ（数と中身）", a.length === b.length && a.length > 0 && a.every((x, i) => x === b[i]), true);
    check("PDF分割：ライセンスの .txt は元と同じ", LIC.every((n) => fs.readFileSync(path.join(SD, n)).equals(fs.readFileSync(path.join(SRC, n)))), true);
    const stripped = sp
      .replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->\n/, "")
      .replace(/ {2}<div id="ja" lang="ja">\n[\s\S]*?\n {2}<\/div>\n/, "")
      .replace(/ {2}<section class="doc">[\s\S]*?<\/section>\n/g, "")
      .replace(/ {2}<p><a href="\.\.\/" lang="ja">[\s\S]*?<\/p>\n(?=<\/footer>)/, "")
      .replace(/ {2}\/\* 公開ページで足した説明[\s\S]*?(?=<\/style>)/, "");
    const expected = src.replace(/(<a id="proLink" href="https:\/\/buy\.polar\.sh\/[A-Za-z0-9_\-]+)(" target="_blank")/, `$1${UTM}$2`);
    const norm = (h) => h.replace(/\n\s*\n/g, "\n");
    check("PDF分割：足した部分を除くと、元に購入リンクの UTM を足しただけ（画面の要素・CSP を変えていない）", norm(stripped) === norm(expected), true);
  }
  // 販売文の事実を広げない：free-page-en.md・free-page-ja.md（手元にあるときだけ）の本文の各行が、そのままページに入っていること
  const BUY = { "Pro version (purchase on Polar): {PRO_URL}": "Pro version (purchase on Polar; the checkout page is in English)", "有料版の購入ページ（Polar）：{PRO_URL}": "有料版の購入ページ（Polar・決済画面は英語）" };
  for (const f of ["free-page-en.md", "free-page-ja.md"]) {
    const COPY = path.join(root, "..", "tools-t5-2-pdfsplit", "copy", f);
    if (!fs.existsSync(COPY)) continue;
    const text = markup.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    const lines = fs.readFileSync(COPY, "utf8").replace(/\r\n/g, "\n").replace(/<!--[\s\S]*?-->/, "").split("\n")
      .map((l) => l.trim()).filter((l) => l && !/^\|[-| ]+\|$/.test(l));
    const missing = [];
    for (const l of lines) {
      if (BUY[l]) { if (!markup.includes(`<a href="${sbuy[0]}" rel="noopener">${BUY[l]}</a>`)) missing.push(BUY[l]); continue; }
      if (l.startsWith("|")) {
        const cells = l.split("|").slice(1, -1).map((c) => c.trim().replace(/&/g, "&amp;").replace(/`([^`]+)`/g, "<code>$1</code>"));
        const tag = cells[0] === "" ? "th" : "td";
        const row = "<tr>" + cells.map((c) => `<${tag}>${c}</${tag}>`).join("") + "</tr>";
        if (!markup.includes(row)) missing.push(cells.join("|"));
      } else {
        const body = l.replace(/^(#{1,2} |- |\d+\. )/, "").replace(/\*\*/g, "").replace(/`/g, "");
        if (!text.includes(body)) missing.push(body.slice(0, 30));
      }
    }
    check(`PDF分割：${f} の文と表がすべてそのまま入っている`, missing.join(" / "), "");
  }
  check("PDF分割：一覧ページからリンクがある", fs.readFileSync(path.join(root, "index.html"), "utf8").includes('<a href="pdf-split-by-list/">'), true);
  check("PDF分割：サイトマップの日付は追加した日", sitemap.includes(`<loc>${BASE}pdf-split-by-list/</loc><lastmod>2026-12-27</lastmod>`), true);
}

// 18. 一覧ページの有料の節（T6 の5商品と、創作・同人向けの10商品）
{
  const top = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const heads = [...top.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1]);
  check("一覧：有料の節は1つで、ツールの一覧の最後にある", heads.findIndex((h) => h.includes("（有料）")) === heads.length - 2 && heads.filter((h) => h.includes("有料")).length === 1, true);
  // 当社は免税事業者のため、価格に「税込」を付けない（承認011・016）
  check("一覧：価格に（税込）を付けない", top.includes("税込"), false);
  check("一覧：購入リンクは15本で、UTM が t6-1〜t6-5 と c01〜c10", [...top.matchAll(/https:\/\/buy\.polar\.sh\/polar_cl_\w+\?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=(t6-\d|c\d\d)"/g)].map((m) => m[1]).sort().join(","), "c01,c02,c03,c04,c05,c06,c07,c08,c09,c10,t6-1,t6-2,t6-3,t6-4,t6-5");
}

Promise.all(pending).catch((e) => { fail++; console.log("NG   非同期の確認で例外: " + e.message); }).then(() => {
  console.log(fail ? `\n失敗 ${fail} 件` : "\nすべて成功");
  process.exit(fail ? 1 : 0);
});

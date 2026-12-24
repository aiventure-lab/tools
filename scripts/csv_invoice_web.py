# 公開サイト用の CSV 一括請求書メーカー（無料版）に、サイトだけの表示を足す
# - 初めての人がサンプルで1分以内に試せる導線（ボタン1つ、サンプル CSV のダウンロード）
# - 検索向けの title と h1、スマートフォンの表示、有料版の案内
# - 購入ボタン（比較表の下・3枚の上限に達したとき・ページ下の3か所。2026-12-23、a1-funnel-review.md 改善案2・4・6・7）
# - 窓の杜の掲載実績（ページ下の1行。compliance 確認済みの確定文）
# - 利用回数の計測（承認013 ①。送るのは出来事の名前と参照元のサイト名だけ）と、それに合わせたプライバシーの説明
# - Polar の購入リンクの UTM（承認013 ④。固定の3語だけ。BOOTH のリンクには付けない）
# 元の index.html は products/tools-a1-invoice/build.py --web が作る。build.py の元（tools-a1-invoice/index.html）を
# 直さずにここで足すのは、元を直すと販売中の有料版の zip の中身まで変わり、販売中のファイルとの照合ができなくなるため。
# 実行の順：build.py --web --pro-url <URL（下の PRO_URL と同じ値。違うと目印が合わず中止する）> → python scripts/csv_invoice_web.py → python scripts/seo_meta.py → node tests/run-tests.js
# 何度実行しても同じ結果になる（適用済みの置き換えは飛ばす）。目印が見つからないときは中止する（元の文面が変わったら気づけるように）
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGE = ROOT / "csv-invoice" / "index.html"
SAMPLE = ROOT / "csv-invoice" / "sample" / "sample-utf8.csv"
# 販売ページは BOOTH に向ける（2026-12-23）。Polar は組織の審査前で決済できないと分かったため。
# Polar に戻す・併記するのは、ログインなしのブラウザで決済画面の支払いボタンが有効と確かめてから（tasks.json T068）
PRO_URL = "https://aiventure-lab.booth.pm/items/9474673"
# 2026-12-23 19:30 に Polar の決済画面（3商品）で支払いボタンが有効と確かめたので、BOOTH と併記する。
# 価格は「1,980円」（税込・USD は書かない）。Polar が再び決済不可になったら BOOTH だけに戻す
POLAR_URL = "https://buy.polar.sh/polar_cl_2zyk44ckbs48rNih0ntvebnFqnSVRtY96vucW4QiDiF"
# Polar の購入リンクに UTM を付ける（承認013 ④、2026-12-24 オーナー承認）。値は 013 2章④の固定の3語だけで、利用者を識別する値は入れない。
# HTML の属性に入れるので & は &amp; にする。BOOTH のリンク（PRO_URL）は 013 ④の対象外なので付けない
POLAR_BUY_URL = POLAR_URL + "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=a1"
# 購入ボタン（上部・上限到達時・下部の3か所で同じもの）。BOOTH を先に置く：Polar の決済画面は日本語に対応していないため
BUY_BUTTONS = (f'<a class="buy" href="{PRO_URL}" rel="noopener">BOOTH で購入</a> '
               f'<a class="buy alt" href="{POLAR_BUY_URL}" rel="noopener">Polar で購入（決済画面は英語）</a>')
# 窓の杜の掲載実績（products/tools-a1-invoice/copy/listing-madonomori.md ①の確定文。compliance 確認済み・一字も変えない）
MADONOMORI = ('  <p class="hint">掲載：2026年12月22日、窓の杜のニュース記事（ダイジェスト）で、このページ（無料版）が紹介されました。'
              '<a href="https://forest.watch.impress.co.jp/docs/digest/2167108.html" rel="noopener noreferrer">記事を開く（窓の杜）</a>'
              '　※窓の杜は株式会社インプレスが運営するサイトです。当社とは提携などの関係はありません。</p>\n')
FOOTER = ('  <p class="hint"><a href="../">AI Venture Lab の無料ツール</a> ／ '
          '外部への通信、アクセス解析、Cookie は使っていません。Claude は Anthropic 社の商標です。</p>\n')
# 利用回数の計測（承認013 ①）。プライバシーの説明は 013 2章の表の確定文（compliance 確定・内容を変えない）。
# FOOTER は build.py が作る元の文面で、置き換えの目印に使うので変えない
OLD_NOTICE = '外部への通信、アクセス解析、Cookie は使っていません。'
NEW_NOTICE = ('このページは、使われ方の回数を数えるため、決まった出来事の名前（ページを開いた・サンプルで試すを押した・'
              '自分の CSV を読み込んだ・3枚の上限に達した・印刷を押した・販売ページへのリンクを押した）と、'
              'どのサイトから来たか（サイト名だけ）を、当社が Cloudflare 社のサービス上で動かしている集計用のプログラムに送ります。'
              'CSV・入力した内容・ファイル名は送りません。Cookie は使いません。'
              'IP アドレスは通信の仕組み上 Cloudflare 社に届きますが、当社は記録しません。'
              '広告や外部のアクセス解析サービスは使っていません。')
OLD_TOP = 'アカウント不要・データは PC から出ません（このファイルはブラウザの中だけで動き、CSV や入力した内容をどこにも送信・保存しません）。'
NEW_TOP = ('アカウント不要・データは PC から出ません（CSV や入力した内容はブラウザの中だけで処理し、どこにも送信・保存しません。'
           'ページの利用回数の計測については、ページの下に書いています）。')
# 13番の目印をフッターの説明の文を含まない2つに分けるための部品（説明の文は14番で変わるため、含めると2回目の実行で目印が合わなくなる）
FOOTER_HEAD = '  <p class="hint"><a href="../">AI Venture Lab の無料ツール</a> ／ '
FOOTER_TAIL = 'Claude は Anthropic 社の商標です。</p>\n'
# 送信のコードは products/aivl-count/page/count-snippet.js の複写（web-tools は別の公開リポジトリなので参照しない）
COUNT_JS = (ROOT / "scripts" / "csv_invoice_count.js").read_text(encoding="utf-8").replace("\r\n", "\n")


def fail(msg):
    raise SystemExit(f"中止：{msg}")


def patches(sample_text):
    # サンプルは同じフォルダの sample-utf8.csv と同じ中身を埋め込む（ファイルの取得で外部と通信しない。テストでも一致を確かめる）
    sample_js = json.dumps(sample_text, ensure_ascii=False).replace("</", "<\\/")
    return [
        # 1. 検索向けの title（狙う語：請求書 一括作成／請求書 CSV 一括。「インボイス対応」は compliance の確認前なので使わない）
        ("<title>CSV 一括請求書メーカー（オフライン版）</title>",
         "<title>CSV から請求書を一括作成・PDF に保存｜CSV 一括請求書メーカー（無料版・登録不要）</title>"),
        # 2. スマートフォン：入力欄を1列に。A4 の請求書の見本は、画面からはみ出さないよう横にスクロールさせる
        ("  @page { size: A4; margin: 10mm; }\n",
         "  .lead { font-size: .95rem; margin: 4px 0 10px; }\n"
         "  .try { border-color: #2563eb; }\n"
         "  .steps { margin: 6px 0 10px; padding-left: 1.4em; font-size: .9rem; }\n"
         "  .steps li { margin: 2px 0; }\n"
         # 購入ボタン：BOOTH は塗りつぶし、Polar は枠だけ（日本の利用者には BOOTH を先に見せる）
         "  .buyRow { margin: 10px 0 4px; font-size: .9rem; }\n"
         "  a.buy { display: inline-block; margin: 4px 6px 4px 0; padding: 8px 14px; border-radius: 6px; border: 1px solid #2563eb; background: #2563eb; color: #fff; font-weight: bold; text-decoration: none; }\n"
         "  a.buy.alt { background: #fff; color: #2563eb; }\n"
         # スマートフォン向けの案内（2026-12-24）：幅の狭い画面だけに出す。PC では隠す
         "  .pcNote { display: none; font-size: .85rem; border-left: 4px solid #f59e0b; padding-left: 8px; }\n"
         "  @media screen and (max-width: 640px) {\n"
         "    .pcNote { display: block; }\n"
         "    .app { padding: 10px; }\n"
         "    .grid { grid-template-columns: 1fr; }\n"
         "    table.cmp { font-size: .8rem; }\n"
         "    #preview { overflow-x: auto; }\n"
         "  }\n"
         "  @page { size: A4; margin: 10mm; }\n"),
        # 3. h1 と、何ができるかの1文
        ('  <h1 style="font-size:1.3rem">CSV 一括請求書メーカー（オフライン版）</h1>\n',
         '  <h1 style="font-size:1.3rem">CSV 一括請求書メーカー（無料版）：CSV から請求書をまとめて作成</h1>\n'
         '  <p class="lead">取引先ごとの明細を並べた CSV を読み込むと、請求書をまとめて作り、ブラウザの印刷で1つの PDF に保存できます（請求書ごとにページが分かれます）。登録は不要で、無料版は1回に3枚までです。</p>\n'
         # 4. サンプルで試す導線：リード文のすぐ下（2026-12-24、a1-funnel-review.md 改善案3）。
         # 以前は比較表の後にあり、初めての人が最初の画面で試せなかった。ボタンを欄の先頭に置く。
         # 無料版の上限（3枚）はすぐ上のリード文に、免責・比較表・購入ボタンはこの欄のすぐ下に、文面を変えずに残す
         '  <div class="card try" id="tryBox">\n'
         '    <h2>まずはサンプルで試す</h2>\n'
         '    <p><button id="trySample" type="button">サンプルの CSV で試す</button>\n'
         '      <span class="hint">　サンプルの CSV（架空のデータ）をダウンロード：<a href="sample/sample-utf8.csv" download>UTF-8 版</a>、<a href="sample/sample-sjis.csv" download>Shift_JIS 版</a></span></p>\n'
         # スマートフォンで来た人への案内（2026-12-24、T099）。Threads からの訪問はスマートフォンが中心とみられるが、
         # このツールは PC で使うもので、PC で開き直す手段がなかった。動作環境の説明はページ下の文と同じ事実だけを書く
         '    <p class="pcNote" id="pcNote">スマートフォンでご覧の方へ：スマートフォンでもサンプルを表示できるように作っていますが、実機では確かめていません。動作を確かめた環境は PC（Windows 11 の Microsoft Edge）で、スマートフォンでの印刷（PDF に保存）は確かめていません。あとで PC で開けるよう、URL をコピーできます。<br><button class="sub" id="copyUrl" type="button">このページの URL をコピー</button><span id="copyDone" class="hint" aria-live="polite"></span></p>\n'
         '    <ol class="steps">\n'
         '      <li>「サンプルの CSV で試す」を押します（架空の取引先3社の明細を読み込みます）。</li>\n'
         '      <li>このページの下に請求書の見本が出ます。発行者名などは「1. 発行者の情報」で書き換えられます。</li>\n'
         '      <li>「請求書を印刷（PDF に保存）」を押し、印刷の画面で「PDF に保存」を選びます。</li>\n'
         '    </ol>\n'
         '    <p class="hint">自分の CSV は「2. CSV を読み込む」で選びます。サンプルと同じ見出し（請求番号・取引先・発行日・支払期限・品目・数量・単価・税率・備考・取引年月日）にすると、列の対応づけが自動で選ばれます。</p>\n'
         '  </div>\n'),
        # 5. 3枚を超えたときの表示（購入ボタンは集計文のすぐ下の limitBuy に出す。集計文は textContent なのでリンクを入れられない）
        ("（残り ${r.truncated} 枚）`",
         "（残り ${r.truncated} 枚。有料版には枚数の制限がありません）`"),
        # 6. 有料版の案内（ページの下に1か所。誇張しない：試した枚数は「読み込みと作成の処理」に限る。価格は円だけ）
        # 元の文面は build.py --web --pro-url が作る（2026-12-23 から「税込」を付けない「1,980円」）
        (f'  <p class="hint" id="proLink">有料版（1,980円）：<a href="{PRO_URL}" rel="noopener">販売ページ</a></p>\n',
         '  <div class="card" id="proLink">\n'
         '    <h2>有料版について（1,980円）</h2>\n'
         '    <p class="hint">有料版は、1回に作れる請求書の枚数に制限がなく、透かしが入りません。このツールの形式に加えて、Misoca・マネーフォワード クラウド請求書の CSV も読み込めます。計算と記載の内容は無料版と同じです。</p>\n'
         '    <p class="hint">有料版は HTML ファイル1つ（サンプル CSV と説明書つき）で、お使いの PC に保存してブラウザで開きます。請求書1,000枚分（1枚に明細1行）の CSV の読み込みと作成の処理は、当社の自動テストで確かめています（ブラウザでの1,000枚分の印刷・PDF への保存は確かめていません）。PDF に保存するときの時間は、お使いの PC とブラウザによって変わります。</p>\n'
         f'    <p class="buyRow">有料版の販売ページ（どちらも同じ有料版・同じ1,980円）：{BUY_BUTTONS}</p>\n'
         # 返金の方針（a1-funnel-review.md 改善案7）。文言は compliance の確定文（2026-12-23）で、一字も変えない
         '    <p class="hint">返金：デジタル商品のため、お客様のご都合による返品・返金は原則としてお受けしていません。ファイルが開けない、計算が説明と違うなどの不具合がある場合は、購入したサービスの問い合わせ先（BOOTH はメッセージ機能、Polar は購入時に Polar から届く注文確認メールへの返信）からご連絡ください。確認のうえ、修正版をお渡しするか、返金で対応します。決済に関する手続きは、各販売サービスの規約に従います。この記載は、法令上のお客様の権利を制限するものではありません。</p>\n'
         # ご要望の受付（T046、2026-12-24 compliance 判定：承認011 の範囲内）。窓口は増やさず、既存の問い合わせ先の用途に足すだけ。返金の文とは別の段落にする
         '    <p class="hint">ご要望：有料版をご購入の方は、欲しい機能や使いにくい点も、上と同じ問い合わせ先からお知らせください。次に何を作るかを決める参考にします。すべてのご要望への対応や、個別の回答をお約束するものではありません。ご連絡の際は、取引先の名前や請求の内容など、個人や会社が特定できる情報を書かないでください。</p>\n'
         '  </div>\n'),
        # 7. サンプルのダウンロードは上に移したので、下には動作環境だけを残す
        ('  <p class="hint">サンプルの CSV（架空のデータ）：<a href="sample/sample-utf8.csv" download>UTF-8 版</a>、'
         '<a href="sample/sample-sjis.csv" download>Shift_JIS 版</a>。動作を確かめた環境は Windows 11 の Microsoft Edge です。</p>\n',
         '  <p class="hint">動作を確かめた環境は Windows 11 の Microsoft Edge です。スマートフォンでは画面の幅に合わせて表示しますが、印刷（PDF に保存）は確かめていません。</p>\n'),
        # 8. サンプルで試すボタンの処理
        ('  $("print").addEventListener("click", () => window.print());\n',
         '  // サンプルで試す：同梱のサンプル CSV（架空のデータ）を、ファイルを選ばずに読み込む。中身は埋め込みで、外部とは通信しない\n'
         f'  const SAMPLE_CSV = {sample_js};\n'
         '  $("trySample").addEventListener("click", () => {\n'
         '    $("csv").value = ""; $("recipientOk").checked = false;\n'
         '    // 発行者名が空のときだけ、架空の名前を入れる（見本の請求書を完成した形で見せるため。入力済みの値は消さない）\n'
         '    if (!$("s-name").value.trim()) $("s-name").value = "サンプル発行者（架空）";\n'
         '    const p = InvoiceCore.parseCsv(SAMPLE_CSV);\n'
         '    if (p.error) { showLoadError(p.error); return; }\n'
         '    rows = p.rows; lineNos = p.lineNos;\n'
         '    normalize(); update();\n'
         # 見本（1枚目）の直前の案内までスクロールする。以前は集計文までで、見本は有料版の案内などの後にあり見えなかった
         '    $("previewHead").scrollIntoView({ block: "start" });\n'
         '  });\n'
         '  // URL をコピー：スマートフォンで来た人が、あとで PC で開けるようにする。端末のクリップボードにこのページの URL を書くだけで、外部とは通信しない\n'
         '  $("copyUrl").addEventListener("click", async () => {\n'
         '    const url = "https://aiventure-lab.github.io/tools/csv-invoice/";\n'
         '    try { await navigator.clipboard.writeText(url); $("copyDone").textContent = "　コピーしました。PC のブラウザに貼り付けて開いてください。"; }\n'
         '    catch (e) { $("copyDone").textContent = "　コピーできませんでした。PC でこの URL を開いてください：" + url; }\n'
         '  });\n'
         '  $("print").addEventListener("click", () => window.print());\n'),
        # 10. 比較表の価格から「（税込）」を外す。当社は免税事業者のため価格は「1,980円」に統一する（approvals/011 8章、2026-12-22）
        # 元の build.py の出力は有料版 zip と共通なので、ここで置き換える
        ("<td>1,980円（税込）</td>", "<td>1,980円</td>"),
        # 11. 購入ボタン（上部）：比較表のすぐ下。購入の入口がページの最下部にしかなかったため
        ('    </table>\n    <p class="warn" id="freeNote">',
         '    </table>\n'
         f'    <p class="buyRow" id="buyTop">有料版（1,980円）：{BUY_BUTTONS}</p>\n'
         '    <p class="warn" id="freeNote">'),
        # 12. 購入ボタン（3枚の上限に達したとき）：集計文のすぐ下。上限を超えたときだけ表示する
        ('    <div id="summary" class="hint"></div>\n',
         '    <div id="summary" class="hint"></div>\n'
         f'    <p class="buyRow" id="limitBuy" hidden>無料版は1回に3枚までです。有料版（1,980円）なら、残りの請求書もまとめて作れます：{BUY_BUTTONS}</p>\n'),
        ('    if (!rows.length) { $("print").disabled = true; return; }\n',
         '    if (!rows.length) { $("print").disabled = true; $("limitBuy").hidden = true; $("previewHead").hidden = true; return; }\n'),
        ('    $("preview").innerHTML = r.invoices.map(',
         '    $("limitBuy").hidden = !r.truncated;\n'
         '    $("previewHead").hidden = r.invoices.length === 0;\n'
         '    $("preview").innerHTML = r.invoices.map('),
        # 13a. 窓の杜の掲載実績（フッターの前）。目印にフッターの説明の文を含めない（説明の文は14番で変わるため）
        (FOOTER_HEAD, MADONOMORI + FOOTER_HEAD),
        # 13b. 見本の直前の案内（サンプルで試したときのスクロール先。印刷はしない）
        (FOOTER_TAIL + '</div>\n<div id="preview"></div>',
         FOOTER_TAIL +
         '  <p class="hint" id="previewHead" hidden>この下が請求書の見本です（無料版は透かし入り）。PDF に保存するときは、上の「3. 確認して印刷」にある<a href="#print">「請求書を印刷（PDF に保存）」</a>を押します。</p>\n'
         '</div>\n<div id="preview"></div>'),
        # 9. サンプルで入れた架空の発行者名を、自分の CSV を読み込んだときに消す（架空の名前のまま本物の請求書を作らないため）
        ('  $("csv").addEventListener("change", async () => {\n',
         '  $("csv").addEventListener("change", async () => {\n'
         '    if ($("s-name").value.trim() === "サンプル発行者（架空）") { $("s-name").value = ""; }\n'),
        # 14. プライバシーの説明（フッター）：回数の計測を入れたので、013 2章の確定文に変える
        (FOOTER_HEAD + OLD_NOTICE + FOOTER_TAIL, FOOTER_HEAD + NEW_NOTICE + FOOTER_TAIL),
        # 15. プライバシーの説明（上部）。元の文は tools-a1-invoice/index.html（有料版と共通）にあるので、元は直さずここで変える
        (OLD_TOP, NEW_TOP),
        # 16. 利用回数の計測（承認013 ①）。画面の処理とは別の script にする（テストが画面の処理だけを取り出して動かすため）。
        #     有料版・配布用の zip には入らない（このスクリプトは公開サイト用のページだけを書き換える）
        ('</script>\n</body>', '</script>\n<script>\n' + COUNT_JS + '</script>\n</body>'),
    ]


def apply(page, sample_text):
    for old, new in patches(sample_text):
        # 新しい文面の中に元の目印を含む置き換えがあるため、先に「適用済みか」を確かめる
        if page.count(new) == 1:
            continue  # 適用済み
        if page.count(old) != 1:
            fail(f"置き換えの目印が1か所ではありません：{old[:40]!r}")
        page = page.replace(old, new)
    return page


if __name__ == "__main__":
    sample_text = SAMPLE.read_text(encoding="utf-8").replace("\r\n", "\n")
    before = PAGE.read_text(encoding="utf-8")
    after = apply(before, sample_text)
    PAGE.write_text(after, encoding="utf-8", newline="\n")
    print("ok（変更なし）" if after == before else "ok")
    sys.exit(0)

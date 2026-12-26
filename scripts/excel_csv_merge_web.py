# 公開サイト用の「Excel・CSV まとめて集計（無料版）」のページを作る
# - 元は products/tools-t5-1-merge/dist/free/excel-csv-merge.html（build.py --pro-url で作った無料版）。元は読むだけで変えない
#   （元を直すと配布用の zip の中身と照合できなくなるため。csv_invoice_web.py と同じ考え方）
# - 足すもの：ページの説明（products/tools-t5-1-merge/copy/free-page-ja.md の文をそのまま）・機能差の表・
#   有料版の購入ページへの文字のリンク（Polar、UTM つき）・LICENSE-SheetJS.txt へのリンク・計測なしの1行・ツール集への戻りのリンク
# - 計測は入れない。CSP（connect-src 'none'）は元のまま
# - 「インターネットに接続せず」の文は、Web ページでは読み込みに通信を使うため「送信・保存しません」の文に置き換える（free-page-ja.md の注意）
# 実行の順：python scripts/excel_csv_merge_web.py → python scripts/seo_meta.py → node tests/run-tests.js
# 毎回、元のファイルから作り直す（何度実行しても同じ結果）。目印が見つからないときは中止する（元の文面が変わったら気づけるように）
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT.parent / "tools-t5-1-merge" / "dist" / "free"
SRC = SRC_DIR / "excel-csv-merge.html"
OUT_DIR = ROOT / "excel-csv-merge"
OUT = OUT_DIR / "index.html"
LICENSE = "LICENSE-SheetJS.txt"

POLAR_URL = "https://buy.polar.sh/polar_cl_wzYhvyIA6ybUW3B2RjWdLo4B5JLiXNhPYXeZY0E3VKM"
# UTM は csv-invoice（承認013 ④）と同じ形。値は固定の語だけで、利用者を識別する値は入れない。
# HTML の属性に入れるので & は &amp; にする
POLAR_BUY_URL = POLAR_URL + "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-1"
# 決済画面が英語であることは csv-invoice と同じく書き添える（compliance 推奨、2026-12-27）。「円で払える」とは書かない
BUY_LINK = f'<a href="{POLAR_BUY_URL}" rel="noopener">有料版の購入ページ（Polar・決済画面は英語）</a>'


def fail(msg):
    sys.exit("中止：" + msg)


def replace_once(s, old, new, what):
    n = s.count(old)
    if n != 1:
        fail(f"{what} の目印が {n} か所あります（1か所のはず）")
    return s.replace(old, new, 1)


# ページの上部に置く説明（free-page-ja.md の冒頭の段落と箇条書き）
INTRO = """  <section class="about">
    <p>店舗別・月別・担当者別に分かれた CSV や Excel（.xlsx）のファイルを、列名をそろえて1つの表に縦につなぐツールの無料版です。アカウントの登録は要りません。</p>
    <ul>
      <li>読み込んだファイルは、ブラウザの中だけで処理し、どこにも送信・保存しません（ページに通信を禁止する設定〔Content-Security-Policy〕を入れています）。</li>
      <li>ファイルごとに列の並び順が違っていても、列名でそろえてつなぎます。元のファイル名の列も付きます。</li>
      <li>文字コードは UTF-8（BOM の有無とも）と Shift_JIS を自動で判定します。.xlsx は最初のシートを読みます。</li>
      <li>まとめた表を CSV（UTF-8 BOM 付き）で保存できます。</li>
    </ul>
  </section>

"""

# ツールの下に置く説明（free-page-ja.md の「使い方」以降。文は変えない）
DETAILS = f"""
  <section class="about" id="howto">
    <h2>使い方</h2>
    <ol>
      <li>「1. ファイルを選ぶ」に、まとめたいファイルを選びます（3ファイルまで）。</li>
      <li>「2. まとめる列を選ぶ」で列を選びます。はじめは、すべてのファイルにある列が選ばれています。選んだ列が1つでも無いファイルは、まとめずにエラーの一覧に出します。</li>
      <li>「まとめる（縦につなぐ）」を押し、「まとめた表を CSV で保存」で保存します。</li>
    </ol>
  </section>

  <section class="about" id="compare">
    <h2>無料版と有料版の違い</h2>
    <div class="scroll"><table class="cmp">
      <tr><th></th><th>無料版（このページ）</th><th>有料版（1,800円）</th></tr>
      <tr><td>1回に読み込めるファイル</td><td>3ファイルまで（4ファイル目以降は処理しない）</td><td>上限なし</td></tr>
      <tr><td>1ファイルの行数</td><td>300行まで（301行目以降は処理しない）</td><td>上限なし</td></tr>
      <tr><td>列名をそろえて縦につなぐ・元ファイル名の列</td><td>あり</td><td>あり</td></tr>
      <tr><td>絞り込み（列＝値）</td><td>なし</td><td>あり</td></tr>
      <tr><td>重複の除去</td><td>なし</td><td>あり</td></tr>
      <tr><td>集計（軸0〜2つ、合計・件数・平均）</td><td>なし</td><td>あり</td></tr>
      <tr><td>設定の保存と読み込み（JSON。毎月同じ操作をくり返さない）</td><td>なし</td><td>あり</td></tr>
      <tr><td>保存できる CSV</td><td>まとめた表</td><td>まとめた表・集計結果・エラーの一覧</td></tr>
    </table></div>
    <p>上限を超えた分は、処理しなかったことを画面のエラーの一覧（区分「注意」）に表示します。黙って捨てることはしません。<br>
    有料版の「上限なし」は、ツールの側で制限していないという意味です。大量のデータでの速さは測っていません。</p>
    <p>{BUY_LINK}</p>
  </section>

  <section class="about" id="env">
    <h2>動作を確かめた環境</h2>
    <ul>
      <li>Windows 11 Home の Microsoft Edge 159（2026-12-26。画面を表示しない headless の Edge を自動で操作し、ファイルの読み込み・実行・CSV の保存を確認）。</li>
      <li>次のことは確かめていません：画面を表示した通常の Edge での目視と、ドラッグ＆ドロップ・ファイル選択の画面・保存の画面の操作／Google Chrome・Firefox・Safari、Mac、スマートフォン／保存した CSV を Microsoft Excel で開いたときの表示／Excel が実際に保存した Shift_JIS の CSV と、機種依存文字（①・㈱ など）を含むファイル。</li>
    </ul>
    <h2>対応していないこと</h2>
    <ul>
      <li>.xls（古い形式）、パスワード付きのファイル、2枚目以降のシート、結合セル・複数行の見出し、マクロ、書式・数式の保持、タブ区切り・UTF-16 の CSV</li>
    </ul>
  </section>

  <section class="about" id="terms">
    <h2>ご利用にあたって</h2>
    <ul>
      <li>結果は、必ず元のデータと照らして確かめてからお使いください。このツールの利用によって生じた損害について、作者は責任を負いかねます。</li>
      <li>ご自身の業務（個人・法人を問わず）で無料で使えます。ツールのファイルの再販売と、作者（AI Venture Lab）が登録した配布先以外での再配布は禁止します。ただし、同梱の SheetJS Community Edition の部分は、この制限の対象ではなく、Apache License 2.0（<a href="{LICENSE}">{LICENSE}</a>）の条件に従います。</li>
      <li>無料版には、個別のお問い合わせの窓口を設けていません。</li>
      <li>このツールは AI Venture Lab の AI エージェント（Claude）が作成しました。Microsoft 社とは関係のない非公式のツールです。Microsoft Excel・Microsoft Edge は Microsoft Corporation の、Google Chrome は Google LLC の商標または登録商標です。</li>
      <li>.xlsx の読み込みに SheetJS Community Edition（Apache-2.0）を使用しています（無改変で同梱、ライセンス全文は <a href="{LICENSE}">{LICENSE}</a>）。</li>
    </ul>
  </section>
"""

CSS = """  .about { font-size: 14px; line-height: 1.7; }
  .about ul, .about ol { padding-left: 22px; margin: 6px 0; }
  .about h2 + ul, .about ul + h2 { margin-top: 8px; }
  table.cmp td, table.cmp th { white-space: normal; }
  .freebox a, .about a, footer a { color: #2453b3; }
</style>"""


def main():
    if not SRC.exists() or not (SRC_DIR / LICENSE).exists():
        fail(f"元のファイルがありません：{SRC_DIR}（tools-t5-1-merge で python -I build.py --pro-url <URL> を先に実行）")
    # 改行は元のまま読む（同梱のライブラリに CRLF の行があり、変換するとスクリプトが元と一致しなくなるため）
    with open(SRC, encoding="utf-8", newline="") as fh:
        s = fh.read()
    if "__POLAR_URL__" in s:
        fail("元のファイルに __POLAR_URL__ が残っています（build.py に --pro-url を付けて作り直す）")
    # 無料版であることと、通信を禁止する CSP がそのまま残っていることを確かめてから使う
    if 'connect-src \'none\'' not in s or '<span class="edition">無料版' not in s:
        fail("元のファイルが無料版でないか、CSP が想定と違います")

    s = replace_once(s,
        "<p>このツールはインターネットに接続せず、読み込んだファイルをどこにも送信・保存しません（処理はこのブラウザの中だけで行います）。</p>",
        "<p>読み込んだファイルは、ブラウザの中だけで処理し、どこにも送信・保存しません。</p>",
        "ヘッダーの説明")
    s = replace_once(s, f"有料版の購入ページ：{POLAR_URL}\n", f"{BUY_LINK}\n", "無料版の案内の購入ページ")
    s = replace_once(s, "<main>\n  <section class=\"freebox\">", "<main>\n" + INTRO + "  <section class=\"freebox\">", "main の先頭")
    s = replace_once(s, "  </section>\n</main>\n<footer", "  </section>\n" + DETAILS + "</main>\n<footer", "main の末尾")
    s = replace_once(s, "ライセンス全文は同梱の LICENSE-SheetJS.txt。",
        f'ライセンス全文は <a href="{LICENSE}">{LICENSE}</a>。', "footer のライセンス")
    s = replace_once(s, "  Excel・CSV まとめて集計 無料版 v1.0 ／ AI Venture Lab<br>\n",
        '  Excel・CSV まとめて集計 無料版 v1.0 ／ AI Venture Lab ／ <a href="../">AI Venture Lab の無料ツール</a><br>\n'
        "  このページには計測を入れていません（外部への通信なし）。有料版の購入ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。<br>\n", "footer の先頭")
    s = replace_once(s, "</style>", CSS, "style の末尾")

    OUT_DIR.mkdir(exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as fh:
        fh.write(s)
    shutil.copyfile(SRC_DIR / LICENSE, OUT_DIR / LICENSE)
    print("ok")


if __name__ == "__main__":
    main()

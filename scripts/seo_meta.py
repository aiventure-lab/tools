# 各ページの <head> に説明文・canonical・OGP を入れ、関連ツールのリンクと sitemap.xml を作る
# ページの情報はここに1か所でまとめ、テスト（tests/run-tests.js）でも同じ内容を確かめる
# 実行: python scripts/seo_meta.py（何度実行しても同じ結果になる）
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://aiventure-lab.github.io/tools/"
LASTMOD = "2026-12-22"

PAGES = {
    "": dict(og="top", title="AI Venture Lab の無料ツール",
             desc="note・X・BOOTH で発信や販売をする人向けの無料ツール集です。note の手数料計算、販路別の手取り比較、X の文字数チェック、Markdown の貼り付け前チェック、見出し画像の作成、CSV からの請求書の一括作成、インボイスの端数処理の検算ができます。入力した内容はブラウザの中だけで処理し、送信しません。",
             related=[]),
    "note-fee/": dict(og="note-fee", title="note 有料記事の手取り計算機（目安）",
             desc="note の有料記事の手取りを計算する無料ツールです。決済手段ごとの事務手数料、プラットフォーム利用料、振込手数料を引いた金額の目安を表示します。初期値は note 公式ヘルプの手数料です。",
             related=["fee-compare/", "md-to-note/"]),
    "fee-compare/": dict(og="fee-compare", title="販路別の手取り比較（目安・非公式）",
             desc="note・BOOTH・Zenn の手数料を入れて、販売価格ごとの手取りを並べて比べる無料ツールです。BOOTH のサービス利用料（5.6%＋45円）なども計算できます。税金の計算はしません。",
             related=["note-fee/"]),
    "x-count/": dict(og="x-count", title="X の投稿 文字数（重み）チェッカー（目安）",
             desc="X（旧 Twitter）の投稿の文字数を、日本語は2、URL は23として数える無料ツールです。上限の280まであと何文字かを表示します。入力した文章はどこにも送信しません。",
             related=["md-to-note/", "note-header/"]),
    "md-to-note/": dict(og="md-to-note", title="note 向け Markdown 貼り付け変換（非公式）",
             desc="Markdown の原稿を note に貼る前に、見た目をプレビューし、貼り付けで崩れるおそれのある記法（表・画像・斜体・入れ子の箇条書きなど。当社では未確認）を知らせる無料ツール（非公式）です。変換した形式でコピーすることもできます。",
             related=["note-header/", "x-count/"]),
    "note-header/": dict(og="note-header", title="note 向け見出し画像メーカー（1280×670・非公式）",
             desc="note の見出し画像（推奨サイズ 1280×670）をブラウザで作る無料ツール（非公式）です。タイトルと色を選ぶだけで PNG を保存でき、中央の切り抜き範囲の目安も表示します。",
             related=["md-to-note/"]),
    # このページの本体は products/tools-a1-invoice/build.py --web が作り、scripts/csv_invoice_web.py がサイト用の表示を足す。作り直したら、その後にこのスクリプトも実行する
    "csv-invoice/": dict(og="csv-invoice", title="CSV 一括請求書メーカー（無料版）",
             desc="CSV の明細から請求書を一括作成し、ブラウザの印刷で PDF に保存できる無料ツールです。サンプルの CSV ですぐに試せます。税率10%と8%に対応し、無料版は1回に3枚まで、透かしが入ります。登録不要で、入力した内容はどこにも送信しません。",
             related=[]),
    # 検索語「インボイス 端数処理」を割り当てる（research/plan-daily-2w.md 6章。ほかのページと語を重ねない）
    "invoice-tax-check/": dict(og="invoice-tax-check", title="インボイスの消費税 端数処理の検算ツール（税率ごとに1回）",
             desc="請求書の明細を貼り付けて、インボイスの消費税額が「請求書ごと・税率ごとに1回」の端数処理（切り捨て・四捨五入・切り上げ）で計算されているかを検算する無料ツールです。10%と8%の混在や値引きの行にも対応。入力した内容はどこにも送信しません。",
             related=["csv-invoice/"]),
    # このページは scripts/excel_csv_merge_web.py が products/tools-t5-1-merge/dist/free の無料版から作る。作り直したら、その後にこのスクリプトも実行する
    "excel-csv-merge/": dict(og="excel-csv-merge", title="Excel・CSV まとめて集計（無料版）", lastmod="2026-12-27",
             desc="CSV や Excel（.xlsx）のファイルを、列名をそろえて1つの表に縦につなぐ無料ツールです。列の並び順が違っても列名でそろえ、元のファイル名の列も付きます。UTF-8・Shift_JIS に対応し、無料版は3ファイル・各300行まで。ファイルはどこにも送信しません。",
             related=[]),
    # このページは scripts/static_qr_labels_web.py が products/tools-t5-4-qr/dist/web の無料版から作る。英語圏が主な対象なので、説明文と og:locale は英語
    "static-qr-labels/": dict(og="static-qr-labels", title="Static QR Batch & Labels (free version)", lastmod="2026-12-27", locale="en_US",
             desc="Make up to 20 static QR codes at a time from a CSV file or pasted lines, right in your browser. No account is needed, and your data is not uploaded.",
             related=[]),
    # このページは scripts/table_diff_web.py が products/tools-t5-3-diff/dist/free の無料版から作る。説明文は free-page-ja.md の検索向けの案に、無料版の上限を1文足したもの
    "table-diff/": dict(og="table-diff", title="新旧の表の差分チェッカー（キー列で照合・無料版）", lastmod="2026-12-27",
             desc="先月版と今月版の CSV・Excel（.xlsx）を社員番号や商品コードで突き合わせ、追加・削除・変更された行を一覧にします。登録不要、ファイルは外部に送信しません。無料版は各ファイルの先頭200行まで。",
             related=[]),
    # このページは scripts/photo_report_web.py が products/tools-t5-5-photo/dist/free の無料版から作る。説明文は free-page-ja.md の検索向けの案に、無料版の上限を1文足したもの
    "photo-report/": dict(og="photo-report", title="写真台帳メーカー（無料版）", lastmod="2026-12-27",
             desc="工事・点検などの写真を読み込み、写真と説明欄（No.・撮影日・工種・説明）を並べた A4 の写真台帳を作って PDF に保存します。登録不要、写真は外部に送信しません。無料版は1回6枚まで、透かし入り。",
             related=[]),
    # このページは scripts/pdf_split_web.py が products/tools-t5-2-pdfsplit/dist/web の Web 用の無料版から作る。英語の説明を主にするので、説明文と og:locale は英語
    "pdf-split-by-list/": dict(og="pdf-split-by-list", title="List-based PDF Splitter (free version)", lastmod="2026-12-27", locale="en_US",
             desc="Split one merged PDF, such as a Word mail merge output, into one file per person, named from your list. Free version: first 5 entries. Files are not uploaded.",
             related=[]),
}
NAMES = {
    "note-fee/": "note 有料記事の手取り計算機", "fee-compare/": "販路別の手取り比較",
    "x-count/": "X の投稿 文字数チェッカー", "md-to-note/": "note 向け Markdown 貼り付け変換",
    "note-header/": "note 向け見出し画像メーカー",
    "csv-invoice/": "CSV 一括請求書メーカー（無料版）",
    "excel-csv-merge/": "Excel・CSV まとめて集計（無料版）",
    "static-qr-labels/": "Static QR Batch & Labels（無料版）",
    "table-diff/": "新旧の表の差分チェッカー（無料版）",
    "photo-report/": "写真台帳メーカー（無料版）",
    "pdf-split-by-list/": "名簿で名前を付けて PDF を分割（無料版）",
}

# 検索エンジンの所有権の確認用 meta タグ（承認012②）。トップページだけに出す。
# 空のときは何も出さない。値はオーナーが Search Console / Bing の画面からコピーした content の文字列だけを入れる。
# Google はタグが消えると確認が外れるため、<head> を作り直すこのスクリプトで出し続ける（approvals/012 2章の条件3）。
# 解析タグ・外部スクリプトはここに入れない（承認006 の「重要」に当たる）。
VERIFY = {
    "google-site-verification": "Kje_CtOLRQv9lA-dMvAWaYEiHSN8fl_2ReioQ8tHZsE",
    "msvalidate.01": "",
}
VERIFY_VALUE = re.compile(r"^[A-Za-z0-9_\-]{10,100}$")

START, END = "<!-- seo:start -->", "<!-- seo:end -->"
RSTART, REND = "<!-- related:start -->", "<!-- related:end -->"


def head_block(path, p):
    url = BASE + path
    e = lambda s: html.escape(s, quote=True)
    lines = [
        START,
        f'<meta name="description" content="{e(p["desc"])}">',
        f'<link rel="canonical" href="{url}">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="AI Venture Lab の無料ツール">',
        f'<meta property="og:locale" content="{p.get("locale", "ja_JP")}">',
        f'<meta property="og:title" content="{e(p["title"])}">',
        f'<meta property="og:description" content="{e(p["desc"])}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{BASE}assets/og/{p["og"]}.png">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
    ]
    if path == "":
        for name, value in VERIFY.items():
            if not value:
                continue
            # 想定外の文字（引用符・山かっこなど）が入ったら止める。タグ以外の文字列を HTML に混ぜないため
            if not VERIFY_VALUE.match(value):
                raise SystemExit(f"確認用タグの値の形式が想定外です: {name}")
            lines.append(f'<meta name="{name}" content="{value}">')
    lines.append(END)
    return "\n".join(lines)


def related_block(p):
    if not p["related"]:
        return ""
    links = "、".join(f'<a href="../{r}">{NAMES[r]}</a>' for r in p["related"])
    return f'{RSTART}\n  <p class="related">関連ツール：{links}</p>\n  {REND}'


for path, p in PAGES.items():
    f = ROOT / path / "index.html"
    # 改行は元のまま読み書きする（static-qr-labels は同梱のライブラリに CRLF の行があり、変換するとスクリプトが元と一致しなくなるため）
    with open(f, encoding="utf-8", newline="") as fh:
        s = fh.read()
    s = re.sub(re.escape(START) + r".*?" + re.escape(END) + r"\n?", "", s, flags=re.S)
    s = s.replace("<title>", head_block(path, p) + "\n<title>", 1)
    s = re.sub(r"\s*" + re.escape(RSTART) + r".*?" + re.escape(REND), "", s, flags=re.S)
    rb = related_block(p)
    if rb:
        # 関連ツールは、note 記事などへのリンク（class="related"）の直前に置く
        s = s.replace('  <p class="related">', "  " + rb + '\n\n  <p class="related">', 1)
    with open(f, "w", encoding="utf-8", newline="") as fh:
        fh.write(s)

# lastmod はページごとに指定があればそれを使う（後から足したページの日付を正しく出すため）
urls = "\n".join(f"  <url><loc>{BASE}{p}</loc><lastmod>{v.get('lastmod', LASTMOD)}</lastmod></url>" for p, v in PAGES.items())
(ROOT / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "\n</urlset>\n",
    encoding="utf-8", newline="\n")
print("ok")

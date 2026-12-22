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
             desc="note・X・BOOTH で発信や販売をする人向けの無料ツール集です。note の手数料計算、販路別の手取り比較、X の文字数チェック、Markdown 原稿の貼り付け前チェック、見出し画像の作成、CSV からの請求書の一括作成ができます。ブラウザだけで動き、入力した内容はどこにも送信しません。",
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
}
NAMES = {
    "note-fee/": "note 有料記事の手取り計算機", "fee-compare/": "販路別の手取り比較",
    "x-count/": "X の投稿 文字数チェッカー", "md-to-note/": "note 向け Markdown 貼り付け変換",
    "note-header/": "note 向け見出し画像メーカー",
}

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
        '<meta property="og:locale" content="ja_JP">',
        f'<meta property="og:title" content="{e(p["title"])}">',
        f'<meta property="og:description" content="{e(p["desc"])}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{BASE}assets/og/{p["og"]}.png">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        END,
    ]
    return "\n".join(lines)


def related_block(p):
    if not p["related"]:
        return ""
    links = "、".join(f'<a href="../{r}">{NAMES[r]}</a>' for r in p["related"])
    return f'{RSTART}\n  <p class="related">関連ツール：{links}</p>\n  {REND}'


for path, p in PAGES.items():
    f = ROOT / path / "index.html"
    s = f.read_text(encoding="utf-8")
    s = re.sub(re.escape(START) + r".*?" + re.escape(END) + r"\n?", "", s, flags=re.S)
    s = s.replace("<title>", head_block(path, p) + "\n<title>", 1)
    s = re.sub(r"\s*" + re.escape(RSTART) + r".*?" + re.escape(REND), "", s, flags=re.S)
    rb = related_block(p)
    if rb:
        # 関連ツールは、note 記事などへのリンク（class="related"）の直前に置く
        s = s.replace('  <p class="related">', "  " + rb + '\n\n  <p class="related">', 1)
    f.write_text(s, encoding="utf-8", newline="\n")

urls = "\n".join(f"  <url><loc>{BASE}{p}</loc><lastmod>{LASTMOD}</lastmod></url>" for p in PAGES)
(ROOT / "sitemap.xml").write_text(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "\n</urlset>\n",
    encoding="utf-8", newline="\n")
print("ok")

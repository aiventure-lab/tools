# 公開サイト用の「新旧の表の差分チェッカー（無料版）」のページを作る
# - 元は products/tools-t5-3-diff/dist/free/table-diff.html（build.js の無料版）。元は読むだけで変えない（配布用の zip と照合できるように）
# - 足すもの：ページの説明（products/tools-t5-3-diff/copy/free-page-ja.md の本文をそのまま）・購入ページへの文字のリンク（Polar、UTM つき）・
#   LICENSE-SheetJS.txt へのリンク・計測なしの1行と UTM の説明・ツール集への戻りのリンク
# - 計測は入れない。CSP（connect-src 'none'）とツールのスクリプトは元のまま（テストで元との一致を確かめる）
# - 「インターネットに接続せず」の文は、Web ページでは読み込みに通信を使うため「送信・保存しません」の文に置き換える（free-page-ja.md の注意）
# - 購入 URL：--pro-url を付けたらその URL。付けなければ、元（build.js --pro-url で作った版）に入っている購入用リンクを使い、
#   元が __POLAR_URL__ のままなら __POLAR_URL__ のまま作る（そのままでは公開しない。テストが「保留」と表示する）
# 実行の順：python scripts/table_diff_web.py [--pro-url https://buy.polar.sh/...] → python scripts/seo_meta.py → node tests/run-tests.js
# 毎回、元のファイルから作り直す（何度実行しても同じ結果）。目印が見つからないときは中止する（元の文面が変わったら気づけるように）
import argparse
import html
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
T53 = ROOT.parent / "tools-t5-3-diff"
SRC_DIR = T53 / "dist" / "free"
SRC = SRC_DIR / "table-diff.html"
COPY = T53 / "copy" / "free-page-ja.md"
OUT_DIR = ROOT / "table-diff"
OUT = OUT_DIR / "index.html"
LICENSE = "LICENSE-SheetJS.txt"
PLACEHOLDER = "__POLAR_URL__"
# UTM は csv-invoice（承認013 ④）・excel-csv-merge と同じ形。値は固定の語だけで、利用者を識別する値は入れない
UTM = "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-3"
# 決済画面が英語であることは、csv-invoice・excel-csv-merge と同じく書き添える（T5-1 の compliance 推奨にならう）。「円で払える」とは書かない
LINK_TEXT = "販売ページ（Polar・決済画面は英語）"


def fail(msg):
    sys.exit("中止：" + msg)


def replace_once(s, old, new, what):
    n = s.count(old)
    if n != 1:
        fail(f"{what} の目印が {n} か所あります（1か所のはず）")
    return s.replace(old, new, 1)


def inline(s, buy):
    # 文字はすべてエスケープし、強調（**…**）と購入ページのリンク（[販売ページ（Polar）]({PRO_URL})）だけを HTML にする
    s = html.escape(s, quote=False)
    s = s.replace("[販売ページ（Polar）]({PRO_URL})", f'<a href="{buy}" rel="noopener">{LINK_TEXT}</a>')
    if "{PRO_URL}" in s or re.search(r"\]\(", s):
        fail("説明文に想定外のリンクがあります：" + s[:40])
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)


def md_sections(md, buy):
    """説明文を [見出しの段, 見出し, 本文の HTML の並び] にする。使う記法は見出し・段落・箇条書き・番号付き・表・強調・購入のリンクだけ"""
    out, cur = [], None
    lines = md.split("\n")
    i = 0
    while i < len(lines):
        l = lines[i].rstrip()
        if not l.strip():
            i += 1
            continue
        m = re.match(r"^(#{1,2}) (.+)$", l)
        if m:
            cur = [len(m.group(1)), m.group(2), []]
            out.append(cur)
            i += 1
            continue
        if cur is None:
            fail("見出しより前に本文があります")
        body = cur[2]
        if l.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                cells = [c.strip() for c in lines[i].strip().split("|")[1:-1]]
                if not all(re.fullmatch(r"-+", c) for c in cells):
                    rows.append(cells)
                i += 1
            trs = []
            for k, cells in enumerate(rows):
                tag = "th" if k == 0 else "td"
                trs.append("      <tr>" + "".join(f"<{tag}>{inline(c, buy)}</{tag}>" for c in cells) + "</tr>")
            body.append('    <div class="scroll-x"><table class="cmp">\n' + "\n".join(trs) + "\n    </table></div>")
            continue
        for pat, tag in ((r"^- (.*)$", "ul"), (r"^\d+\. (.*)$", "ol")):
            if re.match(pat, l):
                items = []
                while i < len(lines) and re.match(pat, lines[i].rstrip()):
                    items.append("      <li>" + inline(re.match(pat, lines[i].rstrip()).group(1), buy) + "</li>")
                    i += 1
                body.append(f"    <{tag}>\n" + "\n".join(items) + f"\n    </{tag}>")
                break
        else:
            body.append("    <p>" + inline(l, buy) + "</p>")
            i += 1
    return out


def render(sec, buy):
    _, title, body = sec
    return f'  <section class="doc">\n    <h2>{inline(title, buy)}</h2>\n' + "\n".join(body) + "\n  </section>\n"


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--pro-url", help="有料版の購入ページ（Polar）の URL。付けなければ __POLAR_URL__ のまま作る")
    args = ap.parse_args(argv)
    pro = args.pro_url or PLACEHOLDER
    if args.pro_url and not re.fullmatch(r"https://buy\.polar\.sh/[A-Za-z0-9_\-]+", args.pro_url):
        fail("--pro-url には https://buy.polar.sh/ で始まる購入用リンクを指定してください")
    buy = pro + UTM

    for p in (SRC, SRC_DIR / LICENSE, COPY):
        if not p.exists():
            fail(f"元のファイルがありません：{p}（tools-t5-3-diff で node build.js を先に実行）")
    # 改行は元のまま読む（スクリプトを1字も変えないため）
    with open(SRC, encoding="utf-8", newline="") as fh:
        s = fh.read()
    if "var EDITION = /*__EDITION__*/'free'" not in s or "connect-src 'none'" not in s:
        fail("元のファイルが無料版でないか、CSP が想定と違います")
    # 元の購入リンクは、プレースホルダか、--pro-url と同じ URL のどちらか（build.js --pro-url で作った元にも対応する）
    src_link = re.findall(r'<a href="([^"]*)" rel="noopener">販売ページ</a>', s)
    # --pro-url を付けず、元が build.js --pro-url で作られて購入用リンクが入っているときは、その URL を使う
    if not args.pro_url and len(src_link) == 1 and re.fullmatch(r"https://buy\.polar\.sh/[A-Za-z0-9_\-]+", src_link[0]):
        pro = src_link[0]
        buy = pro + UTM
    if len(src_link) != 1 or src_link[0] not in (PLACEHOLDER, pro):
        fail(f"元の購入リンクが想定と違います：{src_link}（--pro-url を元と同じ URL にする）")
    if s.count(PLACEHOLDER) != (1 if src_link[0] == PLACEHOLDER else 0):
        fail("元のファイルの __POLAR_URL__ の数が想定と違います")

    t = COPY.read_text(encoding="utf-8").replace("\r\n", "\n")
    t = re.sub(r"<!--.*?-->", "", t, count=1, flags=re.S)
    secs = md_sections(t, buy)
    if not secs or secs[0][0] != 1:
        fail("説明文の先頭がページの題名（# …）ではありません")

    intro = render(secs[0], buy) + "\n"
    rest = "".join(render(x, buy) for x in secs[1:])

    s = replace_once(s,
        "<p>このツールはインターネットに接続せず、読み込んだファイルをどこにも送信・保存しません（処理はこのブラウザの中だけで行います）。</p>",
        "<p>読み込んだファイルは外部に送信・保存しません（処理はこのブラウザの中だけで行います）。</p>",
        "ヘッダーの説明")
    s = replace_once(s, f'<a href="{src_link[0]}" rel="noopener">販売ページ</a>',
        f'<a href="{buy}" rel="noopener">{LINK_TEXT}</a>', "ツールの欄の購入リンク")
    # 画面の機能差の表の「README に記載」は、Web ページには README がないため、説明文（free-page-ja.md）の表と同じ文にする
    s = replace_once(s, "<td>上限なし（動作を確かめた量は README に記載）</td>",
        "<td>上限なし（当社で確かめた量は1万行×20列）</td>", "画面の機能差の表の行数")
    s = replace_once(s, "<main>\n  <section>\n    <h2>1. 旧ファイルと新ファイルを選ぶ</h2>",
        "<main>\n" + intro + "  <section>\n    <h2>1. 旧ファイルと新ファイルを選ぶ</h2>", "main の先頭")
    s = replace_once(s, "  </section>\n</main>\n<footer", "  </section>\n\n" + rest + "</main>\n<footer", "main の末尾")
    s = replace_once(s, "ライセンス全文は同梱の LICENSE-SheetJS.txt。",
        f'ライセンス全文は <a href="{LICENSE}">{LICENSE}</a>。', "footer のライセンス")
    s = replace_once(s, "作成：AI Venture Lab（AI エージェントが作成したツールです）。</footer>",
        "作成：AI Venture Lab（AI エージェントが作成したツールです）。<br>\n"
        '<a href="../">AI Venture Lab の無料ツール</a> ／ このページには計測を入れていません（外部への通信なし）。'
        "有料版の購入ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。</footer>",
        "footer の末尾")
    s = replace_once(s, "</style>",
        "  /* 公開ページで足した説明と footer（scripts/table_diff_web.py） */\n"
        "  .doc p, .doc li { font-size: 14px; line-height: 1.7; }\n"
        "  .doc ul, .doc ol { padding-left: 22px; margin: 6px 0; }\n"
        "  .scroll-x { overflow-x: auto; }\n"
        "  .doc a, footer a, .pro-box a { color: #2453b3; }\n"
        "</style>", "style の末尾")

    OUT_DIR.mkdir(exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as fh:
        fh.write(s)
    shutil.copyfile(SRC_DIR / LICENSE, OUT_DIR / LICENSE)
    print("ok" + ("（購入 URL は __POLAR_URL__ のまま。公開の前に --pro-url を付けて作り直す）" if pro == PLACEHOLDER else ""))


if __name__ == "__main__":
    main()

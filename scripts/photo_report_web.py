# 公開サイト用の「写真台帳メーカー（無料版）」のページを作る
# - 元は products/tools-t5-5-photo/dist/free/photo-ledger-maker.html（build.py の無料版）。元は読むだけで変えない（配布用の zip と照合できるように）
# - 足すもの：ページの説明（products/tools-t5-5-photo/copy/free-page-ja.md の本文をそのまま）・購入ページへの文字のリンク（Polar、UTM つき）・
#   計測なしの1行と UTM の説明・ツール集への戻りのリンク（footer）。同梱の外部ライブラリはないので、ライセンスのファイルは置かない
# - 計測は入れない。CSP（connect-src 'none'）とツールのスクリプトは元のまま（テストで元との一致を確かめる）
# - Web ページでは読み込みに通信を使うため、「オフライン版」「インターネットに接続しません」の文を、題名は「無料版」、送信の文は CSP を根拠にした文に置き換える
#   （free-page-ja.md の注意。写真を送信しないことは、CSP で外部への通信を禁止している範囲で書く）
# - 説明と footer は画面の .app の中に置く（印刷では .app が隠れるので、台帳の PDF には出ない）
# - 購入 URL：--pro-url を付けたらその URL。付けなければ、元（build.py --pro-url で作った版）に入っている購入用リンクを使い、
#   元が __POLAR_URL__ のままなら __POLAR_URL__ のまま作る（そのままでは公開しない。テストが「保留」と表示する）
#   --pending を付けると、元に購入用リンクが入っていても __POLAR_URL__ の仮置きで作る（購入 URL の確認が済むまで）
# 実行の順：python scripts/photo_report_web.py [--pro-url https://buy.polar.sh/... | --pending] → python scripts/seo_meta.py → node tests/run-tests.js
# 毎回、元のファイルから作り直す（何度実行しても同じ結果）。目印が見つからないときは中止する（元の文面が変わったら気づけるように）
import argparse
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
T55 = ROOT.parent / "tools-t5-5-photo"
SRC = T55 / "dist" / "free" / "photo-ledger-maker.html"
COPY = T55 / "copy" / "free-page-ja.md"
OUT_DIR = ROOT / "photo-report"
OUT = OUT_DIR / "index.html"
PLACEHOLDER = "__POLAR_URL__"
POLAR_RE = r"https://buy\.polar\.sh/[A-Za-z0-9_\-]+"
# UTM は csv-invoice（承認013 ④）・excel-csv-merge・table-diff と同じ形。値は固定の語だけで、利用者を識別する値は入れない
UTM = "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-5"
# 決済画面が英語であることは、ほかの無料版ページと同じく書き添える（T5-1 の compliance 推奨にならう）。「円で払える」とは書かない
TOOL_LINK_TEXT = "販売ページ（Polar・決済画面は英語）"
COPY_LINK_TEXT = "購入ページ（Polar・決済画面は英語）"
SEND_NEW = "写真はこのブラウザの中だけで扱い、どこにも送信・保存しません（ページに外部への通信を禁止する設定〔Content-Security-Policy〕を入れています）。"


def fail(msg):
    sys.exit("中止：" + msg)


def replace_once(s, old, new, what):
    n = s.count(old)
    if n != 1:
        fail(f"{what} の目印が {n} か所あります（1か所のはず）")
    return s.replace(old, new, 1)


def inline(s, buy):
    # 文字はすべてエスケープし、強調（**…**）と購入ページのリンク（[購入ページ（Polar）]({PRO_URL})）だけを HTML にする
    s = html.escape(s, quote=False)
    s = s.replace("[購入ページ（Polar）]({PRO_URL})", f'<a href="{buy}" rel="noopener">{COPY_LINK_TEXT}</a>')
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
    return f'  <section class="card doc">\n    <h2>{inline(title, buy)}</h2>\n' + "\n".join(body) + "\n  </section>\n"


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--pro-url", help="有料版の購入ページ（Polar）の URL。付けなければ元の購入リンク（なければ __POLAR_URL__）のまま作る")
    ap.add_argument("--pending", action="store_true",
                    help="元に購入用リンクが入っていても、__POLAR_URL__ の仮置きで作る（購入 URL の公開の確認が済むまで。2026-12-27 COO の指示）")
    args = ap.parse_args(argv)
    if args.pending and args.pro_url:
        fail("--pending と --pro-url は同時に使えません")
    if args.pro_url and not re.fullmatch(POLAR_RE, args.pro_url):
        fail("--pro-url には https://buy.polar.sh/ で始まる購入用リンクを指定してください")

    for p in (SRC, COPY):
        if not p.exists():
            fail(f"元のファイルがありません：{p}（tools-t5-5-photo で python -I build.py を先に実行）")
    # 改行は元のまま読む（スクリプトを1字も変えないため）
    with open(SRC, encoding="utf-8", newline="") as fh:
        s = fh.read()
    if 'id="freeNote"' not in s or 'free: { label: "無料版", maxPhotos: 6' not in s or "connect-src 'none'" not in s:
        fail("元のファイルが無料版でないか、CSP が想定と違います")
    # 元の購入リンクは、プレースホルダか、Polar の購入用リンク（build.py --pro-url で作った版）
    src_link = re.findall(r'<a href="([^"]*)" rel="noopener">販売ページ</a>', s)
    if len(src_link) != 1 or not (src_link[0] == PLACEHOLDER or re.fullmatch(POLAR_RE, src_link[0])):
        fail(f"元の購入リンクが想定と違います：{src_link}")
    pro = PLACEHOLDER if args.pending else (args.pro_url or src_link[0])
    if src_link[0] != PLACEHOLDER and pro != src_link[0] and not args.pending:
        fail(f"--pro-url が元の購入リンクと違います：{src_link[0]}（元を build.py --pro-url で作り直すか、同じ URL を指定する）")
    buy = pro + UTM

    t = COPY.read_text(encoding="utf-8").replace("\r\n", "\n")
    t = re.sub(r"<!--.*?-->", "", t, count=1, flags=re.S)
    secs = md_sections(t, buy)
    if not secs or secs[0][0] != 1:
        fail("説明文の先頭がページの題名（# …）ではありません")
    intro = render(secs[0], buy) + "\n"
    rest = "".join(render(x, buy) for x in secs[1:])

    s = replace_once(s, "<title>写真台帳メーカー（オフライン版）</title>", "<title>写真台帳メーカー（無料版）</title>", "title")
    s = replace_once(s, '<h1 class="apptitle">写真台帳メーカー（オフライン版）</h1>', '<h1 class="apptitle">写真台帳メーカー（無料版）</h1>', "h1")
    s = replace_once(s, "写真はこのパソコンのブラウザの中だけで扱い、どこにも送信・保存しません（インターネットに接続しません）。", SEND_NEW, "送信の文")
    s = replace_once(s, f'<a href="{src_link[0]}" rel="noopener">販売ページ</a>',
        f'<a href="{buy}" rel="noopener">{TOOL_LINK_TEXT}</a>', "ツールの欄の購入リンク")
    s = replace_once(s, '\n\n  <div class="card">\n    <h2>1. 写真を読み込む</h2>',
        "\n\n" + intro + '  <div class="card">\n    <h2>1. 写真を読み込む</h2>', "1. の欄の前")
    s = replace_once(s, "Claude は Anthropic 社の商標です。</p>\n</div>\n<div id=\"preview\"></div>",
        "Claude は Anthropic 社の商標です。</p>\n\n" + rest
        + '  <footer class="hint">\n'
        '    <a href="../">AI Venture Lab の無料ツール</a> ／ このページには計測を入れていません（外部への通信なし）。'
        "有料版の購入ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。\n"
        "  </footer>\n</div>\n<div id=\"preview\"></div>", ".app の末尾")
    s = replace_once(s, '</style>\n<style id="pageStyle">',
        "  /* 公開ページで足した説明と footer（scripts/photo_report_web.py）。印刷では .app ごと隠れる */\n"
        "  .doc p, .doc li { font-size: .9rem; line-height: 1.7; }\n"
        "  .doc ul, .doc ol { padding-left: 22px; margin: 6px 0; }\n"
        "  .doc table.cmp { border-collapse: collapse; font-size: .85rem; }\n"
        "  .doc table.cmp th, .doc table.cmp td { border: 1px solid #e5e7eb; padding: 4px 6px; text-align: left; vertical-align: top; }\n"
        "  .doc table.cmp th { background: #f3f4f6; }\n"
        "  .scroll-x { overflow-x: auto; }\n"
        "  .app footer { margin: 16px 0 24px; }\n"
        "  .doc a, .app footer a, #proLink a { color: #2453b3; }\n"
        '</style>\n<style id="pageStyle">', "style の末尾")

    OUT_DIR.mkdir(exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as fh:
        fh.write(s)
    print("ok" + ("（購入 URL は __POLAR_URL__ のまま。公開の前に --pro-url を付けて作り直す）" if pro == PLACEHOLDER else ""))


if __name__ == "__main__":
    main()

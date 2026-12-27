# 公開サイト用の「List-based PDF Splitter（名簿で名前を付けて PDF を分割）無料版」のページを作る
# - 元は products/tools-t5-2-pdfsplit/dist/web/（build.js --pro-url で作った Web 用の無料版と、ライセンスの .txt 7つ）。元は読むだけで変えない
#   （dist/ はテストでソースと照合しているため。HTML を直したいときは builder に頼む）
# - ページは index.html（元の list-pdf-splitter.html を元に作る）。ライセンスの .txt はそのままの名前で同じフォルダに写す（HTML の footer から相対リンク）
# - 足すもの：ページの説明（copy/free-page-en.md・free-page-ja.md。販売開始後の版。-pending の版は使わない）、
#   footer の追記（ツール集への戻りのリンク・計測なしの1行・UTM の説明の1文、英日）
# - ツールのスクリプト・CSP は1字も変えない（テストで元との一致を確かめる）。計測は入れない。上部の文（privacyWeb）は元のまま
#   （「読み込んだ後は外部と通信できません（CSP で禁止）」の形。「オフラインで動く」とは書き足さない）
# - 購入リンク：説明文の {PRO_URL} の行はラベルの文字をリンクにする。ツールの画面の購入リンク（id="proLink"）にも同じ固定の UTM を付ける
# - 言語：需要の根拠の多くが英語圏なので、英語の説明を主にし、日本語の説明をページの下に全文で併記する（static-qr-labels と同じ形）
# 実行の順：python scripts/pdf_split_web.py → python scripts/seo_meta.py → node tests/run-tests.js
# 毎回、元のファイルから作り直す（何度実行しても同じ結果）。目印が見つからないときは中止する
import html
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
T52 = ROOT.parent / "tools-t5-2-pdfsplit"
SRC_DIR = T52 / "dist" / "web"
SRC = SRC_DIR / "list-pdf-splitter.html"
COPY_EN = T52 / "copy" / "free-page-en.md"
COPY_JA = T52 / "copy" / "free-page-ja.md"
OUT_DIR = ROOT / "pdf-split-by-list"
OUT = OUT_DIR / "index.html"
LICENSES = ["LICENSES.txt", "LICENSE-pdf-lib.txt", "LICENSE-Apache-2.0.txt", "LICENSE-pako.txt",
            "pako-zlib-README.txt", "LICENSE-standard-fonts.txt", "LICENSE-upng.txt"]
POLAR_RE = r"https://buy\.polar\.sh/[A-Za-z0-9_\-]+"
# UTM はほかの無料版ページと同じ形。値は固定の語だけで、利用者を識別する値は入れない
UTM = "?utm_source=aivl-tools&amp;utm_medium=free-page&amp;utm_campaign=t5-2"
# 説明文の購入の行と、リンクにする文字（決済画面が英語であることを書き添える。ほかの無料版ページと同じ）
BUY_LINES = {
    "Pro version (purchase on Polar): {PRO_URL}": "Pro version (purchase on Polar; the checkout page is in English)",
    "有料版の購入ページ（Polar）：{PRO_URL}": "有料版の購入ページ（Polar・決済画面は英語）",
}


def fail(msg):
    sys.exit("中止：" + msg)


def replace_once(s, old, new, what):
    n = s.count(old)
    if n != 1:
        fail(f"{what} の目印が {n} か所あります（1か所のはず）")
    return s.replace(old, new, 1)


def inline(s):
    # 文字はすべてエスケープし、強調（**…**）とコード（`…`）だけを HTML にする
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", s)


def md_sections(md, buy):
    """説明文を [見出しの段, 見出し, 本文の HTML の並び] にする。使う記法は見出し・段落・箇条書き・番号付き・表・強調・コード・購入の行だけ"""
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
                trs.append("      <tr>" + "".join(f"<{tag}>{inline(c)}</{tag}>" for c in cells) + "</tr>")
            body.append('    <div class="scroll-x"><table class="compare">\n' + "\n".join(trs) + "\n    </table></div>")
            continue
        for pat, tag in ((r"^- (.*)$", "ul"), (r"^\d+\. (.*)$", "ol")):
            if re.match(pat, l):
                items = []
                while i < len(lines) and re.match(pat, lines[i].rstrip()):
                    items.append("      <li>" + inline(re.match(pat, lines[i].rstrip()).group(1)) + "</li>")
                    i += 1
                body.append(f"    <{tag}>\n" + "\n".join(items) + f"\n    </{tag}>")
                break
        else:
            if l in BUY_LINES:
                body.append(f'    <p><a href="{buy}" rel="noopener">{html.escape(BUY_LINES[l], quote=False)}</a></p>')
            elif "{PRO_URL}" in l or "polar.sh" in l:
                fail("説明文に想定外の形の購入リンクがあります：" + l[:60])
            else:
                body.append("    <p>" + inline(l) + "</p>")
            i += 1
    return out


def render(sec, extra=""):
    _, title, body = sec
    return f'  <section class="doc">\n    <h2>{inline(title)}</h2>\n' + "\n".join(body) + extra + "\n  </section>\n"


def read_copy(path):
    t = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    t = re.sub(r"<!--.*?-->", "", t, count=1, flags=re.S)
    # 販売開始後の版であること（準備中の文が混ざっていない）。ドルの価格は書かない
    if re.search(r"準備中|not on sale|__POLAR_URL__|USD|\$[0-9]", t):
        fail(f"{path.name} に準備中の文・仮置き・ドルの価格があります（販売開始後の版を使う）")
    if sum(t.count(k) for k in BUY_LINES) != 1:
        fail(f"{path.name} の購入の行（{{PRO_URL}}）が1つではありません")
    return t


def main():
    for p in [SRC, COPY_EN, COPY_JA] + [SRC_DIR / n for n in LICENSES]:
        if not p.exists():
            fail(f"元のファイルがありません：{p}（tools-t5-2-pdfsplit で node build.js --pro-url <URL> を先に実行）")
    with open(SRC, encoding="utf-8", newline="") as fh:
        s = fh.read()
    # 販売開始後の Web 用の無料版であること（購入リンクが1つ、仮置きなし）と、通信を禁止する CSP があることを確かめてから使う
    if "connect-src 'none'" not in s or "__POLAR_URL__" in s or 'data-i18n="privacyWeb"' not in s:
        fail("元のファイルが Web 用の版でないか、CSP が想定と違うか、仮置きが残っています")
    links = re.findall(r'<a id="proLink" href="(' + POLAR_RE + r')" target="_blank" rel="noopener noreferrer"', s)
    if len(links) != 1:
        fail("元のファイルの購入リンク（id=\"proLink\"）が想定と違います（--pro-url で作り直す）")
    buy = links[0] + UTM

    en = md_sections(read_copy(COPY_EN), buy)
    ja = md_sections(read_copy(COPY_JA), buy)
    if not en or en[0][0] != 1 or not ja or ja[0][0] != 1:
        fail("説明文の先頭がページの題名（# …）ではありません")

    intro = render(en[0], '\n    <p class="help" lang="ja"><a href="#ja">日本語の説明はページの下にあります</a></p>') + "\n"
    rest_en = "".join(render(x) for x in en[1:])
    ja_html = '  <div id="ja" lang="ja">\n' + "".join(render(x) for x in ja) + "  </div>\n"
    foot_add = (
        '  <p><a href="../" lang="ja">AI Venture Lab の無料ツール</a> ／ '
        "No analytics on this page (no network access). The link to the paid version's sales page carries fixed text (utm_source and similar) showing that the visit came from this page. It contains no information that identifies you.<br>\n"
        '  <span lang="ja">このページには計測を入れていません（外部への通信なし）。有料版の販売ページへのリンクには、このページから来たことを示す固定の文字（utm_source など）を付けています。個人を識別する情報は含みません。</span></p>\n'
    )

    s = replace_once(s, f'<a id="proLink" href="{links[0]}" target="_blank"', f'<a id="proLink" href="{buy}" target="_blank"', "ツールの購入リンク")
    s = replace_once(s, '<main>\n  <div id="libWarn"', "<main>\n" + intro + '  <div id="libWarn"', "main の先頭")
    s = replace_once(s, "  </section>\n</main>\n<footer>", "  </section>\n\n" + rest_en + "\n" + ja_html + "</main>\n<footer>", "main の末尾")
    s = replace_once(s, ' see <a href="LICENSES.txt">LICENSES.txt</a>.</p>\n</footer>',
                     ' see <a href="LICENSES.txt">LICENSES.txt</a>.</p>\n' + foot_add + "</footer>", "footer の末尾")
    s = replace_once(s, "</style>",
                     "  /* 公開ページで足した説明（scripts/pdf_split_web.py） */\n"
                     "  .doc p, .doc li { line-height: 1.7; }\n"
                     "  .doc ul, .doc ol { padding-left: 22px; margin: 6px 0; }\n"
                     "  .scroll-x { overflow-x: auto; }\n"
                     "</style>", "style の末尾")

    OUT_DIR.mkdir(exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as fh:
        fh.write(s)
    for n in LICENSES:
        shutil.copyfile(SRC_DIR / n, OUT_DIR / n)
    print("ok")


if __name__ == "__main__":
    main()

# 公開サイト用の「Static QR Batch & Labels（無料版）」のページを作る
# - 元は products/tools-t5-4-qr/dist/web/（build.js --pro-pending で作った無料版。有料版は準備中で、購入リンクと価格はない）。元は読むだけで変えない
# - 足すもの：ページの説明（copy/free-page-en.md・free-page-ja.md の「A. 有料版の準備中に使う文」の節だけ。B の節は使わない）、
#   footer（LICENSES.txt への相対リンク・計測なしの1行・ツール集への戻りのリンク）
# - ツールのスクリプト・CSP・画面の要素は1字も変えない（テストで元との一致を確かめる）。購入リンク・UTM・価格・計測は入れない
# - 言語：英語圏が主な対象の商品なので、英語の説明を主にし、日本語の説明をページの下に全文で併記する（ツールの画面は元から英日を切り替えられる）
# 実行の順：python scripts/static_qr_labels_web.py → python scripts/seo_meta.py → node tests/run-tests.js
# 毎回、元のファイルから作り直す（何度実行しても同じ結果）。目印が見つからないときは中止する（元の文面が変わったら気づけるように）
import html
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
T54 = ROOT.parent / "tools-t5-4-qr"
SRC_DIR = T54 / "dist" / "web"
SRC = SRC_DIR / "index.html"
COPY_EN = T54 / "copy" / "free-page-en.md"
COPY_JA = T54 / "copy" / "free-page-ja.md"
OUT_DIR = ROOT / "static-qr-labels"
OUT = OUT_DIR / "index.html"
LICENSE = "LICENSES.txt"


def fail(msg):
    sys.exit("中止：" + msg)


def replace_once(s, old, new, what):
    # 元のファイルは LF と CRLF の行が混ざっている。目印が LF で見つからなければ CRLF の形で探し、
    # その場合は足す文も CRLF にする（元の部分の改行を1字も変えないため）
    if s.count(old) == 0 and s.count(old.replace("\n", "\r\n")) == 1:
        old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
    n = s.count(old)
    if n != 1:
        fail(f"{what} の目印が {n} か所あります（1か所のはず）")
    return s.replace(old, new, 1)


def section_a(path):
    """説明文の .md から「A. 有料版の準備中に使う文」の節だけを取り出す（先頭のコメントと B の節は使わない）"""
    t = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    t = re.sub(r"<!--.*?-->", "", t, count=1, flags=re.S)
    m = re.search(r"^# A\..*?\n(.*?)\n---\n\s*\n# B\.", t, flags=re.S | re.M)
    if not m:
        fail(f"{path.name} に A の節（# A. 〜 --- 〜 # B.）が見つかりません")
    a = m.group(1)
    # 準備中の版に、購入リンク・価格・仮置きが混ざっていないこと
    if re.search(r"\{PRO_URL\}|polar\.sh|[0-9,]+円|USD|\$[0-9]", a):
        fail(f"{path.name} の A の節に購入リンク・価格・仮置きがあります")
    return a


def inline(s):
    # 文字はすべてエスケープし、強調（**…**）だけを <strong> にする
    s = html.escape(s, quote=False)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)


def md_sections(md):
    """A の節を (見出しの段, 見出し, 本文の HTML) の並びにする。使う記法は見出し・段落・箇条書き・番号付き・表・強調だけ"""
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
            body.append('    <div class="scroll-x"><table class="cmp">\n' + "\n".join(trs) + "\n    </table></div>")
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
            body.append("    <p>" + inline(l) + "</p>")
            i += 1
    return out


def render(sec, extra=""):
    _, title, body = sec
    return f'  <section class="about doc">\n    <h2>{inline(title)}</h2>\n' + "\n".join(body) + extra + "\n  </section>\n"


def main():
    for p in (SRC, SRC_DIR / LICENSE, COPY_EN, COPY_JA):
        if not p.exists():
            fail(f"元のファイルがありません：{p}（tools-t5-4-qr で node build.js --pro-pending を先に実行）")
    # 改行は元のまま読む（同梱のライブラリに CRLF の行があり、変換するとスクリプトが元と一致しなくなるため）
    with open(SRC, encoding="utf-8", newline="") as fh:
        s = fh.read()
    # 準備中の無料版であること・購入リンクがないこと・通信を禁止する CSP があることを確かめてから使う
    if 'const EDITION = "free";' not in s or 'id="pro-pending"' not in s:
        fail("元のファイルが準備中の無料版ではありません")
    if "__POLAR_URL__" in s or 'id="pro-link"' in s or "polar.sh" in s:
        fail("元のファイルに購入リンクが残っています")
    if "connect-src 'none'" not in s:
        fail("元のファイルの CSP が想定と違います")

    en = md_sections(section_a(COPY_EN))
    ja = md_sections(section_a(COPY_JA))
    if not en or en[0][0] != 1 or not ja or ja[0][0] != 1:
        fail("説明文の先頭がページの題名（# …）ではありません")

    # 英語の冒頭の説明はツールの上に置き、日本語の説明への移動のリンクを添える
    intro = render(en[0], '\n    <p class="muted" lang="ja"><a href="#ja">日本語の説明はページの下にあります</a></p>') + "\n"
    rest_en = "".join(render(x) for x in en[1:])
    ja_html = ('  <div id="ja" lang="ja">\n'
               + "".join(render(x) for x in ja)
               + "  </div>\n")
    footer = (
        "<footer>\n"
        '  Static QR Batch &amp; Labels (free version) ／ AI Venture Lab ／ <a href="../" lang="ja">AI Venture Lab の無料ツール</a><br>\n'
        f'  License texts of the bundled software / 同梱しているソフトウェアのライセンス：<a href="{LICENSE}">{LICENSE}</a><br>\n'
        '  No analytics on this page (no network access). <span lang="ja">このページには計測を入れていません（外部への通信なし）。</span>\n'
        "</footer>\n"
    )

    s = replace_once(s, "<main>\n  <div id=\"lib-missing\"", "<main>\n" + intro + "  <div id=\"lib-missing\"", "main の先頭")
    s = replace_once(s, "  </section>\n</main>\n</div>\n<div id=\"print-root\">",
                     "  </section>\n\n" + rest_en + "\n" + ja_html + "</main>\n" + footer + "</div>\n<div id=\"print-root\">", "main の末尾")
    s = replace_once(s, "</style>",
                     "  /* 公開ページで足した説明と footer（scripts/static_qr_labels_web.py） */\n"
                     "  .doc p, .doc li { font-size: 14px; line-height: 1.7; }\n"
                     "  .doc ul, .doc ol { padding-left: 22px; margin: 6px 0; }\n"
                     "  .scroll-x { overflow-x: auto; }\n"
                     "  footer { max-width: 1100px; margin: 0 auto; padding: 0 20px 30px; color: #5b6577; font-size: 12px; line-height: 1.8; }\n"
                     "  .doc a, footer a { color: #2453b3; }\n"
                     "</style>", "style の末尾")

    OUT_DIR.mkdir(exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="") as fh:
        fh.write(s)
    shutil.copyfile(SRC_DIR / LICENSE, OUT_DIR / LICENSE)
    print("ok")


if __name__ == "__main__":
    main()

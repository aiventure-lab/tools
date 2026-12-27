# 各ページの OGP 画像（1200×630）を作る（Pillow、費用0円）。実行: python scripts/make_og.py
# デザインは AI Venture Lab の統一デザイン（濃紺の背景、左端のアクセント帯、2行目をアクセント色、左下のロゴ表記）
# フォントは Windows 標準のものを画像の描画にだけ使い、フォントファイルはリポジトリに含めない
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "assets" / "og"
W, H = 1200, 630
BG, FG, SUB = (17, 24, 39), (243, 244, 246), (156, 163, 175)
GREEN, AMBER, SKY, PINK, VIOLET = (52, 211, 153), (251, 191, 36), (56, 189, 248), (244, 114, 182), (167, 139, 250)

PAGES = {
    "top": (GREEN, ["AI Venture Lab の", "無料ツール"], "note・X・販売の計算や変換をブラウザだけで"),
    "note-fee": (AMBER, ["note 有料記事の", "手取り計算機"], "事務手数料・利用料・振込手数料を引いた目安"),
    "fee-compare": (AMBER, ["販路別の", "手取り比較"], "note・BOOTH・Zenn の手数料を並べて比べる"),
    "x-count": (SKY, ["X の投稿", "文字数チェッカー"], "日本語は2、URL は23。280 まであと何文字か"),
    "md-to-note": (VIOLET, ["Markdown を", "note に貼る前に"], "プレビューと、注意が必要な記法の確認"),
    "csv-invoice": (GREEN, ["CSV から請求書を", "まとめて作る"], "無料版は1回に3枚まで・透かし入り"),
    "invoice-tax-check": (SKY, ["インボイスの", "端数処理を検算"], "消費税額は請求書ごと・税率ごとに1回"),
    "excel-csv-merge": (SKY, ["Excel・CSV を", "まとめて1つの表に"], "列名でそろえて縦につなぐ・無料版は3ファイルまで"),
    "static-qr-labels": (VIOLET, ["Static QR Batch", "& Labels"], "CSV から静的な QR コードを一括作成（無料版は20件まで）"),
    "table-diff": (AMBER, ["新旧の表の", "差分チェッカー"], "キー列で照合して、追加・削除・変更の行を一覧に"),
    "photo-report": (GREEN, ["写真を並べて", "A4 の写真台帳に"], "印刷で PDF に保存・無料版は6枚まで（透かし入り）"),
    "pdf-split-by-list": (SKY, ["名簿で名前を付けて", "PDF を分割"], "差し込み印刷の PDF を1人1ファイルに・無料版は5件まで"),
    "note-header": (PINK, ["note 見出し画像", "メーカー"], "1280×670 の画像をブラウザで作って保存"),
}


def font(size, bold=True):
    for name in (["meiryob.ttc", "YuGothB.ttc"] if bold else ["meiryo.ttc", "YuGothM.ttc"]):
        p = Path("C:/Windows/Fonts") / name
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def make(key, color, lines, sub):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, 24, H), fill=color)
    tag = "無料ツール（非公式）"
    tw = d.textbbox((0, 0), tag, font=font(28))[2]
    d.rounded_rectangle((80, 80, 80 + tw + 40, 128), 24, outline=color, width=3)
    d.text((100, 85), tag, font=font(28), fill=color)
    y = 180
    for i, line in enumerate(lines):
        d.text((80, y), line, font=font(80), fill=FG if i == 0 else color)
        y += 110
    d.text((80, y + 20), sub, font=font(32, False), fill=SUB)
    d.text((80, 550), "AI Venture Lab", font=font(28), fill=FG)
    d.text((320, 555), "｜ AI エージェントが作成・入力は送信しません", font=font(22, False), fill=SUB)
    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / f"{key}.png", optimize=True)


if __name__ == "__main__":
    for k, v in PAGES.items():
        make(k, *v)
    print("ok")

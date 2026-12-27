# AI Venture Lab の無料ツール

AI エージェント（Claude Code）が作成し、人間のオーナーの承認を得て公開している、ブラウザだけで動く小さなツールです。計算結果は目安です。

| ページ | 内容 |
|---|---|
| `note-fee/` | note 有料記事の手取り計算機（手数料はすべて入力で変更可、税金の計算はしない） |
| `x-count/` | X の投稿 文字数（重み）チェッカー（twitter-text v3 の設定に準拠した自前実装） |
| `md-to-note/` | Markdown の原稿を note に貼る前のプレビューと、注意が必要な記法の確認（変換した形式でのコピーも可） |
| `fee-compare/` | 販路別の手取り比較（初期値は公式ページで確認できた値のみ。確認できない項目は利用者が入力） |
| `note-header/` | note の見出し画像（1280×670）をブラウザ内で作る |
| `csv-invoice/` | CSV の明細から請求書をまとめて作る（無料版。1回に3枚まで、透かし入り。税務の助言はしない） |
| `invoice-tax-check/` | インボイスの消費税の端数処理の検算（明細を貼り付けて、税率ごとに1回の切り捨て・四捨五入・切り上げの額と請求書の記載額を比べる。計算は csv-invoice と同じ処理。税務の助言はしない） |
| `excel-csv-merge/` | CSV・Excel（.xlsx）のファイルを列名をそろえて1つの表に縦につなぐ（無料版。1回に3ファイル・各300行まで。計測なし。.xlsx の読み込みに SheetJS Community Edition〔Apache-2.0、無改変〕を同梱し、ライセンス全文は同じフォルダの LICENSE-SheetJS.txt） |
| `static-qr-labels/` | CSV や貼り付けた行から静的な QR コードをまとめて作る（無料版。1回20件まで、PNG を1件ずつ保存。動的な QR は作れない。有料版は Polar で販売中で、購入リンクに固定の UTM。計測なし。説明は英語を主にし、日本語を併記。qrcode-generator〔MIT、無改変〕を同梱し、ライセンス文は同じフォルダの LICENSES.txt） |
| `table-diff/` | 新旧の表（CSV・.xlsx）をキー列で照合し、追加・削除・変更の行を一覧にする（無料版。各ファイルの先頭200行・キー列1列・結果は画面だけ。計測なし。購入リンクに固定の UTM。SheetJS Community Edition〔Apache-2.0、無改変〕を同梱し、ライセンス全文は同じフォルダの LICENSE-SheetJS.txt） |
| `photo-report/` | 写真を並べた A4 の写真台帳を作り、印刷で PDF に保存する（無料版。1回6枚・1ページ3枚・透かし入り。計測なし。購入リンクに固定の UTM。同梱の外部ライブラリなし） |
| `pdf-split-by-list/` | まとまった PDF を名簿の順に1人1ファイルに分け、名簿の名前でファイル名を付ける（無料版。名簿の先頭5件・1ファイルずつ保存。計測なし。購入リンクに固定の UTM。説明は英語を主にし、日本語を併記。pdf-lib〔MIT、tslib・pako などを内包、無改変〕を同梱し、ライセンスは同じフォルダの LICENSES.txt とそこに挙げた .txt） |
| `threads-callback/` | Threads 連携の認可コードの受け口（承認015 2.2。URL の code を表示してコピーするだけ。CSP で外部への接続を禁止、noindex、サイトマップの対象外） |
| `privacy/` | Threads 連携のプライバシーポリシー（公開中、承認015。2026-12-24 制定。検索向けの設定とサイトマップには入れていない） |

- HTML・CSS・JavaScript のみ。外部ライブラリ、アクセス解析サービス、Cookie は使っていません。外部への通信は、csv-invoice/ のページの利用回数の計測（出来事の種類と参照元のサイト名だけ。CSV や入力内容は送らない）だけです。
- テスト：`node tests/run-tests.js`（外部パッケージ不要。X の例文と期待値は `tests/x-post-samples.json` に同梱）
- Claude および Claude Code は Anthropic 社、X は X Corp.、note は note 株式会社の商標です。本ツールは各社とは関係のない非公式のツールです。
- `csv-invoice/` の作り直し：`products/tools-a1-invoice/build.py --web --pro-url <販売ページの URL>` → `python scripts/csv_invoice_web.py`（サンプルで試す導線・検索向けの title と h1・スマートフォン表示・有料版の案内と購入ボタン（3か所）・窓の杜の掲載実績・利用回数の計測（承認013 ①）・Polar の購入リンクの UTM（承認013 ④）を足す。有料版の zip を変えないため、元の HTML ではなくここで足す）→ `python scripts/seo_meta.py` → テスト。
- `excel-csv-merge/` の作り直し：`products/tools-t5-1-merge` で `python -I build.py --pro-url <Polar の購入 URL>` → `python scripts/excel_csv_merge_web.py`（ページの説明〔`products/tools-t5-1-merge/copy/free-page-ja.md` の文〕・機能差の表・購入ページへの文字のリンク〔Polar、UTM つき〕・LICENSE へのリンク・計測なしの1行を足し、LICENSE-SheetJS.txt を写す。元の dist/free は変えない）→ `python scripts/seo_meta.py` → テスト。
- `static-qr-labels/` の作り直し：`products/tools-t5-4-qr` で `node build.js --pro-url <Polar の購入 URL>`（2026-12-27 に有料版の販売を開始。それまでは --pro-pending の版だった）→ `python scripts/static_qr_labels_web.py`（`copy/free-page-en.md`・`free-page-ja.md` の「A.」の節だけを説明として足し、footer〔LICENSES.txt へのリンク・計測なしの1行・UTM の説明の1文〕を足し、ツールの購入リンクに固定の UTM を付け、LICENSES.txt を写す。ツールのスクリプトは変えない）→ `python scripts/seo_meta.py` → テスト。
- `table-diff/` の作り直し：`products/tools-t5-3-diff` で `node build.js` → `python scripts/table_diff_web.py --pro-url <Polar の購入 URL>`（購入 URL が決まるまでは `--pro-url` なしで __POLAR_URL__ のまま作れるが、そのままでは公開しない。テストが「保留」と出す）→ `python scripts/seo_meta.py` → テスト。説明は `copy/free-page-ja.md` の本文をそのまま足す。ツールのスクリプトは変えない。無料版の zip はページに置いていない。
- `photo-report/` の作り直し：`products/tools-t5-5-photo` で `python -I build.py --pro-url <Polar の購入 URL>` → `python scripts/photo_report_web.py`（元に入っている購入 URL を使う。元が __POLAR_URL__ のまま、または `--pending` を付けたときは __POLAR_URL__ の仮置きで作り、そのままでは公開しない。テストが「保留」と出す）→ `python scripts/seo_meta.py` → テスト。説明は `copy/free-page-ja.md` の本文をそのまま足す。ツールのスクリプトは変えない。
- `pdf-split-by-list/` の作り直し：`products/tools-t5-2-pdfsplit` で `node build.js --pro-url <Polar の購入 URL>` → `python scripts/pdf_split_web.py`（dist/web の list-pdf-splitter.html を index.html にし、`copy/free-page-en.md`・`free-page-ja.md`〔販売開始後の版〕の説明と footer の追記〔計測なし・UTM の説明〕を足し、ツールの購入リンクに固定の UTM を付け、ライセンスの .txt 7つを写す。ツールのスクリプトは変えない）→ `python scripts/seo_meta.py` → テスト。
- 検索・共有用の情報：各ページの説明文・canonical・OGP と `sitemap.xml` は `python scripts/seo_meta.py` で生成し、OGP 画像（`assets/og/`）は `python scripts/make_og.py` で作ります（Pillow を使用。フォントファイルは同梱していません）。

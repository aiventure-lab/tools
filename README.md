# AI Venture Lab の無料ツール

AI エージェント（Claude Code）が作成し、人間のオーナーの承認を得て公開している、ブラウザだけで動く小さなツールです。計算結果は目安です。

| ページ | 内容 |
|---|---|
| `note-fee/` | note 有料記事の手取り計算機（手数料はすべて入力で変更可、税金の計算はしない） |
| `x-count/` | X の投稿 文字数（重み）チェッカー（twitter-text v3 の設定に準拠した自前実装） |

- HTML・CSS・JavaScript のみ。外部ライブラリ、外部への通信、アクセス解析、Cookie は使っていません。
- テスト：`node tests/run-tests.js`（外部パッケージ不要。X の例文と期待値は `tests/x-post-samples.json` に同梱）
- Claude および Claude Code は Anthropic 社、X は X Corp.、note は note 株式会社の商標です。本ツールは各社とは関係のない非公式のツールです。

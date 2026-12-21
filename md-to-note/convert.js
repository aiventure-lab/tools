// Markdown を note のエディタに貼り付けやすい HTML に変換する（外部ライブラリを使わない自前実装）
// note の見出しは「大見出し」「小見出し」の2段階なので、# と ## は h2、### 以下は h3 にまとめる
(function (root) {
  "use strict";

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // 行内の記法を変換する。warn には注意メッセージを追加する
  function inline(text, warn) {
    let s = esc(text);
    // 画像は貼り付けで取り込まれないおそれがあるため（当社では未確認）、代替テキストだけ残して注意を出す
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt) => { warn.add("画像（![...](...)）は、貼り付けでは取り込まれないおそれがあります（当社では未確認）。代替テキストだけ残しました。note のエディタで画像を挿入してください。"); return alt; });
    // インラインコードは note で装飾されないことがあるため、記号を外して文字だけ残す
    s = s.replace(/`([^`]+)`/g, (_, c) => { warn.add("インラインコード（`...`）は記号を外して通常の文字にしました。"); return c; });
    // リンクは http(s) のものだけ有効にする（javascript: などを通さないため）
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
    s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => "<strong>" + (a || b) + "</strong>");
    // 斜体は note での表示を確認できていないため、記号を外す（当社では未確認）
    s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, (_, p, t) => { warn.add("斜体（*...*）は記号を外しました（note での表示は当社では未確認）。"); return p + t; });
    return s;
  }

  /**
   * Markdown を変換する。
   * @returns {{html: string, warnings: string[]}}
   */
  function mdToNote(md) {
    const lines = md.replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    const warn = new Set();
    let i = 0;
    while (i < lines.length) {
      const ln = lines[i];
      const fence = ln.match(/^\s*(`{3,}|~{3,})/);
      if (fence) {
        // コードブロック：閉じる記号まで、中身はそのまま（エスケープのみ）
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence[1])) buf.push(lines[i++]);
        i++;
        out.push("<pre><code>" + esc(buf.join("\n")) + "</code></pre>");
        continue;
      }
      if (/^\s*$/.test(ln)) { i++; continue; }
      let m;
      if ((m = ln.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/))) {
        const tag = m[1].length <= 2 ? "h2" : "h3";
        if (m[1].length > 3) warn.add("#### 以下の見出しは、note の小見出しにまとめました。");
        out.push(`<${tag}>${inline(m[2], warn)}</${tag}>`);
        i++; continue;
      }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(ln)) { out.push("<hr>"); i++; continue; }
      if (/^\s*>/.test(ln)) {
        const buf = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(inline(lines[i++].replace(/^\s*>\s?/, ""), warn));
        out.push("<blockquote><p>" + buf.filter((x) => x !== "").join("<br>") + "</p></blockquote>");
        continue;
      }
      const isUl = (s) => /^\s*[-*+]\s+/.test(s);
      const isOl = (s) => /^\s*\d+[.)]\s+/.test(s);
      if (isUl(ln) || isOl(ln)) {
        const ordered = isOl(ln);
        const test = ordered ? isOl : isUl;
        const items = [];
        while (i < lines.length && test(lines[i])) {
          // 入れ子のリストは note で崩れやすいため、平らにして注意を出す
          if (/^\s{2,}/.test(lines[i])) warn.add("入れ子の箇条書きは、1段の箇条書きにしました。");
          items.push("<li>" + inline(lines[i++].replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ""), warn) + "</li>");
        }
        out.push(ordered ? "<ol>" + items.join("") + "</ol>" : "<ul>" + items.join("") + "</ul>");
        continue;
      }
      if (/^\s*\|/.test(ln) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        // 表は貼り付けで崩れるおそれがあるため（当社では未確認）、文字のまま残す
        warn.add("表は、貼り付けで崩れるおそれがあるため（当社では未確認）、文字のまま残しました。箇条書きなどへの書き換えを検討してください。");
        while (i < lines.length && /^\s*\|/.test(lines[i])) out.push("<p>" + esc(lines[i++]) + "</p>");
        continue;
      }
      // 通常の行：note-001 以来の当社の入稿方法に合わせ、1行を1段落にする
      out.push("<p>" + inline(ln, warn) + "</p>");
      i++;
    }
    return { html: out.join("\n"), warnings: [...warn] };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { mdToNote };
  else root.mdToNote = mdToNote;
})(this);

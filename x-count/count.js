// X の投稿の文字数（重み）を数える。twitter-text v3 の設定に準拠した自前実装（ライブラリは同梱していない）
(function (root) {
  "use strict";

  const MAX = 280;
  const URL_WEIGHT = 23;
  // 重み1になるコードポイントの範囲（twitter-text v3 の ranges）。それ以外は重み2
  const LIGHT_RANGES = [[0x0000, 0x10ff], [0x2000, 0x200d], [0x2010, 0x201f], [0x2032, 0x2037]];
  // URL は http:// か https:// で始まるものだけを対象にする。空白と全角文字（日本語の句読点を含む）で区切る
  const URL_RE = /https?:\/\/[^\s\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]+/g;
  // 絵文字のまとまり（ZWJ 結合・肌の色・異体字セレクタ・国旗・キーキャップを含む）の判定
  const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;

  function cpWeight(cp) {
    for (const [a, b] of LIGHT_RANGES) if (cp >= a && cp <= b) return 1;
    return 2;
  }

  // 書記素（見た目の1文字）に分割する。Intl.Segmenter がない古い環境ではコードポイント単位にする
  function graphemes(s) {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      return Array.from(new Intl.Segmenter("ja", { granularity: "grapheme" }).segment(s), (x) => x.segment);
    }
    return Array.from(s);
  }

  function weightOfPlain(s) {
    let w = 0;
    for (const g of graphemes(s)) {
      if (EMOJI_RE.test(g)) { w += 2; continue; } // 絵文字は1まとまりで重み2
      for (const ch of g) w += cpWeight(ch.codePointAt(0));
    }
    return w;
  }

  /** 投稿文の重みを返す。数える前に NFC で正規化する */
  function countWeight(text) {
    const s = text.normalize("NFC");
    let w = 0, last = 0, urls = 0;
    for (const m of s.matchAll(URL_RE)) {
      w += weightOfPlain(s.slice(last, m.index)) + URL_WEIGHT;
      last = m.index + m[0].length;
      urls++;
    }
    w += weightOfPlain(s.slice(last));
    return { weight: w, max: MAX, remaining: MAX - w, over: w > MAX, urls: urls };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { countWeight };
  else root.countWeight = countWeight;
})(this);

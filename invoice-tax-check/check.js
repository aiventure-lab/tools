// インボイスの消費税 端数処理の検算（ブラウザと Node の両方で使う。外部ライブラリ・外部への通信なし）
// - 貼り付けた明細を読み、税率ごとに合計し、消費税額を「請求書ごと・税率ごとに1回」端数処理した額を3つの方法で出す
// - 請求書に書かれた消費税額と比べ、どの方法と一致するか、明細ごとに端数処理した合計（認められない計算）と一致していないかを示す
// 計算の部分（toNumber・parseTaxRate・roundBy・computeTotals）は CSV 一括請求書メーカー（csv-invoice/）の中核の処理と同じ文面にしている。
// 書き換えるときは両方をそろえること（tests/run-tests.js で文面と計算結果が同じかを確かめている）
(function (root) {
  "use strict";

  // ---------- ここから csv-invoice と同じ（products/tools-a1-invoice/core.js の写し） ----------
  function toNumber(v) {
    let s = String(v == null ? "" : v).trim();
    s = s.replace(/[０-９．，－]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
    s = s.replace(/[,，\s]|円|¥|￥/g, "");
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return Number(s);
  }
  function parseTaxRate(v) {
    const s = String(v == null ? "" : v).replace(/[％%]/g, "").replace(/軽減|軽/g, "").trim();
    const n = toNumber(s);
    return n === 10 || n === 8 ? n : NaN;
  }
  function roundBy(x, mode) {
    const e = 1e-9; // 浮動小数点の誤差で端数が変わらないようにする
    if (mode === "floor") return x >= 0 ? Math.floor(x + e) : -Math.floor(-x + e);
    if (mode === "ceil") return x >= 0 ? Math.ceil(x - e) : -Math.ceil(-x - e);
    return x >= 0 ? Math.round(x + e) : -Math.round(-x + e);
  }
  function computeTotals(lines, st) {
    const byRate = {};
    for (const l of lines) byRate[l.rate] = (byRate[l.rate] || 0) + l.amount;
    const rates = Object.keys(byRate).map(Number).sort((a, b) => b - a);
    const breakdown = rates.map((rate) => {
      const base = byRate[rate];
      const tax = st.priceBasis === "inclusive" ? roundBy((base * rate) / (100 + rate), st.rounding) : roundBy((base * rate) / 100, st.rounding);
      // exclusive：base は税抜の合計／inclusive：base は税込の合計
      return st.priceBasis === "inclusive"
        ? { rate, taxIncluded: base, taxExcluded: base - tax, tax }
        : { rate, taxExcluded: base, tax, taxIncluded: base + tax };
    });
    const total = breakdown.reduce((a, b) => a + b.taxIncluded, 0);
    const taxTotal = breakdown.reduce((a, b) => a + b.tax, 0);
    return { breakdown, total, taxTotal };
  }
  // ---------- ここまで csv-invoice と同じ ----------

  const MODES = [
    { id: "floor", label: "切り捨て" },
    { id: "round", label: "四捨五入" },
    { id: "ceil", label: "切り上げ" },
  ];
  const MAX_LINES = 2000; // 貼り付けの上限（ブラウザが固まらないように）
  const MAX_ABS = 1e12;   // 1行の金額の上限（これを超えると浮動小数点で1円の精度が保てなくなるおそれがある）

  /** 請求書でよく使う書き方（▲1,000・△500・全角や数学記号のマイナス）を、toNumber が読める形にそろえる */
  function num(v) {
    const s = String(v == null ? "" : v).trim().replace(/^[▲△]\s*/, "-").replace(/^[\u2212\u2010-\u2015\uFE63]/, "-");
    return toNumber(s);
  }

  /** 1行を列に分ける。タブ（Excel から貼り付け）＞空白＞カンマの順で区切りを選ぶ。
   *  カンマは「1,000」の桁区切りと区別できないため、タブも空白もない行だけで使う */
  function splitCells(line) {
    let cells;
    if (line.includes("\t")) cells = line.split("\t");
    else if (/[ \u3000]/.test(line.trim())) cells = line.trim().split(/[ \u3000]+/);
    else cells = line.split(",");
    return cells.map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim()).filter((c) => c !== "");
  }

  /**
   * 貼り付けた明細を読む。1行＝1明細。列は「品目（省略可）・金額・税率」または「品目（省略可）・数量・単価・税率」。
   * 税率は行の最後の列。値引きはマイナスの金額で入れる（その値引きが対象とする税率の列を付ける）。
   * @returns {{lines: {line:number, item:string, qty:number|null, unitPrice:number|null, amount:number, rate:number}[], errors: {line:number, message:string}[], skipped: number[]}}
   */
  function parseLines(text) {
    const rows = String(text == null ? "" : text).replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
    const lines = [], errors = [], skipped = [];
    let nonEmpty = 0;
    for (let i = 0; i < rows.length; i++) {
      const lineNo = i + 1;
      const cells = splitCells(rows[i]);
      if (!cells.length) continue;
      nonEmpty++;
      if (nonEmpty > MAX_LINES) { errors.push({ line: lineNo, message: `一度に検算できるのは ${MAX_LINES} 行までです` }); break; }
      const rate = parseTaxRate(cells[cells.length - 1].replace(/[※*＊★]/g, ""));
      // 数値として読める列の数（見出しの行かどうかの判断に使う）
      const numCount = cells.filter((c) => !Number.isNaN(num(c))).length;
      if (Number.isNaN(rate)) {
        // 最初の行に数値が1つもなければ見出しとみなして読み飛ばす
        if (!lines.length && !errors.length && numCount === 0) { skipped.push(lineNo); continue; }
        errors.push({ line: lineNo, message: `税率は行の最後の列に 10 か 8 で入れてください（「${cells[cells.length - 1]}」は読めません）` });
        continue;
      }
      // 税率の手前から、数値の列を最大2つ（数量・単価、または金額）取る
      const nums = [];
      let j = cells.length - 2;
      while (j >= 0 && nums.length < 2 && !Number.isNaN(num(cells[j]))) { nums.unshift(num(cells[j])); j--; }
      if (!nums.length) { errors.push({ line: lineNo, message: "税率の手前に金額（または数量と単価）がありません" }); continue; }
      const item = cells.slice(0, j + 1).join(" ");
      const qty = nums.length === 2 ? nums[0] : null, unitPrice = nums.length === 2 ? nums[1] : null;
      const raw = nums.length === 2 ? qty * unitPrice : nums[0];
      if (Math.abs(raw) > MAX_ABS) { errors.push({ line: lineNo, message: "金額が大きすぎます（1兆円以下で入れてください）" }); continue; }
      // 明細の金額に1円未満が出る行は受け付けない（csv-invoice と同じ。明細では丸めず、端数処理は消費税額の1回だけにするため）
      if (Math.abs(raw - Math.round(raw)) > 1e-9) {
        errors.push({ line: lineNo, message: nums.length === 2 ? `金額（${qty}×${unitPrice}）に1円未満の端数が出ます。請求書に書かれた金額を入れてください` : `金額（${nums[0]}）に1円未満の端数があります。請求書に書かれた金額を入れてください` });
        continue;
      }
      lines.push({ line: lineNo, item, qty, unitPrice, amount: Math.round(raw), rate });
    }
    return { lines, errors, skipped };
  }

  /** 請求書に書かれた消費税額の欄を読む。空なら null、読めなければ NaN */
  function parseStated(v) {
    if (String(v == null ? "" : v).trim() === "") return null;
    const n = num(v);
    return Number.isInteger(n) ? n : NaN;
  }

  /**
   * 検算する。
   * @param {string} text 貼り付けた明細
   * @param {{priceBasis?: "exclusive"|"inclusive", stated?: Object<string, string|number>}} opts stated は税率ごとの請求書の記載額（例：{10: "1,000", 8: ""}）
   */
  function checkInvoice(text, opts = {}) {
    const priceBasis = opts.priceBasis === "inclusive" ? "inclusive" : "exclusive";
    const parsed = parseLines(text);
    const errors = parsed.errors.slice();
    const stated = {};
    for (const r of [10, 8]) {
      const v = parseStated(opts.stated && opts.stated[r]);
      if (Number.isNaN(v)) errors.push({ line: 0, message: `${r}% の消費税額（請求書の記載）は整数の円で入れてください` });
      else stated[r] = v;
    }
    // 1行でも誤りがあれば検算しない（誤った合計で「一致」と表示しないため）
    if (errors.length) return { ok: false, errors, lines: parsed.lines, skipped: parsed.skipped, rates: [] };
    if (!parsed.lines.length) return { ok: false, errors: [{ line: 0, message: "明細を1行以上貼り付けてください" }], lines: [], skipped: parsed.skipped, rates: [] };

    // 方法ごとに、csv-invoice と同じ computeTotals で計算する
    const byMode = {};
    for (const m of MODES) byMode[m.id] = computeTotals(parsed.lines, { priceBasis, rounding: m.id });
    // 税率ごとの合計が負になる場合は検算しない（csv-invoice と同じ扱い。返品・値引きの返還インボイスは対象外）
    const neg = byMode.floor.breakdown.filter((b) => (priceBasis === "inclusive" ? b.taxIncluded : b.taxExcluded) < 0);
    if (neg.length) return { ok: false, errors: [{ line: 0, message: `${neg.map((b) => b.rate + "%").join("・")} の合計が負の値です（返品・値引きの返還インボイスは、このツールの対象外です）` }], lines: parsed.lines, skipped: parsed.skipped, rates: [] };
    const present = byMode.floor.breakdown.map((b) => b.rate);
    const rates = present.map((rate) => {
      const pick = (id) => byMode[id].breakdown.find((b) => b.rate === rate);
      const own = parsed.lines.filter((l) => l.rate === rate);
      const base = own.reduce((a, l) => a + l.amount, 0);
      const exact = priceBasis === "inclusive" ? (base * rate) / (100 + rate) : (base * rate) / 100;
      const once = {}, perLine = {};
      for (const m of MODES) {
        once[m.id] = pick(m.id).tax;
        // 認められない計算（明細ごとに端数処理して合計）。記載額がこれと一致していないかを見るためだけに出す
        perLine[m.id] = own.reduce((a, l) => a + roundBy(priceBasis === "inclusive" ? (l.amount * rate) / (100 + rate) : (l.amount * rate) / 100, m.id), 0);
      }
      const s = stated[rate];
      let verdict;
      if (s == null) verdict = { kind: "none" };
      else {
        const match = MODES.filter((m) => once[m.id] === s).map((m) => m.id);
        const perLineMatch = MODES.filter((m) => perLine[m.id] === s).map((m) => m.id);
        if (match.length) verdict = { kind: "match", modes: match };
        else if (perLineMatch.length) verdict = { kind: "perLine", modes: perLineMatch, diff: s - once[perLineMatch[0]] };
        else verdict = { kind: "mismatch", diff: s - once.floor };
      }
      return { rate, base, exact, once, perLine, stated: s, verdict, count: own.length, hasNegative: own.some((l) => l.amount < 0) };
    });
    // 明細にない税率の記載額が入っていたら知らせる（どの明細とも比べられないため）
    const notes = [];
    for (const r of [10, 8]) if (stated[r] != null && !present.includes(r)) notes.push(`${r}% の明細がないため、${r}% の記載額とは比べられません`);
    return { ok: true, errors: [], lines: parsed.lines, skipped: parsed.skipped, rates, notes, priceBasis, totals: byMode };
  }

  /** 結果の判定を1文にする（画面の表示とテストで同じ文を使う） */
  function verdictText(r) {
    const label = (ids) => ids.map((id) => MODES.find((m) => m.id === id).label).join("・");
    const yen = (n) => (n > 0 ? "+" : "") + n.toLocaleString("ja-JP") + "円";
    switch (r.verdict.kind) {
      case "none": return "請求書の記載額が未入力です";
      case "match": return `一致：税率ごとに1回の${label(r.verdict.modes)}の額と同じです`;
      case "perLine": return `注意：明細ごとに端数処理（${label(r.verdict.modes)}）して合計した額と同じです（税率ごとに1回・${label(r.verdict.modes.slice(0, 1))}の額との差 ${yen(r.verdict.diff)}）`;
      default: return `不一致：どの方法の額とも違います（切り捨ての額との差 ${yen(r.verdict.diff)}）`;
    }
  }

  const api = { MODES, MAX_LINES, toNumber, parseTaxRate, roundBy, computeTotals, num, splitCells, parseLines, parseStated, checkInvoice, verdictText };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.InvoiceTaxCheck = api;
})(this);

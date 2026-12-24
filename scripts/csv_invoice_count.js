  // 利用回数の計測（承認013 ①）。送るのは「出来事の名前・ページ名・参照元のホスト名」だけ。
  // CSV の中身・ファイル名・行数・入力欄の値は、この処理では読まない（読まなければ送れない）。Cookie・保存領域も使わない。
  // 社内の点検では、URL の末尾に #nocount を付けて開く（何も送らない）。
  (function () {
    "use strict";
    var ENDPOINT = "https://aivl-count.aiventurelab-2026.workers.dev/e";
    // 参照元はホスト名だけ（パス・クエリ・検索語句は取り出さない）。参照元がなければ空（Worker が direct にする）
    var ref = "";
    try { ref = new URL(document.referrer).hostname; } catch (e) { ref = ""; }
    function count(name) {
      // 計測の失敗でツールを止めない。本文なしの POST なので、プリフライトは起きない
      try {
        if (location.hash === "#nocount" || !navigator.sendBeacon) return;
        navigator.sendBeacon(ENDPOINT + "?n=" + name + "&p=csv-invoice&r=" + encodeURIComponent(ref));
      } catch (e) {}
    }
    var byId = function (id) { return document.getElementById(id); };
    count("pv");
    byId("trySample").addEventListener("click", function () { count("sample"); });
    // 文字コードを変えたときの読み直し（スクリプトが起こす change）は数えない。ファイルは「選ばれているか」だけを見る
    byId("csv").addEventListener("change", function (e) { if (e && e.isTrusted && byId("csv").files[0]) count("own_csv"); });
    byId("print").addEventListener("click", function () { count("print"); });
    // 購入ボタン（a.buy）は、リンク先のホスト名だけで BOOTH か Polar かを決める
    document.addEventListener("click", function (e) {
      var a = e && e.target && e.target.closest ? e.target.closest("a.buy") : null;
      if (!a) return;
      var host = "";
      try { host = new URL(a.href).hostname; } catch (err) { host = ""; }
      if (host === "booth.pm" || host.slice(-9) === ".booth.pm") count("buy_booth");
      else if (host === "buy.polar.sh") count("buy_polar");
    });
    // 3枚の上限：上限の案内（#limitBuy）が表示に変わったときに、ページを開いている間で1回だけ数える
    var limitSent = false;
    if (typeof MutationObserver === "function") {
      new MutationObserver(function () {
        if (!limitSent && !byId("limitBuy").hidden) { limitSent = true; count("limit"); }
      }).observe(byId("limitBuy"), { attributes: true, attributeFilter: ["hidden"] });
    }
  })();

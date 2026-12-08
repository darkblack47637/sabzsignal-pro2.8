// SabzSignal Pro v2.8.0 | TradingView bridge | sabztraders
(function () {
  "use strict";

  if (window.SABZSIGNAL_TV_BRIDGE_280) {
    return;
  }

  window.SABZSIGNAL_TV_BRIDGE_280 = true;

  const VERSION = "2.8.0";
  const TV_CONFIG =
    (window.ASP_CONFIG && window.ASP_CONFIG.tradingView) ||
    {};

  const MAX_CANDLES = Math.max(
    100,
    Number(TV_CONFIG.maxCachedCandles || 1000)
  );

  const PUSH_INTERVAL_MS = Math.max(
    100,
    Number(TV_CONFIG.pushIntervalMs || 250)
  );

  const candlesByTime = new Map();

  let symbol = "TV";
  let tfSeconds = 60;
  let lastContextKey = "";
  let lastPushedHash = "";
  let pushTimer = null;
  let lastDataAt = 0;

  function log() {
    try {
      console.log.apply(
        console,
        ["[SabzSignal][TV]"].concat(
          Array.prototype.slice.call(arguments)
        )
      );
    } catch (error) {}
  }

  function warn() {
    try {
      console.warn.apply(
        console,
        ["[SabzSignal][TV]"].concat(
          Array.prototype.slice.call(arguments)
        )
      );
    } catch (error) {}
  }

  function fin(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number)
      ? number
      : fallback;
  }

  function normSymbol(value) {
    return String(value || "")
      .trim()
      .replace(/\s+/g, " ")
      .replace(/^.*?:/, "")
      .toUpperCase() || "TV";
  }

  function validCandle(candle) {
    return (
      candle &&
      Number.isFinite(candle.time) &&
      Number.isFinite(candle.open) &&
      Number.isFinite(candle.high) &&
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.close) &&
      candle.time > 0 &&
      candle.high >= candle.low
    );
  }

  function normalizeTime(rawTime) {
    let time = fin(rawTime, 0);

    if (time > 1000000000000) {
      time = Math.floor(time / 1000);
    }

    if (time > 10000000000) {
      time = Math.floor(time / 1000);
    }

    return Math.floor(time);
  }

  function normalizeCandleFromValues(values) {
    if (!Array.isArray(values) || values.length < 5) {
      return null;
    }

    const candle = {
      time: normalizeTime(values[0]),
      open: fin(values[1], NaN),
      high: fin(values[2], NaN),
      low: fin(values[3], NaN),
      close: fin(values[4], NaN),
      volume: fin(values[5], 0)
    };

    if (!validCandle(candle)) {
      return null;
    }

    if (candle.high < Math.max(candle.open, candle.close)) {
      candle.high = Math.max(candle.open, candle.close);
    }

    if (candle.low > Math.min(candle.open, candle.close)) {
      candle.low = Math.min(candle.open, candle.close);
    }

    return candle;
  }

  function getSortedCandles() {
    return Array.from(candlesByTime.values())
      .filter(validCandle)
      .sort((a, b) => a.time - b.time);
  }

  function trimCandles() {
    if (candlesByTime.size <= MAX_CANDLES) {
      return;
    }

    const sorted = getSortedCandles();
    const keep = sorted.slice(-MAX_CANDLES);

    candlesByTime.clear();

    for (const candle of keep) {
      candlesByTime.set(candle.time, candle);
    }
  }

  function inferTimeframeFromCandles(sortedCandles) {
    if (
      !Array.isArray(sortedCandles) ||
      sortedCandles.length < 3
    ) {
      return tfSeconds || 60;
    }

    const diffs = [];

    for (
      let index = 1;
      index < sortedCandles.length;
      index += 1
    ) {
      const diff =
        sortedCandles[index].time -
        sortedCandles[index - 1].time;

      if (diff > 0 && diff < 2678400) {
        diffs.push(diff);
      }
    }

    if (!diffs.length) {
      return tfSeconds || 60;
    }

    diffs.sort((a, b) => a - b);

    const median = diffs[Math.floor(diffs.length / 2)];
    const common = [
      1,
      5,
      10,
      15,
      30,
      60,
      120,
      180,
      300,
      600,
      900,
      1800,
      3600,
      7200,
      14400,
      86400,
      604800,
      2592000
    ];

    let best = median;
    let bestDistance = Infinity;

    for (const value of common) {
      const distance = Math.abs(value - median);

      if (distance < bestDistance) {
        best = value;
        bestDistance = distance;
      }
    }

    return Math.max(1, Math.round(best));
  }

  function parseTimeframeText(text) {
    const raw = String(text || "")
      .trim()
      .replace(/\s+/g, "")
      .toUpperCase();

    if (!raw) {
      return 0;
    }

    const match = raw.match(/^(\d+)?(S|SEC|M|MIN|H|D|W|MO)?$/);

    if (!match) {
      return 0;
    }

    const amount = Math.max(
      1,
      parseInt(match[1] || "1", 10)
    );

    const unit = match[2] || "M";

    if (unit === "S" || unit === "SEC") {
      return amount;
    }

    if (unit === "M" || unit === "MIN") {
      return amount * 60;
    }

    if (unit === "H") {
      return amount * 3600;
    }

    if (unit === "D") {
      return amount * 86400;
    }

    if (unit === "W") {
      return amount * 604800;
    }

    if (unit === "MO") {
      return amount * 2592000;
    }

    return 0;
  }

  function detectTimeframeFromDom() {
    const selectors = Array.isArray(TV_CONFIG.timeframeSelectors)
      ? TV_CONFIG.timeframeSelectors
      : [];

    const fallbackSelectors = [
      "[data-value][aria-checked='true']",
      "[data-value][aria-selected='true']",
      "button[aria-pressed='true']",
      "[data-name='time-intervals-dialog-item'][aria-checked='true']"
    ];

    const allSelectors = selectors.concat(fallbackSelectors);

    for (const selector of allSelectors) {
      try {
        const el = document.querySelector(selector);

        if (!el) {
          continue;
        }

        const value =
          el.getAttribute("data-value") ||
          el.getAttribute("aria-label") ||
          el.textContent ||
          "";

        const parsed = parseTimeframeText(value);

        if (parsed > 0) {
          return parsed;
        }
      } catch (error) {}
    }

    const titleParsed = parseTimeframeText(document.title || "");

    return titleParsed > 0 ? titleParsed : 0;
  }

  function detectSymbolFromDom() {
    const selectors = Array.isArray(TV_CONFIG.symbolSelectors)
      ? TV_CONFIG.symbolSelectors
      : [];

    const fallbackSelectors = [
      "[data-name='legend-source-title']",
      "[class*='legendSourceTitle']",
      "[class*='symbolTitle']",
      "[class*='tickerName']"
    ];

    const allSelectors = selectors.concat(fallbackSelectors);

    for (const selector of allSelectors) {
      try {
        const el = document.querySelector(selector);

        if (el && el.textContent.trim()) {
          return normSymbol(el.textContent.trim());
        }
      } catch (error) {}
    }

    const title = String(document.title || "").trim();

    if (title) {
      const first = title
        .split(/[,\-–|]/)[0]
        .trim();

      if (first) {
        return normSymbol(first);
      }
    }

    return symbol || "TV";
  }

  function updateSymbolFromResolvedMessage(msg) {
    const payload = Array.isArray(msg.p)
      ? msg.p
      : [];

    for (const item of payload) {
      if (!item || typeof item !== "object") {
        continue;
      }

      const candidate =
        item.pro_name ||
        item.full_name ||
        item.ticker ||
        item.name ||
        item.short_name ||
        "";

      if (candidate) {
        symbol = normSymbol(candidate);
        return;
      }
    }
  }

  function splitTradingViewFrames(raw) {
    const text = String(raw || "");

    if (!text) {
      return [];
    }

    const frames = [];
    let cursor = 0;

    while (cursor < text.length) {
      const markerIndex = text.indexOf("~m~", cursor);

      if (markerIndex < 0) {
        const rest = text.slice(cursor).trim();

        if (rest.startsWith("{")) {
          frames.push(rest);
        }

        break;
      }

      const lengthStart = markerIndex + 3;
      const lengthEnd = text.indexOf("~m~", lengthStart);

      if (lengthEnd < 0) {
        break;
      }

      const lengthText = text.slice(lengthStart, lengthEnd);
      const length = parseInt(lengthText, 10);
      const payloadStart = lengthEnd + 3;

      if (!Number.isFinite(length) || length < 0) {
        cursor = payloadStart;
        continue;
      }

      const payload = text.slice(
        payloadStart,
        payloadStart + length
      );

      if (payload) {
        frames.push(payload);
      }

      cursor = payloadStart + length;
    }

    if (!frames.length && text.trim().startsWith("{")) {
      frames.push(text.trim());
    }

    return frames;
  }

  function extractSeriesObjects(value, output) {
    if (!value || typeof value !== "object") {
      return;
    }

    if (
      Array.isArray(value.s) &&
      value.s.length &&
      value.s.some((row) => row && Array.isArray(row.v))
    ) {
      output.push(value);
      return;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        extractSeriesObjects(item, output);
      }

      return;
    }

    for (const child of Object.values(value)) {
      extractSeriesObjects(child, output);
    }
  }

  function chooseBestSeries(seriesObjects) {
    if (!Array.isArray(seriesObjects) || !seriesObjects.length) {
      return null;
    }

    let best = null;
    let bestScore = -Infinity;

    for (const seriesObject of seriesObjects) {
      const rows = Array.isArray(seriesObject.s)
        ? seriesObject.s
        : [];

      let validRows = 0;

      for (const row of rows) {
        const candle = normalizeCandleFromValues(
          row && row.v
        );

        if (candle) {
          validRows += 1;
        }
      }

      const node = String(
        seriesObject.node ||
        seriesObject.id ||
        ""
      ).toLowerCase();

      let score = validRows;

      if (node.includes("study")) {
        score -= 10000;
      }

      if (node.includes("symbol")) {
        score += 100;
      }

      if (score > bestScore) {
        bestScore = score;
        best = seriesObject;
      }
    }

    return best;
  }

  function upsertCandle(candle) {
    if (!validCandle(candle)) {
      return false;
    }

    const previous = candlesByTime.get(candle.time);

    if (
      previous &&
      previous.open === candle.open &&
      previous.high === candle.high &&
      previous.low === candle.low &&
      previous.close === candle.close &&
      previous.volume === candle.volume
    ) {
      return false;
    }

    candlesByTime.set(candle.time, candle);
    return true;
  }

  function handleTimescaleUpdate(msg) {
    const seriesObjects = [];

    extractSeriesObjects(
      Array.isArray(msg.p) ? msg.p : [],
      seriesObjects
    );

    const chosen = chooseBestSeries(seriesObjects);

    if (!chosen || !Array.isArray(chosen.s)) {
      return false;
    }

    let changed = false;

    for (const row of chosen.s) {
      const candle = normalizeCandleFromValues(
        row && row.v
      );

      if (candle && upsertCandle(candle)) {
        changed = true;
      }
    }

    if (changed) {
      trimCandles();
      lastDataAt = Date.now();
    }

    return changed;
  }

  function handleProtocolMessage(msg) {
    if (!msg || typeof msg !== "object") {
      return false;
    }

    const method = String(msg.m || "");

    if (
      method === "symbol_resolved" ||
      method === "resolve_symbol"
    ) {
      updateSymbolFromResolvedMessage(msg);
      return false;
    }

    if (
      method === "timescale_update" ||
      method === "du" ||
      method === "series_completed"
    ) {
      return handleTimescaleUpdate(msg);
    }

    return false;
  }

  function handleSocketText(text) {
    const frames = splitTradingViewFrames(text);

    if (!frames.length) {
      return;
    }

    let changed = false;

    for (const frame of frames) {
      if (!frame || !String(frame).trim().startsWith("{")) {
        continue;
      }

      try {
        const msg = JSON.parse(frame);

        if (handleProtocolMessage(msg)) {
          changed = true;
        }
      } catch (error) {}
    }

    if (changed) {
      schedulePush();
    }
  }

  function listenWebSocketFrames(fn) {
    window.addEventListener("message", (event) => {
      if (
        event.source !== window ||
        !event.data ||
        event.data.__asp !== true
      ) {
        return;
      }

      try {
        fn(event.data.data, event.data);
      } catch (error) {
        warn("WebSocket listener error", error);
      }
    });
  }

  function contextKey() {
    return `${normSymbol(symbol)}@${tfSeconds}`;
  }

  function maybeResetOnContextChange(nextSymbol, nextTf) {
    const nextKey = `${normSymbol(nextSymbol)}@${nextTf}`;

    if (!lastContextKey) {
      lastContextKey = nextKey;
      return;
    }

    if (nextKey === lastContextKey) {
      return;
    }

    candlesByTime.clear();
    lastPushedHash = "";
    lastContextKey = nextKey;

    log("context changed, candles reset", nextKey);
  }

  function makePushHash(candles) {
    if (!candles.length) {
      return "";
    }

    const last = candles[candles.length - 1];

    return [
      candles.length,
      last.time,
      last.open,
      last.high,
      last.low,
      last.close,
      symbol,
      tfSeconds
    ].join("|");
  }

  function push() {
    pushTimer = null;

    const sorted = getSortedCandles();

    if (!sorted.length) {
      return;
    }

    const domSymbol = detectSymbolFromDom();
    const domTf = detectTimeframeFromDom();

    const inferredTf = inferTimeframeFromCandles(sorted);

    const nextSymbol = domSymbol || symbol || "TV";
    const nextTf = domTf || inferredTf || tfSeconds || 60;

    maybeResetOnContextChange(nextSymbol, nextTf);

    symbol = normSymbol(nextSymbol);
    tfSeconds = Math.max(1, Math.round(nextTf));

    const freshSorted = getSortedCandles();

    if (!freshSorted.length) {
      return;
    }

    const hash = makePushHash(freshSorted);

    if (hash === lastPushedHash) {
      return;
    }

    lastPushedHash = hash;

    if (typeof window.ASP_ONDATA === "function") {
      try {
        window.ASP_ONDATA(
          freshSorted.slice(-MAX_CANDLES),
          tfSeconds,
          symbol
        );
      } catch (error) {
        warn("ASP_ONDATA failed", error);
      }
    }
  }

  function schedulePush() {
    if (pushTimer) {
      return;
    }

    pushTimer = setTimeout(
      push,
      PUSH_INTERVAL_MS
    );
  }

  async function noTrade() {
    return {
      ok: false,
      reason: "TV_NO_TRADE",
      message: "اجرای معامله در TradingView پشتیبانی نمی‌شود"
    };
  }

  async function noSwitch() {
    return {
      ok: false,
      reason: "TV_NO_SWITCH",
      message: "تعویض خودکار نماد در TradingView پشتیبانی نمی‌شود"
    };
  }

  window.ASP_TRADE = noTrade;
  window.ASP_SWITCH_SYMBOL = noSwitch;

  window.ASP_TV_DIAG = function () {
    const sorted = getSortedCandles();

    return {
      ok: true,
      version: VERSION,
      symbol,
      tfSeconds,
      candles: sorted.length,
      first: sorted[0] || null,
      last: sorted[sorted.length - 1] || null,
      lastDataAt,
      lastContextKey,
      lastPushedHash
    };
  };

  listenWebSocketFrames((text) => {
    handleSocketText(text);
  });

  setInterval(() => {
    if (candlesByTime.size) {
      schedulePush();
    }
  }, 2000);

  log("bridge v2.8.0 loaded");
})();
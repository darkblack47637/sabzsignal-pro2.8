// SabzSignal Pro v2.8.0 | Pocket Option bridge | sabztraders
(function () {
  "use strict";

  if (window.SABZSIGNAL_PO_BRIDGE_280) {
    return;
  }

  window.SABZSIGNAL_PO_BRIDGE_280 = true;

  if (!window.ASP_CONFIG || !window.ASP_CONFIG.pocketOption) {
    console.error("[SabzSignal] po-bridge: config missing");
    return;
  }

  const VERSION = "2.8.0";
  const PO = window.ASP_CONFIG.pocketOption;
  const AUTO = window.ASP_CONFIG.autoSwitch || {};
  const ERR = window.ASP_CONFIG.errors || {};

  const feeds = new Map();

  let currentSymbol = "";
  let currentFeedKey = "";
  let tfSeconds = 60;
  let pushTimer = null;
  let tradeBusy = false;
  let switchBusy = false;
  let lastSocketAt = 0;
  let lastPushHash = "";

  const DEBUG = (window.ASP_LAST_TRADE_DEBUG = {
    version: VERSION,
    steps: [],
    startedAt: 0,
    finishedAt: 0,
    result: null
  });

  function step(name, data) {
    const entry = {
      t: Date.now(),
      name,
      data: data === undefined ? null : data
    };

    DEBUG.steps.push(entry);

    if (DEBUG.steps.length > 100) {
      DEBUG.steps.splice(0, DEBUG.steps.length - 100);
    }

    try {
      console.log("[SabzSignal][PO]", name, data === undefined ? "" : data);
    } catch (error) {}
  }

  function warn() {
    try {
      console.warn.apply(
        console,
        ["[SabzSignal][PO]"].concat(Array.prototype.slice.call(arguments))
      );
    } catch (error) {}
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function fin(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number)
      ? number
      : fallback === undefined
        ? 0
        : fallback;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function toEn(value) {
    return String(value ?? "")
      .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
      .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
  }

  function parseNum(value) {
    const text = toEn(value)
      .replace(/,/g, "")
      .replace(/[^\d.-]/g, "");

    const number = Number(text);

    return Number.isFinite(number) ? number : NaN;
  }

  function normSymbol(value) {
    return String(value || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "")
      .replace(/[^A-Z0-9]/g, "") || "PO";
  }

  function visible(el) {
    if (!el || !el.isConnected) {
      return false;
    }

    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();

    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity) !== 0 &&
      rect.width > 1 &&
      rect.height > 1
    );
  }

  function enabled(el) {
    return !(
      el.disabled ||
      el.getAttribute("disabled") !== null ||
      el.getAttribute("aria-disabled") === "true" ||
      el.classList.contains("disabled")
    );
  }

  function qsa(selector, root) {
    if (!selector) {
      return [];
    }

    try {
      return Array.from((root || document).querySelectorAll(selector));
    } catch (error) {
      return [];
    }
  }

  function firstVisible(selector, root) {
    return qsa(selector, root).find((el) => visible(el) && enabled(el)) || null;
  }

  function clickReal(el) {
    if (!el) {
      return false;
    }

    try {
      el.scrollIntoView({
        block: "center",
        inline: "center",
        behavior: "instant"
      });
    } catch (error) {}

    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    const options = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: x,
      clientY: y,
      button: 0,
      buttons: 1
    };

    try {
      el.dispatchEvent(new PointerEvent("pointerdown", options));
      el.dispatchEvent(new MouseEvent("mousedown", options));
      el.dispatchEvent(new PointerEvent("pointerup", options));
      el.dispatchEvent(new MouseEvent("mouseup", options));
      el.dispatchEvent(new MouseEvent("click", options));
    } catch (error) {
      try {
        el.click();
      } catch (inner) {
        return false;
      }
    }

    return true;
  }

  function setNativeValue(input, value) {
    if (!input) {
      return false;
    }

    const stringValue = String(value);

    try {
      const proto = Object.getPrototypeOf(input);
      const descriptor = Object.getOwnPropertyDescriptor(proto, "value");

      if (descriptor && descriptor.set) {
        descriptor.set.call(input, stringValue);
      } else {
        input.value = stringValue;
      }

      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
      input.dispatchEvent(new Event("blur", { bubbles: true }));

      return true;
    } catch (error) {
      try {
        input.value = stringValue;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      } catch (inner) {
        return false;
      }
    }
  }

  function getText(el) {
    return el ? String(el.textContent || el.value || "").trim() : "";
  }

  function currentDisplaySymbol() {
    const el = firstVisible(PO.assetName);
    const text = getText(el);

    if (text) {
      return text;
    }

    const title = String(document.title || "").trim();

    return title ? title.split(/[|\-–]/)[0].trim() : "PO";
  }

  function detectTimeframeFromDom() {
    const active = firstVisible(PO.timeframeActive);
    const text = getText(active);
    const parsed = parseTimeText(text);

    if (parsed > 0) {
      return parsed;
    }

    return tfSeconds || 60;
  }

  function parseTimeText(value) {
    const raw = toEn(value)
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "");

    if (!raw) {
      return 0;
    }

    let match = raw.match(/(\d+):(\d+):(\d+)/);

    if (match) {
      return fin(match[1]) * 3600 + fin(match[2]) * 60 + fin(match[3]);
    }

    match = raw.match(/(\d+):(\d+)/);

    if (match) {
      return fin(match[1]) * 60 + fin(match[2]);
    }

    match = raw.match(/(\d+)(s|sec|ثانیه|ث)?/);

    if (match && /s|sec|ث/.test(raw)) {
      return Math.max(1, fin(match[1], 0));
    }

    match = raw.match(/(\d+)(m|min|دقیقه|د)?/);

    if (match && /m|min|د/.test(raw)) {
      return Math.max(1, fin(match[1], 0) * 60);
    }

    match = raw.match(/(\d+)(h|hour|ساعت|س)/);

    if (match) {
      return Math.max(1, fin(match[1], 0) * 3600);
    }

    return 0;
  }

  function feedKey(symbol, tf) {
    return `${normSymbol(symbol)}@${Math.max(1, Math.round(fin(tf, 60)))}`;
  }

  function getFeed(symbol, tf) {
    const key = feedKey(symbol, tf);

    if (!feeds.has(key)) {
      feeds.set(key, {
        key,
        symbol: String(symbol || "PO"),
        norm: normSymbol(symbol),
        tfSeconds: Math.max(1, Math.round(fin(tf, 60))),
        ticks: [],
        candles: new Map(),
        lastTickAt: 0,
        lastPrice: 0
      });
    }

    while (feeds.size > fin(PO.maxFeeds, 30)) {
      const firstKey = feeds.keys().next().value;
      feeds.delete(firstKey);
    }

    return feeds.get(key);
  }

  function normalizeTimestamp(value) {
    let ts = fin(value, 0);

    if (ts > 1000000000000) {
      ts = Math.floor(ts / 1000);
    }

    if (ts > 10000000000) {
      ts = Math.floor(ts / 1000);
    }

    if (ts < 1000000000) {
      ts = Math.floor(Date.now() / 1000);
    }

    return Math.floor(ts);
  }

  function addTick(symbol, time, price) {
    const realSymbol = String(symbol || currentDisplaySymbol() || "PO");
    const realTf = Math.max(1, Math.round(detectTimeframeFromDom() || tfSeconds || 60));
    const p = fin(price, NaN);

    if (!Number.isFinite(p) || p <= 0) {
      return false;
    }

    const ts = normalizeTimestamp(time);
    const feed = getFeed(realSymbol, realTf);
    const bucket = Math.floor(ts / realTf) * realTf;

    feed.lastTickAt = Date.now();
    feed.lastPrice = p;

    feed.ticks.push({
      time: ts,
      price: p
    });

    if (feed.ticks.length > fin(PO.maxTicksPerFeed, 30000)) {
      feed.ticks.splice(0, feed.ticks.length - fin(PO.maxTicksPerFeed, 30000));
    }

    let candle = feed.candles.get(bucket);

    if (!candle) {
      candle = {
        time: bucket,
        open: p,
        high: p,
        low: p,
        close: p,
        volume: 1
      };

      feed.candles.set(bucket, candle);
    } else {
      candle.high = Math.max(candle.high, p);
      candle.low = Math.min(candle.low, p);
      candle.close = p;
      candle.volume = fin(candle.volume, 0) + 1;
    }

    trimFeed(feed);

    currentSymbol = realSymbol;
    tfSeconds = realTf;
    currentFeedKey = feed.key;

    schedulePush();

    return true;
  }

  function addCandle(symbol, tf, candle) {
    if (!candle || typeof candle !== "object") {
      return false;
    }

    const realTf = Math.max(1, Math.round(fin(tf, tfSeconds || 60)));
    const price = fin(candle.close, NaN);
    const ts = normalizeTimestamp(candle.time || candle.timestamp || candle[0]);

    if (!Number.isFinite(price) || price <= 0 || !ts) {
      return false;
    }

    const open = fin(candle.open, price);
    const high = Math.max(fin(candle.high, price), open, price);
    const low = Math.min(fin(candle.low, price), open, price);

    const feed = getFeed(symbol || currentDisplaySymbol() || "PO", realTf);
    const bucket = Math.floor(ts / realTf) * realTf;

    feed.candles.set(bucket, {
      time: bucket,
      open,
      high,
      low,
      close: price,
      volume: fin(candle.volume, 0)
    });

    feed.lastTickAt = Date.now();
    feed.lastPrice = price;

    trimFeed(feed);

    currentSymbol = feed.symbol;
    tfSeconds = realTf;
    currentFeedKey = feed.key;

    schedulePush();

    return true;
  }

  function trimFeed(feed) {
    const maxCandles = fin(PO.maxSourceCandles, 2500);

    if (feed.candles.size <= maxCandles) {
      return;
    }

    const sorted = Array.from(feed.candles.entries())
      .sort((a, b) => a[0] - b[0]);

    const remove = sorted.slice(0, sorted.length - maxCandles);

    for (const [time] of remove) {
      feed.candles.delete(time);
    }
  }

  function sortedCandles(feed) {
    if (!feed) {
      return [];
    }

    return Array.from(feed.candles.values())
      .filter((c) => {
        return (
          c &&
          Number.isFinite(c.time) &&
          Number.isFinite(c.open) &&
          Number.isFinite(c.high) &&
          Number.isFinite(c.low) &&
          Number.isFinite(c.close) &&
          c.high >= c.low
        );
      })
      .sort((a, b) => a.time - b.time);
  }

  function makePushHash(candles, feed) {
    if (!candles.length || !feed) {
      return "";
    }

    const last = candles[candles.length - 1];

    return [
      feed.key,
      candles.length,
      last.time,
      last.open,
      last.high,
      last.low,
      last.close
    ].join("|");
  }

  function pushData() {
    pushTimer = null;

    let feed = currentFeedKey ? feeds.get(currentFeedKey) : null;

    if (!feed && feeds.size) {
      feed = Array.from(feeds.values())
        .sort((a, b) => b.lastTickAt - a.lastTickAt)[0];
    }

    if (!feed) {
      return;
    }

    const candles = sortedCandles(feed).slice(-fin(PO.maxOutputCandles, 500));
    const hash = makePushHash(candles, feed);

    if (!candles.length || hash === lastPushHash) {
      return;
    }

    lastPushHash = hash;

    currentSymbol = feed.symbol;
    tfSeconds = feed.tfSeconds;
    currentFeedKey = feed.key;

    if (typeof window.ASP_ONDATA === "function") {
      try {
        window.ASP_ONDATA(candles, feed.tfSeconds, feed.symbol);
      } catch (error) {
        warn("ASP_ONDATA failed", error);
      }
    }
  }

  function schedulePush() {
    if (pushTimer) {
      return;
    }

    pushTimer = setTimeout(pushData, fin(PO.pushIntervalMs, 250));
  }

  function tryParseJson(value) {
    try {
      return JSON.parse(value);
    } catch (error) {
      return null;
    }
  }

  function stripSocketIoPrefix(text) {
    let s = String(text || "").trim();

    if (!s) {
      return "";
    }

    s = s.replace(/^[0-9]+-/, "");

    if (/^\d+\[/.test(s)) {
      s = s.replace(/^\d+/, "");
    }

    if (/^[0-9]+{/.test(s)) {
      s = s.replace(/^[0-9]+/, "");
    }

    return s;
  }

  function parsePossibleArray(text) {
    const s = stripSocketIoPrefix(text);

    if (!s) {
      return null;
    }

    if (s[0] === "[" || s[0] === "{") {
      return tryParseJson(s);
    }

    const bracket = s.indexOf("[");

    if (bracket >= 0) {
      return tryParseJson(s.slice(bracket));
    }

    const brace = s.indexOf("{");

    if (brace >= 0) {
      return tryParseJson(s.slice(brace));
    }

    return null;
  }

  function looksLikeSymbol(value) {
    return (
      typeof value === "string" &&
      /[A-Z]{3,}|OTC|\/|_|-/.test(value.toUpperCase()) &&
      value.length <= 40
    );
  }

  function extractTicksFromAny(value, output, context) {
    if (!value) {
      return;
    }

    if (Array.isArray(value)) {
      if (
        value.length >= 3 &&
        looksLikeSymbol(value[0]) &&
        Number.isFinite(Number(value[1])) &&
        Number.isFinite(Number(value[2]))
      ) {
        output.push({
          symbol: value[0],
          time: value[1],
          price: value[2]
        });

        return;
      }

      if (
        value.length >= 2 &&
        Number.isFinite(Number(value[0])) &&
        Number.isFinite(Number(value[1]))
      ) {
        output.push({
          symbol: context.symbol || currentDisplaySymbol(),
          time: value[0],
          price: value[1]
        });

        return;
      }

      for (const item of value) {
        extractTicksFromAny(item, output, context);
      }

      return;
    }

    if (typeof value === "object") {
      const symbol =
        value.asset ||
        value.symbol ||
        value.pair ||
        value.name ||
        value.ticker ||
        context.symbol ||
        "";

      const time =
        value.time ||
        value.timestamp ||
        value.ts ||
        value.t ||
        value.created_at ||
        value[1];

      const price =
        value.price ||
        value.quote ||
        value.close ||
        value.value ||
        value.rate ||
        value.p ||
        value[2];

      if (
        symbol &&
        Number.isFinite(Number(time)) &&
        Number.isFinite(Number(price))
      ) {
        output.push({
          symbol,
          time,
          price
        });

        return;
      }

      const candle =
        value.candle ||
        value.ohlc ||
        value.kline ||
        value.bar ||
        null;

      if (candle) {
        extractCandlesFromAny(candle, output, context);
      }

      for (const child of Object.values(value)) {
        if (child && typeof child === "object") {
          extractTicksFromAny(child, output, {
            symbol: symbol || context.symbol
          });
        }
      }
    }
  }

  function extractCandlesFromAny(value, output, context) {
    if (!value) {
      return;
    }

    if (Array.isArray(value)) {
      if (
        value.length >= 5 &&
        Number.isFinite(Number(value[0])) &&
        Number.isFinite(Number(value[1])) &&
        Number.isFinite(Number(value[2])) &&
        Number.isFinite(Number(value[3])) &&
        Number.isFinite(Number(value[4]))
      ) {
        output.push({
          symbol: context.symbol || currentDisplaySymbol(),
          tf: context.tf || tfSeconds,
          candle: {
            time: value[0],
            open: value[1],
            high: value[2],
            low: value[3],
            close: value[4],
            volume: value[5] || 0
          }
        });

        return;
      }

      for (const item of value) {
        extractCandlesFromAny(item, output, context);
      }

      return;
    }

    if (typeof value === "object") {
      const symbol =
        value.asset ||
        value.symbol ||
        value.pair ||
        value.name ||
        context.symbol ||
        "";

      const tf =
        value.period ||
        value.interval ||
        value.timeframe ||
        value.tf ||
        context.tf ||
        tfSeconds;

      if (
        Number.isFinite(Number(value.time || value.timestamp || value.t)) &&
        Number.isFinite(Number(value.open || value.o)) &&
        Number.isFinite(Number(value.high || value.h)) &&
        Number.isFinite(Number(value.low || value.l)) &&
        Number.isFinite(Number(value.close || value.c))
      ) {
        output.push({
          symbol: symbol || currentDisplaySymbol(),
          tf,
          candle: {
            time: value.time || value.timestamp || value.t,
            open: value.open || value.o,
            high: value.high || value.h,
            low: value.low || value.l,
            close: value.close || value.c,
            volume: value.volume || value.v || 0
          }
        });

        return;
      }

      for (const child of Object.values(value)) {
        if (child && typeof child === "object") {
          extractCandlesFromAny(child, output, {
            symbol: symbol || context.symbol,
            tf
          });
        }
      }
    }
  }

  function handleSocketText(text, meta) {
    if (!text) {
      return;
    }

    lastSocketAt = Date.now();

    const parsed = parsePossibleArray(text);

    if (!parsed) {
      return;
    }

    const ticks = [];
    const candles = [];

    extractTicksFromAny(parsed, ticks, {});
    extractCandlesFromAny(parsed, candles, {});

    let changed = false;

    for (const tick of ticks) {
      if (addTick(tick.symbol, tick.time, tick.price)) {
        changed = true;
      }
    }

    for (const item of candles) {
      if (addCandle(item.symbol, item.tf, item.candle)) {
        changed = true;
      }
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

  function readBalance() {
    const el = firstVisible(PO.balance);
    const value = parseNum(getText(el));

    return Number.isFinite(value) ? value : NaN;
  }

  function readPayoutFromRow(row) {
    if (!row) {
      return 0;
    }

    const payoutEl = firstVisible(PO.payout, row);
    const text = getText(payoutEl) || getText(row);
    const match = toEn(text).match(/(\d+(?:\.\d+)?)\s*%/);

    return match ? fin(match[1], 0) : 0;
  }

  function readAssetNameFromRow(row) {
    if (!row) {
      return "";
    }

    const label = firstVisible(PO.assetLabel, row);
    const text = getText(label) || getText(row);

    return text
      .replace(/\d+(?:\.\d+)?\s*%/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  async function setAmount(amount) {
    const safeAmount = Math.max(0.01, Math.round(fin(amount, 0) * 100) / 100);
    const input = firstVisible(PO.amountInput);

    if (!input) {
      return {
        ok: false,
        reason: "AMOUNT_INPUT_NOT_FOUND",
        message: ERR.AMOUNT_INPUT_NOT_FOUND || "کادر مبلغ پیدا نشد"
      };
    }

    step("set_amount", safeAmount);

    input.focus();

    if (!setNativeValue(input, safeAmount)) {
      return {
        ok: false,
        reason: "AMOUNT_WRITE_FAILED",
        message: "ثبت مبلغ انجام نشد"
      };
    }

    await wait(120);

    const actual = parseNum(input.value);

    if (!Number.isFinite(actual) || Math.abs(actual - safeAmount) > 0.01) {
      setNativeValue(input, safeAmount);
      await wait(120);
    }

    return {
      ok: true,
      amount: safeAmount
    };
  }

  async function setExpiry(expirySec) {
    const seconds = Math.max(1, Math.round(fin(expirySec, 60)));

    step("set_expiry", seconds);

    const valueEl = firstVisible(PO.expiry && PO.expiry.value);
    const current = parseTimeText(getText(valueEl));

    if (current && Math.abs(current - seconds) <= 1) {
      return {
        ok: true,
        expirySec: seconds,
        skipped: true
      };
    }

    const toggle = firstVisible(PO.expiry && PO.expiry.toggle);

    if (!toggle) {
      return {
        ok: false,
        reason: "EXPIRY_CONTROL_NOT_FOUND",
        message: ERR.EXPIRY_CONTROL_NOT_FOUND || "کنترل زمان انقضا پیدا نشد"
      };
    }

    clickReal(toggle);
    await wait(250);

    const inputs = qsa(PO.expiry && PO.expiry.inputs)
      .filter((el) => visible(el) && enabled(el));

    if (inputs.length) {
      let remaining = seconds;
      const hours = Math.floor(remaining / 3600);
      remaining -= hours * 3600;
      const minutes = Math.floor(remaining / 60);
      const sec = remaining - minutes * 60;

      const values =
        inputs.length >= 3
          ? [hours, minutes, sec]
          : inputs.length === 2
            ? [minutes + hours * 60, sec]
            : [seconds];

      for (let i = 0; i < inputs.length; i += 1) {
        inputs[i].focus();
        setNativeValue(inputs[i], values[i] || 0);
      }

      await wait(150);
      document.body.dispatchEvent(new KeyboardEvent("keydown", {
        bubbles: true,
        key: "Enter"
      }));

      await wait(250);

      return {
        ok: true,
        expirySec: seconds
      };
    }

    const presets = qsa(PO.expiry && PO.expiry.presets)
      .filter((el) => visible(el) && enabled(el));

    let best = null;
    let bestDiff = Infinity;

    for (const preset of presets) {
      const sec = parseTimeText(getText(preset));

      if (sec > 0) {
        const diff = Math.abs(sec - seconds);

        if (diff < bestDiff) {
          best = preset;
          bestDiff = diff;
        }
      }
    }

    if (best) {
      clickReal(best);
      await wait(250);

      return {
        ok: true,
        expirySec: seconds,
        preset: true
      };
    }

    return {
      ok: false,
      reason: "EXPIRY_CONTROL_NOT_FOUND",
      message: ERR.EXPIRY_CONTROL_NOT_FOUND || "کنترل زمان انقضا پیدا نشد"
    };
  }

  async function waitForTradeConfirmation(balanceBefore) {
    const timeout = fin(PO.confirmationTimeoutMs, 5000);
    const started = Date.now();

    while (Date.now() - started < timeout) {
      const success = firstVisible(PO.successMarkers);
      const error = firstVisible(PO.errorMarkers);

      if (error) {
        return {
          ok: false,
          reason: "TRADE_REJECTED",
          message: getText(error) || ERR.TRADE_REJECTED || "معامله توسط سایت رد شد"
        };
      }

      if (success) {
        return {
          ok: true,
          confirmedBy: "success-marker"
        };
      }

      const openOrder = firstVisible(PO.orderMarkers);

      if (openOrder) {
        return {
          ok: true,
          confirmedBy: "open-order"
        };
      }

      if (Number.isFinite(balanceBefore)) {
        const nowBalance = readBalance();

        if (
          Number.isFinite(nowBalance) &&
          Math.abs(nowBalance - balanceBefore) > 0.000001
        ) {
          return {
            ok: true,
            confirmedBy: "balance",
            balanceBefore,
            balanceAfter: nowBalance
          };
        }
      }

      await wait(200);
    }

    return {
      ok: false,
      reason: "TRADE_NOT_CONFIRMED",
      message: ERR.TRADE_NOT_CONFIRMED || "ثبت معامله توسط سایت تأیید نشد"
    };
  }

  async function ASP_TRADE(dir, amount, expirySec) {
    if (tradeBusy) {
      return {
        ok: false,
        reason: "TRADE_BUSY",
        message: ERR.TRADE_BUSY || "یک معامله در حال اجرا است"
      };
    }

    DEBUG.steps = [];
    DEBUG.startedAt = Date.now();
    DEBUG.finishedAt = 0;
    DEBUG.result = null;

    tradeBusy = true;

    try {
      const direction = String(dir || "").toUpperCase();
      const isBuy =
        direction === "BUY" ||
        direction === "CALL" ||
        direction === "UP";

      const isSell =
        direction === "SELL" ||
        direction === "PUT" ||
        direction === "DOWN";

      if (!isBuy && !isSell) {
        return {
          ok: false,
          reason: "INVALID_DIRECTION",
          message: "جهت معامله معتبر نیست"
        };
      }

      const safeAmount = Math.round(Math.max(0.01, fin(amount, 0)) * 100) / 100;
      const safeExpiry = Math.max(1, Math.round(fin(expirySec, 60)));

      if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
        return {
          ok: false,
          reason: "INVALID_AMOUNT",
          message: ERR.INVALID_AMOUNT || "مبلغ معامله معتبر نیست"
        };
      }

      step("trade_start", {
        dir: isBuy ? "BUY" : "SELL",
        amount: safeAmount,
        expirySec: safeExpiry
      });

      const balanceBefore = readBalance();

      const amountResult = await setAmount(safeAmount);

      if (!amountResult.ok) {
        return amountResult;
      }

      const expiryResult = await setExpiry(safeExpiry);

      if (!expiryResult.ok) {
        return expiryResult;
      }

      await wait(150);

      const buttonSelector = isBuy ? PO.callButton : PO.putButton;
      const button = firstVisible(buttonSelector);

      if (!button) {
        return {
          ok: false,
          reason: isBuy ? "CALL_BUTTON_NOT_FOUND" : "PUT_BUTTON_NOT_FOUND",
          message: isBuy
            ? (ERR.CALL_BUTTON_NOT_FOUND || "دکمه CALL پیدا نشد")
            : (ERR.PUT_BUTTON_NOT_FOUND || "دکمه PUT پیدا نشد")
        };
      }

      step("click_trade_button", {
        dir: isBuy ? "CALL" : "PUT"
      });

      clickReal(button);

      const confirmation = await waitForTradeConfirmation(balanceBefore);

      const result = {
        ...confirmation,
        dir: isBuy ? "BUY" : "SELL",
        amount: safeAmount,
        expirySec: safeExpiry,
        balanceBefore,
        placedAt: Date.now(),
        symbol: currentSymbol || currentDisplaySymbol(),
        tfSeconds
      };

      DEBUG.result = result;

      return result;
    } catch (error) {
      return {
        ok: false,
        reason: "TRADE_ERROR",
        message: error.message
      };
    } finally {
      DEBUG.finishedAt = Date.now();
      tradeBusy = false;
    }
  }

  function openAssetList() {
    const activeList = firstVisible(PO.assetList);

    if (activeList) {
      return true;
    }

    const toggle = firstVisible(PO.assetToggle);

    if (!toggle) {
      return false;
    }

    clickReal(toggle);

    return true;
  }

  function collectAssetCandidates() {
    const rows = qsa(PO.assetRows)
      .filter((row) => visible(row) && enabled(row));

    const candidates = [];

    for (const row of rows) {
      const name = readAssetNameFromRow(row);
      const payout = readPayoutFromRow(row);
      const clickable = firstVisible(PO.assetClickable, row) || row;

      if (!name || !clickable) {
        continue;
      }

      candidates.push({
        name,
        norm: normSymbol(name),
        payout,
        row,
        clickable
      });
    }

    return candidates;
  }

  async function ASP_SWITCH_SYMBOL(options) {
    if (switchBusy) {
      return {
        ok: false,
        reason: "SWITCH_BUSY",
        message: ERR.SWITCH_BUSY || "تعویض نماد در حال انجام است"
      };
    }

    switchBusy = true;

    try {
      const minPayout = fin(
        options && options.minPayout,
        fin(AUTO.minPayoutPct, 78)
      );

      const exclude = new Set(
        ((options && options.exclude) || [])
          .map(normSymbol)
      );

      exclude.add(normSymbol(currentSymbol || currentDisplaySymbol()));

      step("switch_start", {
        minPayout,
        exclude: Array.from(exclude)
      });

      if (!openAssetList()) {
        return {
          ok: false,
          reason: "ASSET_LIST_NOT_FOUND",
          message: ERR.ASSET_LIST_NOT_FOUND || "فهرست نمادها پیدا نشد"
        };
      }

      await wait(fin(PO.assetOpenWaitMs, 2500));

      const candidates = collectAssetCandidates()
        .filter((item) => {
          return (
            item.payout >= minPayout &&
            !exclude.has(item.norm)
          );
        })
        .sort((a, b) => b.payout - a.payout)
        .slice(0, fin(AUTO.maxCandidates, 16));

      if (!candidates.length) {
        return {
          ok: false,
          reason: "NO_ELIGIBLE_ASSET",
          message: ERR.NO_ELIGIBLE_ASSET || "نماد مناسبی برای تعویض پیدا نشد",
          minPayout
        };
      }

      const chosen = candidates[0];

      step("switch_click", {
        name: chosen.name,
        payout: chosen.payout
      });

      clickReal(chosen.clickable);

      const started = Date.now();

      while (Date.now() - started < fin(PO.assetSwitchWaitMs, 7000)) {
        const nowName = currentDisplaySymbol();

        if (
          normSymbol(nowName) === chosen.norm ||
          normSymbol(nowName).includes(chosen.norm) ||
          chosen.norm.includes(normSymbol(nowName))
        ) {
          currentSymbol = nowName;
          currentFeedKey = "";
          lastPushHash = "";

          return {
            ok: true,
            symbol: nowName,
            payout: chosen.payout
          };
        }

        await wait(250);
      }

      currentSymbol = chosen.name;
      currentFeedKey = "";
      lastPushHash = "";

      return {
        ok: true,
        symbol: chosen.name,
        payout: chosen.payout,
        assumed: true
      };
    } catch (error) {
      return {
        ok: false,
        reason: "SWITCH_ERROR",
        message: error.message
      };
    } finally {
      switchBusy = false;
    }
  }

  function resultFromBalance(before, after, amount) {
    if (!Number.isFinite(before) || !Number.isFinite(after)) {
      return null;
    }

    const diff = after - before;
    const drawLimit = Math.max(0.01, Math.abs(fin(amount, 0)) * 0.05);

    if (Math.abs(diff) <= drawLimit) {
      return "DRAW";
    }

    return diff > 0 ? "WIN" : "LOSS";
  }

  async function ASP_WAIT_RESULT(tradeRef) {
    const timeout = fin(PO.resultTimeoutMs, 15000);
    const started = Date.now();
    const before = fin(tradeRef && tradeRef.balanceBefore, NaN);
    const amount = fin(tradeRef && tradeRef.amount, 0);

    while (Date.now() - started < timeout) {
      const closed = firstVisible(PO.closedOrderMarkers);

      if (closed) {
        const text = getText(closed).toUpperCase();

        if (/WIN|PROFIT|برد|سود/.test(text)) {
          return {
            ok: true,
            result: "WIN",
            source: "closed-order"
          };
        }

        if (/LOSS|LOSE|باخت|ضرر/.test(text)) {
          return {
            ok: true,
            result: "LOSS",
            source: "closed-order"
          };
        }

        if (/DRAW|REFUND|برگشت|مساوی/.test(text)) {
          return {
            ok: true,
            result: "DRAW",
            source: "closed-order"
          };
        }
      }

      const balance = readBalance();
      const result = resultFromBalance(before, balance, amount);

      if (result) {
        return {
          ok: true,
          result,
          source: "balance",
          balanceBefore: before,
          balanceAfter: balance
        };
      }

      await wait(500);
    }

    return {
      ok: false,
      reason: "RESULT_TIMEOUT",
      message: "نتیجه معامله در زمان مجاز تأیید نشد"
    };
  }

  function ASP_DIAG() {
    const feed = currentFeedKey ? feeds.get(currentFeedKey) : null;
    const candles = sortedCandles(feed);

    return {
      ok: true,
      version: VERSION,
      url: location.href,
      symbol: currentSymbol || currentDisplaySymbol(),
      tfSeconds,
      currentFeedKey,
      feeds: Array.from(feeds.values()).map((f) => ({
        key: f.key,
        symbol: f.symbol,
        tfSeconds: f.tfSeconds,
        candles: f.candles.size,
        ticks: f.ticks.length,
        lastTickAt: f.lastTickAt,
        lastPrice: f.lastPrice
      })),
      activeCandles: candles.length,
      firstCandle: candles[0] || null,
      lastCandle: candles[candles.length - 1] || null,
      lastSocketAt,
      selectors: {
        callButton: !!firstVisible(PO.callButton),
        putButton: !!firstVisible(PO.putButton),
        amountInput: !!firstVisible(PO.amountInput),
        expiryToggle: !!firstVisible(PO.expiry && PO.expiry.toggle),
        balance: readBalance(),
        assetName: currentDisplaySymbol(),
        assetToggle: !!firstVisible(PO.assetToggle),
        assetRows: qsa(PO.assetRows).length
      },
      tradeBusy,
      switchBusy,
      debug: DEBUG
    };
  }

  window.ASP_TRADE = ASP_TRADE;
  window.ASP_SWITCH_SYMBOL = ASP_SWITCH_SYMBOL;
  window.ASP_WAIT_RESULT = ASP_WAIT_RESULT;
  window.ASP_DIAG = ASP_DIAG;

  listenWebSocketFrames(handleSocketText);

  setInterval(() => {
    const displaySymbol = currentDisplaySymbol();

    if (displaySymbol && normSymbol(displaySymbol) !== normSymbol(currentSymbol)) {
      currentSymbol = displaySymbol;
      currentFeedKey = "";
      lastPushHash = "";
    }

    const domTf = detectTimeframeFromDom();

    if (domTf && domTf !== tfSeconds) {
      tfSeconds = domTf;
      currentFeedKey = "";
      lastPushHash = "";
    }

    if (currentFeedKey) {
      schedulePush();
    }
  }, 2000);

  step("bridge_loaded", {
    version: VERSION
  });
})();
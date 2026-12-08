// SabzSignal Pro v2.8.0 | State Machine | sabztraders
(function () {
  "use strict";

  if (window.SABZSIGNAL_INJECT_280) {
    return;
  }

  window.SABZSIGNAL_INJECT_280 = true;

  if (!window.ASP_CONFIG || !window.ASP_CONFIG.engine) {
    console.error("[SabzSignal] inject: config missing");
    return;
  }

  const VERSION = "2.8.0";
  const C = window.ASP_CONFIG.engine;
  const RISK = window.ASP_CONFIG.risk || {};
  const SZ = window.ASP_CONFIG.sizing || {};
  const RS = window.ASP_CONFIG.result || {};
  const AUTO = window.ASP_CONFIG.autoSwitch || {};
  const ERR = window.ASP_CONFIG.errors || {};

  const GUARD = {
    sameDirectionMinSec: 15,
    reversalMinSec: 30,
    sameDirectionTfMult: 3,
    reversalTfMult: 5,
    sameDirectionMaxSec: 180,
    reversalMaxSec: 300,
    absoluteMinMovePct: 0.00025,
    resultDisplayMs: 4000,
    saveThrottleMs: 500,
    signalMaxAgeMs: 15000
  };

  const DEFAULT_STATE = {
    enabled: false,
    autoTrade: false,
    soundEnabled: true,
    tradeAmount: 1,

    sizingEnabled: false,
    sizeBalance: 5000,
    sizeMin: 1,
    sizeMax: 150,
    sizeRisk: 3,

    martinEnabled: false,
    martinMultiplier: 2,
    martinMaxSteps: 3,
    martinStep: 0,
    martinCurrentAmount: null,
    martinBaseAmount: null,
    martinChainId: 0,

    autoSwitchSymbol: false,
    autoSwitchMinPayout: 78,
    autoSwitchMinSeconds: 60,
    autoSwitchRejects: 8,

    symbol: "",
    tfSeconds: 60,
    candles: [],

    activeSignal: null,
    lastAnalysis: null,
    lastClosedSignal: null,
    lastTradeResult: null,
    lastSizing: null,

    lastAnalyzedCandle: 0,
    lastSignalCandle: 0,
    lastSignalTime: 0,
    lastValidSignalAt: 0,

    wins: 0,
    losses: 0,
    draws: 0,

    lossStreak: 0,
    winStreak: 0,
    pauseUntil: 0,
    pauseReason: "",
    dailyStopTriggered: false,

    sessionPnL: 0,
    sessionStartBalance: null,
    lastSessionDate: "",

    symbolStats: {},

    tradeBusy: false,
    analyzing: false,
    skipNextClosedCandle: false,

    autoSwitch: {
      rejectStreak: 0,
      badCandles: 0,
      lastSwitchAt: 0,
      switchHistory: [],
      blacklist: {},
      lastReason: "",
      lastResult: null,
      currentSymbolSince: Date.now(),
      warmupUntil: 0,
      busy: false,
      pendingForce: false,
      ready: false
    }
  };

  const S = (window.ASP_STATE = {
    ...DEFAULT_STATE
  });

  let saveTimer = null;
  let lastRenderAt = 0;
  let resultTimer = null;
  let autoTradeLock = false;
  let lastDataHash = "";
  let lastAutoAttemptAt = 0;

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

  function round(value, digits) {
    const p = Math.pow(10, digits || 2);
    return Math.round(fin(value, 0) * p) / p;
  }

  function normSym(value) {
    return String(value || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "")
      .replace(/[^A-Z0-9]/g, "") || "";
  }

  function todayKey() {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0")
    ].join("-");
  }

  function cTime(candle) {
    return fin(candle && candle.time, 0);
  }

  function last(values) {
    return Array.isArray(values) && values.length
      ? values[values.length - 1]
      : null;
  }

  function lastClosed(candles) {
    return Array.isArray(candles) && candles.length >= 2
      ? candles[candles.length - 2]
      : null;
  }

  function faError(code) {
    return ERR[code] || code || ERR.UNKNOWN_ERROR || "خطای ناشناخته";
  }

  function marketKey() {
    return `${normSym(S.symbol)}@${Math.max(1, fin(S.tfSeconds, 60))}`;
  }

  function signalMarketKey(signal) {
    if (!signal) {
      return "";
    }

    return `${normSym(signal.symbol)}@${Math.max(1, fin(signal.tfSeconds, S.tfSeconds))}`;
  }

  function log() {
    try {
      console.log.apply(
        console,
        ["[SabzSignal]"].concat(Array.prototype.slice.call(arguments))
      );
    } catch (error) {}
  }

  function warn() {
    try {
      console.warn.apply(
        console,
        ["[SabzSignal]"].concat(Array.prototype.slice.call(arguments))
      );
    } catch (error) {}
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(keys, (result) => {
          if (chrome.runtime.lastError) {
            warn("storage get failed", chrome.runtime.lastError.message);
            resolve({});
            return;
          }

          resolve(result || {});
        });
      } catch (error) {
        resolve({});
      }
    });
  }

  function storageSet(values) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set(values, () => {
          if (chrome.runtime.lastError) {
            warn("storage set failed", chrome.runtime.lastError.message);
          }

          resolve();
        });
      } catch (error) {
        resolve();
      }
    });
  }

  function sendBackground(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            resolve({
              ok: false,
              reason: "RUNTIME_ERROR",
              message: chrome.runtime.lastError.message
            });
            return;
          }

          resolve(response || { ok: false });
        });
      } catch (error) {
        resolve({
          ok: false,
          reason: "SEND_ERROR",
          message: error.message
        });
      }
    });
  }

  function render(force) {
    const now = Date.now();

    if (!force && now - lastRenderAt < 120) {
      return;
    }

    lastRenderAt = now;

    if (
      window.ASP_OVERLAY &&
      typeof window.ASP_OVERLAY.refresh === "function"
    ) {
      try {
        window.ASP_OVERLAY.refresh(S);
      } catch (error) {}
    }
  }

  function beep(dir) {
    if (!S.soundEnabled) {
      return;
    }

    try {
      const Context = window.AudioContext || window.webkitAudioContext;

      if (!Context) {
        return;
      }

      const context = new Context();
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = dir === "BUY" ? 880 : 440;
      gain.gain.value = 0.13;

      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();

      setTimeout(() => {
        try {
          oscillator.stop();
          context.close();
        } catch (error) {}
      }, 260);
    } catch (error) {}
  }

  function stateToStorage() {
    return {
      enabled: !!S.enabled,
      autoTrade: !!S.autoTrade,
      soundEnabled: !!S.soundEnabled,
      tradeAmount: fin(S.tradeAmount, 1),

      sizingEnabled: !!S.sizingEnabled,
      sizeBalance: fin(S.sizeBalance, 5000),
      sizeMin: fin(S.sizeMin, 1),
      sizeMax: fin(S.sizeMax, 150),
      sizeRisk: fin(S.sizeRisk, 3),

      martinEnabled: !!S.martinEnabled,
      martinMultiplier: fin(S.martinMultiplier, 2),
      martinMaxSteps: Math.floor(fin(S.martinMaxSteps, 3)),
      martinStep: Math.floor(fin(S.martinStep, 0)),
      martinCurrentAmount: S.martinCurrentAmount,
      martinBaseAmount: S.martinBaseAmount,
      martinChainId: fin(S.martinChainId, 0),

      autoSwitchSymbol: !!S.autoSwitchSymbol,
      autoSwitchMinPayout: fin(S.autoSwitchMinPayout, 78),
      autoSwitchMinSeconds: fin(S.autoSwitchMinSeconds, 60),
      autoSwitchRejects: fin(S.autoSwitchRejects, 8),
      autoSwitchLastAt: fin(S.autoSwitch.lastSwitchAt, 0),
      autoSwitchHistory: Array.isArray(S.autoSwitch.switchHistory)
        ? S.autoSwitch.switchHistory.slice(-20)
        : [],
      autoSwitchBlacklist: S.autoSwitch.blacklist || {},

      aspWins: Math.floor(fin(S.wins, 0)),
      aspLosses: Math.floor(fin(S.losses, 0)),
      aspDraws: Math.floor(fin(S.draws, 0)),

      lossStreak: Math.floor(fin(S.lossStreak, 0)),
      winStreak: Math.floor(fin(S.winStreak, 0)),
      pauseUntil: fin(S.pauseUntil, 0),
      pauseReason: S.pauseReason || "",
      dailyStopTriggered: !!S.dailyStopTriggered,

      sessionPnL: fin(S.sessionPnL, 0),
      sessionStartBalance: S.sessionStartBalance,
      lastSessionDate: S.lastSessionDate || todayKey(),

      symbolStats: S.symbolStats || {},
      lastValidSignalAt: fin(S.lastValidSignalAt, 0),
      lastTradeResult: S.lastTradeResult || null
    };
  }

  function scheduleSave() {
    if (saveTimer) {
      return;
    }

    saveTimer = setTimeout(async () => {
      saveTimer = null;
      await storageSet(stateToStorage());
    }, GUARD.saveThrottleMs);
  }

  function applySettings(stored) {
    S.enabled = !!stored.enabled;
    S.autoTrade = !!stored.autoTrade;
    S.soundEnabled = stored.soundEnabled !== false;
    S.tradeAmount = Math.max(0.01, fin(stored.tradeAmount, 1));

    S.sizingEnabled = !!stored.sizingEnabled;
    S.sizeBalance = Math.max(1, fin(stored.sizeBalance, SZ.balance || 5000));
    S.sizeMin = Math.max(0.01, fin(stored.sizeMin, SZ.min || SZ.minAmount || 1));
    S.sizeMax = Math.max(S.sizeMin, fin(stored.sizeMax, SZ.max || SZ.maxAmount || 150));
    S.sizeRisk = clamp(fin(stored.sizeRisk, SZ.maxRiskPct || 3), 0.1, 100);

    S.martinEnabled = !!stored.martinEnabled;
    S.martinMultiplier = Math.max(1, fin(stored.martinMultiplier, 2));
    S.martinMaxSteps = Math.max(0, Math.floor(fin(stored.martinMaxSteps, 3)));
    S.martinStep = Math.max(0, Math.floor(fin(stored.martinStep, 0)));
    S.martinCurrentAmount =
      stored.martinCurrentAmount === null || stored.martinCurrentAmount === undefined
        ? null
        : Math.max(0.01, fin(stored.martinCurrentAmount, 0));
    S.martinBaseAmount =
      stored.martinBaseAmount === null || stored.martinBaseAmount === undefined
        ? null
        : Math.max(0.01, fin(stored.martinBaseAmount, 0));
    S.martinChainId = fin(stored.martinChainId, 0);

    S.autoSwitchSymbol = !!stored.autoSwitchSymbol;
    S.autoSwitchMinPayout = clamp(fin(stored.autoSwitchMinPayout, AUTO.minPayoutPct || 78), 1, 100);
    S.autoSwitchMinSeconds = Math.max(10, fin(stored.autoSwitchMinSeconds, AUTO.minSecondsPerSymbol || 60));
    S.autoSwitchRejects = Math.max(1, fin(stored.autoSwitchRejects, AUTO.maxRejectsBeforeSwitch || 8));

    S.wins = Math.max(0, Math.floor(fin(stored.aspWins, 0)));
    S.losses = Math.max(0, Math.floor(fin(stored.aspLosses, 0)));
    S.draws = Math.max(0, Math.floor(fin(stored.aspDraws, 0)));

    S.lossStreak = Math.max(0, Math.floor(fin(stored.lossStreak, 0)));
    S.winStreak = Math.max(0, Math.floor(fin(stored.winStreak, 0)));
    S.pauseUntil = Math.max(0, fin(stored.pauseUntil, 0));
    S.pauseReason = stored.pauseReason || "";
    S.dailyStopTriggered = !!stored.dailyStopTriggered;

    S.sessionPnL = fin(stored.sessionPnL, 0);
    S.sessionStartBalance =
      stored.sessionStartBalance === null || stored.sessionStartBalance === undefined
        ? null
        : fin(stored.sessionStartBalance, null);
    S.lastSessionDate = stored.lastSessionDate || todayKey();

    S.symbolStats =
      stored.symbolStats && typeof stored.symbolStats === "object"
        ? stored.symbolStats
        : {};

    S.lastValidSignalAt = fin(stored.lastValidSignalAt, 0);
    S.lastTradeResult = stored.lastTradeResult || null;

    S.autoSwitch.lastSwitchAt = fin(stored.autoSwitchLastAt, 0);
    S.autoSwitch.switchHistory = Array.isArray(stored.autoSwitchHistory)
      ? stored.autoSwitchHistory.slice(-20)
      : [];
    S.autoSwitch.blacklist =
      stored.autoSwitchBlacklist && typeof stored.autoSwitchBlacklist === "object"
        ? stored.autoSwitchBlacklist
        : {};

    dailyResetIfNeeded();
    cleanupProtection();
  }

  async function loadSettings() {
    const stored = await storageGet(null);
    applySettings(stored);
    render(true);
  }

  function dailyResetIfNeeded() {
    const today = todayKey();

    if (!S.lastSessionDate) {
      S.lastSessionDate = today;
      return;
    }

    if (S.lastSessionDate === today) {
      return;
    }

    S.lastSessionDate = today;
    S.sessionPnL = 0;
    S.sessionStartBalance = null;
    S.dailyStopTriggered = false;
    S.lossStreak = 0;
    S.winStreak = 0;
    S.pauseUntil = 0;
    S.pauseReason = "";
    S.lastTradeResult = null;
    S.activeSignal = null;

    scheduleSave();
  }

  function cleanupProtection() {
    const now = Date.now();

    if (S.pauseUntil && S.pauseUntil <= now) {
      S.pauseUntil = 0;
      S.pauseReason = "";
    }

    const blacklist = S.autoSwitch.blacklist || {};
    const cleaned = {};

    for (const [symbol, value] of Object.entries(blacklist)) {
      let expiresAt = 0;

      if (typeof value === "number") {
        expiresAt = value;
      } else if (value && typeof value === "object") {
        expiresAt = fin(value.expiresAt || value.until || value.blacklistUntil, 0);
      }

      if (expiresAt > now) {
        cleaned[symbol] = value;
      }
    }

    S.autoSwitch.blacklist = cleaned;

    for (const stat of Object.values(S.symbolStats || {})) {
      if (stat && fin(stat.blacklistUntil, 0) <= now) {
        stat.blacklistUntil = 0;
      }
    }
  }

  function dataHash(candles, tf, symbol) {
    const candle = last(candles);

    if (!candle) {
      return "";
    }

    return [
      normSym(symbol),
      tf,
      candles.length,
      candle.time,
      candle.open,
      candle.high,
      candle.low,
      candle.close
    ].join("|");
  }

  function calculateAmount(signal) {
    let amount = Math.max(0.01, fin(S.tradeAmount, 1));

    if (S.sizingEnabled) {
      const balance = Math.max(1, fin(S.sizeBalance, 5000));
      const riskPct = clamp(fin(S.sizeRisk, 3), 0.1, 100);
      const maxRiskAmount = balance * riskPct / 100;
      const conf = fin(signal && signal.confidence, 0);
      const ladder = Array.isArray(SZ.confidenceLadder)
        ? SZ.confidenceLadder
        : [];

      let ratio = 0;

      for (const item of ladder) {
        if (conf >= fin(item.min, 0) && conf <= fin(item.max, 100)) {
          ratio = fin(item.ratio, 0);
          break;
        }
      }

      if (!ratio && conf >= 91) {
        ratio = clamp((conf - 90) / 10, 0.6, 1);
      }

      amount = maxRiskAmount * ratio;
      amount = clamp(amount, S.sizeMin, S.sizeMax);
    }

    if (S.martinEnabled && S.martinCurrentAmount) {
      amount = fin(S.martinCurrentAmount, amount);
    }

    amount = clamp(amount, S.sizeMin || 0.01, S.sizeMax || 999999);

    S.lastSizing = {
      amount: round(amount, 2),
      sizingEnabled: S.sizingEnabled,
      martinEnabled: S.martinEnabled,
      martinStep: S.martinStep,
      balance: S.sizeBalance,
      riskPct: S.sizeRisk,
      confidence: fin(signal && signal.confidence, 0)
    };

    return round(amount, 2);
  }

  function signalIsFresh(signal) {
    if (!signal) {
      return false;
    }

    const now = Date.now();
    const createdAt = fin(signal.createdAt, 0);
    const expiresAt = fin(signal.expiresAt, 0);

    if (expiresAt && expiresAt < now) {
      return false;
    }

    if (createdAt && now - createdAt > Math.max(GUARD.signalMaxAgeMs, fin(signal.expirySec, 60) * 1000)) {
      return false;
    }

    return true;
  }

  function cooldownBlock(signal) {
    if (!signal || !S.lastClosedSignal) {
      return null;
    }

    const now = Date.now();
    const lastSignal = S.lastClosedSignal;
    const sameDirection = lastSignal.dir === signal.dir;
    const minSec = sameDirection
      ? Math.min(GUARD.sameDirectionMaxSec, Math.max(GUARD.sameDirectionMinSec, S.tfSeconds * GUARD.sameDirectionTfMult))
      : Math.min(GUARD.reversalMaxSec, Math.max(GUARD.reversalMinSec, S.tfSeconds * GUARD.reversalTfMult));

    if (now - fin(lastSignal.closedAt || lastSignal.createdAt, 0) < minSec * 1000) {
      return sameDirection
        ? "SAME_DIRECTION_COOLDOWN"
        : "OPPOSITE_DIRECTION_COOLDOWN";
    }

    const lastEntry = fin(lastSignal.entry, 0);
    const entry = fin(signal.entry, 0);

    if (
      lastEntry > 0 &&
      entry > 0 &&
      lastSignal.dir !== signal.dir &&
      Math.abs(entry - lastEntry) / Math.abs(entry) < GUARD.absoluteMinMovePct
    ) {
      return "OPPOSITE_SIGNAL_SAME_PRICE_ZONE";
    }

    return null;
  }

  function autoTradeBlock(signal) {
    const now = Date.now();

    if (!S.enabled) {
      return "ENGINE_DISABLED";
    }

    if (!S.autoTrade) {
      return "AUTO_TRADE_DISABLED";
    }

    if (autoTradeLock || S.tradeBusy) {
      return "TRADE_BUSY";
    }

    if (S.dailyStopTriggered) {
      return "DAILY_STOP";
    }

    if (S.pauseUntil && S.pauseUntil > now) {
      return "PAUSED";
    }

    if (!signalIsFresh(signal)) {
      return "SIGNAL_EXPIRED";
    }

    if (signalMarketKey(signal) !== marketKey()) {
      return "SYMBOL_CHANGED";
    }

    if (fin(signal.confidence, 0) < fin(RISK.minAutoConfidence, 68)) {
      return "LOW_CONFIDENCE";
    }

    if (fin(signal.score, 0) < fin(RISK.minAutoScore, 72)) {
      return "LOW_SCORE";
    }

    if (fin(signal.agree, 0) < fin(RISK.minAutoAgree, 4)) {
      return "LOW_AGREEMENT";
    }

    if (
      signal.regime &&
      signal.regime.trend &&
      signal.regime.trend !== signal.dir &&
      fin(signal.score, 0) < fin(RISK.counterTrendMinScore, 82)
    ) {
      return "COUNTER_TREND_BLOCKED";
    }

    const cooldown = cooldownBlock(signal);

    if (cooldown) {
      return cooldown;
    }

    return null;
  }

  function updateStatsForResult(result, signal, trade) {
    const amount = fin(trade && trade.amount, fin(S.lastSizing && S.lastSizing.amount, 0));
    const payout = amount * 0.8;
    const res = String(result || "").toUpperCase();

    if (res === "WIN") {
      S.wins += 1;
      S.winStreak += 1;
      S.lossStreak = 0;
      S.sessionPnL += payout;
    } else if (res === "LOSS") {
      S.losses += 1;
      S.lossStreak += 1;
      S.winStreak = 0;
      S.sessionPnL -= amount;
    } else {
      S.draws += 1;

      if (RS.drawCountsInStats === false) {
        // آمار نمایش draw را نگه می‌داریم، ولی مارتینگل و streak تغییر نمی‌کند.
      }
    }

    S.sessionPnL = round(S.sessionPnL, 2);

    updateSymbolStats(res, signal);

    S.lastTradeResult = {
      result: res,
      amount,
      symbol: signal && signal.symbol,
      tfSeconds: signal && signal.tfSeconds,
      sessionPnL: S.sessionPnL,
      at: Date.now()
    };

    S.lastClosedSignal = {
      ...(signal || {}),
      closedAt: Date.now(),
      result: res
    };

    applyProtectionAfterResult(res);
  }

  function updateSymbolStats(result, signal) {
    const key = normSym(signal && signal.symbol);

    if (!key) {
      return;
    }

    const stats = S.symbolStats[key] || {
      wins: 0,
      losses: 0,
      draws: 0,
      last: [],
      blacklistUntil: 0
    };

    if (result === "WIN") {
      stats.wins += 1;
    } else if (result === "LOSS") {
      stats.losses += 1;
    } else {
      stats.draws += 1;
    }

    stats.last = Array.isArray(stats.last) ? stats.last : [];
    stats.last.push({
      result,
      at: Date.now()
    });

    stats.last = stats.last.slice(-Math.max(3, fin(RISK.symbolLastN, 10)));

    const trades = stats.last.filter((x) => x.result === "WIN" || x.result === "LOSS");
    const wins = trades.filter((x) => x.result === "WIN").length;
    const winRate = trades.length ? wins * 100 / trades.length : 100;

    stats.winRate = round(winRate, 1);

    if (
      trades.length >= fin(RISK.symbolMinTradesForBlacklist, 6) &&
      winRate < fin(RISK.symbolMinWinRate, 45)
    ) {
      stats.blacklistUntil = Date.now() + fin(RISK.symbolBlacklistMinutes, 30) * 60000;
      S.autoSwitch.blacklist[key] = {
        reason: "LOW_SYMBOL_WINRATE",
        expiresAt: stats.blacklistUntil,
        winRate: stats.winRate
      };
      S.autoSwitch.pendingForce = true;
    }

    S.symbolStats[key] = stats;
  }

  function applyProtectionAfterResult(result) {
    if (result !== "LOSS") {
      if (result === "WIN") {
        S.pauseUntil = 0;
        S.pauseReason = "";
      }

      return;
    }

    if (
      fin(RISK.lossPauseAfter, 2) > 0 &&
      S.lossStreak >= fin(RISK.lossPauseAfter, 2)
    ) {
      const pauseSec = Math.max(30, fin(RISK.lossPauseCandles, 5) * Math.max(1, S.tfSeconds));
      S.pauseUntil = Date.now() + pauseSec * 1000;
      S.pauseReason = "LOSS_PAUSE";
    }

    if (
      fin(RISK.hardPauseAfterLossStreak, 4) > 0 &&
      S.lossStreak >= fin(RISK.hardPauseAfterLossStreak, 4)
    ) {
      S.pauseUntil = Date.now() + fin(RISK.hardPauseMinutes, 15) * 60000;
      S.pauseReason = "HARD_LOSS_PAUSE";
      S.autoTrade = false;
    }

    if (
      fin(RISK.switchAfterLossStreak, 3) > 0 &&
      S.lossStreak >= fin(RISK.switchAfterLossStreak, 3)
    ) {
      S.autoSwitch.pendingForce = true;
    }

    if (
      fin(RISK.dailyStopLossPct, 5) > 0 &&
      S.sizeBalance > 0
    ) {
      const stopAmount = S.sizeBalance * fin(RISK.dailyStopLossPct, 5) / 100;

      if (S.sessionPnL <= -stopAmount) {
        S.dailyStopTriggered = true;
        S.autoTrade = false;
        S.pauseUntil = Date.now() + 24 * 60 * 60 * 1000;
        S.pauseReason = "DAILY_STOP";
      }
    }
  }

  async function updateMartinAfterResult(result, amount) {
    if (!S.martinEnabled) {
      return;
    }

    if (result === "WIN") {
      S.martinStep = 0;
      S.martinCurrentAmount = null;
      S.martinBaseAmount = null;
      S.martinChainId = 0;
      await sendBackground({ type: "ASP_MARTIN_WIN" });
      return;
    }

    if (result === "DRAW" && RS.drawKeepsMartinStep !== false) {
      return;
    }

    if (result === "LOSS") {
      const response = await sendBackground({
        type: "ASP_MARTIN_LOSS",
        baseAmount: S.martinBaseAmount || amount
      });

      if (response && response.ok) {
        if (response.reset) {
          S.martinStep = 0;
          S.martinCurrentAmount = null;
          S.martinBaseAmount = null;
          S.martinChainId = 0;
        } else {
          S.martinStep = Math.max(0, Math.floor(fin(response.step, 0)));
          S.martinCurrentAmount = response.amount || null;
          S.martinBaseAmount = response.baseAmount || S.martinBaseAmount || amount;
          S.martinChainId = response.chainId || S.martinChainId || Date.now();
        }
      } else {
        const nextStep = S.martinStep + 1;

        if (nextStep > S.martinMaxSteps) {
          S.martinStep = 0;
          S.martinCurrentAmount = null;
          S.martinBaseAmount = null;
          S.martinChainId = 0;
        } else {
          const base = S.martinBaseAmount || amount;
          S.martinStep = nextStep;
          S.martinBaseAmount = base;
          S.martinChainId = S.martinChainId || Date.now();
          S.martinCurrentAmount = round(
            clamp(base * Math.pow(S.martinMultiplier, nextStep), S.sizeMin, S.sizeMax),
            2
          );
        }
      }
    }
  }

  async function executeAutoTrade(signal) {
    if (!signal || autoTradeLock) {
      return;
    }

    const block = autoTradeBlock(signal);

    if (block) {
      S.lastAnalysis = {
        ...(S.lastAnalysis || {}),
        autoTradeBlocked: true,
        autoTradeBlockCode: block,
        autoTradeBlockMessage: faError(block)
      };
      render();
      return;
    }

    if (Date.now() - lastAutoAttemptAt < 1000) {
      return;
    }

    if (typeof window.ASP_TRADE !== "function") {
      S.lastAnalysis = {
        ...(S.lastAnalysis || {}),
        autoTradeBlocked: true,
        autoTradeBlockCode: "TRADE_FUNCTION_MISSING",
        autoTradeBlockMessage: "تابع اجرای معامله پیدا نشد"
      };
      render();
      return;
    }

    autoTradeLock = true;
    S.tradeBusy = true;
    lastAutoAttemptAt = Date.now();

    const amount = calculateAmount(signal);

    if (!S.martinBaseAmount) {
      S.martinBaseAmount = amount;
      S.martinChainId = S.martinChainId || Date.now();
    }

    render(true);

    try {
      const trade = await window.ASP_TRADE(
        signal.dir,
        amount,
        signal.expirySec
      );

      if (!trade || !trade.ok) {
        S.lastTradeResult = {
          ok: false,
          result: "ERROR",
          reason: trade && trade.reason,
          message: trade && trade.message,
          at: Date.now()
        };

        S.lastAnalysis = {
          ...(S.lastAnalysis || {}),
          tradeError: S.lastTradeResult
        };

        return;
      }

      S.activeSignal = {
        ...signal,
        trade,
        openedAt: Date.now(),
        amount
      };

      S.lastTradeResult = {
        ok: true,
        result: "OPEN",
        amount,
        symbol: signal.symbol,
        tfSeconds: signal.tfSeconds,
        at: Date.now()
      };

      render(true);

      let result = null;

      if (typeof window.ASP_WAIT_RESULT === "function") {
        const waitResult = await window.ASP_WAIT_RESULT({
          ...trade,
          amount,
          signal
        });

        if (waitResult && waitResult.ok) {
          result = waitResult.result;
        }
      }

      if (!result) {
        result = "DRAW";
      }

      updateStatsForResult(result, signal, {
        ...trade,
        amount
      });

      await updateMartinAfterResult(result, amount);

      S.activeSignal = null;

      if (result === "LOSS") {
        maybeRequestAutoSwitch("LOSS");
      }

      scheduleSave();
    } catch (error) {
      S.lastTradeResult = {
        ok: false,
        result: "ERROR",
        message: error.message,
        at: Date.now()
      };
    } finally {
      S.tradeBusy = false;
      autoTradeLock = false;
      render(true);
    }
  }

  function noteRejectedAnalysis(analysis) {
    const code =
      analysis &&
      (analysis.blockCode || analysis.reason || "NO_SIGNAL");

    if (!S.autoSwitchSymbol) {
      return;
    }

    const rejectCodes = Array.isArray(AUTO.rejectCodes)
      ? AUTO.rejectCodes
      : [];

    const patienceCodes = Array.isArray(AUTO.patienceCodes)
      ? AUTO.patienceCodes
      : [];

    if (rejectCodes.includes(code)) {
      S.autoSwitch.rejectStreak += 1;
      S.autoSwitch.lastReason = code;
    } else if (patienceCodes.includes(code)) {
      S.autoSwitch.lastReason = code;
    }

    if (code === "LOW_VOLATILITY" || code === "SQUEEZE_WAIT") {
      S.autoSwitch.badCandles += 1;
    }

    if (
      S.autoSwitch.rejectStreak >= S.autoSwitchRejects ||
      S.autoSwitch.badCandles >= fin(AUTO.maxBadCandles, 10)
    ) {
      maybeRequestAutoSwitch(code);
    }
  }

  function maybeRequestAutoSwitch(reason) {
    if (!S.autoSwitchSymbol) {
      return;
    }

    if (S.tradeBusy || S.activeSignal) {
      S.autoSwitch.pendingForce = true;
      return;
    }

    const now = Date.now();

    if (now < S.autoSwitch.warmupUntil) {
      return;
    }

    if (now - S.autoSwitch.lastSwitchAt < fin(AUTO.minSwitchGapMs, 120000)) {
      return;
    }

    requestAutoSwitch(reason);
  }

  async function requestAutoSwitch(reason) {
    if (S.autoSwitch.busy || typeof window.ASP_SWITCH_SYMBOL !== "function") {
      return;
    }

    S.autoSwitch.busy = true;
    render(true);

    try {
      const current = normSym(S.symbol);
      const blacklist = S.autoSwitch.blacklist || {};
      const excluded = [current];

      for (const [symbol, value] of Object.entries(blacklist)) {
        let until = 0;

        if (typeof value === "number") {
          until = value;
        } else if (value && typeof value === "object") {
          until = fin(value.expiresAt || value.until || value.blacklistUntil, 0);
        }

        if (until > Date.now()) {
          excluded.push(symbol);
        }
      }

      const result = await window.ASP_SWITCH_SYMBOL({
        minPayout: S.autoSwitchMinPayout,
        exclude: excluded,
        reason
      });

      S.autoSwitch.lastResult = result;
      S.autoSwitch.lastReason = reason || "";

      if (result && result.ok) {
        S.autoSwitch.lastSwitchAt = Date.now();
        S.autoSwitch.rejectStreak = 0;
        S.autoSwitch.badCandles = 0;
        S.autoSwitch.pendingForce = false;
        S.autoSwitch.currentSymbolSince = Date.now();
        S.autoSwitch.warmupUntil = Date.now() + fin(AUTO.warmupSeconds, 20) * 1000;
        S.autoSwitch.switchHistory.push({
          at: Date.now(),
          from: S.symbol,
          to: result.symbol,
          payout: result.payout,
          reason
        });
        S.autoSwitch.switchHistory = S.autoSwitch.switchHistory.slice(-20);
      }
    } catch (error) {
      S.autoSwitch.lastResult = {
        ok: false,
        reason: "SWITCH_ERROR",
        message: error.message
      };
    } finally {
      S.autoSwitch.busy = false;
      scheduleSave();
      render(true);
    }
  }

  function analyzeCurrentData() {
    if (!S.enabled) {
      S.lastAnalysis = {
        ok: true,
        blocked: true,
        blockCode: "ENGINE_DISABLED",
        reason: "ENGINE_DISABLED",
        message: faError("ENGINE_DISABLED")
      };
      render();
      return;
    }

    if (
      !window.ASP_ENGINE ||
      typeof window.ASP_ENGINE.analyze !== "function"
    ) {
      S.lastAnalysis = {
        ok: false,
        blocked: true,
        blockCode: "ENGINE_MISSING",
        reason: "ENGINE_MISSING",
        message: faError("ENGINE_MISSING")
      };
      render();
      return;
    }

    const closed = lastClosed(S.candles);
    const closedTime = cTime(closed);

    if (!closedTime || closedTime === S.lastAnalyzedCandle) {
      return;
    }

    S.lastAnalyzedCandle = closedTime;

    let analysis;

    try {
      analysis = window.ASP_ENGINE.analyze(
        S.candles,
        S.tfSeconds,
        S.symbol,
        {
          state: S
        }
      );
    } catch (error) {
      analysis = {
        ok: false,
        blocked: true,
        blockCode: "ENGINE_ERROR",
        reason: "ENGINE_ERROR",
        message: error.message
      };
    }

    S.lastAnalysis = analysis;

    if (analysis && analysis.signal && !analysis.blocked) {
      const signal = {
        ...analysis.signal,
        symbol: S.symbol,
        tfSeconds: S.tfSeconds
      };

      S.lastValidSignalAt = Date.now();

      if (signal.candleTime !== S.lastSignalCandle) {
        S.lastSignalCandle = signal.candleTime;
        S.lastSignalTime = Date.now();
        S.activeSignal = signal;
        beep(signal.dir);
        executeAutoTrade(signal);
      }
    } else {
      noteRejectedAnalysis(analysis);
    }

    scheduleSave();
    render(true);
  }

  function normalizeInputCandles(candles) {
    if (!Array.isArray(candles)) {
      return [];
    }

    return candles
      .map((c) => ({
        time: Math.floor(fin(c.time, 0)),
        open: fin(c.open, NaN),
        high: fin(c.high, NaN),
        low: fin(c.low, NaN),
        close: fin(c.close, NaN),
        volume: fin(c.volume, 0)
      }))
      .filter((c) => {
        return (
          c.time > 0 &&
          Number.isFinite(c.open) &&
          Number.isFinite(c.high) &&
          Number.isFinite(c.low) &&
          Number.isFinite(c.close)
        );
      })
      .map((c) => {
        c.high = Math.max(c.high, c.open, c.close);
        c.low = Math.min(c.low, c.open, c.close);
        return c;
      })
      .sort((a, b) => a.time - b.time);
  }

  window.ASP_ONDATA = function (candles, tfSeconds, symbol) {
    dailyResetIfNeeded();
    cleanupProtection();

    const normalized = normalizeInputCandles(candles);
    const tf = Math.max(1, Math.round(fin(tfSeconds, 60)));
    const sym = String(symbol || S.symbol || "UNKNOWN").trim();

    const hash = dataHash(normalized, tf, sym);

    if (!hash || hash === lastDataHash) {
      return;
    }

    lastDataHash = hash;

    const oldMarket = marketKey();

    S.candles = normalized;
    S.tfSeconds = tf;
    S.symbol = sym;

    if (marketKey() !== oldMarket) {
      S.activeSignal = null;
      S.lastAnalysis = null;
      S.lastAnalyzedCandle = 0;
      S.lastSignalCandle = 0;
      S.autoSwitch.currentSymbolSince = Date.now();
      S.autoSwitch.warmupUntil = Date.now() + fin(AUTO.warmupSeconds, 20) * 1000;
    }

    S.autoSwitch.ready =
      normalized.length >= Math.max(1, fin(AUTO.warmupCandles, 1)) &&
      Date.now() >= S.autoSwitch.warmupUntil;

    if (S.autoSwitch.pendingForce && S.autoSwitch.ready && !S.tradeBusy) {
      requestAutoSwitch("PENDING_FORCE");
    }

    analyzeCurrentData();
    render();
  };

  window.ASP_UNPAUSE = async function () {
    S.pauseUntil = 0;
    S.pauseReason = "";
    S.dailyStopTriggered = false;
    S.lossStreak = 0;
    await sendBackground({ type: "ASP_UNPAUSE" });
    scheduleSave();
    render(true);

    return {
      ok: true
    };
  };

  window.ASP_RESET_STATS = async function () {
    S.wins = 0;
    S.losses = 0;
    S.draws = 0;
    S.lossStreak = 0;
    S.winStreak = 0;
    S.sessionPnL = 0;
    S.sessionStartBalance = null;
    S.symbolStats = {};
    S.lastTradeResult = null;
    await sendBackground({ type: "ASP_RESET_STATS" });
    scheduleSave();
    render(true);

    return {
      ok: true
    };
  };

  window.ASP_RESET_MARTIN = async function () {
    S.martinStep = 0;
    S.martinCurrentAmount = null;
    S.martinBaseAmount = null;
    S.martinChainId = 0;
    await sendBackground({ type: "ASP_RESET_MARTIN" });
    scheduleSave();
    render(true);

    return {
      ok: true
    };
  };

  window.ASP_RESET_ALL = async function () {
    await sendBackground({ type: "ASP_RESET_ALL" });
    Object.assign(S, JSON.parse(JSON.stringify(DEFAULT_STATE)));
    await loadSettings();
    render(true);

    return {
      ok: true
    };
  };

  window.ASP_FORCE_SWITCH = function () {
    requestAutoSwitch("MANUAL_FORCE");
  };

  window.ASP_STATUS = function () {
    return {
      ok: true,
      version: VERSION,
      state: S,
      storage: stateToStorage()
    };
  };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") {
      return;
    }

    const changed = {};

    for (const [key, item] of Object.entries(changes)) {
      changed[key] = item.newValue;
    }

    applySettings({
      ...stateToStorage(),
      ...changed
    });

    render(true);
  });

  setInterval(() => {
    dailyResetIfNeeded();
    cleanupProtection();

    if (S.autoSwitch.pendingForce && S.autoSwitch.ready && !S.tradeBusy) {
      requestAutoSwitch("PENDING_FORCE_INTERVAL");
    }

    render();
  }, 1000);

  loadSettings().then(() => {
    log("inject v2.8.0 loaded");
    render(true);
  });
})();
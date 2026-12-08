// SabzSignal Pro v2.8.0 | Service Worker | sabztraders
"use strict";

const VERSION = "2.8.0";

const DEFAULT_SETTINGS = {
  enabled: false,
  autoTrade: false,
  soundEnabled: true,
  tradeAmount: 1,

  aspWins: 0,
  aspLosses: 0,
  aspDraws: 0,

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
  autoSwitchLastAt: 0,
  autoSwitchHistory: [],
  autoSwitchBlacklist: {},

  lossStreak: 0,
  winStreak: 0,
  pauseUntil: 0,
  pauseReason: "",
  dailyStopTriggered: false,

  sessionPnL: 0,
  sessionStartBalance: null,
  lastSessionDate: "",

  symbolStats: {},
  lastValidSignalAt: 0,
  lastTradeResult: null
};

function todayKey() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function getLocal(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, (result) => {
      if (chrome.runtime.lastError) {
        console.error(
          "[SabzSignal] storage get failed:",
          chrome.runtime.lastError.message
        );
        resolve({});
        return;
      }

      resolve(result || {});
    });
  });
}

function setLocal(values) {
  return new Promise((resolve) => {
    chrome.storage.local.set(values, () => {
      if (chrome.runtime.lastError) {
        console.error(
          "[SabzSignal] storage set failed:",
          chrome.runtime.lastError.message
        );
      }

      resolve();
    });
  });
}

async function initialiseSettings() {
  const stored = await getLocal(Object.keys(DEFAULT_SETTINGS));
  const missing = {};

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (stored[key] === undefined || stored[key] === null) {
      missing[key] = value;
    }
  }

  // autoTrade همیشه در شروع خاموش است تا معامله ناخواسته رخ ندهد.
  missing.autoTrade = false;

  if (!stored.lastSessionDate) {
    missing.lastSessionDate = todayKey();
  }

  await setLocal(missing);
  await dailyResetIfNeeded();
  await cleanupBlacklist();

  console.log(
    "[SabzSignal] service worker v2.8.0 ready, defaults applied:",
    Object.keys(missing)
  );
}

async function dailyResetIfNeeded() {
  const stored = await getLocal([
    "lastSessionDate",
    "sessionPnL",
    "dailyStopTriggered",
    "lossStreak",
    "winStreak",
    "pauseUntil",
    "pauseReason"
  ]);

  const today = todayKey();

  if (stored.lastSessionDate === today) {
    return false;
  }

  await setLocal({
    lastSessionDate: today,
    sessionPnL: 0,
    sessionStartBalance: null,
    dailyStopTriggered: false,
    lossStreak: 0,
    winStreak: 0,
    pauseUntil: 0,
    pauseReason: ""
  });

  console.log("[SabzSignal] daily reset applied for", today);

  return true;
}

async function cleanupBlacklist() {
  const stored = await getLocal(["autoSwitchBlacklist", "symbolStats"]);
  const now = Date.now();

  const blacklist = stored.autoSwitchBlacklist || {};
  const cleanedBlacklist = {};

  for (const [symbol, value] of Object.entries(blacklist)) {
    let until = 0;

    if (typeof value === "number") {
      until = value;
    } else if (value && typeof value === "object") {
      until = Number(value.expiresAt || value.until || value.blacklistUntil || 0);
    }

    if (until > now) {
      cleanedBlacklist[symbol] = value;
    }
  }

  const symbolStats = stored.symbolStats || {};

  for (const stat of Object.values(symbolStats)) {
    if (stat && Number(stat.blacklistUntil || 0) <= now) {
      stat.blacklistUntil = 0;
    }
  }

  await setLocal({
    autoSwitchBlacklist: cleanedBlacklist,
    symbolStats
  });
}

async function martinLoss(baseAmount) {
  const stored = await getLocal([
    "martinEnabled",
    "martinMultiplier",
    "martinMaxSteps",
    "martinStep",
    "martinBaseAmount",
    "martinChainId",
    "sizeMin",
    "sizeMax"
  ]);

  if (!stored.martinEnabled) {
    return { ok: true, reset: true };
  }

  const multiplier = Math.max(1, Number(stored.martinMultiplier) || 2);
  const maxSteps = Math.max(0, Math.floor(Number(stored.martinMaxSteps) || 3));
  const base = Math.max(0.01, Number(stored.martinBaseAmount || baseAmount) || 1);
  const minAmount = Math.max(0.01, Number(stored.sizeMin) || 1);
  const maxAmount = Math.max(minAmount, Number(stored.sizeMax) || 150);
  const nextStep = Math.floor(Number(stored.martinStep) || 0) + 1;

  if (nextStep > maxSteps) {
    await setLocal({
      martinStep: 0,
      martinCurrentAmount: null,
      martinBaseAmount: null,
      martinChainId: 0
    });

    return { ok: true, reset: true };
  }

  const amount = Math.min(
    maxAmount,
    Math.max(minAmount, base * Math.pow(multiplier, nextStep))
  );

  const chainId = Number(stored.martinChainId) || Date.now();

  await setLocal({
    martinStep: nextStep,
    martinCurrentAmount: Math.round(amount * 100) / 100,
    martinBaseAmount: base,
    martinChainId: chainId
  });

  return {
    ok: true,
    reset: false,
    step: nextStep,
    amount: Math.round(amount * 100) / 100,
    baseAmount: base,
    chainId
  };
}

async function resetMartin() {
  await setLocal({
    martinStep: 0,
    martinCurrentAmount: null,
    martinBaseAmount: null,
    martinChainId: 0
  });
}

async function resetStats() {
  await setLocal({
    aspWins: 0,
    aspLosses: 0,
    aspDraws: 0,
    lossStreak: 0,
    winStreak: 0,
    sessionPnL: 0,
    sessionStartBalance: null,
    symbolStats: {},
    lastTradeResult: null
  });
}

async function resetAll() {
  const fresh = {
    ...DEFAULT_SETTINGS,
    autoTrade: false,
    lastSessionDate: todayKey()
  };

  await setLocal(fresh);
}

chrome.runtime.onInstalled.addListener(() => {
  initialiseSettings();
});

chrome.runtime.onStartup.addListener(() => {
  initialiseSettings();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const type = message && message.type;

  if (type === "ASP_PING") {
    sendResponse({ ok: true, version: VERSION, at: Date.now() });
    return false;
  }

  if (type === "ASP_MARTIN_LOSS") {
    martinLoss(message.baseAmount).then(sendResponse);
    return true;
  }

  if (type === "ASP_MARTIN_WIN") {
    resetMartin().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (type === "ASP_RESET_MARTIN") {
    resetMartin().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (type === "ASP_RESET_STATS") {
    resetStats().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (type === "ASP_RESET_ALL") {
    resetAll().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (type === "ASP_UNPAUSE") {
    setLocal({
      pauseUntil: 0,
      pauseReason: "",
      dailyStopTriggered: false,
      lossStreak: 0
    }).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (type === "ASP_DAILY_RESET") {
    dailyResetIfNeeded().then((applied) => sendResponse({ ok: true, applied }));
    return true;
  }

  if (type === "ASP_CLEANUP") {
    cleanupBlacklist().then(() => sendResponse({ ok: true }));
    return true;
  }

  sendResponse({ ok: false, reason: "UNKNOWN_MESSAGE" });
  return false;
});
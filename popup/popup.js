// SabzSignal Pro v2.8.0 | Popup | sabztraders
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const VERSION = "2.8.0";
  const $ = (id) => document.getElementById(id);

  const DEFAULTS = {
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

    autoSwitchSymbol: false,
    autoSwitchMinPayout: 78,
    autoSwitchMinSeconds: 60,
    autoSwitchRejects: 8,

    aspWins: 0,
    aspLosses: 0,
    aspDraws: 0,

    lossStreak: 0,
    sessionPnL: 0,
    pauseUntil: 0,
    pauseReason: "",
    dailyStopTriggered: false
  };

  const el = {
    enabled: $("enabled"),
    autoTrade: $("autoTrade"),
    soundEnabled: $("soundEnabled"),
    tradeAmount: $("tradeAmount"),

    sizingEnabled: $("sizingEnabled"),
    sizingFields: $("sizingFields"),
    sizeBalance: $("sizeBalance"),
    sizeMin: $("sizeMin"),
    sizeMax: $("sizeMax"),
    sizeRisk: $("sizeRisk"),

    martinEnabled: $("martinEnabled"),
    martinFields: $("martinFields"),
    martinMultiplier: $("martinMultiplier"),
    martinMaxSteps: $("martinMaxSteps"),

    autoSwitchSymbol: $("autoSwitchSymbol"),
    switchFields: $("switchFields"),
    autoSwitchMinPayout: $("autoSwitchMinPayout"),
    autoSwitchMinSeconds: $("autoSwitchMinSeconds"),
    autoSwitchRejects: $("autoSwitchRejects"),
    switchNow: $("switchNow"),

    comboWarn: $("comboWarn"),

    statWins: $("statWins"),
    statLosses: $("statLosses"),
    statDraws: $("statDraws"),
    statRate: $("statRate"),
    statPnl: $("statPnl"),
    statStreak: $("statStreak"),

    statusPause: $("statusPause"),
    statusDaily: $("statusDaily"),
    btnUnpause: $("btnUnpause"),

    resetStats: $("resetStats"),
    resetMartin: $("resetMartin"),
    resetAll: $("resetAll")
  };

  const missing = Object.entries(el)
    .filter(([, node]) => !node)
    .map(([key]) => key);

  if (missing.length) {
    console.error("[SabzSignal] popup elements missing:", missing);
    return;
  }

  function fin(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function round(value, digits) {
    const p = Math.pow(10, digits || 2);
    return Math.round(fin(value, 0) * p) / p;
  }

  function readNumber(node, fallback, min, max) {
    let value = fin(node.value, fallback);

    if (min !== undefined) {
      value = Math.max(min, value);
    }

    if (max !== undefined) {
      value = Math.min(max, value);
    }

    return value;
  }

  function getLocal(keys) {
    return new Promise((resolve) => {
      chrome.storage.local.get(keys, (result) => {
        if (chrome.runtime.lastError) {
          console.error(
            "[SabzSignal] popup storage get failed:",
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
            "[SabzSignal] popup storage set failed:",
            chrome.runtime.lastError.message
          );
        }

        resolve();
      });
    });
  }

  function sendBackground(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false, reason: chrome.runtime.lastError.message });
            return;
          }

          resolve(response || { ok: false });
        });
      } catch (error) {
        resolve({ ok: false, reason: error.message });
      }
    });
  }

  function runInActiveTab(fn) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];

      if (!tab || !tab.id) {
        return;
      }

      try {
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          world: "ISOLATED",
          func: fn
        });
      } catch (error) {
        console.warn("[SabzSignal] popup cannot reach the page:", error.message);
      }
    });
  }

  function syncCollapse() {
    el.sizingFields.classList.toggle("open", el.sizingEnabled.checked);
    el.martinFields.classList.toggle("open", el.martinEnabled.checked);
    el.switchFields.classList.toggle("open", el.autoSwitchSymbol.checked);

    el.comboWarn.classList.toggle(
      "show",
      el.autoTrade.checked && el.martinEnabled.checked
    );
  }

  function applyStats(stored) {
    const wins = Math.max(0, Math.floor(fin(stored.aspWins, 0)));
    const losses = Math.max(0, Math.floor(fin(stored.aspLosses, 0)));
    const draws = Math.max(0, Math.floor(fin(stored.aspDraws, 0)));
    const total = wins + losses;

    el.statWins.textContent = String(wins);
    el.statLosses.textContent = String(losses);
    el.statDraws.textContent = String(draws);
    el.statRate.textContent = total
      ? `${Math.round(wins * 100 / total)}%`
      : "0%";

    const pnl = round(fin(stored.sessionPnL, 0), 2);

    el.statPnl.textContent = pnl > 0 ? `+${pnl}` : String(pnl);
    el.statPnl.className = pnl > 0 ? "ok" : pnl < 0 ? "bad" : "";

    const streak = Math.max(0, Math.floor(fin(stored.lossStreak, 0)));
    el.statStreak.textContent = String(streak);

    const pauseUntil = fin(stored.pauseUntil, 0);
    const now = Date.now();

    if (pauseUntil > now) {
      const seconds = Math.ceil((pauseUntil - now) / 1000);
      const text = seconds > 90
        ? `${Math.ceil(seconds / 60)} دقیقه`
        : `${seconds} ثانیه`;

      el.statusPause.textContent = `متوقف (${text})`;
      el.statusPause.className = "warn";
    } else {
      el.statusPause.textContent = "فعال";
      el.statusPause.className = "ok";
    }

    if (stored.dailyStopTriggered) {
      el.statusDaily.textContent = "فعال شده";
      el.statusDaily.className = "bad";
    } else {
      el.statusDaily.textContent = "عمل نکرده";
      el.statusDaily.className = "ok";
    }
  }

  function applySettings(stored) {
    el.enabled.checked = !!stored.enabled;
    el.autoTrade.checked = !!stored.autoTrade;
    el.soundEnabled.checked = stored.soundEnabled !== false;

    el.tradeAmount.value = String(
      clamp(fin(stored.tradeAmount, DEFAULTS.tradeAmount), 0.1, 100000)
    );

    el.sizingEnabled.checked = !!stored.sizingEnabled;

    el.sizeBalance.value = String(
      Math.max(1, fin(stored.sizeBalance, DEFAULTS.sizeBalance))
    );

    el.sizeMin.value = String(
      Math.max(0.1, fin(stored.sizeMin, DEFAULTS.sizeMin))
    );

    el.sizeMax.value = String(
      Math.max(1, fin(stored.sizeMax, DEFAULTS.sizeMax))
    );

    el.sizeRisk.value = String(
      clamp(fin(stored.sizeRisk, DEFAULTS.sizeRisk), 0.1, 100)
    );

    el.martinEnabled.checked = !!stored.martinEnabled;

    el.martinMultiplier.value = String(
      clamp(fin(stored.martinMultiplier, DEFAULTS.martinMultiplier), 1, 5)
    );

    el.martinMaxSteps.value = String(
      clamp(
        Math.floor(fin(stored.martinMaxSteps, DEFAULTS.martinMaxSteps)),
        0,
        10
      )
    );

    el.autoSwitchSymbol.checked = !!stored.autoSwitchSymbol;

    el.autoSwitchMinPayout.value = String(
      clamp(
        fin(stored.autoSwitchMinPayout, DEFAULTS.autoSwitchMinPayout),
        1,
        100
      )
    );

    el.autoSwitchMinSeconds.value = String(
      Math.max(
        10,
        fin(stored.autoSwitchMinSeconds, DEFAULTS.autoSwitchMinSeconds)
      )
    );

    el.autoSwitchRejects.value = String(
      clamp(
        Math.floor(fin(stored.autoSwitchRejects, DEFAULTS.autoSwitchRejects)),
        1,
        50
      )
    );

    syncCollapse();
    applyStats(stored);
  }

  async function saveSettings() {
    const sizeMin = readNumber(el.sizeMin, DEFAULTS.sizeMin, 0.1, 100000);

    const sizeMax = Math.max(
      sizeMin,
      readNumber(el.sizeMax, DEFAULTS.sizeMax, 1, 1000000)
    );

    const values = {
      enabled: el.enabled.checked,
      autoTrade: el.autoTrade.checked,
      soundEnabled: el.soundEnabled.checked,
      tradeAmount: readNumber(
        el.tradeAmount,
        DEFAULTS.tradeAmount,
        0.1,
        100000
      ),

      sizingEnabled: el.sizingEnabled.checked,
      sizeBalance: readNumber(
        el.sizeBalance,
        DEFAULTS.sizeBalance,
        1,
        100000000
      ),
      sizeMin,
      sizeMax,
      sizeRisk: readNumber(el.sizeRisk, DEFAULTS.sizeRisk, 0.1, 100),

      martinEnabled: el.martinEnabled.checked,
      martinMultiplier: readNumber(
        el.martinMultiplier,
        DEFAULTS.martinMultiplier,
        1,
        5
      ),
      martinMaxSteps: Math.floor(
        readNumber(el.martinMaxSteps, DEFAULTS.martinMaxSteps, 0, 10)
      ),

      autoSwitchSymbol: el.autoSwitchSymbol.checked,
      autoSwitchMinPayout: readNumber(
        el.autoSwitchMinPayout,
        DEFAULTS.autoSwitchMinPayout,
        1,
        100
      ),
      autoSwitchMinSeconds: readNumber(
        el.autoSwitchMinSeconds,
        DEFAULTS.autoSwitchMinSeconds,
        10,
        3600
      ),
      autoSwitchRejects: Math.floor(
        readNumber(el.autoSwitchRejects, DEFAULTS.autoSwitchRejects, 1, 50)
      )
    };

    el.sizeMax.value = String(sizeMax);

    await setLocal(values);
    syncCollapse();
  }

  const inputs = [
    el.enabled,
    el.autoTrade,
    el.soundEnabled,
    el.tradeAmount,
    el.sizingEnabled,
    el.sizeBalance,
    el.sizeMin,
    el.sizeMax,
    el.sizeRisk,
    el.martinEnabled,
    el.martinMultiplier,
    el.martinMaxSteps,
    el.autoSwitchSymbol,
    el.autoSwitchMinPayout,
    el.autoSwitchMinSeconds,
    el.autoSwitchRejects
  ];

  for (const node of inputs) {
    node.addEventListener("change", saveSettings);
  }

  el.btnUnpause.addEventListener("click", async () => {
    await setLocal({
      pauseUntil: 0,
      pauseReason: "",
      dailyStopTriggered: false,
      lossStreak: 0
    });

    await sendBackground({ type: "ASP_UNPAUSE" });

    runInActiveTab(() => {
      if (typeof window.ASP_UNPAUSE === "function") {
        window.ASP_UNPAUSE();
      }
    });

    const stored = await getLocal(null);
    applyStats({ ...DEFAULTS, ...stored });
  });

  el.switchNow.addEventListener("click", () => {
    runInActiveTab(() => {
      if (typeof window.ASP_FORCE_SWITCH === "function") {
        window.ASP_FORCE_SWITCH();
      }
    });
  });

  el.resetStats.addEventListener("click", async () => {
    await sendBackground({ type: "ASP_RESET_STATS" });

    runInActiveTab(() => {
      if (typeof window.ASP_RESET_STATS === "function") {
        window.ASP_RESET_STATS();
      }
    });

    const stored = await getLocal(null);
    applyStats({ ...DEFAULTS, ...stored });
  });

  el.resetMartin.addEventListener("click", async () => {
    await sendBackground({ type: "ASP_RESET_MARTIN" });

    runInActiveTab(() => {
      if (typeof window.ASP_RESET_MARTIN === "function") {
        window.ASP_RESET_MARTIN();
      }
    });
  });

  el.resetAll.addEventListener("click", async () => {
    const ok = window.confirm(
      "همه تنظیمات، آمار، مارتینگل و وضعیت‌های محافظتی به حالت پیش‌فرض برمی‌گردند. ادامه می‌دهی؟"
    );

    if (!ok) {
      return;
    }

    await sendBackground({ type: "ASP_RESET_ALL" });

    runInActiveTab(() => {
      if (typeof window.ASP_RESET_ALL === "function") {
        window.ASP_RESET_ALL();
      }
    });

    const stored = await getLocal(null);
    applySettings({ ...DEFAULTS, ...stored });
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") {
      return;
    }

    const statKeys = [
      "aspWins",
      "aspLosses",
      "aspDraws",
      "sessionPnL",
      "lossStreak",
      "pauseUntil",
      "pauseReason",
      "dailyStopTriggered"
    ];

    const settingKeys = [
      "enabled",
      "autoTrade",
      "soundEnabled",
      "martinEnabled",
      "sizingEnabled",
      "autoSwitchSymbol"
    ];

    const touchesStats = Object.keys(changes).some((key) =>
      statKeys.includes(key)
    );

    const touchesToggles = Object.keys(changes).some((key) =>
      settingKeys.includes(key)
    );

    if (!touchesStats && !touchesToggles) {
      return;
    }

    getLocal(null).then((stored) => {
      const merged = { ...DEFAULTS, ...stored };

      if (touchesToggles) {
        el.enabled.checked = !!merged.enabled;
        el.autoTrade.checked = !!merged.autoTrade;
        el.soundEnabled.checked = merged.soundEnabled !== false;
        el.martinEnabled.checked = !!merged.martinEnabled;
        el.sizingEnabled.checked = !!merged.sizingEnabled;
        el.autoSwitchSymbol.checked = !!merged.autoSwitchSymbol;
        syncCollapse();
      }

      applyStats(merged);
    });
  });

  setInterval(() => {
    getLocal([
      "aspWins",
      "aspLosses",
      "aspDraws",
      "sessionPnL",
      "lossStreak",
      "pauseUntil",
      "dailyStopTriggered"
    ]).then((stored) => {
      applyStats({ ...DEFAULTS, ...stored });
    });
  }, 1000);

  getLocal(null).then((stored) => {
    applySettings({ ...DEFAULTS, ...stored });
    console.log(`[SabzSignal] popup v${VERSION} loaded`);
  });
});
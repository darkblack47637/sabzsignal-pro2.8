// SabzSignal Pro v2.8.0 | On-page Overlay | sabztraders
(function () {
  "use strict";

  if (window.SABZSIGNAL_OVERLAY_280) {
    return;
  }

  window.SABZSIGNAL_OVERLAY_280 = true;

  const VERSION = "2.8.0";
  const CONFIG = window.ASP_CONFIG || {};
  const UI = CONFIG.ui || {};

  const PANEL_ID = UI.panelId || "sabzsignal-pro-panel";
  const STYLE_ID = "sabzsignal-pro-overlay-style-280";
  const ALERT_ID = "sabzsignal-pro-alert-280";

  const BLOCK_FA = {
    ENGINE_DISABLED: "موتور خاموش است",
    ENGINE_MISSING: "موتور تحلیل بارگذاری نشده",
    ENGINE_ERROR: "خطا در موتور تحلیل",
    NOT_READY: "داده کافی نیست",
    WARMUP: "در حال تکمیل داده‌ها",
    LOW_VOLATILITY: "نوسان بازار کافی نیست",
    HIGH_VOLATILITY: "نوسان بازار بیش از حد است",
    NO_DIRECTION: "جهت معتبر پیدا نشد",
    LOW_AGREEMENT: "همگرایی ماژول‌ها کافی نیست",
    MODULE_CONFLICT: "میان ماژول‌ها تضاد وجود دارد",
    LOW_SCORE: "امتیاز سیگنال کافی نیست",
    RANGE_MIDDLE: "قیمت در میانه بازار رنج است",
    NO_ROOM_TO_RESISTANCE: "فضای کافی تا مقاومت نیست",
    NO_ROOM_TO_SUPPORT: "فضای کافی تا حمایت نیست",
    SQUEEZE_WAIT: "فشردگی بازار؛ منتظر جهت",
    BREAKOUT_PENDING: "منتظر تأیید شکست مقاومت",
    BREAKDOWN_PENDING: "منتظر تأیید شکست حمایت",
    AT_RESISTANCE_WAIT: "قیمت روی مقاومت است",
    AT_SUPPORT_WAIT: "قیمت روی حمایت است",
    GENERAL_COOLDOWN: "فاصله لازم تا سیگنال بعدی",
    SAME_DIRECTION_COOLDOWN: "قفل موقت سیگنال هم‌جهت",
    OPPOSITE_DIRECTION_COOLDOWN: "قفل موقت سیگنال معکوس",
    OPPOSITE_SIGNAL_SAME_PRICE_ZONE: "سیگنال معکوس در همان محدوده قیمت",
    AUTO_TRADE_DISABLED: "اجرای خودکار خاموش است",
    TRADE_BUSY: "یک معامله در حال اجرا است",
    SIGNAL_EXPIRED: "سیگنال منقضی شده است",
    SYMBOL_CHANGED: "نماد یا تایم‌فریم تغییر کرده است",
    LOW_CONFIDENCE: "اطمینان سیگنال کافی نیست",
    COUNTER_TREND_BLOCKED: "سیگنال خلاف روند مسدود شد",
    PAUSED: "اجرای خودکار موقتاً متوقف است",
    DAILY_STOP: "حد ضرر روزانه فعال شده است",
    TRADE_FUNCTION_MISSING: "تابع اجرای معامله در دسترس نیست",
    TV_NO_TRADE: "اجرای معامله در TradingView ممکن نیست"
  };

  const REGIME_FA = {
    trend: "روند قدرتمند",
    emerging: "روند نوظهور",
    emerging_trend: "روند نوظهور",
    range: "بازار رنج",
    squeeze: "فشردگی",
    transition: "بازار در حال گذار",
    bullish: "روند صعودی",
    bearish: "روند نزولی",
    neutral: "خنثی"
  };

  const SETUP_FA = {
    BREAKOUT: "شکست سطح",
    BREAKDOWN: "شکست حمایت",
    LEVEL_REACTION: "واکنش به سطح",
    REVERSAL: "بازگشت قیمت",
    PULLBACK: "پول‌بک روند",
    TREND: "ادامه روند",
    MOMENTUM: "حرکت مومنتوم",
    RANGE_REVERSAL: "بازگشت از محدوده"
  };

  const RESULT_FA = {
    OPEN: "معامله باز",
    WIN: "برد",
    LOSS: "باخت",
    DRAW: "مساوی",
    ERROR: "خطا"
  };

  let panel = null;
  let alertBox = null;
  let currentState = null;
  let collapsed = false;
  let dragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let previousSignalKey = "";
  let previousResultKey = "";
  let alertTimer = null;
  let clockTimer = null;

  function fin(value, fallback) {
    const number = Number(value);

    return Number.isFinite(number)
      ? number
      : fallback === undefined
        ? 0
        : fallback;
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatNumber(value, maximumDigits) {
    const number = fin(value, NaN);

    if (!Number.isFinite(number)) {
      return "—";
    }

    const abs = Math.abs(number);
    let digits = maximumDigits;

    if (digits === undefined) {
      if (abs >= 1000) {
        digits = 2;
      } else if (abs >= 1) {
        digits = 4;
      } else {
        digits = 6;
      }
    }

    return number.toLocaleString("en-US", {
      maximumFractionDigits: digits
    });
  }

  function formatMoney(value) {
    const number = fin(value, 0);
    const prefix = number > 0 ? "+" : "";

    return `${prefix}${formatNumber(number, 2)}`;
  }

  function formatPercent(value) {
    const number = fin(value, NaN);

    if (!Number.isFinite(number)) {
      return "—";
    }

    return `${Math.round(number)}٪`;
  }

  function formatTimeframe(seconds) {
    const value = Math.max(1, Math.round(fin(seconds, 60)));

    if (value < 60) {
      return `${value} ثانیه`;
    }

    if (value < 3600) {
      return `${Math.round(value / 60)} دقیقه`;
    }

    if (value < 86400) {
      return `${Math.round(value / 3600)} ساعت`;
    }

    return `${Math.round(value / 86400)} روز`;
  }

  function formatDuration(milliseconds) {
    const totalSeconds = Math.max(0, Math.ceil(fin(milliseconds, 0) / 1000));

    if (totalSeconds < 60) {
      return `${totalSeconds} ثانیه`;
    }

    const minutes = Math.ceil(totalSeconds / 60);

    if (minutes < 60) {
      return `${minutes} دقیقه`;
    }

    const hours = Math.ceil(minutes / 60);

    return `${hours} ساعت`;
  }

  function directionOf(signal) {
    const raw = String(
      signal && (
        signal.dir ||
        signal.direction ||
        signal.side ||
        signal.action
      ) || ""
    ).toUpperCase();

    if (raw === "BUY" || raw === "CALL" || raw === "UP") {
      return "BUY";
    }

    if (raw === "SELL" || raw === "PUT" || raw === "DOWN") {
      return "SELL";
    }

    return "";
  }

  function directionLabel(signal) {
    const direction = directionOf(signal);

    if (direction === "BUY") {
      return "CALL";
    }

    if (direction === "SELL") {
      return "PUT";
    }

    return "بدون سیگنال";
  }

  function setupLabel(signal) {
    const setup = String(
      signal && (
        signal.setup ||
        signal.type ||
        signal.setupType
      ) || ""
    ).toUpperCase();

    return SETUP_FA[setup] || setup || "—";
  }

  function regimeValue(analysis) {
    if (!analysis) {
      return "";
    }

    if (typeof analysis.regime === "string") {
      return analysis.regime;
    }

    if (analysis.regime && typeof analysis.regime === "object") {
      return (
        analysis.regime.type ||
        analysis.regime.name ||
        analysis.regime.mode ||
        analysis.regime.market ||
        ""
      );
    }

    return analysis.marketRegime || "";
  }

  function regimeLabel(analysis) {
    const value = String(regimeValue(analysis) || "").toLowerCase();

    return REGIME_FA[value] || value || "—";
  }

  function analysisBlockCode(analysis) {
    return String(
      analysis && (
        analysis.blockCode ||
        analysis.reason ||
        analysis.code
      ) || ""
    );
  }

  function analysisMessage(analysis) {
    if (!analysis) {
      return "منتظر دریافت داده بازار";
    }

    const code = analysisBlockCode(analysis);

    return (
      analysis.message ||
      BLOCK_FA[code] ||
      (CONFIG.errors && CONFIG.errors[code]) ||
      code ||
      "در حال بررسی بازار"
    );
  }

  function getIndicators(analysis) {
    if (!analysis || typeof analysis !== "object") {
      return {};
    }

    return (
      analysis.indicators ||
      analysis.indicatorValues ||
      analysis.metrics ||
      {}
    );
  }

  function getLevels(analysis) {
    if (!analysis || typeof analysis !== "object") {
      return {};
    }

    return (
      analysis.levels ||
      analysis.supportResistance ||
      analysis.sr ||
      {}
    );
  }

  function getModules(analysis) {
    if (!analysis || typeof analysis !== "object") {
      return [];
    }

    const value =
      analysis.modules ||
      analysis.votes ||
      analysis.moduleVotes ||
      [];

    if (Array.isArray(value)) {
      return value;
    }

    if (value && typeof value === "object") {
      return Object.entries(value).map(([name, item]) => {
        if (item && typeof item === "object") {
          return {
            name,
            ...item
          };
        }

        return {
          name,
          vote: item
        };
      });
    }

    return [];
  }

  function moduleDirection(module) {
    const raw = String(
      module && (
        module.dir ||
        module.direction ||
        module.vote ||
        module.side ||
        module.signal
      ) || ""
    ).toUpperCase();

    if (
      raw === "BUY" ||
      raw === "CALL" ||
      raw === "UP" ||
      raw === "BULL" ||
      raw === "BULLISH" ||
      raw === "1"
    ) {
      return "BUY";
    }

    if (
      raw === "SELL" ||
      raw === "PUT" ||
      raw === "DOWN" ||
      raw === "BEAR" ||
      raw === "BEARISH" ||
      raw === "-1"
    ) {
      return "SELL";
    }

    return "NEUTRAL";
  }

  function moduleName(module, index) {
    const name = String(
      module && (
        module.label ||
        module.name ||
        module.key ||
        module.module
      ) || `ماژول ${index + 1}`
    );

    const names = {
      trend: "روند",
      momentum: "مومنتوم",
      oscillator: "اسیلاتور",
      structure: "ساختار",
      support: "حمایت",
      resistance: "مقاومت",
      sr: "حمایت/مقاومت",
      fibo: "فیبوناچی",
      fibonacci: "فیبوناچی",
      macd: "MACD",
      rsi: "RSI",
      stochastic: "Stochastic",
      bollinger: "Bollinger",
      ichimoku: "Ichimoku",
      breakout: "شکست",
      pullback: "پول‌بک",
      candle: "کندل",
      price_action: "پرایس‌اکشن"
    };

    return names[name.toLowerCase()] || name;
  }

  function savePanelPosition(left, top) {
    try {
      localStorage.setItem(
        "sabzsignal_overlay_position_280",
        JSON.stringify({
          left,
          top
        })
      );
    } catch (error) {}
  }

  function loadPanelPosition() {
    try {
      const raw = localStorage.getItem("sabzsignal_overlay_position_280");

      if (!raw) {
        return null;
      }

      const value = JSON.parse(raw);

      if (
        value &&
        Number.isFinite(Number(value.left)) &&
        Number.isFinite(Number(value.top))
      ) {
        return {
          left: Number(value.left),
          top: Number(value.top)
        };
      }
    } catch (error) {}

    return null;
  }

  function saveCollapsed(value) {
    try {
      localStorage.setItem(
        "sabzsignal_overlay_collapsed_280",
        value ? "1" : "0"
      );
    } catch (error) {}
  }

  function loadCollapsed() {
    try {
      const stored = localStorage.getItem(
        "sabzsignal_overlay_collapsed_280"
      );

      if (stored === "1") {
        return true;
      }

      if (stored === "0") {
        return false;
      }
    } catch (error) {}

    return UI.defaultCollapsed === true;
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      #${PANEL_ID},
      #${PANEL_ID} * {
        box-sizing: border-box;
      }

      #${PANEL_ID} {
        position: fixed;
        z-index: 2147483645;
        top: 72px;
        right: 18px;
        width: 326px;
        max-height: calc(100vh - 92px);
        direction: rtl;
        color: #edf3fb;
        background: rgba(13, 19, 28, 0.97);
        border: 1px solid #29384c;
        border-radius: 14px;
        box-shadow: 0 16px 46px rgba(0, 0, 0, 0.48);
        overflow: hidden;
        font-family: Tahoma, Arial, system-ui, sans-serif;
        font-size: 12px;
        line-height: 1.55;
        text-align: right;
        user-select: none;
        backdrop-filter: blur(8px);
      }

      #${PANEL_ID}.asp-collapsed {
        width: 222px;
      }

      #${PANEL_ID} .asp-header {
        min-height: 48px;
        padding: 8px 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        background: linear-gradient(135deg, #14261f, #111a26);
        border-bottom: 1px solid #29384c;
        cursor: move;
      }

      #${PANEL_ID} .asp-brand {
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      #${PANEL_ID} .asp-logo {
        width: 30px;
        height: 30px;
        flex: 0 0 30px;
        border-radius: 9px;
        display: grid;
        place-items: center;
        color: #07120d;
        background: #17c784;
        font-size: 17px;
        font-weight: 900;
        box-shadow: 0 0 18px rgba(23, 199, 132, 0.24);
      }

      #${PANEL_ID} .asp-brand-text {
        min-width: 0;
      }

      #${PANEL_ID} .asp-title {
        color: #f1f7ff;
        font-size: 13px;
        font-weight: 800;
        white-space: nowrap;
      }

      #${PANEL_ID} .asp-subtitle {
        margin-top: 1px;
        color: #7f8da1;
        font-size: 9px;
        white-space: nowrap;
      }

      #${PANEL_ID} .asp-header-actions {
        display: flex;
        align-items: center;
        gap: 5px;
      }

      #${PANEL_ID} .asp-icon-button {
        width: 27px;
        height: 27px;
        border: 1px solid #304057;
        border-radius: 7px;
        display: grid;
        place-items: center;
        padding: 0;
        color: #c9d6e5;
        background: #182331;
        cursor: pointer;
        font-family: inherit;
        font-size: 14px;
      }

      #${PANEL_ID} .asp-icon-button:hover {
        color: #ffffff;
        border-color: #17c784;
      }

      #${PANEL_ID} .asp-body {
        max-height: calc(100vh - 142px);
        padding: 9px;
        overflow-y: auto;
        overscroll-behavior: contain;
      }

      #${PANEL_ID}.asp-collapsed .asp-body {
        display: none;
      }

      #${PANEL_ID} .asp-body::-webkit-scrollbar {
        width: 5px;
      }

      #${PANEL_ID} .asp-body::-webkit-scrollbar-thumb {
        background: #34445a;
        border-radius: 10px;
      }

      #${PANEL_ID} .asp-card {
        margin-bottom: 8px;
        padding: 9px;
        border: 1px solid #253448;
        border-radius: 10px;
        background: #131c28;
      }

      #${PANEL_ID} .asp-card:last-child {
        margin-bottom: 0;
      }

      #${PANEL_ID} .asp-card-title {
        margin-bottom: 7px;
        color: #8090a5;
        font-size: 10px;
        font-weight: 800;
      }

      #${PANEL_ID} .asp-market-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      #${PANEL_ID} .asp-symbol {
        max-width: 205px;
        overflow: hidden;
        color: #f0f6ff;
        font-size: 13px;
        font-weight: 800;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #${PANEL_ID} .asp-timeframe {
        flex: 0 0 auto;
        padding: 3px 7px;
        color: #9db6d4;
        background: #192638;
        border: 1px solid #2b3d54;
        border-radius: 7px;
        font-size: 10px;
      }

      #${PANEL_ID} .asp-engine-line {
        margin-top: 7px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 7px;
      }

      #${PANEL_ID} .asp-status {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        color: #aebdce;
        font-size: 10px;
      }

      #${PANEL_ID} .asp-dot {
        width: 7px;
        height: 7px;
        flex: 0 0 7px;
        border-radius: 50%;
        background: #728197;
      }

      #${PANEL_ID} .asp-dot.green {
        background: #17c784;
        box-shadow: 0 0 9px rgba(23, 199, 132, 0.7);
      }

      #${PANEL_ID} .asp-dot.red {
        background: #f04f5f;
        box-shadow: 0 0 9px rgba(240, 79, 95, 0.55);
      }

      #${PANEL_ID} .asp-dot.yellow {
        background: #f5b942;
        box-shadow: 0 0 9px rgba(245, 185, 66, 0.5);
      }

      #${PANEL_ID} .asp-data-count {
        color: #728197;
        font-size: 9px;
        white-space: nowrap;
      }

      #${PANEL_ID} .asp-signal-card {
        position: relative;
        overflow: hidden;
        text-align: center;
        background: linear-gradient(145deg, #15202d, #111923);
      }

      #${PANEL_ID} .asp-signal-card::before {
        content: "";
        position: absolute;
        inset: 0 auto 0 0;
        width: 4px;
        background: #607086;
      }

      #${PANEL_ID} .asp-signal-card.buy::before {
        background: #17c784;
      }

      #${PANEL_ID} .asp-signal-card.sell::before {
        background: #f04f5f;
      }

      #${PANEL_ID} .asp-signal-main {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
      }

      #${PANEL_ID} .asp-direction {
        font-size: 24px;
        font-weight: 900;
        letter-spacing: 0.7px;
      }

      #${PANEL_ID} .asp-direction.buy {
        color: #17c784;
        text-shadow: 0 0 15px rgba(23, 199, 132, 0.28);
      }

      #${PANEL_ID} .asp-direction.sell {
        color: #f04f5f;
        text-shadow: 0 0 15px rgba(240, 79, 95, 0.25);
      }

      #${PANEL_ID} .asp-direction.none {
        color: #76869b;
        font-size: 14px;
      }

      #${PANEL_ID} .asp-arrow {
        font-size: 22px;
        font-weight: 900;
      }

      #${PANEL_ID} .asp-arrow.buy {
        color: #17c784;
      }

      #${PANEL_ID} .asp-arrow.sell {
        color: #f04f5f;
      }

      #${PANEL_ID} .asp-signal-message {
        margin-top: 4px;
        color: #8fa0b5;
        font-size: 10px;
        line-height: 1.7;
      }

      #${PANEL_ID} .asp-metrics {
        margin-top: 8px;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 5px;
      }

      #${PANEL_ID} .asp-metric {
        min-width: 0;
        padding: 6px 3px;
        border: 1px solid #27374b;
        border-radius: 8px;
        background: #101822;
        text-align: center;
      }

      #${PANEL_ID} .asp-metric-value {
        overflow: hidden;
        color: #e7eef8;
        font-size: 12px;
        font-weight: 800;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #${PANEL_ID} .asp-metric-label {
        margin-top: 2px;
        color: #6f8095;
        font-size: 8.5px;
      }

      #${PANEL_ID} .asp-progress {
        height: 5px;
        margin-top: 8px;
        overflow: hidden;
        border-radius: 6px;
        background: #0e151e;
      }

      #${PANEL_ID} .asp-progress-fill {
        height: 100%;
        width: 0;
        border-radius: 6px;
        background: linear-gradient(90deg, #3578e5, #17c784);
        transition: width 0.25s ease;
      }

      #${PANEL_ID} .asp-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }

      #${PANEL_ID} .asp-kv {
        min-width: 0;
        padding: 6px 7px;
        border: 1px solid #27364a;
        border-radius: 8px;
        background: #101822;
      }

      #${PANEL_ID} .asp-kv-label {
        color: #6f8095;
        font-size: 8.5px;
      }

      #${PANEL_ID} .asp-kv-value {
        margin-top: 2px;
        overflow: hidden;
        color: #d7e0ec;
        font-size: 10.5px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #${PANEL_ID} .asp-modules {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }

      #${PANEL_ID} .asp-module {
        padding: 4px 7px;
        border: 1px solid #2c3b50;
        border-radius: 8px;
        color: #aab8c9;
        background: #101822;
        font-size: 9px;
      }

      #${PANEL_ID} .asp-module.buy {
        color: #78e5bb;
        border-color: rgba(23, 199, 132, 0.45);
        background: rgba(23, 199, 132, 0.08);
      }

      #${PANEL_ID} .asp-module.sell {
        color: #ff9ba5;
        border-color: rgba(240, 79, 95, 0.45);
        background: rgba(240, 79, 95, 0.08);
      }

      #${PANEL_ID} .asp-stats {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 5px;
      }

      #${PANEL_ID} .asp-stat {
        padding: 6px 2px;
        border: 1px solid #27364a;
        border-radius: 8px;
        background: #101822;
        text-align: center;
      }

      #${PANEL_ID} .asp-stat-value {
        font-size: 13px;
        font-weight: 900;
      }

      #${PANEL_ID} .asp-stat-label {
        margin-top: 1px;
        color: #6f8095;
        font-size: 8px;
      }

      #${PANEL_ID} .asp-green {
        color: #17c784 !important;
      }

      #${PANEL_ID} .asp-red {
        color: #f04f5f !important;
      }

      #${PANEL_ID} .asp-yellow {
        color: #f5b942 !important;
      }

      #${PANEL_ID} .asp-blue {
        color: #4d9cff !important;
      }

      #${PANEL_ID} .asp-purple {
        color: #a879ff !important;
      }

      #${PANEL_ID} .asp-protection-row {
        margin-top: 7px;
        padding: 7px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        border: 1px solid #27364a;
        border-radius: 8px;
        background: #101822;
      }

      #${PANEL_ID} .asp-protection-text {
        min-width: 0;
        color: #9dafc3;
        font-size: 9.5px;
      }

      #${PANEL_ID} .asp-button {
        min-height: 29px;
        padding: 5px 9px;
        border: 1px solid #34455d;
        border-radius: 7px;
        color: #d7e1ed;
        background: #1a2635;
        cursor: pointer;
        font-family: inherit;
        font-size: 10px;
      }

      #${PANEL_ID} .asp-button:hover {
        color: #fff;
        border-color: #17c784;
      }

      #${PANEL_ID} .asp-button.green {
        color: #a8f0d2;
        border-color: rgba(23, 199, 132, 0.55);
        background: rgba(23, 199, 132, 0.12);
      }

      #${PANEL_ID} .asp-controls {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 5px;
      }

      #${PANEL_ID} .asp-control {
        min-width: 0;
        padding: 7px 4px;
        border: 1px solid #2b3b50;
        border-radius: 8px;
        color: #91a2b7;
        background: #121b27;
        cursor: pointer;
        font-family: inherit;
        font-size: 9px;
        text-align: center;
      }

      #${PANEL_ID} .asp-control.active {
        color: #aaf1d5;
        border-color: rgba(23, 199, 132, 0.55);
        background: rgba(23, 199, 132, 0.11);
      }

      #${PANEL_ID} .asp-control.danger.active {
        color: #ffb2ba;
        border-color: rgba(240, 79, 95, 0.58);
        background: rgba(240, 79, 95, 0.12);
      }

      #${PANEL_ID} .asp-footer {
        margin-top: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        color: #556579;
        font-size: 8.5px;
      }

      #${ALERT_ID} {
        position: fixed;
        z-index: 2147483646;
        top: 20px;
        left: 50%;
        min-width: 240px;
        max-width: min(430px, calc(100vw - 24px));
        padding: 12px 15px;
        direction: rtl;
        transform: translate(-50%, -18px);
        opacity: 0;
        pointer-events: none;
        color: #eef6ff;
        background: rgba(15, 22, 32, 0.97);
        border: 1px solid #34455c;
        border-radius: 11px;
        box-shadow: 0 13px 40px rgba(0, 0, 0, 0.42);
        font-family: Tahoma, Arial, system-ui, sans-serif;
        font-size: 12px;
        font-weight: 700;
        text-align: center;
        transition: opacity 0.2s ease, transform 0.2s ease;
      }

      #${ALERT_ID}.show {
        transform: translate(-50%, 0);
        opacity: 1;
      }

      #${ALERT_ID}.buy {
        color: #b6f4dc;
        border-color: rgba(23, 199, 132, 0.7);
      }

      #${ALERT_ID}.sell {
        color: #ffc2c8;
        border-color: rgba(240, 79, 95, 0.7);
      }

      #${ALERT_ID}.win {
        color: #b6f4dc;
        border-color: rgba(23, 199, 132, 0.7);
      }

      #${ALERT_ID}.loss {
        color: #ffc2c8;
        border-color: rgba(240, 79, 95, 0.7);
      }

      #${ALERT_ID}.draw {
        color: #ffe1a0;
        border-color: rgba(245, 185, 66, 0.7);
      }

      @media (max-width: 600px) {
        #${PANEL_ID} {
          width: 292px;
          top: 56px;
          right: 8px;
          max-height: calc(100vh - 66px);
        }

        #${PANEL_ID} .asp-body {
          max-height: calc(100vh - 116px);
        }
      }
    `;

    (document.head || document.documentElement).appendChild(style);
  }

  function createPanel() {
    if (panel && panel.isConnected) {
      return panel;
    }

    const oldPanel = document.getElementById(PANEL_ID);

    if (oldPanel) {
      oldPanel.remove();
    }

    panel = document.createElement("section");
    panel.id = PANEL_ID;
    panel.setAttribute("dir", "rtl");
    panel.setAttribute("aria-label", "پنل SabzSignal Pro");

    panel.innerHTML = `
      <div class="asp-header" data-role="drag">
        <div class="asp-brand">
          <div class="asp-logo">S</div>
          <div class="asp-brand-text">
            <div class="asp-title">SabzSignal Pro</div>
            <div class="asp-subtitle">sabztraders | نسخه ${VERSION}</div>
          </div>
        </div>

        <div class="asp-header-actions">
          <button type="button" class="asp-icon-button" data-action="collapse" title="جمع کردن پنل">−</button>
          <button type="button" class="asp-icon-button" data-action="close" title="پنهان کردن پنل">×</button>
        </div>
      </div>

      <div class="asp-body">
        <div class="asp-card">
          <div class="asp-market-row">
            <div class="asp-symbol" data-field="symbol">منتظر بازار</div>
            <div class="asp-timeframe" data-field="timeframe">—</div>
          </div>

          <div class="asp-engine-line">
            <div class="asp-status">
              <span class="asp-dot" data-field="engine-dot"></span>
              <span data-field="engine-status">در حال راه‌اندازی</span>
            </div>
            <div class="asp-data-count" data-field="candle-count">۰ کندل</div>
          </div>
        </div>

        <div class="asp-card asp-signal-card" data-field="signal-card">
          <div class="asp-signal-main">
            <span class="asp-arrow" data-field="signal-arrow">•</span>
            <span class="asp-direction none" data-field="signal-direction">بدون سیگنال</span>
          </div>

          <div class="asp-signal-message" data-field="signal-message">
            منتظر دریافت داده بازار
          </div>

          <div class="asp-metrics">
            <div class="asp-metric">
              <div class="asp-metric-value" data-field="confidence">—</div>
              <div class="asp-metric-label">اطمینان</div>
            </div>

            <div class="asp-metric">
              <div class="asp-metric-value" data-field="score">—</div>
              <div class="asp-metric-label">امتیاز</div>
            </div>

            <div class="asp-metric">
              <div class="asp-metric-value" data-field="expiry">—</div>
              <div class="asp-metric-label">انقضا</div>
            </div>
          </div>

          <div class="asp-progress">
            <div class="asp-progress-fill" data-field="confidence-bar"></div>
          </div>
        </div>

        <div class="asp-card">
          <div class="asp-card-title">تحلیل بازار</div>

          <div class="asp-grid">
            <div class="asp-kv">
              <div class="asp-kv-label">ساختار بازار</div>
              <div class="asp-kv-value" data-field="regime">—</div>
            </div>

            <div class="asp-kv">
              <div class="asp-kv-label">نوع ستاپ</div>
              <div class="asp-kv-value" data-field="setup">—</div>
            </div>

            <div class="asp-kv">
              <div class="asp-kv-label">قیمت ورود</div>
              <div class="asp-kv-value" data-field="entry">—</div>
            </div>

            <div class="asp-kv">
              <div class="asp-kv-label">همگرایی</div>
              <div class="asp-kv-value" data-field="agreement">—</div>
            </div>
          </div>
        </div>

        <div class="asp-card" data-section="indicators">
          <div class="asp-card-title">اندیکاتورها</div>
          <div class="asp-grid" data-field="indicators"></div>
        </div>

        <div class="asp-card" data-section="levels">
          <div class="asp-card-title">سطوح مهم</div>
          <div class="asp-grid" data-field="levels"></div>
        </div>

        <div class="asp-card" data-section="modules">
          <div class="asp-card-title">رأی ماژول‌ها</div>
          <div class="asp-modules" data-field="modules"></div>
        </div>

        <div class="asp-card">
          <div class="asp-card-title">آمار جلسه</div>

          <div class="asp-stats">
            <div class="asp-stat">
              <div class="asp-stat-value asp-green" data-field="wins">0</div>
              <div class="asp-stat-label">برد</div>
            </div>

            <div class="asp-stat">
              <div class="asp-stat-value asp-red" data-field="losses">0</div>
              <div class="asp-stat-label">باخت</div>
            </div>

            <div class="asp-stat">
              <div class="asp-stat-value asp-yellow" data-field="draws">0</div>
              <div class="asp-stat-label">مساوی</div>
            </div>

            <div class="asp-stat">
              <div class="asp-stat-value asp-blue" data-field="winrate">0٪</div>
              <div class="asp-stat-label">نرخ برد</div>
            </div>
          </div>

          <div class="asp-grid" style="margin-top: 6px;">
            <div class="asp-kv">
              <div class="asp-kv-label">سود و زیان جلسه</div>
              <div class="asp-kv-value" data-field="session-pnl">0</div>
            </div>

            <div class="asp-kv">
              <div class="asp-kv-label">باخت پیاپی</div>
              <div class="asp-kv-value" data-field="loss-streak">0</div>
            </div>

            <div class="asp-kv">
              <div class="asp-kv-label">مرحله مارتینگل</div>
              <div class="asp-kv-value" data-field="martin-step">0</div>
            </div>

            <div class="asp-kv">
              <div class="asp-kv-label">مبلغ بعدی</div>
              <div class="asp-kv-value" data-field="next-amount">—</div>
            </div>
          </div>

          <div class="asp-protection-row">
            <div class="asp-protection-text" data-field="protection-status">
              حفاظت سرمایه فعال
            </div>

            <button type="button" class="asp-button green" data-action="unpause">
              رفع توقف
            </button>
          </div>
        </div>

        <div class="asp-card">
          <div class="asp-card-title">کنترل سریع</div>

          <div class="asp-controls">
            <button type="button" class="asp-control" data-action="toggle-engine">
              موتور
            </button>

            <button type="button" class="asp-control danger" data-action="toggle-auto">
              اتوترید
            </button>

            <button type="button" class="asp-control" data-action="toggle-sound">
              صدا
            </button>
          </div>

          <div class="asp-footer">
            <span data-field="trade-status">بدون معامله باز</span>
            <span data-field="clock">--:--:--</span>
          </div>
        </div>
      </div>
    `;

    (document.body || document.documentElement).appendChild(panel);

    collapsed = loadCollapsed();
    panel.classList.toggle("asp-collapsed", collapsed);

    const collapseButton = panel.querySelector('[data-action="collapse"]');

    if (collapseButton) {
      collapseButton.textContent = collapsed ? "+" : "−";
    }

    const savedPosition = loadPanelPosition();

    if (savedPosition) {
      const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
      const maxTop = Math.max(0, window.innerHeight - 48);

      panel.style.left = `${clamp(savedPosition.left, 0, maxLeft)}px`;
      panel.style.top = `${clamp(savedPosition.top, 0, maxTop)}px`;
      panel.style.right = "auto";
    }

    bindPanelEvents();
    startClock();

    return panel;
  }

  function createAlertBox() {
    if (alertBox && alertBox.isConnected) {
      return alertBox;
    }

    const oldAlert = document.getElementById(ALERT_ID);

    if (oldAlert) {
      oldAlert.remove();
    }

    alertBox = document.createElement("div");
    alertBox.id = ALERT_ID;
    alertBox.setAttribute("dir", "rtl");

    (document.body || document.documentElement).appendChild(alertBox);

    return alertBox;
  }

  function field(name) {
    return panel
      ? panel.querySelector(`[data-field="${name}"]`)
      : null;
  }

  function section(name) {
    return panel
      ? panel.querySelector(`[data-section="${name}"]`)
      : null;
  }

  function setText(name, value) {
    const node = field(name);

    if (node) {
      node.textContent = String(
        value === undefined || value === null ? "—" : value
      );
    }
  }

  function setStorage(values) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.set(values, () => {
          resolve();
        });
      } catch (error) {
        resolve();
      }
    });
  }

  function showAlert(message, type, duration) {
    createAlertBox();

    if (!alertBox) {
      return;
    }

    clearTimeout(alertTimer);

    alertBox.className = "";
    alertBox.textContent = String(message || "");

    if (type) {
      alertBox.classList.add(type);
    }

    requestAnimationFrame(() => {
      if (alertBox) {
        alertBox.classList.add("show");
      }
    });

    alertTimer = setTimeout(() => {
      if (alertBox) {
        alertBox.classList.remove("show");
      }
    }, Math.max(1200, fin(duration, 3500)));
  }

  function bindPanelEvents() {
    if (!panel) {
      return;
    }

    panel.addEventListener("click", async (event) => {
      const button = event.target.closest("[data-action]");

      if (!button) {
        return;
      }

      const action = button.getAttribute("data-action");

      if (action === "collapse") {
        collapsed = !collapsed;
        panel.classList.toggle("asp-collapsed", collapsed);
        button.textContent = collapsed ? "+" : "−";
        saveCollapsed(collapsed);
        return;
      }

      if (action === "close") {
        panel.style.display = "none";
        return;
      }

      if (action === "unpause") {
        button.disabled = true;
        button.textContent = "در حال رفع توقف";

        try {
          if (typeof window.ASP_UNPAUSE === "function") {
            await window.ASP_UNPAUSE();
          } else {
            await setStorage({
              pauseUntil: 0,
              pauseReason: "",
              dailyStopTriggered: false,
              lossStreak: 0
            });
          }

          showAlert("توقف حفاظتی برداشته شد", "win", 2500);
        } catch (error) {
          showAlert("رفع توقف انجام نشد", "loss", 2500);
        } finally {
          button.disabled = false;
          button.textContent = "رفع توقف";
        }

        return;
      }

      if (action === "toggle-engine") {
        const next = !(currentState && currentState.enabled);
        await setStorage({ enabled: next });
        showAlert(
          next ? "موتور فعال شد" : "موتور خاموش شد",
          next ? "buy" : "draw",
          1800
        );
        return;
      }

      if (action === "toggle-auto") {
        const next = !(currentState && currentState.autoTrade);
        await setStorage({ autoTrade: next });

        showAlert(
          next
            ? "اجرای خودکار فعال شد؛ فقط روی حساب دمو آزمایش کن"
            : "اجرای خودکار خاموش شد",
          next ? "sell" : "draw",
          2600
        );
        return;
      }

      if (action === "toggle-sound") {
        const next = !(currentState && currentState.soundEnabled);
        await setStorage({ soundEnabled: next });

        showAlert(
          next ? "هشدار صوتی فعال شد" : "هشدار صوتی خاموش شد",
          "draw",
          1800
        );
      }
    });

    const header = panel.querySelector('[data-role="drag"]');

    if (header) {
      header.addEventListener("pointerdown", (event) => {
        if (event.target.closest("button")) {
          return;
        }

        const rect = panel.getBoundingClientRect();

        dragging = true;
        dragOffsetX = event.clientX - rect.left;
        dragOffsetY = event.clientY - rect.top;

        panel.style.left = `${rect.left}px`;
        panel.style.top = `${rect.top}px`;
        panel.style.right = "auto";

        try {
          header.setPointerCapture(event.pointerId);
        } catch (error) {}
      });

      header.addEventListener("pointermove", (event) => {
        if (!dragging) {
          return;
        }

        const width = panel.offsetWidth;
        const headerHeight = 48;

        const left = clamp(
          event.clientX - dragOffsetX,
          0,
          Math.max(0, window.innerWidth - width)
        );

        const top = clamp(
          event.clientY - dragOffsetY,
          0,
          Math.max(0, window.innerHeight - headerHeight)
        );

        panel.style.left = `${left}px`;
        panel.style.top = `${top}px`;
      });

      const finishDrag = (event) => {
        if (!dragging) {
          return;
        }

        dragging = false;

        const rect = panel.getBoundingClientRect();

        savePanelPosition(rect.left, rect.top);

        try {
          header.releasePointerCapture(event.pointerId);
        } catch (error) {}
      };

      header.addEventListener("pointerup", finishDrag);
      header.addEventListener("pointercancel", finishDrag);
    }

    window.addEventListener("resize", keepPanelInsideViewport);
  }

  function keepPanelInsideViewport() {
    if (!panel || panel.style.display === "none") {
      return;
    }

    const rect = panel.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - 48);

    const left = clamp(rect.left, 0, maxLeft);
    const top = clamp(rect.top, 0, maxTop);

    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.style.right = "auto";

    savePanelPosition(left, top);
  }

  function startClock() {
    if (clockTimer) {
      clearInterval(clockTimer);
    }

    const update = () => {
      const node = field("clock");

      if (!node) {
        return;
      }

      node.textContent = new Date().toLocaleTimeString("fa-IR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
    };

    update();
    clockTimer = setInterval(update, 1000);
  }

  function renderMarket(state) {
    setText("symbol", state.symbol || "منتظر بازار");
    setText("timeframe", formatTimeframe(state.tfSeconds));
    setText(
      "candle-count",
      `${Array.isArray(state.candles) ? state.candles.length : 0} کندل`
    );

    const dot = field("engine-dot");

    if (dot) {
      dot.className = "asp-dot";

      if (!state.enabled) {
        dot.classList.add("red");
      } else if (state.tradeBusy || (state.autoSwitch && state.autoSwitch.busy)) {
        dot.classList.add("yellow");
      } else {
        dot.classList.add("green");
      }
    }

    let status = "موتور خاموش";

    if (state.enabled) {
      status = state.tradeBusy
        ? "در حال اجرای معامله"
        : state.autoSwitch && state.autoSwitch.busy
          ? "در حال تعویض نماد"
          : "موتور فعال";
    }

    setText("engine-status", status);
  }

  function renderSignal(state) {
    const analysis = state.lastAnalysis || null;
    const signal =
      (analysis && analysis.signal && !analysis.blocked
        ? analysis.signal
        : null) ||
      (
        state.activeSignal &&
        !state.activeSignal.trade
          ? state.activeSignal
          : null
      );

    const direction = directionOf(signal);
    const card = field("signal-card");
    const directionNode = field("signal-direction");
    const arrow = field("signal-arrow");

    if (card) {
      card.classList.remove("buy", "sell");

      if (direction === "BUY") {
        card.classList.add("buy");
      } else if (direction === "SELL") {
        card.classList.add("sell");
      }
    }

    if (directionNode) {
      directionNode.className = "asp-direction";

      if (direction === "BUY") {
        directionNode.classList.add("buy");
      } else if (direction === "SELL") {
        directionNode.classList.add("sell");
      } else {
        directionNode.classList.add("none");
      }

      directionNode.textContent = directionLabel(signal);
    }

    if (arrow) {
      arrow.className = "asp-arrow";

      if (direction === "BUY") {
        arrow.classList.add("buy");
        arrow.textContent = "▲";
      } else if (direction === "SELL") {
        arrow.classList.add("sell");
        arrow.textContent = "▼";
      } else {
        arrow.textContent = "•";
      }
    }

    const confidence = fin(
      signal && signal.confidence,
      fin(analysis && analysis.confidence, NaN)
    );

    const score = fin(
      signal && signal.score,
      fin(analysis && analysis.score, NaN)
    );

    const agree = fin(
      signal && (
        signal.agree ||
        signal.agreement ||
        signal.agreeModules
      ),
      fin(
        analysis && (
          analysis.agree ||
          analysis.agreement ||
          analysis.agreeModules
        ),
        NaN
      )
    );

    const expiry = fin(
      signal && (
        signal.expirySec ||
        signal.expiry
      ),
      0
    );

    setText(
      "signal-message",
      signal
        ? `${setupLabel(signal)} | ${regimeLabel(analysis)}`
        : analysisMessage(analysis)
    );

    setText(
      "confidence",
      Number.isFinite(confidence) ? formatPercent(confidence) : "—"
    );

    setText(
      "score",
      Number.isFinite(score) ? formatNumber(score, 0) : "—"
    );

    setText(
      "expiry",
      expiry > 0 ? formatTimeframe(expiry) : "—"
    );

    setText(
      "agreement",
      Number.isFinite(agree)
        ? `${Math.round(agree)} ماژول`
        : "—"
    );

    setText("regime", regimeLabel(analysis));
    setText("setup", signal ? setupLabel(signal) : "—");

    setText(
      "entry",
      signal
        ? formatNumber(
            signal.entry ||
            signal.entryPrice ||
            signal.price,
            undefined
          )
        : "—"
    );

    const progress = field("confidence-bar");

    if (progress) {
      progress.style.width = `${clamp(
        Number.isFinite(confidence) ? confidence : 0,
        0,
        100
      )}%`;
    }

    if (signal) {
      const signalKey = [
        direction,
        signal.candleTime || signal.createdAt || "",
        signal.symbol || state.symbol || "",
        signal.entry || signal.entryPrice || "",
        expiry
      ].join("|");

      if (signalKey !== previousSignalKey) {
        previousSignalKey = signalKey;

        showAlert(
          `سیگنال ${directionLabel(signal)} | اطمینان ${formatPercent(confidence)} | انقضا ${formatTimeframe(expiry || state.tfSeconds)}`,
          direction === "BUY" ? "buy" : "sell",
          4000
        );
      }
    }
  }

  function indicatorValue(indicators, keys) {
    for (const key of keys) {
      if (
        indicators[key] !== undefined &&
        indicators[key] !== null
      ) {
        const value = indicators[key];

        if (value && typeof value === "object") {
          if (value.value !== undefined) {
            return value.value;
          }

          if (value.current !== undefined) {
            return value.current;
          }
        }

        return value;
      }
    }

    return null;
  }

  function renderIndicators(state) {
    const container = field("indicators");
    const indicatorSection = section("indicators");

    if (!container || !indicatorSection) {
      return;
    }

    if (UI.showIndicators === false) {
      indicatorSection.style.display = "none";
      return;
    }

    indicatorSection.style.display = "";

    const indicators = getIndicators(state.lastAnalysis);

    const values = [
      {
        label: "RSI",
        value: indicatorValue(indicators, ["rsi", "RSI"])
      },
      {
        label: "Stochastic",
        value: indicatorValue(indicators, [
          "stoch",
          "stochastic",
          "stochK"
        ])
      },
      {
        label: "ADX",
        value: indicatorValue(indicators, ["adx", "ADX"])
      },
      {
        label: "ATR",
        value: indicatorValue(indicators, ["atr", "ATR"])
      },
      {
        label: "MACD",
        value: indicatorValue(indicators, [
          "macdHistogram",
          "macdHist",
          "macd"
        ])
      },
      {
        label: "BB Width",
        value: indicatorValue(indicators, [
          "bbWidth",
          "bollingerWidth",
          "bandwidth"
        ])
      }
    ];

    container.innerHTML = values.map((item) => {
      let value = item.value;

      if (value && typeof value === "object") {
        value =
          value.histogram ??
          value.k ??
          value.main ??
          value.value ??
          null;
      }

      return `
        <div class="asp-kv">
          <div class="asp-kv-label">${escapeHtml(item.label)}</div>
          <div class="asp-kv-value">${escapeHtml(
            value === null || value === undefined
              ? "—"
              : formatNumber(value, 4)
          )}</div>
        </div>
      `;
    }).join("");
  }

  function findLevel(levels, keys) {
    for (const key of keys) {
      if (
        levels &&
        levels[key] !== undefined &&
        levels[key] !== null
      ) {
        const value = levels[key];

        if (Array.isArray(value)) {
          if (!value.length) {
            continue;
          }

          const lastItem = value[value.length - 1];

          if (lastItem && typeof lastItem === "object") {
            return (
              lastItem.price ??
              lastItem.level ??
              lastItem.value ??
              null
            );
          }

          return lastItem;
        }

        if (value && typeof value === "object") {
          return (
            value.price ??
            value.level ??
            value.value ??
            null
          );
        }

        return value;
      }
    }

    return null;
  }

  function renderLevels(state) {
    const container = field("levels");
    const levelsSection = section("levels");

    if (!container || !levelsSection) {
      return;
    }

    if (UI.showLevels === false) {
      levelsSection.style.display = "none";
      return;
    }

    levelsSection.style.display = "";

    const analysis = state.lastAnalysis || {};
    const levels = getLevels(analysis);

    const support = findLevel(levels, [
      "support",
      "nearestSupport",
      "supportPrice",
      "lower"
    ]);

    const resistance = findLevel(levels, [
      "resistance",
      "nearestResistance",
      "resistancePrice",
      "upper"
    ]);

    const fibo = findLevel(levels, [
      "fibo",
      "fibonacci",
      "goldenZone",
      "fibLevel"
    ]);

    const pivot = findLevel(levels, [
      "pivot",
      "mid",
      "middle",
      "center"
    ]);

    const rows = [
      { label: "حمایت", value: support, color: "asp-green" },
      { label: "مقاومت", value: resistance, color: "asp-red" },
      { label: "فیبوناچی", value: fibo, color: "asp-purple" },
      { label: "سطح میانی", value: pivot, color: "asp-blue" }
    ];

    container.innerHTML = rows.map((item) => {
      return `
        <div class="asp-kv">
          <div class="asp-kv-label">${escapeHtml(item.label)}</div>
          <div class="asp-kv-value ${item.color}">${escapeHtml(
            item.value === null || item.value === undefined
              ? "—"
              : formatNumber(item.value)
          )}</div>
        </div>
      `;
    }).join("");
  }

  function renderModules(state) {
    const container = field("modules");
    const modulesSection = section("modules");

    if (!container || !modulesSection) {
      return;
    }

    if (UI.showModules === false) {
      modulesSection.style.display = "none";
      return;
    }

    modulesSection.style.display = "";

    const modules = getModules(state.lastAnalysis).slice(0, 12);

    if (!modules.length) {
      container.innerHTML = `
        <span class="asp-module">هنوز رأیی ثبت نشده</span>
      `;
      return;
    }

    container.innerHTML = modules.map((module, index) => {
      const direction = moduleDirection(module);
      const cssClass =
        direction === "BUY"
          ? "buy"
          : direction === "SELL"
            ? "sell"
            : "";

      const mark =
        direction === "BUY"
          ? "▲"
          : direction === "SELL"
            ? "▼"
            : "•";

      return `
        <span class="asp-module ${cssClass}">
          ${escapeHtml(moduleName(module, index))} ${mark}
        </span>
      `;
    }).join("");
  }

  function renderStats(state) {
    const wins = Math.max(0, Math.floor(fin(state.wins, 0)));
    const losses = Math.max(0, Math.floor(fin(state.losses, 0)));
    const draws = Math.max(0, Math.floor(fin(state.draws, 0)));
    const decisive = wins + losses;
    const winRate = decisive ? wins * 100 / decisive : 0;

    setText("wins", wins);
    setText("losses", losses);
    setText("draws", draws);
    setText("winrate", `${Math.round(winRate)}٪`);
    setText("session-pnl", formatMoney(state.sessionPnL));
    setText("loss-streak", Math.max(0, Math.floor(fin(state.lossStreak, 0))));
    setText("martin-step", Math.max(0, Math.floor(fin(state.martinStep, 0))));

    const nextAmount =
      state.martinCurrentAmount ||
      (state.lastSizing && state.lastSizing.amount) ||
      state.tradeAmount;

    setText(
      "next-amount",
      nextAmount !== undefined && nextAmount !== null
        ? formatNumber(nextAmount, 2)
        : "—"
    );

    const pnlNode = field("session-pnl");

    if (pnlNode) {
      pnlNode.classList.remove("asp-green", "asp-red", "asp-yellow");

      if (fin(state.sessionPnL, 0) > 0) {
        pnlNode.classList.add("asp-green");
      } else if (fin(state.sessionPnL, 0) < 0) {
        pnlNode.classList.add("asp-red");
      } else {
        pnlNode.classList.add("asp-yellow");
      }
    }
  }

  function renderProtection(state) {
    const now = Date.now();
    const pauseUntil = fin(state.pauseUntil, 0);
    const node = field("protection-status");
    const button = panel
      ? panel.querySelector('[data-action="unpause"]')
      : null;

    let text = "حفاظت سرمایه فعال؛ توقف وجود ندارد";
    let stopped = false;

    if (state.dailyStopTriggered) {
      text = "حد ضرر روزانه فعال شده است";
      stopped = true;
    } else if (pauseUntil > now) {
      text = `توقف موقت: ${formatDuration(pauseUntil - now)} باقی مانده`;
      stopped = true;
    } else if (fin(state.lossStreak, 0) > 0) {
      text = `${Math.floor(fin(state.lossStreak, 0))} باخت پیاپی ثبت شده`;
    }

    if (node) {
      node.textContent = text;
      node.classList.toggle("asp-red", stopped);
      node.classList.toggle("asp-yellow", !stopped && fin(state.lossStreak, 0) > 0);
    }

    if (button) {
      button.style.display = stopped ? "" : "none";
    }
  }

  function renderControls(state) {
    const engineButton = panel
      ? panel.querySelector('[data-action="toggle-engine"]')
      : null;

    const autoButton = panel
      ? panel.querySelector('[data-action="toggle-auto"]')
      : null;

    const soundButton = panel
      ? panel.querySelector('[data-action="toggle-sound"]')
      : null;

    if (engineButton) {
      engineButton.classList.toggle("active", !!state.enabled);
      engineButton.textContent = state.enabled ? "موتور: روشن" : "موتور: خاموش";
    }

    if (autoButton) {
      autoButton.classList.toggle("active", !!state.autoTrade);
      autoButton.textContent = state.autoTrade
        ? "اتوترید: روشن"
        : "اتوترید: خاموش";
    }

    if (soundButton) {
      soundButton.classList.toggle("active", !!state.soundEnabled);
      soundButton.textContent = state.soundEnabled
        ? "صدا: روشن"
        : "صدا: خاموش";
    }
  }

  function renderTradeStatus(state) {
    const result = state.lastTradeResult || null;
    let text = "بدون معامله باز";

    if (state.tradeBusy) {
      text = "در حال ثبت معامله";
    } else if (state.activeSignal && state.activeSignal.trade) {
      text = "معامله باز است";
    } else if (result) {
      const resultValue = String(result.result || "").toUpperCase();

      if (RESULT_FA[resultValue]) {
        text = `نتیجه آخر: ${RESULT_FA[resultValue]}`;
      } else if (result.message) {
        text = result.message;
      }
    }

    setText("trade-status", text);

    if (!result) {
      return;
    }

    const resultValue = String(result.result || "").toUpperCase();
    const resultKey = [
      resultValue,
      result.at || "",
      result.amount || "",
      result.symbol || ""
    ].join("|");

    if (
      resultKey === previousResultKey ||
      !["WIN", "LOSS", "DRAW"].includes(resultValue)
    ) {
      return;
    }

    previousResultKey = resultKey;

    const message =
      resultValue === "WIN"
        ? `نتیجه معامله: برد | سود و زیان جلسه ${formatMoney(state.sessionPnL)}`
        : resultValue === "LOSS"
          ? `نتیجه معامله: باخت | سود و زیان جلسه ${formatMoney(state.sessionPnL)}`
          : "نتیجه معامله: مساوی؛ زنجیره مارتینگل حفظ شد";

    showAlert(
      message,
      resultValue.toLowerCase(),
      fin(UI.resultDisplayMs, 4000)
    );
  }

  function refresh(state) {
    injectStyle();
    createPanel();
    createAlertBox();

    if (!panel) {
      return;
    }

    currentState = state || {};

    if (panel.style.display === "none") {
      panel.style.display = "";
    }

    renderMarket(currentState);
    renderSignal(currentState);
    renderIndicators(currentState);
    renderLevels(currentState);
    renderModules(currentState);
    renderStats(currentState);
    renderProtection(currentState);
    renderControls(currentState);
    renderTradeStatus(currentState);
  }

  function show() {
    injectStyle();
    createPanel();

    if (panel) {
      panel.style.display = "";
    }

    if (currentState) {
      refresh(currentState);
    }
  }

  function hide() {
    if (panel) {
      panel.style.display = "none";
    }
  }

  function destroy() {
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }

    if (alertTimer) {
      clearTimeout(alertTimer);
      alertTimer = null;
    }

    if (panel) {
      panel.remove();
      panel = null;
    }

    if (alertBox) {
      alertBox.remove();
      alertBox = null;
    }

    const style = document.getElementById(STYLE_ID);

    if (style) {
      style.remove();
    }

    window.removeEventListener("resize", keepPanelInsideViewport);
  }

  window.ASP_OVERLAY = {
    version: VERSION,
    refresh,
    show,
    hide,
    destroy,
    alert: showAlert
  };

  function boot() {
    injectStyle();
    createPanel();
    createAlertBox();

    if (window.ASP_STATE) {
      refresh(window.ASP_STATE);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, {
      once: true
    });
  } else {
    boot();
  }

  console.log("[SabzSignal] overlay v2.8.0 loaded");
})();
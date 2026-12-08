// SabzSignal Pro v2.8.0 | Config & Selectors | sabztraders
// هماهنگ با:
// core/engine.js v2.8.0
// content/inject.js v2.8.0
// content/po-bridge.js v2.8.0
// content/tv-bridge.js v2.8.0
// content/overlay.js v2.8.0
// popup/popup.js v2.8.0

window.ASP_CONFIG = {
  version: "2.8.0",

  // ==================================================
  // موتور تحلیل
  // ==================================================
  engine: {
    minCandles: 60,
    absoluteMinCandles: 30,

    srLookback: 90,
    channelLookback: 60,
    fiboLookback: 80,
    structureLookback: 20,

    rsiPeriod: 14,
    rsiOverbought: 70,
    rsiOversold: 30,
    rsiTrendTolerance: 80,

    stochK: 14,
    stochD: 3,
    stochOverbought: 80,
    stochOversold: 20,
    stochTrendTolerance: 90,

    macdFast: 12,
    macdSlow: 26,
    macdSignal: 9,

    emaFast: 9,
    emaMid: 21,
    emaSlow: 50,
    smaLong: 100,

    atrPeriod: 14,
    adxPeriod: 14,

    bbPeriod: 20,
    bbStdDev: 2,

    ichiTenkan: 9,
    ichiKijun: 26,
    ichiSenkouB: 52,

    trendAdx: 22,
    emergingAdx: 19,
    rangeAdx: 17,
    trendForceScore: 4,

    squeezeBbWidthPct: 0.0018,
    minAtrPct: 0.00012,
    maxAtrPct: 0.025,

    srClusterAtr: 0.45,
    srReactionAtr: 0.7,
    srMinTouchGap: 3,
    srSemiValidTouches: 2,
    srValidTouches: 3,
    srMaxCountedTouches: 6,
    srMinRejectionAtr: 0.18,
    srBreakAtr: 0.35,
    srNoTradeAtr: 0.65,
    srConfirmBars: 2,
    trendRoomAtr: 0.85,

    fiboGoldenMin: 0.382,
    fiboGoldenMax: 0.618,

    breakoutCloseAtr: 0.2,
    breakoutConfirmBars: 1,
    breakoutMaxPendingBars: 6,
    breakoutMinBodyRatio: 0.45,
    allowBreakoutShortcut: false,
    allowBreakoutRetest: true,
    breakoutRetestAtr: 0.35,

    rejectionBodyAtr: 0.4,
    rejectionNeedsFollowThrough: true,
    rejectionMinWickRatio: 0.25,

    counterTrendGuardScore: 4,
    minScoreCounterTrend: 72,

    pullbackAtr: 0.45,
    minScorePullback: 58,

    momentumCandles: 3,
    momentumBodyAtr: 0.3,
    momentumBonus: 10,
    oscStretchStrength: 0.25,

    minAgreeModules: 4,
    maxStrongOpposite: 1,
    maxStrongOppositeTrend: 2,

    minScoreTrend: 55,
    minScoreEmerging: 57,
    minScoreRange: 59,
    minScoreSqueeze: 65,

    expiryTargetAtr: 0.9,
    expirySpeedLookback: 10,
    expiryMinSpeedAtr: 0.25,
    expirySafetyMult: 1.25,
    expiryMinSec: 15,
    expiryMaxSec: 600,
    expiryLowVolMult: 1.4,
    expiryLowVolAtrPct: 0.0004,
    expiryRoundToSec: 5,

    // محدوده انقضا بر اساس تایم‌فریم نمودار (ثانیه)
    expiryByTimeframe: [
      {
        maxTf: 5,
        reversal: [15, 30],
        pullback: [25, 45],
        trend: [20, 40],
        breakout: [30, 60]
      },
      {
        maxTf: 10,
        reversal: [20, 50],
        pullback: [30, 70],
        trend: [30, 60],
        breakout: [40, 90]
      },
      {
        maxTf: 15,
        reversal: [30, 70],
        pullback: [35, 90],
        trend: [35, 90],
        breakout: [45, 120]
      },
      {
        maxTf: 30,
        reversal: [45, 120],
        pullback: [60, 180],
        trend: [60, 150],
        breakout: [60, 180]
      },
      {
        maxTf: 60,
        reversal: [60, 180],
        pullback: [120, 300],
        trend: [120, 240],
        breakout: [120, 300]
      },
      {
        maxTf: 300,
        reversal: [180, 600],
        pullback: [180, 600],
        trend: [180, 600],
        breakout: [180, 600]
      }
    ],

    cooldownCandles: 2,

    qualityMinAdx: 16,
    qualityMinEfficiency: 0.15,
    qualityMinAtrPct: 0.00012,
    qualityMinRangeAtr: 1.6
  },

  // ==================================================
  // محافظت سرمایه
  // ==================================================
  risk: {
    minAutoConfidence: 68,
    minAutoScore: 72,
    minAutoAgree: 4,

    counterTrendMinScore: 82,
    strongConfidence: 82,
    veryStrongConfidence: 90,

    lossPauseAfter: 2,
    lossPauseCandles: 5,

    switchAfterLossStreak: 3,
    hardPauseAfterLossStreak: 4,
    hardPauseMinutes: 15,

    symbolLastN: 10,
    symbolMinWinRate: 45,
    symbolMinTradesForBlacklist: 6,
    symbolBlacklistMinutes: 30,

    dailyStopLossPct: 5
  },

  // ==================================================
  // مدیریت سرمایه
  // ==================================================
  sizing: {
    enabled: false,

    balance: 5000,
    defaultBalance: 5000,

    min: 1,
    minAmount: 1,
    defaultMin: 1,

    max: 150,
    maxAmount: 150,
    defaultMax: 150,

    maxRiskPct: 3,
    defaultRisk: 3,

    // نردبان اطمینان: نسبت مصرف از حداکثر ریسک مجاز
    confidenceLadder: [
      { min: 0, max: 67.99, ratio: 0 },
      { min: 68, max: 74.99, ratio: 0.04 },
      { min: 75, max: 82.99, ratio: 0.15 },
      { min: 83, max: 90.99, ratio: 0.35 },
      { min: 91, max: 100, ratio: 0.6 }
    ],

    curve: 1.6,
    confFloor: 68
  },

  // ==================================================
  // تشخیص نتیجه معامله
  // ==================================================
  result: {
    useBalanceResult: true,
    balanceSettleMs: 2500,
    balanceTimeoutMs: 9000,
    balanceDrawRatio: 0.05,

    drawToleranceAtr: 0.03,
    drawTolerancePct: 0.000015,

    drawKeepsMartinStep: true,
    drawCountsInStats: false,

    useConfirmedEntry: true
  },

  // ==================================================
  // تعویض خودکار نماد
  // ==================================================
  autoSwitch: {
    enabled: false,

    stayInSameMarket: true,
    neverChangeAccount: true,
    blockWhileTradeOpen: true,

    minPayoutPct: 78,
    minSecondsPerSymbol: 60,
    warmupSeconds: 20,
    warmupCandles: 5,

    maxRejectsBeforeSwitch: 8,
    maxBadCandles: 10,

    rejectCodes: [
      "LOW_VOLATILITY",
      "HIGH_VOLATILITY",
      "RANGE_MIDDLE",
      "SQUEEZE_WAIT",
      "LOW_AGREEMENT",
      "LOW_SCORE",
      "MODULE_CONFLICT",
      "NO_DIRECTION",
      "NO_ROOM_TO_RESISTANCE",
      "NO_ROOM_TO_SUPPORT"
    ],

    patienceCodes: [
      "WARMUP",
      "NOT_READY",
      "AT_RESISTANCE_WAIT",
      "AT_SUPPORT_WAIT",
      "BREAKOUT_PENDING",
      "BREAKDOWN_PENDING"
    ],

    blacklistMs: 1800000,
    maxSwitchesPerHour: 6,
    minSwitchGapMs: 120000,
    maxCandidates: 16
  },

  // ==================================================
  // TradingView
  // ==================================================
  tradingView: {
    maxCachedCandles: 1000,
    pushIntervalMs: 250,

    symbolSelectors: [
      "[data-name='legend-source-title']",
      "#header-toolbar-symbol-search div",
      "[class*='legendSourceTitle']",
      "[class*='symbolTitle']"
    ],

    timeframeSelectors: [
      "#header-toolbar-intervals button[aria-checked='true']",
      "[data-name='time-intervals-dialog-item'][aria-checked='true']",
      "[id^='header-toolbar-intervals'] [aria-pressed='true']"
    ]
  },

  // ==================================================
  // Pocket Option
  // ==================================================
  pocketOption: {
    pushIntervalMs: 250,
    maxFeeds: 30,
    maxTicksPerFeed: 30000,
    maxSourceCandles: 2500,
    maxOutputCandles: 500,

    confirmationTimeoutMs: 5000,
    resultTimeoutMs: 20000,
    assetOpenWaitMs: 2500,
    assetSwitchWaitMs: 7000,

    // نام نماد فعال
    assetName: [
      ".current-symbol",
      ".current-symbol_cropped",
      ".asset-select__button .current-symbol",
      "[class*='currentSymbol']",
      ".tabs .active .asset-name"
    ].join(", "),

    // موجودی حساب
    balance: [
      ".js-balance-demo",
      ".js-balance-real",
      ".balance-info-block__balance .js-hd",
      ".balance-info-block__balance",
      "[class*='balanceValue']"
    ].join(", "),

    // کادر مبلغ معامله
    amountInput: [
      "#put-call-buttons-chart-1 input.value__val input",
      ".input-control input[type='text'][inputmode='decimal']",
      ".block--bet-amount input.value__val",
      ".block--bet-amount input",
      "input[data-test='amount-input']"
    ].join(", "),

    // دکمه خرید صعودی
    callButton: [
      ".btn-call",
      "button.btn-call",
      "a.btn-call",
      "#put-call-buttons-chart-1 .btn-call",
      "[data-test='call-button']",
      "button[class*='buttonCall']"
    ].join(", "),

    // دکمه خرید نزولی
    putButton: [
      ".btn-put",
      "button.btn-put",
      "a.btn-put",
      "#put-call-buttons-chart-1 .btn-put",
      "[data-test='put-button']",
      "button[class*='buttonPut']"
    ].join(", "),

    // تایم‌فریم فعال نمودار
    timeframeActive: [
      ".chart-period .active",
      ".timeframes .active",
      "[class*='timeframe'] .active",
      ".block--chart-period .active"
    ].join(", "),

    // کنترل زمان انقضا
    expiry: {
      toggle: [
        ".block--expiration-inputs .control__value",
        ".block--expiration-inputs",
        ".value__val-start",
        "[data-test='expiration-toggle']"
      ].join(", "),

      value: [
        ".block--expiration-inputs .value__val",
        ".value__val-start",
        "[data-test='expiration-value']"
      ].join(", "),

      inputs: [
        ".block--expiration-inputs input",
        ".expiration-inputs input",
        "[data-test='expiration-input']"
      ].join(", "),

      presets: [
        ".dops__timeframes .item",
        ".trading-panel-modal__in .item",
        ".expiration-list .item",
        "[data-test='expiration-preset']"
      ].join(", ")
    },

    // فهرست نمادها
    assetToggle: [
      ".pair-number-wrap",
      ".asset-select__button",
      ".current-symbol",
      "[data-test='asset-select']"
    ].join(", "),

    assetList: [
      ".assets-block",
      ".drop-down-modal-wrap",
      ".asset-select__dropdown",
      "[data-test='asset-list']"
    ].join(", "),

    assetRows: [
      ".assets-block .alist__item",
      ".alist__item",
      ".asset-select__list-item",
      "[data-test='asset-row']"
    ].join(", "),

    assetClickable: [
      ".alist__link",
      "a",
      "button",
      "[role='button']"
    ].join(", "),

    assetLabel: [
      ".alist__label",
      ".asset-name",
      "[class*='assetName']"
    ].join(", "),

    payout: [
      ".alist__payout",
      ".payout",
      "[class*='payoutValue']"
    ].join(", "),

    // نشانه‌های ثبت و نتیجه معامله
    successMarkers: [
      ".deals-list__item",
      ".trades-list__item",
      ".notify--success",
      "[class*='dealOpened']"
    ].join(", "),

    errorMarkers: [
      ".notify--danger",
      ".notify--error",
      ".error-message",
      "[class*='dealError']"
    ].join(", "),

    orderMarkers: [
      ".deals-list .deals-list__item",
      ".trades-list .trades-list__item",
      "[class*='activeDeal']"
    ].join(", "),

    closedOrderMarkers: [
      ".trades-list-closed .trades-list__item:first-child",
      ".deals-list--closed .deals-list__item:first-child",
      "[class*='closedDeal']:first-child"
    ].join(", ")
  },

  // ==================================================
  // پیام‌های فارسی
  // ==================================================
  errors: {
    UNKNOWN_ERROR: "خطای ناشناخته",

    ENGINE_DISABLED: "موتور خاموش است",
    ENGINE_MISSING: "موتور تحلیل بارگذاری نشده است",
    ENGINE_ERROR: "خطا در اجرای موتور تحلیل",

    NOT_READY: "داده کافی برای تحلیل وجود ندارد",
    WARMUP: "داده در حال تکمیل است",
    LOW_VOLATILITY: "نوسان بازار کافی نیست",
    HIGH_VOLATILITY: "نوسان بازار بیش از حد مجاز است",
    NO_DIRECTION: "جهت معتبر برای سیگنال پیدا نشد",
    LOW_AGREEMENT: "همگرایی ماژول‌ها کافی نیست",
    MODULE_CONFLICT: "میان ماژول‌ها تضاد وجود دارد",
    LOW_SCORE: "امتیاز سیگنال کافی نیست",
    RANGE_MIDDLE: "قیمت در میانه بازار رنج است",
    NO_ROOM_TO_RESISTANCE: "فضای کافی تا مقاومت وجود ندارد",
    NO_ROOM_TO_SUPPORT: "فضای کافی تا حمایت وجود ندارد",
    SQUEEZE_WAIT: "فشردگی بازار؛ منتظر تعیین جهت",

    AUTO_TRADE_DISABLED: "اجرای خودکار خاموش است",
    TRADE_BUSY: "یک معامله در حال اجرا است",
    SIGNAL_EXPIRED: "سیگنال منقضی شده است",
    SYMBOL_CHANGED: "نماد یا تایم‌فریم تغییر کرده است",
    LOW_CONFIDENCE: "اطمینان سیگنال کمتر از حد مجاز است",
    COUNTER_TREND_BLOCKED: "سیگنال خلاف روند با امتیاز ناکافی",
    PAUSED: "اجرای خودکار موقتاً متوقف است",
    DAILY_STOP: "حد ضرر روزانه فعال شده است",
    TRADE_FUNCTION_MISSING: "تابع اجرای معامله پیدا نشد",

    SAME_DIRECTION_COOLDOWN: "فاصله لازم تا سیگنال هم‌جهت",
    OPPOSITE_DIRECTION_COOLDOWN: "فاصله لازم تا سیگنال معکوس",
    OPPOSITE_SIGNAL_SAME_PRICE_ZONE: "سیگنال معکوس در همان محدوده قیمت",

    INVALID_AMOUNT: "مبلغ معامله معتبر نیست",
    INVALID_DIRECTION: "جهت معامله معتبر نیست",
    AMOUNT_INPUT_NOT_FOUND: "کادر مبلغ پیدا نشد",
    AMOUNT_WRITE_FAILED: "ثبت مبلغ انجام نشد",
    EXPIRY_CONTROL_NOT_FOUND: "کنترل زمان انقضا پیدا نشد",
    CALL_BUTTON_NOT_FOUND: "دکمه خرید صعودی پیدا نشد",
    PUT_BUTTON_NOT_FOUND: "دکمه خرید نزولی پیدا نشد",
    TRADE_REJECTED: "معامله توسط سایت رد شد",
    TRADE_NOT_CONFIRMED: "ثبت معامله توسط سایت تأیید نشد",
    TRADE_ERROR: "خطا در اجرای معامله",
    RESULT_TIMEOUT: "نتیجه معامله در زمان مجاز تأیید نشد",

    SWITCH_BUSY: "تعویض نماد در حال انجام است",
    ASSET_LIST_NOT_FOUND: "فهرست نمادها پیدا نشد",
    NO_ELIGIBLE_ASSET: "نماد مناسبی برای تعویض پیدا نشد",
    SWITCH_ERROR: "خطا در تعویض نماد",

    TV_NO_TRADE: "اجرای معامله در TradingView پشتیبانی نمی‌شود",
    TV_NO_SWITCH: "تعویض خودکار نماد در TradingView پشتیبانی نمی‌شود"
  },

  // ==================================================
  // ظاهر پنل
  // ==================================================
  ui: {
    panelId: "sabzsignal-pro-panel",
    defaultCollapsed: false,
    showIndicators: true,
    showModules: true,
    showLevels: true,
    resultDisplayMs: 4000
  }
};
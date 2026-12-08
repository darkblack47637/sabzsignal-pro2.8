// SabzSignal Pro v2.8.0 | Analysis Engine | sabztraders
(function () {
  "use strict";

  if (window.SABZSIGNAL_ENGINE_280) {
    return;
  }

  window.SABZSIGNAL_ENGINE_280 = true;

  if (!window.ASP_CONFIG || !window.ASP_CONFIG.engine) {
    console.error("[SabzSignal] engine config missing");
    return;
  }

  const VERSION = "2.8.0";
  const C = window.ASP_CONFIG.engine;
  const RISK = window.ASP_CONFIG.risk || {};

  const BRK = (
    window.ASP_BREAK_STATE =
      window.ASP_BREAK_STATE || {
        key: "",
        side: null,
        level: null,
        candleTime: 0,
        startedAt: 0,
        bars: 0,
        retested: false
      }
  );

  function fin(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number)
      ? number
      : fallback === undefined
        ? 0
        : fallback;
  }

  function positive(value, fallback) {
    const number = fin(value, fallback);
    return number > 0 ? number : fallback;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function round(value, digits) {
    const p = Math.pow(10, digits || 2);
    return Math.round(fin(value, 0) * p) / p;
  }

  function avg(values) {
    if (!Array.isArray(values) || !values.length) {
      return 0;
    }

    let sum = 0;

    for (const value of values) {
      sum += fin(value, 0);
    }

    return sum / values.length;
  }

  function last(values) {
    return Array.isArray(values) && values.length
      ? values[values.length - 1]
      : null;
  }

  function body(candle) {
    return candle
      ? Math.abs(fin(candle.close) - fin(candle.open))
      : 0;
  }

  function range(candle) {
    return candle
      ? Math.max(1e-12, fin(candle.high) - fin(candle.low))
      : 1e-12;
  }

  function upperWick(candle) {
    if (!candle) return 0;
    return Math.max(
      0,
      fin(candle.high) -
        Math.max(fin(candle.open), fin(candle.close))
    );
  }

  function lowerWick(candle) {
    if (!candle) return 0;
    return Math.max(
      0,
      Math.min(fin(candle.open), fin(candle.close)) -
        fin(candle.low)
    );
  }

  function isBull(candle) {
    return candle && fin(candle.close) > fin(candle.open);
  }

  function isBear(candle) {
    return candle && fin(candle.close) < fin(candle.open);
  }

  function cloneCandle(candle) {
    return {
      time: Math.floor(fin(candle.time, 0)),
      open: fin(candle.open, NaN),
      high: fin(candle.high, NaN),
      low: fin(candle.low, NaN),
      close: fin(candle.close, NaN),
      volume: fin(candle.volume, 0)
    };
  }

  function normalizeCandles(input) {
    if (!Array.isArray(input)) {
      return [];
    }

    const byTime = new Map();

    for (const raw of input) {
      if (!raw || typeof raw !== "object") {
        continue;
      }

      const candle = cloneCandle(raw);

      if (
        !Number.isFinite(candle.time) ||
        !Number.isFinite(candle.open) ||
        !Number.isFinite(candle.high) ||
        !Number.isFinite(candle.low) ||
        !Number.isFinite(candle.close) ||
        candle.time <= 0
      ) {
        continue;
      }

      candle.high = Math.max(
        candle.high,
        candle.open,
        candle.close
      );

      candle.low = Math.min(
        candle.low,
        candle.open,
        candle.close
      );

      if (candle.high < candle.low) {
        continue;
      }

      byTime.set(candle.time, candle);
    }

    return Array.from(byTime.values())
      .sort((a, b) => a.time - b.time);
  }

  function sliceNumbers(candles, key) {
    return candles.map((candle) => fin(candle[key], 0));
  }

  function sma(values, period) {
    period = Math.max(1, Math.floor(fin(period, 1)));

    if (!Array.isArray(values) || values.length < period) {
      return [];
    }

    const out = [];
    let sum = 0;

    for (let i = 0; i < values.length; i += 1) {
      sum += fin(values[i], 0);

      if (i >= period) {
        sum -= fin(values[i - period], 0);
      }

      if (i >= period - 1) {
        out.push(sum / period);
      } else {
        out.push(null);
      }
    }

    return out;
  }

  function ema(values, period) {
    period = Math.max(1, Math.floor(fin(period, 1)));

    if (!Array.isArray(values) || !values.length) {
      return [];
    }

    const out = [];
    const k = 2 / (period + 1);
    let previous = fin(values[0], 0);

    for (let i = 0; i < values.length; i += 1) {
      const value = fin(values[i], previous);

      if (i === 0) {
        previous = value;
      } else {
        previous = value * k + previous * (1 - k);
      }

      out.push(previous);
    }

    return out;
  }

  function std(values) {
    if (!Array.isArray(values) || !values.length) {
      return 0;
    }

    const mean = avg(values);
    const variance =
      values.reduce((sum, value) => {
        const diff = fin(value, 0) - mean;
        return sum + diff * diff;
      }, 0) / values.length;

    return Math.sqrt(variance);
  }

  function rsi(values, period) {
    period = Math.max(2, Math.floor(fin(period, 14)));

    if (!Array.isArray(values) || values.length < period + 1) {
      return [];
    }

    const out = new Array(values.length).fill(null);
    let gain = 0;
    let loss = 0;

    for (let i = 1; i <= period; i += 1) {
      const diff = fin(values[i], 0) - fin(values[i - 1], 0);

      if (diff >= 0) {
        gain += diff;
      } else {
        loss += Math.abs(diff);
      }
    }

    gain /= period;
    loss /= period;

    out[period] = loss === 0
      ? 100
      : 100 - 100 / (1 + gain / loss);

    for (let i = period + 1; i < values.length; i += 1) {
      const diff = fin(values[i], 0) - fin(values[i - 1], 0);
      const g = diff > 0 ? diff : 0;
      const l = diff < 0 ? Math.abs(diff) : 0;

      gain = (gain * (period - 1) + g) / period;
      loss = (loss * (period - 1) + l) / period;

      out[i] = loss === 0
        ? 100
        : 100 - 100 / (1 + gain / loss);
    }

    return out;
  }

  function stochastic(candles, kPeriod, dPeriod) {
    kPeriod = Math.max(2, Math.floor(fin(kPeriod, 14)));
    dPeriod = Math.max(1, Math.floor(fin(dPeriod, 3)));

    const k = new Array(candles.length).fill(null);

    for (let i = kPeriod - 1; i < candles.length; i += 1) {
      const part = candles.slice(i - kPeriod + 1, i + 1);
      const high = Math.max.apply(null, part.map((c) => fin(c.high, 0)));
      const low = Math.min.apply(null, part.map((c) => fin(c.low, 0)));
      const close = fin(candles[i].close, 0);

      k[i] = high === low
        ? 50
        : ((close - low) / (high - low)) * 100;
    }

    const dRaw = sma(
      k.map((v) => v === null ? 50 : v),
      dPeriod
    );

    return {
      k,
      d: dRaw
    };
  }

  function atr(candles, period) {
    period = Math.max(1, Math.floor(fin(period, 14)));

    if (!Array.isArray(candles) || !candles.length) {
      return [];
    }

    const tr = [];

    for (let i = 0; i < candles.length; i += 1) {
      const current = candles[i];
      const previous = candles[i - 1];

      if (!previous) {
        tr.push(range(current));
      } else {
        tr.push(
          Math.max(
            fin(current.high) - fin(current.low),
            Math.abs(fin(current.high) - fin(previous.close)),
            Math.abs(fin(current.low) - fin(previous.close))
          )
        );
      }
    }

    return ema(tr, period);
  }

  function adx(candles, period) {
    period = Math.max(2, Math.floor(fin(period, 14)));

    if (!Array.isArray(candles) || candles.length < period + 2) {
      return [];
    }

    const plusDM = [0];
    const minusDM = [0];
    const trueRange = [range(candles[0])];

    for (let i = 1; i < candles.length; i += 1) {
      const upMove = fin(candles[i].high) - fin(candles[i - 1].high);
      const downMove = fin(candles[i - 1].low) - fin(candles[i].low);

      plusDM.push(
        upMove > downMove && upMove > 0
          ? upMove
          : 0
      );

      minusDM.push(
        downMove > upMove && downMove > 0
          ? downMove
          : 0
      );

      trueRange.push(
        Math.max(
          fin(candles[i].high) - fin(candles[i].low),
          Math.abs(fin(candles[i].high) - fin(candles[i - 1].close)),
          Math.abs(fin(candles[i].low) - fin(candles[i - 1].close))
        )
      );
    }

    const atrSmoothed = ema(trueRange, period);
    const plusSmoothed = ema(plusDM, period);
    const minusSmoothed = ema(minusDM, period);

    const dx = [];

    for (let i = 0; i < candles.length; i += 1) {
      const tr = Math.max(1e-12, fin(atrSmoothed[i], 0));
      const plus = 100 * fin(plusSmoothed[i], 0) / tr;
      const minus = 100 * fin(minusSmoothed[i], 0) / tr;
      const sum = plus + minus;

      dx.push(sum === 0 ? 0 : 100 * Math.abs(plus - minus) / sum);
    }

    const adxLine = ema(dx, period);

    return adxLine;
  }

  function macd(values, fastPeriod, slowPeriod, signalPeriod) {
    const fast = ema(values, fastPeriod);
    const slow = ema(values, slowPeriod);
    const line = values.map((_, index) => {
      return fin(fast[index], 0) - fin(slow[index], 0);
    });

    const signal = ema(line, signalPeriod);
    const histogram = line.map((value, index) => {
      return value - fin(signal[index], 0);
    });

    return {
      line,
      signal,
      histogram
    };
  }

  function bollinger(values, period, mult) {
    period = Math.max(2, Math.floor(fin(period, 20)));
    mult = positive(mult, 2);

    const out = [];

    for (let i = 0; i < values.length; i += 1) {
      if (i < period - 1) {
        out.push(null);
        continue;
      }

      const part = values.slice(i - period + 1, i + 1);
      const mid = avg(part);
      const deviation = std(part);

      out.push({
        mid,
        upper: mid + deviation * mult,
        lower: mid - deviation * mult,
        width: mid === 0
          ? 0
          : (deviation * mult * 2) / Math.abs(mid)
      });
    }

    return out;
  }

  function ichimoku(candles) {
    function midpoint(index, period) {
      if (index < period - 1) {
        return null;
      }

      const part = candles.slice(index - period + 1, index + 1);
      const high = Math.max.apply(null, part.map((c) => fin(c.high, 0)));
      const low = Math.min.apply(null, part.map((c) => fin(c.low, 0)));

      return (high + low) / 2;
    }

    const tenkan = [];
    const kijun = [];
    const senkouB = [];

    for (let i = 0; i < candles.length; i += 1) {
      tenkan.push(midpoint(i, C.ichiTenkan || 9));
      kijun.push(midpoint(i, C.ichiKijun || 26));
      senkouB.push(midpoint(i, C.ichiSenkouB || 52));
    }

    return {
      tenkan,
      kijun,
      senkouB
    };
  }

  function detectLevels(candles, atrValue) {
    const lookback = Math.max(20, Math.floor(fin(C.srLookback, 90)));
    const recent = candles.slice(-lookback);
    const cluster = Math.max(
      1e-12,
      atrValue * positive(C.srClusterAtr, 0.45)
    );

    const pivots = [];

    for (let i = 2; i < recent.length - 2; i += 1) {
      const c = recent[i];

      const pivotHigh =
        fin(c.high) >= fin(recent[i - 1].high) &&
        fin(c.high) >= fin(recent[i - 2].high) &&
        fin(c.high) >= fin(recent[i + 1].high) &&
        fin(c.high) >= fin(recent[i + 2].high);

      const pivotLow =
        fin(c.low) <= fin(recent[i - 1].low) &&
        fin(c.low) <= fin(recent[i - 2].low) &&
        fin(c.low) <= fin(recent[i + 1].low) &&
        fin(c.low) <= fin(recent[i + 2].low);

      if (pivotHigh) {
        pivots.push({
          type: "resistance",
          price: fin(c.high),
          time: fin(c.time)
        });
      }

      if (pivotLow) {
        pivots.push({
          type: "support",
          price: fin(c.low),
          time: fin(c.time)
        });
      }
    }

    function clusterLevels(type) {
      const items = pivots
        .filter((p) => p.type === type)
        .sort((a, b) => a.price - b.price);

      const groups = [];

      for (const item of items) {
        const group = groups.find((g) => {
          return Math.abs(g.price - item.price) <= cluster;
        });

        if (group) {
          group.items.push(item);
          group.price = avg(group.items.map((p) => p.price));
          group.touches = group.items.length;
          group.lastTime = Math.max(group.lastTime, item.time);
        } else {
          groups.push({
            type,
            price: item.price,
            touches: 1,
            lastTime: item.time,
            items: [item]
          });
        }
      }

      return groups
        .filter((g) => g.touches >= fin(C.srSemiValidTouches, 2))
        .sort((a, b) => b.touches - a.touches)
        .slice(0, 8);
    }

    return {
      supports: clusterLevels("support"),
      resistances: clusterLevels("resistance")
    };
  }

  function nearestLevels(levels, price) {
    const supports = (levels.supports || [])
      .filter((l) => l.price <= price)
      .sort((a, b) => b.price - a.price);

    const resistances = (levels.resistances || [])
      .filter((l) => l.price >= price)
      .sort((a, b) => a.price - b.price);

    return {
      support: supports[0] || null,
      resistance: resistances[0] || null
    };
  }

  function candleQuality(candles, indicators) {
    const current = last(candles);
    const atrValue = indicators.atrValue;
    const close = fin(current.close, 0);
    const atrPct = close === 0 ? 0 : atrValue / Math.abs(close);

    const lookback = candles.slice(-20);
    const totalRange = lookback.reduce((sum, c) => sum + range(c), 0);
    const net = Math.abs(
      fin(last(lookback).close) - fin(lookback[0].open)
    );
    const efficiency = totalRange === 0 ? 0 : net / totalRange;

    let score = 100;
    const warnings = [];

    if (atrPct < fin(C.qualityMinAtrPct, 0.00012)) {
      score -= 25;
      warnings.push("LOW_VOLATILITY");
    }

    if (atrPct > fin(C.maxAtrPct, 0.025)) {
      score -= 20;
      warnings.push("HIGH_VOLATILITY");
    }

    if (efficiency < fin(C.qualityMinEfficiency, 0.15)) {
      score -= 12;
      warnings.push("NOISE");
    }

    if (fin(indicators.adxValue, 0) < 10) {
      score -= 10;
      warnings.push("LOW_ADX");
    }

    return {
      score: clamp(score, 0, 100),
      atrPct,
      efficiency,
      warnings
    };
  }

  function detectRegime(indicators) {
    const adxValue = fin(indicators.adxValue, 0);
    const bb = indicators.bbValue;
    const emaFastValue = indicators.emaFastValue;
    const emaMidValue = indicators.emaMidValue;
    const emaSlowValue = indicators.emaSlowValue;

    const bullStack =
      emaFastValue > emaMidValue &&
      emaMidValue > emaSlowValue;

    const bearStack =
      emaFastValue < emaMidValue &&
      emaMidValue < emaSlowValue;

    if (
      bb &&
      fin(bb.width, 1) <= fin(C.squeezeBbWidthPct, 0.0018)
    ) {
      return {
        name: "squeeze",
        trend: bullStack ? "BUY" : bearStack ? "SELL" : null,
        strength: clamp(adxValue, 0, 100)
      };
    }

    if (adxValue >= fin(C.trendAdx, 22) && (bullStack || bearStack)) {
      return {
        name: "trend",
        trend: bullStack ? "BUY" : "SELL",
        strength: clamp(adxValue + 15, 0, 100)
      };
    }

    if (adxValue >= fin(C.emergingAdx, 19) && (bullStack || bearStack)) {
      return {
        name: "emerging",
        trend: bullStack ? "BUY" : "SELL",
        strength: clamp(adxValue + 8, 0, 100)
      };
    }

    if (adxValue <= fin(C.rangeAdx, 17)) {
      return {
        name: "range",
        trend: null,
        strength: clamp(30 - adxValue, 0, 100)
      };
    }

    return {
      name: "transition",
      trend: bullStack ? "BUY" : bearStack ? "SELL" : null,
      strength: clamp(adxValue, 0, 100)
    };
  }

  function moduleVotes(candles, indicators, levels) {
    const votes = [];
    const c0 = candles[candles.length - 1];
    const c1 = candles[candles.length - 2] || c0;
    const price = fin(c0.close);
    const atrValue = Math.max(1e-12, indicators.atrValue);

    const rsiValue = fin(indicators.rsiValue, 50);
    const stochK = fin(indicators.stochKValue, 50);
    const stochD = fin(indicators.stochDValue, 50);
    const macdHist = fin(indicators.macdHistValue, 0);
    const macdPrev = fin(indicators.macdHistPrev, 0);

    const emaFastValue = indicators.emaFastValue;
    const emaMidValue = indicators.emaMidValue;
    const emaSlowValue = indicators.emaSlowValue;

    const nearest = nearestLevels(levels, price);

    if (emaFastValue > emaMidValue && emaMidValue > emaSlowValue) {
      votes.push({
        module: "EMA_TREND",
        dir: "BUY",
        strength: 18,
        reason: "میانگین‌ها صعودی هستند"
      });
    } else if (emaFastValue < emaMidValue && emaMidValue < emaSlowValue) {
      votes.push({
        module: "EMA_TREND",
        dir: "SELL",
        strength: 18,
        reason: "میانگین‌ها نزولی هستند"
      });
    }

    if (macdHist > 0 && macdHist >= macdPrev) {
      votes.push({
        module: "MACD",
        dir: "BUY",
        strength: 12,
        reason: "مومنتوم MACD صعودی است"
      });
    } else if (macdHist < 0 && macdHist <= macdPrev) {
      votes.push({
        module: "MACD",
        dir: "SELL",
        strength: 12,
        reason: "مومنتوم MACD نزولی است"
      });
    }

    if (
      rsiValue <= fin(C.rsiOversold, 30) + 5 &&
      stochK > stochD &&
      stochK <= fin(C.stochOversold, 20) + 15
    ) {
      votes.push({
        module: "OSC_REVERSAL",
        dir: "BUY",
        strength: 15,
        reason: "اشباع فروش و برگشت اسیلاتورها"
      });
    }

    if (
      rsiValue >= fin(C.rsiOverbought, 70) - 5 &&
      stochK < stochD &&
      stochK >= fin(C.stochOverbought, 80) - 15
    ) {
      votes.push({
        module: "OSC_REVERSAL",
        dir: "SELL",
        strength: 15,
        reason: "اشباع خرید و برگشت اسیلاتورها"
      });
    }

    if (
      nearest.support &&
      Math.abs(price - nearest.support.price) <=
        atrValue * fin(C.srReactionAtr, 0.7)
    ) {
      const bullishReject =
        lowerWick(c0) >= range(c0) * fin(C.rejectionMinWickRatio, 0.25) &&
        isBull(c0);

      if (bullishReject || isBull(c0)) {
        votes.push({
          module: "SUPPORT_REACTION",
          dir: "BUY",
          strength: 16 + Math.min(8, nearest.support.touches * 2),
          reason: "واکنش قیمت به حمایت"
        });
      }
    }

    if (
      nearest.resistance &&
      Math.abs(price - nearest.resistance.price) <=
        atrValue * fin(C.srReactionAtr, 0.7)
    ) {
      const bearishReject =
        upperWick(c0) >= range(c0) * fin(C.rejectionMinWickRatio, 0.25) &&
        isBear(c0);

      if (bearishReject || isBear(c0)) {
        votes.push({
          module: "RESISTANCE_REACTION",
          dir: "SELL",
          strength: 16 + Math.min(8, nearest.resistance.touches * 2),
          reason: "واکنش قیمت به مقاومت"
        });
      }
    }

    if (
      nearest.resistance &&
      fin(c1.close) <= nearest.resistance.price &&
      price > nearest.resistance.price + atrValue * fin(C.breakoutCloseAtr, 0.2) &&
      body(c0) >= atrValue * fin(C.breakoutMinBodyRatio, 0.45)
    ) {
      votes.push({
        module: "BREAKOUT",
        dir: "BUY",
        strength: 20,
        reason: "شکست مقاومت تأیید شد"
      });

      BRK.key = String(c0.time);
      BRK.side = "BUY";
      BRK.level = nearest.resistance.price;
      BRK.candleTime = c0.time;
      BRK.startedAt = Date.now();
      BRK.bars = 0;
      BRK.retested = false;
    }

    if (
      nearest.support &&
      fin(c1.close) >= nearest.support.price &&
      price < nearest.support.price - atrValue * fin(C.breakoutCloseAtr, 0.2) &&
      body(c0) >= atrValue * fin(C.breakoutMinBodyRatio, 0.45)
    ) {
      votes.push({
        module: "BREAKDOWN",
        dir: "SELL",
        strength: 20,
        reason: "شکست حمایت تأیید شد"
      });

      BRK.key = String(c0.time);
      BRK.side = "SELL";
      BRK.level = nearest.support.price;
      BRK.candleTime = c0.time;
      BRK.startedAt = Date.now();
      BRK.bars = 0;
      BRK.retested = false;
    }

    const recent = candles.slice(-Math.max(3, fin(C.momentumCandles, 3)));
    const bullMomentum =
      recent.length >= 3 &&
      recent.every(isBull) &&
      body(last(recent)) >= atrValue * fin(C.momentumBodyAtr, 0.3);

    const bearMomentum =
      recent.length >= 3 &&
      recent.every(isBear) &&
      body(last(recent)) >= atrValue * fin(C.momentumBodyAtr, 0.3);

    if (bullMomentum) {
      votes.push({
        module: "MOMENTUM",
        dir: "BUY",
        strength: fin(C.momentumBonus, 10),
        reason: "مومنتوم صعودی کوتاه‌مدت"
      });
    }

    if (bearMomentum) {
      votes.push({
        module: "MOMENTUM",
        dir: "SELL",
        strength: fin(C.momentumBonus, 10),
        reason: "مومنتوم نزولی کوتاه‌مدت"
      });
    }

    const ichi = indicators.ichi;

    if (
      ichi &&
      fin(last(ichi.tenkan), 0) > fin(last(ichi.kijun), 0) &&
      price > fin(last(ichi.kijun), 0)
    ) {
      votes.push({
        module: "ICHIMOKU",
        dir: "BUY",
        strength: 8,
        reason: "ایچیموکو صعودی"
      });
    } else if (
      ichi &&
      fin(last(ichi.tenkan), 0) < fin(last(ichi.kijun), 0) &&
      price < fin(last(ichi.kijun), 0)
    ) {
      votes.push({
        module: "ICHIMOKU",
        dir: "SELL",
        strength: 8,
        reason: "ایچیموکو نزولی"
      });
    }

    return votes;
  }

  function aggregateVotes(votes, regime) {
    let buyScore = 0;
    let sellScore = 0;
    let buyModules = 0;
    let sellModules = 0;

    for (const vote of votes) {
      if (vote.dir === "BUY") {
        buyScore += fin(vote.strength, 0);
        buyModules += 1;
      } else if (vote.dir === "SELL") {
        sellScore += fin(vote.strength, 0);
        sellModules += 1;
      }
    }

    if (regime.trend === "BUY") {
      buyScore += 8;
    } else if (regime.trend === "SELL") {
      sellScore += 8;
    }

    const dir =
      buyScore > sellScore
        ? "BUY"
        : sellScore > buyScore
          ? "SELL"
          : null;

    const score = dir === "BUY" ? buyScore : dir === "SELL" ? sellScore : 0;
    const oppositeScore = dir === "BUY" ? sellScore : buyScore;
    const agree = dir === "BUY" ? buyModules : dir === "SELL" ? sellModules : 0;
    const opposite = dir === "BUY" ? sellModules : buyModules;

    return {
      dir,
      score,
      oppositeScore,
      agree,
      opposite,
      buyScore,
      sellScore,
      buyModules,
      sellModules
    };
  }

  function requiredScoreForRegime(regimeName) {
    if (regimeName === "trend") {
      return fin(C.minScoreTrend, 55);
    }

    if (regimeName === "emerging" || regimeName === "emerging_trend") {
      return fin(C.minScoreEmerging, 57);
    }

    if (regimeName === "range") {
      return fin(C.minScoreRange, 59);
    }

    if (regimeName === "squeeze") {
      return fin(C.minScoreSqueeze, 65);
    }

    return Math.max(
      fin(C.minScoreEmerging, 57),
      fin(C.minScoreRange, 59)
    );
  }

  function setupFromVotes(votes, dir, regime) {
    const modules = votes
      .filter((vote) => vote.dir === dir)
      .map((vote) => vote.module);

    if (modules.includes("BREAKOUT") || modules.includes("BREAKDOWN")) {
      return "BREAKOUT";
    }

    if (
      modules.includes("SUPPORT_REACTION") ||
      modules.includes("RESISTANCE_REACTION") ||
      modules.includes("OSC_REVERSAL")
    ) {
      return "LEVEL_REACTION";
    }

    if (modules.includes("MOMENTUM")) {
      return "TREND";
    }

    if (regime.name === "trend" || regime.name === "emerging") {
      return "PULLBACK";
    }

    return "TREND";
  }

  function classifyExpiryKind(setup, dir, regime) {
    if (
      setup === "LEVEL_REACTION" ||
      setup === "RANGE_EDGE_REVERSAL"
    ) {
      return "reversal";
    }

    if (
      setup === "PULLBACK" ||
      setup === "TREND_PULLBACK" ||
      setup === "FIBO_PULLBACK"
    ) {
      return "pullback";
    }

    if (
      setup === "BREAKOUT" ||
      setup === "BREAKOUT_RETEST" ||
      setup === "ICHIMOKU_BREAK"
    ) {
      return "breakout";
    }

    return "trend";
  }

  function expiryRangeByTimeframe(tfSeconds, kind) {
    const tf = Math.max(1, fin(tfSeconds, 60));
    const rules = Array.isArray(C.expiryByTimeframe)
      ? C.expiryByTimeframe
      : [];

    for (const rule of rules) {
      const maxTf = fin(rule.maxTf, Infinity);

      if (tf <= maxTf) {
        const rangeValue = rule[kind] || rule.trend || [30, 60];

        return {
          min: fin(rangeValue[0], 30),
          max: fin(rangeValue[1], 60)
        };
      }
    }

    return {
      min: fin(C.expiryMinSec, 15),
      max: fin(C.expiryMaxSec, 600)
    };
  }

  function computeExpiry(candles, indicators, setup, dir, regime, tfSeconds) {
    const kind = classifyExpiryKind(setup, dir, regime);
    const rangeValue = expiryRangeByTimeframe(tfSeconds, kind);
    const atrValue = Math.max(1e-12, indicators.atrValue);
    const lookback = Math.max(3, Math.floor(fin(C.expirySpeedLookback, 10)));
    const recent = candles.slice(-lookback);

    let speed = 0;

    for (let i = 1; i < recent.length; i += 1) {
      speed += Math.abs(
        fin(recent[i].close) - fin(recent[i - 1].close)
      );
    }

    speed = speed / Math.max(1, recent.length - 1);

    const speedAtr = speed / atrValue;
    const targetAtr = positive(C.expiryTargetAtr, 0.9);
    const safety = positive(C.expirySafetyMult, 1.25);
    const tf = Math.max(1, fin(tfSeconds, 60));

    let raw = tf;

    if (speedAtr > 0) {
      raw = tf * (targetAtr / Math.max(speedAtr, fin(C.expiryMinSpeedAtr, 0.25))) * safety;
    }

    if (
      indicators.quality &&
      indicators.quality.atrPct < fin(C.expiryLowVolAtrPct, 0.0004)
    ) {
      raw *= fin(C.expiryLowVolMult, 1.4);
    }

    raw = clamp(raw, rangeValue.min, rangeValue.max);
    raw = clamp(raw, fin(C.expiryMinSec, 15), fin(C.expiryMaxSec, 600));

    const step = Math.max(1, fin(C.expiryRoundToSec, 5));

    return Math.max(
      step,
      Math.round(raw / step) * step
    );
  }

  function blockResult(code, message, extra) {
    return {
      ok: true,
      signal: null,
      blocked: true,
      blockCode: code,
      reason: code,
      message: message || code,
      score: 0,
      confidence: 0,
      minScore: 0,
      agree: 0,
      opposite: 0,
      version: VERSION,
      ...(extra || {})
    };
  }

  function analyze(candlesInput, tfSeconds, symbol, options) {
    const candles = normalizeCandles(candlesInput);
    const tf = Math.max(1, fin(tfSeconds, 60));
    const name = String(symbol || "").trim() || "UNKNOWN";

    const absoluteMinCandles = Math.max(
      10,
      Math.floor(fin(C.absoluteMinCandles, 30))
    );

    const minCandles = Math.max(
      absoluteMinCandles,
      Math.floor(fin(C.minCandles, 60))
    );

    if (candles.length < absoluteMinCandles) {
      return blockResult(
        "NOT_READY",
        "داده کافی برای تحلیل وجود ندارد",
        {
          candles: candles.length,
          minCandles,
          absoluteMinCandles,
          tfSeconds: tf,
          symbol: name
        }
      );
    }

    const closes = sliceNumbers(candles, "close");

    const emaFast = ema(closes, C.emaFast || 9);
    const emaMid = ema(closes, C.emaMid || C.emaSlow || 21);
    const emaSlow = ema(closes, C.emaSlow || C.emaTrend || 50);
    const smaLong = sma(closes, C.smaLong || 100);
    const atrLine = atr(candles, C.atrPeriod || 14);
    const adxLine = adx(candles, C.adxPeriod || 14);
    const rsiLine = rsi(closes, C.rsiPeriod || 14);
    const stoch = stochastic(candles, C.stochK || 14, C.stochD || 3);
    const macdValue = macd(closes, C.macdFast || 12, C.macdSlow || 26, C.macdSignal || 9);
    const bb = bollinger(closes, C.bbPeriod || 20, C.bbStdDev || 2);
    const ichi = ichimoku(candles);

    const current = last(candles);
    const previous = candles[candles.length - 2] || current;
    const price = fin(current.close, 0);
    const atrValue = Math.max(1e-12, fin(last(atrLine), range(current)));
    const levels = detectLevels(candles, atrValue);

    const indicators = {
      emaFast,
      emaMid,
      emaSlow,
      smaLong,
      atr: atrLine,
      adx: adxLine,
      rsi: rsiLine,
      stochK: stoch.k,
      stochD: stoch.d,
      macd: macdValue,
      bb,
      ichi,

      emaFastValue: fin(last(emaFast), price),
      emaMidValue: fin(last(emaMid), price),
      emaSlowValue: fin(last(emaSlow), price),
      smaLongValue: fin(last(smaLong), price),
      atrValue,
      adxValue: fin(last(adxLine), 0),
      rsiValue: fin(last(rsiLine), 50),
      stochKValue: fin(last(stoch.k), 50),
      stochDValue: fin(last(stoch.d), 50),
      macdValue: fin(last(macdValue.line), 0),
      macdSignalValue: fin(last(macdValue.signal), 0),
      macdHistValue: fin(last(macdValue.histogram), 0),
      macdHistPrev: fin(macdValue.histogram[macdValue.histogram.length - 2], 0),
      bbValue: last(bb)
    };

    indicators.quality = candleQuality(candles, indicators);

    const regime = detectRegime(indicators);
    const votes = moduleVotes(candles, indicators, levels);
    const aggregate = aggregateVotes(votes, regime);
    const minScore = requiredScoreForRegime(regime.name);

    const nearest = nearestLevels(levels, price);

    const baseMeta = {
      candles: candles.length,
      minCandles,
      absoluteMinCandles,
      symbol: name,
      tfSeconds: tf,
      price,
      entry: price,
      current,
      previous,
      regime,
      levels,
      nearest,
      indicators: {
        emaFast: round(indicators.emaFastValue, 8),
        emaMid: round(indicators.emaMidValue, 8),
        emaSlow: round(indicators.emaSlowValue, 8),
        smaLong: round(indicators.smaLongValue, 8),
        atr: round(indicators.atrValue, 8),
        atrPct: round(indicators.quality.atrPct, 8),
        adx: round(indicators.adxValue, 2),
        rsi: round(indicators.rsiValue, 2),
        stochK: round(indicators.stochKValue, 2),
        stochD: round(indicators.stochDValue, 2),
        macd: round(indicators.macdValue, 8),
        macdSignal: round(indicators.macdSignalValue, 8),
        macdHist: round(indicators.macdHistValue, 8),
        bbWidth: indicators.bbValue ? round(indicators.bbValue.width, 8) : 0,
        quality: indicators.quality
      },
      modules: votes,
      score: round(aggregate.score, 2),
      confidence: 0,
      minScore,
      agree: aggregate.agree,
      opposite: aggregate.opposite,
      buyScore: round(aggregate.buyScore, 2),
      sellScore: round(aggregate.sellScore, 2),
      version: VERSION
    };

    if (candles.length < minCandles) {
      return blockResult(
        "WARMUP",
        "داده در حال تکمیل است",
        baseMeta
      );
    }

    if (
      indicators.quality.atrPct < fin(C.minAtrPct, 0.00012)
    ) {
      return blockResult(
        "LOW_VOLATILITY",
        "نوسان بازار کافی نیست",
        baseMeta
      );
    }

    if (
      indicators.quality.atrPct > fin(C.maxAtrPct, 0.025)
    ) {
      return blockResult(
        "HIGH_VOLATILITY",
        "نوسان بازار بیش از حد مجاز است",
        baseMeta
      );
    }

    if (!aggregate.dir) {
      return blockResult(
        "NO_DIRECTION",
        "جهت معتبر برای سیگنال پیدا نشد",
        baseMeta
      );
    }

    if (
      aggregate.agree < fin(C.minAgreeModules, 4)
    ) {
      return blockResult(
        "LOW_AGREEMENT",
        "همگرایی ماژول‌ها کافی نیست",
        {
          ...baseMeta,
          direction: aggregate.dir,
          dir: aggregate.dir
        }
      );
    }

    const maxOpposite =
      regime.name === "trend"
        ? fin(C.maxStrongOppositeTrend, 2)
        : fin(C.maxStrongOpposite, 1);

    if (aggregate.opposite > maxOpposite) {
      return blockResult(
        "MODULE_CONFLICT",
        "میان ماژول‌ها تضاد وجود دارد",
        {
          ...baseMeta,
          direction: aggregate.dir,
          dir: aggregate.dir
        }
      );
    }

    const counterTrend =
      regime.trend &&
      aggregate.dir &&
      regime.trend !== aggregate.dir;

    const requiredScore = counterTrend
      ? Math.max(
          minScore,
          fin(C.minScoreCounterTrend, 72),
          fin(RISK.counterTrendMinScore, 82)
        )
      : minScore;

    if (aggregate.score < requiredScore) {
      return blockResult(
        "LOW_SCORE",
        "امتیاز سیگنال کافی نیست",
        {
          ...baseMeta,
          direction: aggregate.dir,
          dir: aggregate.dir,
          minScore: requiredScore
        }
      );
    }

    if (
      regime.name === "range" &&
      nearest.support &&
      nearest.resistance
    ) {
      const span = nearest.resistance.price - nearest.support.price;
      const position = span > 0
        ? (price - nearest.support.price) / span
        : 0.5;

      if (position > 0.35 && position < 0.65) {
        return blockResult(
          "RANGE_MIDDLE",
          "قیمت در میانه بازار رنج است",
          {
            ...baseMeta,
            direction: aggregate.dir,
            dir: aggregate.dir
          }
        );
      }
    }

    if (
      aggregate.dir === "BUY" &&
      nearest.resistance &&
      nearest.resistance.price - price < atrValue * fin(C.trendRoomAtr, 0.85) &&
      !votes.some((v) => v.module === "BREAKOUT")
    ) {
      return blockResult(
        "NO_ROOM_TO_RESISTANCE",
        "فضای کافی تا مقاومت وجود ندارد",
        {
          ...baseMeta,
          direction: aggregate.dir,
          dir: aggregate.dir
        }
      );
    }

    if (
      aggregate.dir === "SELL" &&
      nearest.support &&
      price - nearest.support.price < atrValue * fin(C.trendRoomAtr, 0.85) &&
      !votes.some((v) => v.module === "BREAKDOWN")
    ) {
      return blockResult(
        "NO_ROOM_TO_SUPPORT",
        "فضای کافی تا حمایت وجود ندارد",
        {
          ...baseMeta,
          direction: aggregate.dir,
          dir: aggregate.dir
        }
      );
    }

    const setup = setupFromVotes(votes, aggregate.dir, regime);
    const expirySec = computeExpiry(
      candles,
      indicators,
      setup,
      aggregate.dir,
      regime,
      tf
    );

    const confidence = clamp(
      45 +
        aggregate.score * 0.45 +
        aggregate.agree * 4 -
        aggregate.opposite * 7 +
        indicators.quality.score * 0.10 +
        (counterTrend ? -12 : 0) +
        (regime.trend === aggregate.dir ? 6 : 0),
      0,
      100
    );

    const signal = {
      ok: true,
      blocked: false,
      direction: aggregate.dir,
      dir: aggregate.dir,
      type: aggregate.dir,
      side: aggregate.dir === "BUY" ? "CALL" : "PUT",
      setup,
      score: round(aggregate.score, 2),
      minScore: requiredScore,
      confidence: round(confidence, 2),
      agree: aggregate.agree,
      opposite: aggregate.opposite,
      entry: price,
      price,
      expirySec,
      tfSeconds: tf,
      symbol: name,
      candleTime: current.time,
      createdAt: Date.now(),
      expiresAt: Date.now() + Math.max(15000, expirySec * 1000),
      reason: votes
        .filter((vote) => vote.dir === aggregate.dir)
        .map((vote) => vote.reason)
        .slice(0, 4)
        .join("، "),
      modules: votes,
      regime,
      levels,
      indicators: baseMeta.indicators,
      quality: indicators.quality,
      version: VERSION
    };

    return {
      ok: true,
      blocked: false,
      signal,
      direction: signal.direction,
      dir: signal.dir,
      setup,
      score: signal.score,
      minScore: requiredScore,
      confidence: signal.confidence,
      agree: signal.agree,
      opposite: signal.opposite,
      entry: signal.entry,
      price: signal.price,
      expirySec,
      symbol: name,
      tfSeconds: tf,
      candleTime: current.time,
      regime,
      levels,
      nearest,
      indicators: baseMeta.indicators,
      modules: votes,
      version: VERSION
    };
  }

  window.ASP_ENGINE = {
    version: VERSION,
    analyze,
    fin,
    normalizeCandles,
    indicators: {
      sma,
      ema,
      rsi,
      stochastic,
      atr,
      adx,
      macd,
      bollinger,
      ichimoku
    }
  };

  window.ASP_ANALYZE = analyze;

  console.log("[SabzSignal] engine v2.8.0 loaded");
})();
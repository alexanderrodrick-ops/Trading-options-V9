const STORAGE_KEY = "options-verdict-settings";
const SNAPSHOT_KEY = "probability-terminal-snapshot";
const DEFAULT_EQUITY = 10000;
const WATCHLIST_SYMBOLS = ["NVDA", "MSFT", "AAPL", "META", "AMZN", "GOOGL", "TSLA", "AMD"];

const form = document.querySelector("#command-form");
const searchInput = document.querySelector("#search-input");
const symbolInput = document.querySelector("#symbol-input");
const apiKeyInput = document.querySelector("#api-key-input");
const daysInput = document.querySelector("#days-input");
const rateInput = document.querySelector("#rate-input");
const searchResults = document.querySelector("#search-results");
const messageBanner = document.querySelector("#message-banner");
const connectionLabel = document.querySelector("#connection-label");
const refreshBoardButton = document.querySelector("#refresh-board-button");
const presetButtons = Array.from(document.querySelectorAll(".preset-button"));
const rangeButtons = Array.from(document.querySelectorAll(".range-button"));
const chartRoot = document.querySelector("#candlestick-chart");

const ui = {
  verdictTitle: document.querySelector("#verdict-title"),
  verdictSummary: document.querySelector("#verdict-summary"),
  verdictScore: document.querySelector("#verdict-score"),
  bestStructure: document.querySelector("#best-structure"),
  riskTone: document.querySelector("#risk-tone"),
  breakoutState: document.querySelector("#breakout-state"),
  expectedMove: document.querySelector("#expected-move"),
  actionNow: document.querySelector("#action-now"),
  invalidationRule: document.querySelector("#invalidation-rule"),
  leaderboard: document.querySelector("#leaderboard"),
  chartTitle: document.querySelector("#chart-title"),
  reasonGrid: document.querySelector("#reason-grid"),
  playbookGrid: document.querySelector("#playbook-grid"),
  lastClose: document.querySelector("#last-close"),
  dailyChange: document.querySelector("#daily-change"),
  rsiValue: document.querySelector("#rsi-value"),
  trendValue: document.querySelector("#trend-value"),
  optionPrice: document.querySelector("#option-price"),
  deltaTheta: document.querySelector("#delta-theta"),
  mathGrid: document.querySelector("#math-grid"),
};

const state = {
  settings: loadSettings(),
  symbol: "MSFT",
  candles: [],
  analytics: null,
  chartRange: 90,
  leaderboard: [],
};

let searchTimer = null;

hydrateForm();
bindEvents();

if (state.settings.apiKey) {
  loadSymbol(state.settings.symbol || "MSFT");
} else {
  setMessage("Enter your Twelve Data API key to generate an overall judgment.");
}

function bindEvents() {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadSymbol(symbolInput.value.trim().toUpperCase() || "MSFT");
  });

  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);

    const query = searchInput.value.trim();
    if (query.length < 2) {
      searchResults.innerHTML = "";
      return;
    }

    searchTimer = setTimeout(() => {
      runSymbolSearch(query);
    }, 280);
  });

  [daysInput, rateInput].forEach((input) => {
    input.addEventListener("input", () => {
      if (!state.candles.length) {
        return;
      }

      state.analytics = buildAnalytics(state.candles);
      renderDashboard();
    });
  });

  presetButtons.forEach((button) => {
    button.addEventListener("click", () => {
      symbolInput.value = button.dataset.symbol;
      loadSymbol(button.dataset.symbol);
    });
  });

  rangeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.chartRange = Number(button.dataset.range);
      rangeButtons.forEach((item) => {
        item.classList.toggle("is-active", item === button);
      });

      if (state.analytics) {
        renderChart(state.candles, state.analytics);
      }
    });
  });

  refreshBoardButton.addEventListener("click", () => {
    refreshLeaderboard();
  });
}

function hydrateForm() {
  symbolInput.value = state.settings.symbol || "MSFT";
  apiKeyInput.value = state.settings.apiKey || "";
  daysInput.value = state.settings.days || "45";
  rateInput.value = state.settings.rate || "4.50";
}

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {
      symbol: "MSFT",
      apiKey: "",
      days: "45",
      rate: "4.50",
    };
  } catch (error) {
    console.warn("Unable to load saved settings.", error);
    return {
      symbol: "MSFT",
      apiKey: "",
      days: "45",
      rate: "4.50",
    };
  }
}

function saveSettings() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      symbol: symbolInput.value.trim().toUpperCase(),
      apiKey: apiKeyInput.value.trim(),
      days: daysInput.value,
      rate: rateInput.value,
    })
  );
}

async function loadSymbol(symbol) {
  const apiKey = apiKeyInput.value.trim();

  if (!apiKey) {
    connectionLabel.textContent = "API key required";
    setMessage("Enter your Twelve Data API key before loading a symbol.", true);
    return;
  }

  setLoading(true, `Fetching ${symbol} daily candles...`);
  saveSettings();

  try {
    const candles = await fetchDailySeries({
      symbol,
      apiKey,
      days: 252,
    });

    if (candles.length < 60) {
      throw new Error("Not enough daily history came back for a real judgment.");
    }

    state.symbol = symbol;
    state.candles = candles;
    state.analytics = buildAnalytics(candles);

    renderDashboard();
    connectionLabel.textContent = `Live verdict ready for ${symbol}`;
    setMessage(`Generated a new overall judgment for ${symbol}.`);
    refreshLeaderboard(true);
  } catch (error) {
    console.error(error);
    connectionLabel.textContent = "Live data unavailable";
    setMessage(error.message || "Unable to load live market data right now.", true);
  } finally {
    setLoading(false);
  }
}

async function runSymbolSearch(query) {
  const apiKey = apiKeyInput.value.trim();

  if (!apiKey) {
    setMessage("Enter your Twelve Data API key before searching for symbols.", true);
    return;
  }

  try {
    const matches = await fetchSymbolMatches({
      keywords: query,
      apiKey,
    });
    renderSearchResults(matches);
  } catch (error) {
    console.error(error);
    setMessage(error.message || "Unable to search symbols right now.", true);
    searchResults.innerHTML = "";
  }
}

async function refreshLeaderboard(isBackground = false) {
  const apiKey = apiKeyInput.value.trim();

  if (!apiKey) {
    if (!isBackground) {
      setMessage("Enter your API key before refreshing the opportunity board.", true);
    }
    return;
  }

  if (!isBackground) {
    setMessage("Scanning the watchlist for the highest bullish scores...");
  }

  try {
    const results = [];

    for (const symbol of WATCHLIST_SYMBOLS) {
      try {
        const candles = await fetchDailySeries({
          symbol,
          apiKey,
          days: 252,
        });

        if (candles.length < 60) {
          continue;
        }

        const analytics = buildAnalytics(candles);
        results.push({
          symbol,
          probability: analytics.probability,
          bestStructure: analytics.bestStructure,
          breakout: analytics.breakout,
          dailyChange: analytics.dailyChange,
          currentClose: analytics.currentClose,
        });
      } catch (error) {
        console.warn(`Skipping ${symbol}`, error);
      }
    }

    state.leaderboard = results.sort((left, right) => right.probability - left.probability);
    renderLeaderboard();

    if (!isBackground) {
      setMessage(
        state.leaderboard.length
          ? `Ranked ${state.leaderboard.length} symbols by bullish conviction.`
          : "No leaderboard results were available right now.",
        !state.leaderboard.length
      );
    }
  } catch (error) {
    console.error(error);
    if (!isBackground) {
      setMessage("Unable to refresh the opportunity board right now.", true);
    }
  }
}

async function fetchDailySeries({ symbol, apiKey, days }) {
  const url = new URL("https://api.twelvedata.com/time_series");
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("interval", "1day");
  url.searchParams.set("outputsize", String(days));
  url.searchParams.set("order", "asc");
  url.searchParams.set("apikey", apiKey);

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error(`Market API request failed with status ${response.status}.`);
  }

  const payload = await response.json();
  const series = payload.values;

  if (!series) {
    const message = payload.message || payload.status || payload.code;
    throw new Error(message || "The API did not return daily series data.");
  }

  return series
    .map((entry) => ({
      date: entry.datetime,
      open: Number(entry.open),
      high: Number(entry.high),
      low: Number(entry.low),
      close: Number(entry.close),
      volume: Number(entry.volume || 0),
    }))
    .filter((candle) => Number.isFinite(candle.close))
    .slice(-days);
}

async function fetchSymbolMatches({ keywords, apiKey }) {
  const url = new URL("https://api.twelvedata.com/symbol_search");
  url.searchParams.set("symbol", keywords);
  url.searchParams.set("apikey", apiKey);

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error(`Symbol search failed with status ${response.status}.`);
  }

  const payload = await response.json();
  const matches = payload.data;

  if (!matches) {
    const message = payload.message || payload.status;
    throw new Error(message || "The API did not return search results.");
  }

  return matches.slice(0, 6).map((match) => ({
    symbol: match.symbol,
    name: match.instrument_name || match.symbol,
    region: match.country || match.exchange || "Unknown market",
    type: match.instrument_type || "Instrument",
  }));
}

function buildAnalytics(candles) {
  const closes = candles.map((candle) => candle.close);
  const volumes = candles.map((candle) => candle.volume);
  const ma20Series = movingAverageSeries(closes, 20);
  const ma50Series = movingAverageSeries(closes, 50);
  const currentClose = closes.at(-1);
  const previousClose = closes.at(-2) || currentClose;
  const dailyChange = percentageMove(previousClose, currentClose);
  const trendPercent = percentageMove(closes[0], currentClose);
  const rsiValue = calculateRSI(closes, 14);
  const support = detectSupport(candles.slice(-80));
  const resistance = detectResistance(candles.slice(-80));
  const breakout = detectBreakout(currentClose, support, resistance);
  const annualVolatility = calculateHistoricalVolatility(closes);
  const volumeRatio = currentVolumeRatio(volumes);
  const options = calculateOptionAnalytics({
    spot: currentClose,
    annualVolatility,
  });
  const factorScores = scoreFactors({
    close: currentClose,
    ma20: ma20Series.at(-1),
    ma50: ma50Series.at(-1),
    rsiValue,
    trendPercent,
    breakout,
    volumeRatio,
    annualVolatility,
    support,
    resistance,
  });
  const probability = clamp(
    Math.round(50 + factorScores.reduce((sum, factor) => sum + factor.score * factor.weight, 0) * 7.5),
    1,
    99
  );
  const bestStructure = chooseStructure(probability, annualVolatility, breakout);
  const riskTone = chooseRiskTone(probability, annualVolatility);
  const expectedMoveDollar = currentClose * annualVolatility * Math.sqrt(options.time);
  const verdict = buildVerdict({
    probability,
    breakout,
    trendPercent,
    bestStructure,
    riskTone,
  });
  const actionNow = buildActionNow({
    probability,
    bestStructure,
    support,
    resistance,
    currentClose,
  });
  const invalidationRule = buildInvalidation({
    bestStructure,
    support,
    currentClose,
  });
  const playbook = buildPlaybook({
    probability,
    bestStructure,
    annualVolatility,
    options,
    currentClose,
    expectedMoveDollar,
  });
  const backtest = runBacktest(candles);

  return {
    currentClose,
    dailyChange,
    trendPercent,
    rsiValue,
    support,
    resistance,
    breakout,
    annualVolatility,
    ma20Series,
    ma50Series,
    factorScores,
    probability,
    bestStructure,
    riskTone,
    expectedMoveDollar,
    verdict,
    actionNow,
    invalidationRule,
    playbook,
    options,
    backtest,
  };
}

function movingAverageSeries(values, period) {
  return values.map((_, index) => {
    if (index + 1 < period) {
      return null;
    }

    const slice = values.slice(index + 1 - period, index + 1);
    return average(slice);
  });
}

function calculateRSI(prices, period = 14) {
  if (prices.length < period + 1) {
    return null;
  }

  let gain = 0;
  let loss = 0;

  for (let index = 1; index <= period; index += 1) {
    const diff = prices[index] - prices[index - 1];
    if (diff >= 0) {
      gain += diff;
    } else {
      loss += Math.abs(diff);
    }
  }

  let averageGain = gain / period;
  let averageLoss = loss / period;

  for (let index = period + 1; index < prices.length; index += 1) {
    const diff = prices[index] - prices[index - 1];
    const currentGain = diff > 0 ? diff : 0;
    const currentLoss = diff < 0 ? Math.abs(diff) : 0;

    averageGain = (averageGain * (period - 1) + currentGain) / period;
    averageLoss = (averageLoss * (period - 1) + currentLoss) / period;
  }

  const relativeStrength = averageGain / (averageLoss || 1);
  return 100 - 100 / (1 + relativeStrength);
}

function detectSupport(candles) {
  const lows = candles.map((candle) => candle.low);
  const lowest = Math.min(...lows);
  return average(lows.filter((value) => value <= lowest * 1.02));
}

function detectResistance(candles) {
  const highs = candles.map((candle) => candle.high);
  const highest = Math.max(...highs);
  return average(highs.filter((value) => value >= highest * 0.98));
}

function detectBreakout(close, support, resistance) {
  if (close > resistance * 1.005) {
    return "Bullish breakout";
  }

  if (close < support * 0.995) {
    return "Bearish breakdown";
  }

  if (close > resistance * 0.985) {
    return "Pressing resistance";
  }

  if (close < support * 1.015) {
    return "Testing support";
  }

  return "Range-bound";
}

function calculateHistoricalVolatility(closes) {
  if (closes.length < 21) {
    return 0.25;
  }

  const logReturns = closes
    .slice(1)
    .map((close, index) => Math.log(close / closes[index]))
    .filter((value) => Number.isFinite(value));
  const avgReturn = average(logReturns);
  const variance = average(logReturns.map((value) => (value - avgReturn) ** 2));

  return Math.max(0.01, Math.sqrt(variance) * Math.sqrt(252));
}

function currentVolumeRatio(volumes) {
  const latest = volumes.at(-1);
  const recent = average(volumes.slice(-20));
  return latest / (recent || 1);
}

function calculateOptionAnalytics({ spot, annualVolatility }) {
  const strike = roundTo(spot, 5);
  const daysToExpiry = Math.max(1, Number(daysInput.value) || 45);
  const rate = (Number(rateInput.value) || 4.5) / 100;
  const volatility = Math.max(0.01, annualVolatility);
  const time = daysToExpiry / 365;
  const sqrtTime = Math.sqrt(time);
  const d1 =
    (Math.log(spot / strike) + (rate + (volatility ** 2) / 2) * time) /
    (volatility * sqrtTime);
  const d2 = d1 - volatility * sqrtTime;
  const pdfD1 = normalPdf(d1);
  const nd1 = normalCdf(d1);
  const nd2 = normalCdf(d2);
  const callPrice = nd1 * spot - nd2 * strike * Math.exp(-rate * time);
  const delta = nd1;
  const gamma = pdfD1 / (spot * volatility * sqrtTime);
  const theta =
    (-(spot * pdfD1 * volatility) / (2 * sqrtTime) -
      rate * strike * Math.exp(-rate * time) * nd2) /
    365;
  const vega = (spot * pdfD1 * sqrtTime) / 100;
  const rho = (strike * time * Math.exp(-rate * time) * nd2) / 100;

  return {
    strike,
    daysToExpiry,
    rate,
    volatility,
    time,
    d1,
    d2,
    callPrice,
    delta,
    gamma,
    theta,
    vega,
    rho,
  };
}

function scoreFactors({
  close,
  ma20,
  ma50,
  rsiValue,
  trendPercent,
  breakout,
  volumeRatio,
  annualVolatility,
  support,
  resistance,
}) {
  const distanceToResistance = percentageMove(close, resistance);
  const distanceFromSupport = percentageMove(support, close);

  return [
    {
      label: "Trend structure",
      note: ma20 > ma50 ? "The faster trend is above the slower trend, which supports upside continuation." : "The faster trend is still under the slower trend, so the setup is less clean.",
      score: ma20 > ma50 ? 1.2 : -1.1,
      weight: 1.7,
    },
    {
      label: "Momentum posture",
      note:
        rsiValue < 35
          ? "RSI is washed out enough to support a rebound."
          : rsiValue > 70
            ? "RSI is stretched, so upside may be harder to sustain."
            : "RSI is balanced and not fighting the move.",
      score: rsiValue < 35 ? 0.9 : rsiValue > 70 ? -0.8 : 0.25,
      weight: 1.2,
    },
    {
      label: "Breakout pressure",
      note:
        breakout === "Bullish breakout"
          ? "Price has cleared resistance, which is the strongest chart message here."
          : breakout === "Pressing resistance"
            ? "Price is close enough to resistance that a decision point is near."
            : breakout === "Testing support"
              ? "Support is doing the work right now, so the setup needs proof."
              : breakout === "Bearish breakdown"
                ? "Price has lost support, which is the clearest warning sign."
                : "Price is still trapped inside a range.",
      score:
        breakout === "Bullish breakout"
          ? 1.3
          : breakout === "Pressing resistance"
            ? 0.45
            : breakout === "Testing support"
              ? -0.15
              : breakout === "Bearish breakdown"
                ? -1.3
                : 0,
      weight: 1.5,
    },
    {
      label: "Volume follow-through",
      note:
        volumeRatio > 1.2
          ? "Volume is confirming the move instead of leaving it unsupported."
          : "Volume is light, so conviction is weaker than the chart alone suggests.",
      score: volumeRatio > 1.2 ? 0.7 : -0.2,
      weight: 0.8,
    },
    {
      label: "Market position",
      note:
        distanceFromSupport < 3
          ? "Price is sitting near support, which can offer a cleaner risk line."
          : distanceToResistance < 3
            ? "Price is crowded near resistance, so chasing becomes riskier."
            : "Price is between major levels without a clear edge from structure alone.",
      score: distanceFromSupport < 3 ? 0.6 : distanceToResistance < 3 ? -0.55 : 0.1,
      weight: 1,
    },
    {
      label: "Longer trend",
      note:
        trendPercent >= 0
          ? "The one-year trend is still positive, which supports a bullish thesis."
          : "The one-year trend is still negative, which makes bullish trades more tactical.",
      score: trendPercent >= 0 ? clamp(trendPercent / 18, 0.2, 1.1) : clamp(trendPercent / 18, -1.1, -0.2),
      weight: 1.2,
    },
    {
      label: "Volatility regime",
      note:
        annualVolatility > 0.4
          ? "Volatility is elevated, which can make outright options expensive."
          : "Volatility is moderate enough that option premium is more manageable.",
      score: annualVolatility > 0.4 ? -0.45 : 0.25,
      weight: 0.9,
    },
  ];
}

function chooseStructure(probability, annualVolatility, breakout) {
  if (probability >= 72 && annualVolatility <= 0.32 && breakout !== "Bearish breakdown") {
    return "Long call";
  }

  if (probability >= 60 && annualVolatility > 0.32) {
    return "Bull call spread";
  }

  if (probability >= 58) {
    return "Starter stock position";
  }

  return "Wait for a cleaner setup";
}

function chooseRiskTone(probability, annualVolatility) {
  if (probability >= 75 && annualVolatility < 0.3) {
    return "Aggressive opportunity";
  }

  if (probability >= 60) {
    return "Constructive but selective";
  }

  if (probability <= 40) {
    return "Defensive posture";
  }

  return "Mixed signal";
}

function buildVerdict({ probability, breakout, trendPercent, bestStructure, riskTone }) {
  if (probability >= 75) {
    return {
      title: "Strong bullish judgment",
      summary: `${breakout}. The evidence is stacked in favor of upside, and ${bestStructure.toLowerCase()} is the cleanest way to express it right now.`,
      bestStructure,
      riskTone,
    };
  }

  if (probability >= 60) {
    return {
      title: "Bullish but not effortless",
      summary: `${breakout}. The setup leans higher, but it still needs discipline because the move is not completely risk-free.`,
      bestStructure,
      riskTone,
    };
  }

  if (probability <= 40) {
    return {
      title: "Do not force the long trade",
      summary: `${breakout}. The site does not think this is a quality aggressive bullish entry right now.`,
      bestStructure,
      riskTone,
    };
  }

  return {
    title: "No strong edge yet",
    summary: `The signal is mixed. The longer trend is ${trendPercent >= 0 ? "still positive" : "still soft"}, but the evidence is not clean enough for conviction.`,
    bestStructure,
    riskTone,
  };
}

function buildActionNow({ probability, bestStructure, support, resistance, currentClose }) {
  if (probability >= 72) {
    return `Lean into ${bestStructure.toLowerCase()} while price stays above ${formatCurrency(support)} and does not lose momentum.`;
  }

  if (probability >= 58) {
    return `Use smaller size, avoid chasing, and only add if price proves it can stay above ${formatCurrency(currentClose)} and push through ${formatCurrency(resistance)}.`;
  }

  return "Do less, not more. Watch the setup instead of paying for a weak edge.";
}

function buildInvalidation({ bestStructure, support, currentClose }) {
  if (bestStructure === "Long call" || bestStructure === "Bull call spread") {
    return `If price loses support near ${formatCurrency(support)} or stalls long enough for theta to matter, the thesis is weaker.`;
  }

  if (bestStructure === "Starter stock position") {
    return `If price breaks below ${formatCurrency(support)} and the breakout never materializes, the long idea loses its main support line.`;
  }

  return `A failed reclaim above ${formatCurrency(currentClose)} keeps the setup in low-conviction territory.`;
}

function buildPlaybook({ probability, bestStructure, annualVolatility, options, currentClose, expectedMoveDollar }) {
  return [
    {
      badge: bestStructure === "Starter stock position" ? "Best fit" : "Cleaner for patience",
      label: "Starter stock position",
      summary: "Use shares when you want simple directional exposure without time decay.",
      body: `Around ${formatCurrency(currentClose)} per share, this is the clearest vehicle if you want the thesis without option-specific friction.`,
    },
    {
      badge: bestStructure === "Long call" ? "Best fit" : annualVolatility > 0.35 ? "Premium risk" : "High leverage",
      label: "Long call",
      summary: `The call is priced near ${formatCurrency(options.callPrice)} with Delta ${options.delta.toFixed(2)} and Theta ${options.theta.toFixed(3)} per day.`,
      body: probability >= 70
        ? `This works when you expect a real move, not just a slow drift. The expected move is about ${formatCurrency(expectedMoveDollar)} over the current expiry window.`
        : "This only makes sense if you expect a sharp upside push soon enough to outrun time decay.",
    },
    {
      badge: bestStructure === "Bull call spread" ? "Best fit" : "Defined risk",
      label: "Bull call spread",
      summary: "Use a spread when you still like the direction but want better premium discipline.",
      body: annualVolatility > 0.32
        ? "Because volatility is elevated, premium can be expensive. A spread keeps the bullish idea while reducing the upfront cost."
        : "A spread still works if you want tighter risk control instead of paying for unlimited upside.",
    },
  ];
}

function runBacktest(candles) {
  const closes = candles.map((candle) => candle.close);
  let cash = DEFAULT_EQUITY;
  let shares = 0;
  let entryPrice = null;
  let peakEquity = DEFAULT_EQUITY;
  let maxDrawdown = 0;
  const trades = [];

  for (let index = 60; index < candles.length; index += 1) {
    const slice = candles.slice(0, index + 1);
    const analytics = buildBacktestProbability(slice);
    const price = closes[index];

    if (analytics.probability >= 60 && shares === 0) {
      shares = cash / price;
      cash = 0;
      entryPrice = price;
    } else if (analytics.probability < 45 && shares > 0) {
      cash = shares * price;
      trades.push({
        returnPct: percentageMove(entryPrice, price),
      });
      shares = 0;
      entryPrice = null;
    }

    const totalEquity = cash + shares * price;
    peakEquity = Math.max(peakEquity, totalEquity);
    maxDrawdown = Math.min(maxDrawdown, percentageMove(peakEquity, totalEquity));
  }

  const lastClose = closes.at(-1);
  if (shares > 0) {
    cash = shares * lastClose;
    trades.push({
      returnPct: percentageMove(entryPrice, lastClose),
    });
  }

  const wins = trades.filter((trade) => trade.returnPct > 0).length;

  return {
    strategyReturn: percentageMove(DEFAULT_EQUITY, cash),
    buyHoldReturn: percentageMove(closes[0], lastClose),
    winRate: trades.length ? (wins / trades.length) * 100 : 0,
    maxDrawdown,
  };
}

function buildBacktestProbability(candles) {
  const closes = candles.map((candle) => candle.close);
  const volumes = candles.map((candle) => candle.volume);
  const ma20 = movingAverageSeries(closes, 20).at(-1);
  const ma50 = movingAverageSeries(closes, 50).at(-1);
  const currentClose = closes.at(-1);
  const support = detectSupport(candles.slice(-80));
  const resistance = detectResistance(candles.slice(-80));
  const annualVolatility = calculateHistoricalVolatility(closes);
  const factors = scoreFactors({
    close: currentClose,
    ma20,
    ma50,
    rsiValue: calculateRSI(closes, 14),
    trendPercent: percentageMove(closes[0], currentClose),
    breakout: detectBreakout(currentClose, support, resistance),
    volumeRatio: currentVolumeRatio(volumes),
    annualVolatility,
    support,
    resistance,
  });

  return {
    probability: clamp(
      Math.round(50 + factors.reduce((sum, factor) => sum + factor.score * factor.weight, 0) * 7.5),
      1,
      99
    ),
  };
}

function renderDashboard() {
  const { analytics } = state;

  ui.verdictTitle.textContent = analytics.verdict.title;
  ui.verdictSummary.textContent = analytics.verdict.summary;
  ui.verdictScore.textContent = `${analytics.probability}%`;
  ui.bestStructure.textContent = analytics.bestStructure;
  ui.riskTone.textContent = analytics.riskTone;
  ui.breakoutState.textContent = analytics.breakout;
  ui.expectedMove.textContent = formatCurrency(analytics.expectedMoveDollar);
  ui.actionNow.textContent = analytics.actionNow;
  ui.invalidationRule.textContent = analytics.invalidationRule;
  ui.chartTitle.textContent = `${state.symbol} daily candlestick map`;
  ui.lastClose.textContent = formatCurrency(analytics.currentClose);
  ui.dailyChange.textContent = formatPercent(analytics.dailyChange);
  ui.dailyChange.className = analytics.dailyChange >= 0 ? "is-positive" : "is-negative";
  ui.rsiValue.textContent = analytics.rsiValue ? analytics.rsiValue.toFixed(1) : "--";
  ui.trendValue.textContent = formatPercent(analytics.trendPercent);
  ui.optionPrice.textContent = formatCurrency(analytics.options.callPrice);
  ui.deltaTheta.textContent = `Delta ${analytics.options.delta.toFixed(2)} / Theta ${analytics.options.theta.toFixed(3)}`;

  renderReasons(analytics.factorScores);
  renderPlaybook(analytics.playbook);
  renderOptionMath(analytics);
  renderChart(state.candles, analytics);
  persistSnapshot();
}

function renderReasons(factors) {
  ui.reasonGrid.innerHTML = factors
    .map((factor) => {
      const strength = clamp(Math.round((Math.abs(factor.score) / 1.3) * 100), 8, 100);
      const directionClass = factor.score >= 0 ? "is-positive" : "is-negative";
      const directionLabel = factor.score >= 0 ? "Helping the verdict" : "Hurting the verdict";
      const effectLabel =
        Math.abs(factor.score) >= 1 ? "Strong effect" : Math.abs(factor.score) >= 0.5 ? "Moderate effect" : "Light effect";

      return `
        <article class="reason-card">
          <strong>${factor.label}</strong>
          <p><span class="${directionClass}">${directionLabel}</span> - ${effectLabel}</p>
          <p>${factor.note}</p>
          <div class="factor-bar">
            <span class="${directionClass}" style="width:${strength}%"></span>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderPlaybook(playbook) {
  ui.playbookGrid.innerHTML = playbook
    .map(
      (item) => `
        <article class="play-card">
          <span class="play-badge">${item.badge}</span>
          <strong>${item.label}</strong>
          <p>${item.summary}</p>
          <p>${item.body}</p>
        </article>
      `
    )
    .join("");
}

function renderOptionMath(analytics) {
  ui.mathGrid.innerHTML = `
    <article class="math-card">
      <strong>Strike</strong>
      <p>${formatCurrency(analytics.options.strike)} using the current spot as the base strike.</p>
    </article>
    <article class="math-card">
      <strong>Expiry</strong>
      <p>${analytics.options.daysToExpiry} days, or ${analytics.options.time.toFixed(3)} years.</p>
    </article>
    <article class="math-card">
      <strong>Volatility</strong>
      <p>${(analytics.options.volatility * 100).toFixed(2)}% annualized historical volatility input.</p>
    </article>
    <article class="math-card">
      <strong>d1 / d2</strong>
      <p>d1 = ${analytics.options.d1.toFixed(3)}, d2 = ${analytics.options.d2.toFixed(3)}. Gamma ${analytics.options.gamma.toFixed(4)}, Vega ${analytics.options.vega.toFixed(3)}, Rho ${analytics.options.rho.toFixed(3)}.</p>
    </article>
  `;
}

function renderLeaderboard() {
  if (!state.leaderboard.length) {
    ui.leaderboard.innerHTML = `
      <article class="board-row">
        <strong>No rankings yet</strong>
        <p>Refresh the board after entering your API key.</p>
      </article>
    `;
    return;
  }

  ui.leaderboard.innerHTML = state.leaderboard
    .slice(0, 6)
    .map(
      (item, index) => `
        <article class="board-row">
          <strong>#${index + 1} ${item.symbol} - ${item.probability}% bullish</strong>
          <p>${item.bestStructure}. Last close ${formatCurrency(item.currentClose)}. Daily change ${formatPercent(item.dailyChange)}. ${item.breakout}.</p>
        </article>
      `
    )
    .join("");
}

function renderSearchResults(matches) {
  if (!matches.length) {
    searchResults.innerHTML = "";
    return;
  }

  searchResults.innerHTML = matches
    .map(
      (match) => `
        <article class="search-card">
          <strong>${match.symbol} - ${match.name}</strong>
          <p>${match.type} - ${match.region}</p>
          <button class="ghost-button select-symbol-button" data-symbol="${match.symbol}" type="button">Use ${match.symbol}</button>
        </article>
      `
    )
    .join("");

  Array.from(document.querySelectorAll(".select-symbol-button")).forEach((button) => {
    button.addEventListener("click", () => {
      symbolInput.value = button.dataset.symbol;
      loadSymbol(button.dataset.symbol);
    });
  });
}

function renderChart(candles, analytics) {
  const width = 960;
  const height = 460;
  const padding = { top: 26, right: 24, bottom: 30, left: 46 };
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const visibleCandles = candles.slice(-state.chartRange);
  const ma20 = analytics.ma20Series.slice(-state.chartRange);
  const ma50 = analytics.ma50Series.slice(-state.chartRange);
  const highs = visibleCandles.map((candle) => candle.high);
  const lows = visibleCandles.map((candle) => candle.low);
  const maxPrice = Math.max(...highs, analytics.resistance);
  const minPrice = Math.min(...lows, analytics.support);
  const y = (price) =>
    padding.top + ((maxPrice - price) / (maxPrice - minPrice || 1)) * innerHeight;
  const step = innerWidth / visibleCandles.length;
  const candleWidth = Math.max(4, step * 0.6);

  let grid = "";
  for (let index = 0; index <= 5; index += 1) {
    const value = minPrice + ((maxPrice - minPrice) / 5) * index;
    const py = y(value);
    grid += `<line x1="${padding.left}" y1="${py}" x2="${width - padding.right}" y2="${py}" class="chart-grid-line" />`;
    grid += `<text x="12" y="${py + 4}" class="chart-axis-label">${formatCompactPrice(value)}</text>`;
  }

  const candlesMarkup = visibleCandles
    .map((candle, index) => {
      const x = padding.left + index * step + step / 2;
      const openY = y(candle.open);
      const closeY = y(candle.close);
      const highY = y(candle.high);
      const lowY = y(candle.low);
      const top = Math.min(openY, closeY);
      const bodyHeight = Math.max(2, Math.abs(closeY - openY));
      const className = candle.close >= candle.open ? "candle-up" : "candle-down";

      return `
        <g>
          <line x1="${x}" y1="${highY}" x2="${x}" y2="${lowY}" class="candle-wick ${className}" />
          <rect x="${x - candleWidth / 2}" y="${top}" width="${candleWidth}" height="${bodyHeight}" rx="1.5" class="candle-body ${className}" />
        </g>
      `;
    })
    .join("");

  chartRoot.innerHTML = `
    <rect x="0" y="0" width="${width}" height="${height}" class="chart-bg"></rect>
    ${grid}
    <line x1="${padding.left}" y1="${y(analytics.support)}" x2="${width - padding.right}" y2="${y(analytics.support)}" class="chart-support" />
    <line x1="${padding.left}" y1="${y(analytics.resistance)}" x2="${width - padding.right}" y2="${y(analytics.resistance)}" class="chart-resistance" />
    ${candlesMarkup}
    <path d="${buildLinePath(ma20, y, step, padding.left)}" class="chart-ma20" />
    <path d="${buildLinePath(ma50, y, step, padding.left)}" class="chart-ma50" />
    <text x="${width - 110}" y="${y(analytics.support) - 8}" class="chart-axis-label">Support</text>
    <text x="${width - 120}" y="${y(analytics.resistance) - 8}" class="chart-axis-label">Resistance</text>
  `;
}

function buildLinePath(values, yScale, step, startX) {
  let started = false;

  return values
    .map((value, index) => {
      if (value === null) {
        return null;
      }

      const command = started ? "L" : "M";
      started = true;
      return `${command} ${startX + index * step + step / 2} ${yScale(value)}`;
    })
    .filter(Boolean)
    .join(" ");
}

function persistSnapshot() {
  localStorage.setItem(
    SNAPSHOT_KEY,
    JSON.stringify({
      symbol: state.symbol,
      currentClose: state.analytics.currentClose,
      dailyChange: state.analytics.dailyChange,
      trendPercent: state.analytics.trendPercent,
      probability: state.analytics.probability,
      bias: {
        title: state.analytics.verdict.title,
        detail: state.analytics.verdict.summary,
      },
      breakout: state.analytics.breakout,
      support: state.analytics.support,
      resistance: state.analytics.resistance,
      annualVolatility: state.analytics.annualVolatility,
      factorScores: state.analytics.factorScores,
      backtest: state.analytics.backtest,
      options: state.analytics.options,
      strategies: state.analytics.playbook.map((item) => ({
        label: item.label,
        badge: item.badge,
        summary: item.summary,
        body: item.body,
      })),
      overallJudgment: state.analytics.verdict.summary,
      savedAt: new Date().toISOString(),
    })
  );
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
}

function normalPdf(value) {
  return Math.exp(-(value ** 2) / 2) / Math.sqrt(2 * Math.PI);
}

function normalCdf(value) {
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf =
    1 -
    (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-(x ** 2)));

  return 0.5 * (1 + sign * erf);
}

function percentageMove(start, end) {
  return ((end - start) / start) * 100;
}

function roundTo(value, step) {
  return Math.round(value / step) * step;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatCurrency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatCompactPrice(value) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercent(value) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function setLoading(isLoading, message = "") {
  document.body.classList.toggle("is-loading", isLoading);
  if (message) {
    setMessage(message);
  }
}

function setMessage(message, isError = false) {
  messageBanner.textContent = message;
  messageBanner.classList.toggle("is-error", isError);
}

const COIN_MAP = {
    'BTC': { symbol: 'BTCUSDT', tv: 'BINANCE:BTCUSDT', name: 'Bitcoin', logo: 'https://cryptologos.cc/logos/bitcoin-btc-logo.png' },
    'ETH': { symbol: 'ETHUSDT', tv: 'BINANCE:ETHUSDT', name: 'Ether', logo: 'https://cryptologos.cc/logos/ethereum-eth-logo.png' },
    'BNB': { symbol: 'BNBUSDT', tv: 'BINANCE:BNBUSDT', name: 'BNB', logo: 'https://cryptologos.cc/logos/binance-coin-bnb-logo.png' },
    'ZEC': { symbol: 'ZECUSDT', tv: 'BINANCE:ZECUSDT', name: 'Zcash', logo: 'https://cryptologos.cc/logos/zcash-zec-logo.png' },
    'PENGU': { symbol: 'PENGUUSDT', tv: 'BINANCE:PENGUUSDT', name: 'Pengu', logo: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR_x_vFpU8k4Qz-q-uG-v1i9v0T&s' }
};

let currentCoin = 'BTC';

const dom = {
    price: document.getElementById('live-price'),
    priceChange: document.getElementById('price-change'),
    timerText: document.getElementById('countdown-time'),
    signalTime: document.getElementById('signal-time'),
    signalDir: document.getElementById('signal-direction'),
    confFill: document.getElementById('conf-fill'),
    confText: document.getElementById('conf-text'),
    rsi: document.getElementById('ind-rsi'),
    trend: document.getElementById('ind-trend'),
    vol: document.getElementById('ind-vol'),
    coinTitle: document.getElementById('coin-title'),
    coinLogo: document.getElementById('coin-logo')
};

let tvWidget = null;
let lastCandles = [];

async function init() {
    const config = COIN_MAP[currentCoin];
    dom.coinTitle.innerText = `${config.name} / USDT`;
    dom.coinLogo.src = config.logo;

    loadChart(config.tv);
    updateClockAndRound();
    setInterval(updateClockAndRound, 1000);

    // Initial fetch
    await fetchKlines();
    setInterval(fetchKlines, 5000);
}

// Functions
function updateClockAndRound() {
    const now = new Date();
    const ms = now.getTime();

    const cycleMs = 5 * 60 * 1000;
    const remainingMs = cycleMs - (ms % cycleMs);

    const min = Math.floor(remainingMs / 60000);
    const sec = Math.floor((remainingMs % 60000) / 1000);

    dom.timerText.innerText = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;

    // Calculate Next Round Time Range
    const nextStartMs = Math.ceil(ms / cycleMs) * cycleMs;
    const nextEndMs = nextStartMs + cycleMs;

    const startTime = new Date(nextStartMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const endTime = new Date(nextEndMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    dom.signalTime.innerText = `Forecast: ${startTime} - ${endTime}`;
}

async function fetchKlines() {
    const symbol = COIN_MAP[currentCoin].symbol;
    try {
        const response = await fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1m&limit=50`);
        const data = await response.json();

        lastCandles = data.map(d => ({
            time: d[0],
            open: parseFloat(d[1]),
            high: parseFloat(d[2]),
            low: parseFloat(d[3]),
            close: parseFloat(d[4]),
            volume: parseFloat(d[5])
        }));

        const lastPrice = lastCandles[lastCandles.length - 1].close;
        const prevPrice = lastCandles[lastCandles.length - 2].close;
        const change = ((lastPrice - lastCandles[0].close) / lastCandles[0].close * 100).toFixed(2);

        dom.price.innerText = `$${lastPrice.toLocaleString()}`;
        dom.priceChange.innerText = `${change > 0 ? '+' : ''}${change}%`;
        dom.priceChange.className = change >= 0 ? 'up' : 'down';

        runNextRoundAnalysis();
    } catch (e) {
        console.error("Fetch failed", e);
    }
}

function runNextRoundAnalysis() {
    if (lastCandles.length < 20) return;

    const rsi = calculateRSI(lastCandles);
    const emaShort = calculateEMA(lastCandles, 7);
    const emaLong = calculateEMA(lastCandles, 14);

    dom.rsi.innerText = rsi.toFixed(1);
    const isBullish = emaShort > emaLong;
    dom.trend.innerText = isBullish ? "BULLISH" : "BEARISH";
    dom.trend.className = `ind-val ${isBullish ? 'up' : 'down'}`;

    const volChange = (lastCandles[lastCandles.length - 1].volume / lastCandles[lastCandles.length - 2].volume);
    dom.vol.innerText = volChange > 1.2 ? "SURGE" : "STABLE";

    let confidence = 50;
    let prediction = "WAIT";

    if (isBullish) {
        prediction = "UP (NEXT)";
        confidence = Math.min(95, 65 + (rsi < 60 ? 20 : 5));
    } else {
        prediction = "DOWN (NEXT)";
        confidence = Math.min(95, 65 + (rsi > 40 ? 20 : 5));
    }

    dom.signalDir.innerText = prediction;
    dom.signalDir.style.color = isBullish ? 'var(--secondary)' : 'var(--primary)';
    dom.confFill.style.width = `${confidence}%`;
    dom.confText.innerText = `${confidence}%`;
}

// Technical Helpers
function calculateRSI(candles, period = 14) {
    let gains = 0, losses = 0;
    for (let i = candles.length - period; i < candles.length; i++) {
        let diff = candles[i].close - candles[i - 1].close;
        if (diff >= 0) gains += diff;
        else losses -= diff;
    }
    let rs = gains / (losses || 1);
    return 100 - (100 / (1 + rs));
}

function calculateEMA(candles, period) {
    const k = 2 / (period + 1);
    let ema = candles[0].close;
    for (let i = 1; i < candles.length; i++) {
        ema = (candles[i].close * k) + (ema * (1 - k));
    }
    return ema;
}

window.loadChart = function (symbol) {
    if (tvWidget) tvWidget = null;
    tvWidget = new TradingView.widget({
        "autosize": true,
        "symbol": symbol,
        "indicator": "RSI",
        "interval": "1",
        "timezone": "Etc/UTC",
        "theme": "light",
        "style": "1",
        "locale": "en",
        "toolbar_bg": "#f1f3f6",
        "enable_publishing": false,
        "hide_top_toolbar": true,
        "save_image": false,
        "container_id": "tv-chart"
    });
}

window.switchCoin = async function (coinKey) {
    if (coinKey === currentCoin) return;

    currentCoin = coinKey;
    const config = COIN_MAP[coinKey];

    document.querySelectorAll('.coin-btn').forEach(btn => btn.classList.remove('active'));
    // Find the button with the correct coinKey in its text or attribute
    const btns = Array.from(document.querySelectorAll('.coin-btn'));
    const targetBtn = btns.find(b => b.innerText.includes(coinKey));
    if (targetBtn) targetBtn.classList.add('active');

    dom.coinTitle.innerText = `${config.name} / USDT`;
    dom.coinLogo.src = config.logo;
    dom.price.innerText = 'LDG...';

    loadChart(config.tv);
    await fetchKlines();
}

init();

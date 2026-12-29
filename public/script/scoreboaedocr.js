let timerInterval = null;
let manualTimerInterval = null;
let timerSeconds = 0;
let timerStarted = false;
let activeOcrUrl = null;
let currentMode = 'manual';
let manualState = null;

// Objek untuk menyimpan data terakhir yang valid (OCR)
let lastValidData = {
    'homescore': null, 'awayscore': null,
    'bluetower': null, 'redtower': null,
    'bluelord':  null, 'redlord':   null,
    'bluegold':  null, 'redgold':   null
};

// Objek untuk melacak fase gold masing-masing tim (1 = Angka Murni, 2 = Format K)
let goldPhases = {
    'bluegold': 1,
    'redgold': 1
};

function timeToSeconds(timeStr) {
    if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) return 0;
    const [minutes, seconds] = timeStr.split(':').map(Number);
    if (isNaN(minutes) || isNaN(seconds)) return 0;
    return minutes * 60 + seconds;
}

function secondsToTime(seconds) {
    if (isNaN(seconds) || seconds <= 0) return "00:00";
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function setElText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
}

// ── MANUAL MODE ───────────────────────────────────────────────────────────────
function computeManualTimerSeconds(timerObj) {
    if (!timerObj) return 0;
    const base = parseInt(timerObj.seconds, 10) || 0;
    if (timerObj.running && timerObj.updatedAt) {
        const elapsed = Math.floor((Date.now() - timerObj.updatedAt) / 1000);
        return Math.max(0, base + Math.max(0, elapsed));
    }
    return Math.max(0, base);
}

function updateManualTimerDisplay() {
    if (!manualState || currentMode !== 'manual') return;
    setElText('timer', secondsToTime(computeManualTimerSeconds(manualState.timer)));
}

function applyManualState(data) {
    if (!data) return;
    manualState = data;
    currentMode = data.mode === 'ocr' ? 'ocr' : 'manual';

    if (currentMode === 'manual') {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
        timerStarted = false;

        const blue = data.blue || {};
        const red = data.red || {};

        setElText('homescore', blue.kills ?? 0);
        setElText('awayscore', red.kills ?? 0);
        setElText('bluegold', blue.gold ?? '0');
        setElText('redgold', red.gold ?? '0');
        setElText('bluetower', blue.turret ?? 0);
        setElText('redtower', red.turret ?? 0);
        setElText('bluelord', blue.lord ?? 0);
        setElText('redlord', red.lord ?? 0);

        updateManualTimerDisplay();

        if (manualTimerInterval) clearInterval(manualTimerInterval);
        if (data.timer && data.timer.running) {
            manualTimerInterval = setInterval(updateManualTimerDisplay, 500);
        } else {
            manualTimerInterval = null;
        }
    } else {
        if (manualTimerInterval) {
            clearInterval(manualTimerInterval);
            manualTimerInterval = null;
        }
        fetchGameData();
    }
}

async function loadInitialManualState() {
    try {
        const res = await fetch(`/api/ingamescore?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
            const data = await res.json();
            applyManualState(data);
        }
    } catch (e) {
        console.error('Failed to load /api/ingamescore:', e);
    }
}

function connectScoreboardWebSocket() {
    try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}`);

        ws.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                if (msg.type === 'ingamescore_update' && msg.data) {
                    applyManualState(msg.data);
                }
            } catch (e) {}
        };

        ws.onclose = () => {
            setTimeout(connectScoreboardWebSocket, 3000);
        };
    } catch (e) {
        console.error('Scoreboard WebSocket error:', e);
    }
}

// ── TIMER (OCR): jalan sendiri tiap detik setelah distart ────────────────────
function startTimer(initialSeconds) {
    if (timerInterval) clearInterval(timerInterval);
    timerSeconds = initialSeconds;
    setElText('timer', secondsToTime(timerSeconds));
    timerInterval = setInterval(() => {
        if (currentMode !== 'ocr') return;
        timerSeconds++;
        setElText('timer', secondsToTime(timerSeconds));
    }, 1000);
}

// ── OCR URL ───────────────────────────────────────────────────────────────────
async function determineOcrUrl() {
    try {
        const resLocal = await fetch('http://localhost:14337/MLBB.json');
        if (resLocal.ok) return 'http://localhost:14337/MLBB.json';
    } catch (e) {
        console.log("Localhost tidak merespon, beralih ke IP Host...");
    }
    try {
        const resIp = await fetch(`/serverip.txt?t=${Date.now()}`);
        if (resIp.ok) {
            const hostIp = await resIp.text();
            const lanUrl = `http://${hostIp.trim()}:14337/MLBB.json`;
            const resLan = await fetch(lanUrl);
            if (resLan.ok) return lanUrl;
        }
    } catch (e) {
        console.log("Gagal membaca serverip.txt.");
    }
    return null;
}

// ── VALIDASI & UPDATE DATA OCR ───────────────────────────────────────────────
function processScoreboardData(id, rawValue) {
    if (rawValue === undefined || rawValue === null) return;
    let strVal = String(rawValue).trim();

    // 1. Logika Kill Score: Hanya boleh angka, maksimal lonjakan 6
    if (id === 'homescore' || id === 'awayscore') {
        if (/^\d+$/.test(strVal)) {
            let newVal = parseInt(strVal, 10);
            if (lastValidData[id] === null) {
                lastValidData[id] = strVal;
            } else {
                let oldVal = parseInt(lastValidData[id], 10);
                if (Math.abs(newVal - oldVal) <= 6) {
                    lastValidData[id] = strVal;
                } else {
                    console.log(`Kill score ${id} ditolak karena lonjakan tidak wajar: Lama ${oldVal} -> Baru ${newVal}`);
                }
            }
        }
    }
    // 2. Logika Tower & Lord: Hanya boleh satu digit angka (0-9), maksimal lonjakan 3
    else if (id === 'bluetower' || id === 'redtower' || id === 'bluelord' || id === 'redlord') {
        if (/^\d$/.test(strVal)) {
            let newVal = parseInt(strVal, 10);
            if (lastValidData[id] === null) {
                lastValidData[id] = strVal;
            } else {
                let oldVal = parseInt(lastValidData[id], 10);
                if (Math.abs(newVal - oldVal) <= 3) {
                    lastValidData[id] = strVal;
                } else {
                    console.log(`Objective ${id} ditolak karena lonjakan tidak wajar: Lama ${oldVal} -> Baru ${newVal}`);
                }
            }
        }
    }
    // 3. Logika Gold: 2 Fase Berbeda secara independen per tim
    else if (id === 'bluegold' || id === 'redgold') {
        const hasK = /[Kk]$/.test(strVal);

        // Phase 1: Wajib 4 digit & tidak boleh diawali angka 0 (misal: 1000 - 9999)
        const isRawNumber = /^[1-9]\d{3}$/.test(strVal);
        const isKFormat = /^\d+(\.\d+)?[Kk]$/.test(strVal);

        // Kunci Fase 2: Jika tim sudah masuk Fase 2, tolak jika OCR tidak mendeteksi 'K'
        if (goldPhases[id] === 2 && !hasK) {
            return; // Ignore total
        }

        if (isRawNumber || isKFormat) {
            let newAbsoluteGold = isKFormat
                ? parseFloat(strVal.replace(/[Kk]/g, '')) * 1000
                : parseInt(strVal, 10);

            if (lastValidData[id] === null) {
                lastValidData[id] = strVal.toUpperCase();
                if (isKFormat) goldPhases[id] = 2;
            } else {
                let oldAbsoluteGold = /[Kk]$/.test(lastValidData[id])
                    ? parseFloat(lastValidData[id].replace(/[Kk]/g, '')) * 1000
                    : parseInt(lastValidData[id], 10);

                let diff = newAbsoluteGold - oldAbsoluteGold;

                if (diff >= -3000 && diff <= 3000) {
                    lastValidData[id] = strVal.toUpperCase();
                    if (isKFormat && goldPhases[id] === 1) {
                        goldPhases[id] = 2;
                    }
                } else {
                    console.log(`Gold ${id} ditolak karena selisih tidak wajar: Lama ${lastValidData[id]} -> Baru ${strVal}`);
                }
            }
        }
    }

    if (lastValidData[id] !== null) {
        setElText(id, lastValidData[id]);
    }
}

// ── FETCH DATA SKOR/GOLD/TOWER/LORD (OCR): jalan tiap 1 detik ────────────────
async function fetchGameData() {
    if (currentMode !== 'ocr') return;
    try {
        if (!activeOcrUrl) {
            activeOcrUrl = await determineOcrUrl();
            if (!activeOcrUrl) return;
        }

        const response = await fetch(`${activeOcrUrl}?t=${Date.now()}`, {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache' }
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();

        if (currentMode !== 'ocr') return;

        const map = {
            'homescore': data.killscore1, 'awayscore': data.killscore2,
            'bluegold':  data.gold1,      'redgold':   data.gold2,
            'bluetower': data.turret1,    'redtower':  data.turret2,
            'bluelord':  data.lord1,      'redlord':   data.lord2
        };

        for (const [id, val] of Object.entries(map)) {
            processScoreboardData(id, val);
        }

        if (!timerStarted) {
            const secs = timeToSeconds(data.timer);
            if (secs > 0) {
                console.log(`Timer ditangkap: ${data.timer} -> mulai dari ${secs}s`);
                startTimer(secs);
                timerStarted = true;
            } else {
                setElText('timer', "00:00");
            }
        }

    } catch (err) {
        console.error('fetchGameData error:', err);
        activeOcrUrl = null;
    }
}

// ── START ─────────────────────────────────────────────────────────────────────
loadInitialManualState();
connectScoreboardWebSocket();
setInterval(fetchGameData, 1000);

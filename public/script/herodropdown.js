// herodropdown.js - Controller Logic
// FULL REVISED VERSION - Fix WebSocket Sync, Stability, & Isolated Timer

// Variabel Global
let selected1 = null;
let selected2 = null;
let allHeroes = [];
let currentPhaseIndex = 0;
let correctionMode = false;
let currentDraftData = null; // State lokal dari data server
let ws = null; // WebSocket Connection
let reconnectInterval = null;
let isSaving = false; // Flag untuk mencegah spam save
let activeDropdownIndex = {}; // Tracks keyboard-highlighted option per dropdown (1..20)

// Urutan dropdown (Draft Pick Rules)
const dropdownOrder = [
    { dropdown: 'dropdowns-11', phase: 0, display: ['ban-left-1'] },
    { dropdown: 'dropdowns-16', phase: 1, display: ['ban-right-1'] },
    { dropdown: 'dropdowns-12', phase: 2, display: ['ban-left-2'] },
    { dropdown: 'dropdowns-17', phase: 3, display: ['ban-right-2'] },
    { dropdown: 'dropdowns-13', phase: 4, display: ['ban-left-3'] },
    { dropdown: 'dropdowns-18', phase: 5, display: ['ban-right-3'] },
    { dropdown: 'dropdowns-1',  phase: 6, display: ['pick-left-1'] },
    { dropdown: ['dropdowns-6', 'dropdowns-7'], phase: 7, display: ['pick-right-1', 'pick-right-2'] },
    { dropdown: ['dropdowns-2', 'dropdowns-3'], phase: 8, display: ['pick-left-2', 'pick-left-3'] },
    { dropdown: 'dropdowns-8',  phase: 9, display: ['pick-right-3'] },
    { dropdown: 'dropdowns-19', phase: 10, display: ['ban-right-4'] },
    { dropdown: 'dropdowns-14', phase: 11, display: ['ban-left-4'] },
    { dropdown: 'dropdowns-20', phase: 12, display: ['ban-right-5'] },
    { dropdown: 'dropdowns-15', phase: 13, display: ['ban-left-5'] },
    { dropdown: 'dropdowns-9',  phase: 14, display: ['pick-right-4'] },
    { dropdown: ['dropdowns-4', 'dropdowns-5'], phase: 15, display: ['pick-left-4', 'pick-left-5'] },
    { dropdown: 'dropdowns-10', phase: 16, display: ['pick-right-5'] },
    { dropdown: 'dropdowns-10', phase: 16, display: ['pick-right-5'] } // Phase dummy akhir
];

// ==========================================
// 1. WEBSOCKET MANAGER (AUTO RECONNECT)
// ==========================================

function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${protocol}://${window.location.host}`);

    ws.onopen = () => {
        console.log('Controller Connected to Server');
        // Saat connect, ambil data terbaru sekali saja
        fetchDraftData();
        
        if (reconnectInterval) {
            clearInterval(reconnectInterval);
            reconnectInterval = null;
        }
    };

    ws.onmessage = (event) => {
        try {
            const msg = JSON.parse(event.data);
            
            // Jika ada update dari server (misal dari controller lain), sinkronkan local state
            if (msg.type === 'draftdata_update' && msg.data) {
                // Update local state tanpa fetch ulang
                currentDraftData = msg.data;
                applyServerDataToUI();
            }
        } catch (e) {
            console.error("WS Parse Error", e);
        }
    };

    ws.onclose = () => {
        console.log('Koneksi terputus. Mencoba reconnect...');
        if (!reconnectInterval) {
            reconnectInterval = setInterval(connectWebSocket, 3000);
        }
    };

    ws.onerror = (err) => {
        console.error('Socket error:', err);
        ws.close();
    };
}

// ==========================================
// 2. DATA HANDLING (FETCH & SAVE)
// ==========================================

async function fetchDraftData() {
    try {
        const response = await fetch('/api/matchdraft');
        const data = await response.json();
        currentDraftData = data.draftdata;
        applyServerDataToUI();
    } catch (error) {
        console.error("Gagal mengambil data draft:", error);
    }
}

async function saveDraftData() {
    if (isSaving) return; // Prevent spam
    isSaving = true;

    try {
        await fetch('/api/matchdraft', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ draftdata: currentDraftData })
        });
    } catch (error) {
        console.error("Gagal menyimpan data draft:", error);
    } finally {
        isSaving = false;
    }
}

// ==========================================
// 3. MATCH DATA SYNC (NAMES & BANS)
// ==========================================

function getMatchDataLocation(dropdownIndex) {
    if (dropdownIndex >= 1 && dropdownIndex <= 5) return { team: 'blueteam', idx: dropdownIndex - 1, field: 'hero' };
    if (dropdownIndex >= 6 && dropdownIndex <= 10) return { team: 'redteam', idx: dropdownIndex - 6, field: 'hero' };
    if (dropdownIndex >= 11 && dropdownIndex <= 15) return { team: 'blueteam', idx: dropdownIndex - 11, field: 'banhero' };
    if (dropdownIndex >= 16 && dropdownIndex <= 20) return { team: 'redteam', idx: dropdownIndex - 16, field: 'banhero' };
    return null;
}

async function updateMatchDataHero(dropdownIndex, heroValue) {
    try {
        const loc = getMatchDataLocation(dropdownIndex);
        if (!loc) return;

        const response = await fetch('/api/matchdata');
        const data = await response.json();

        if (data.teamdata && data.teamdata[loc.team] && data.teamdata[loc.team].playerlist[loc.idx]) {
            data.teamdata[loc.team].playerlist[loc.idx][loc.field] = heroValue;
        }

        await fetch('/api/matchdata', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
    } catch (error) {
        console.error("Error updating matchdata hero:", error);
    }
}

async function swapMatchDataHeroes(index1, index2) {
    try {
        const loc1 = getMatchDataLocation(index1);
        const loc2 = getMatchDataLocation(index2);
        
        if (!loc1 || !loc2) return;

        const response = await fetch('/api/matchdata');
        const data = await response.json();

        let val1 = "", val2 = "";
        
        // Ambil value lama
        if (data.teamdata[loc1.team].playerlist[loc1.idx]) val1 = data.teamdata[loc1.team].playerlist[loc1.idx][loc1.field];
        if (data.teamdata[loc2.team].playerlist[loc2.idx]) val2 = data.teamdata[loc2.team].playerlist[loc2.idx][loc2.field];

        // Tukar
        if (data.teamdata[loc1.team].playerlist[loc1.idx]) data.teamdata[loc1.team].playerlist[loc1.idx][loc1.field] = val2;
        if (data.teamdata[loc2.team].playerlist[loc2.idx]) data.teamdata[loc2.team].playerlist[loc2.idx][loc2.field] = val1;

        await fetch('/api/matchdata', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
    } catch (error) {
        console.error("Error swapping matchdata heroes:", error);
    }
}

async function resetMatchDataHeroes() {
    try {
        // Clear all UI inputs (team names, scores, nicknames, lanes, logos, hero search boxes)
        for (let i = 1; i <= 14; i++) {
            const input = document.getElementById(`name-input-${i}`);
            if (input) input.value = "";
        }
        const laneIndices = [3, 4, 5, 6, 7, 10, 11, 12, 13, 14];
        laneIndices.forEach(i => {
            const select = document.getElementById(`lane-select-${i}`);
            if (select) select.value = "none";
        });
        const file1 = document.getElementById('file1');
        const file2 = document.getElementById('file2');
        if (file1) file1.value = "";
        if (file2) file2.value = "";
        if (typeof currentBlueLogo !== 'undefined') currentBlueLogo = "";
        if (typeof currentRedLogo !== 'undefined') currentRedLogo = "";
        if (typeof resetSwapUI === 'function') resetSwapUI();

        for (let i = 1; i <= 20; i++) {
            const searchInput = document.getElementById(`search-${i}`);
            if (searchInput) searchInput.value = "";
            const dropdown = document.getElementById(`dropdown-items-${i}`);
            if (dropdown) dropdown.style.display = "none";
        }

        const response = await fetch('/api/matchdata');
        const data = await response.json();

        // Reset Blue Team (team info + all players)
        if (data.teamdata && data.teamdata.blueteam) {
            data.teamdata.blueteam.teamname = "";
            data.teamdata.blueteam.score = "";
            data.teamdata.blueteam.logo = "";
            if (data.teamdata.blueteam.playerlist) {
                data.teamdata.blueteam.playerlist.forEach(player => {
                    player.name = "";
                    player.lane = "none";
                    player.hero = "";
                    player.banhero = "";
                });
            }
        }

        // Reset Red Team (team info + all players)
        if (data.teamdata && data.teamdata.redteam) {
            data.teamdata.redteam.teamname = "";
            data.teamdata.redteam.score = "";
            data.teamdata.redteam.logo = "";
            if (data.teamdata.redteam.playerlist) {
                data.teamdata.redteam.playerlist.forEach(player => {
                    player.name = "";
                    player.lane = "none";
                    player.hero = "";
                    player.banhero = "";
                });
            }
        }

        await fetch('/api/matchdata', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        console.log("All Draft & Match Panel Values Reset Successfully");
    } catch (error) {
        console.error("Error resetting matchdata:", error);
    }
}

// ==========================================
// 4. HELPER MAPPING (DRAFT JSON)
// ==========================================

function getJsonLocation(index) {
    if (index >= 1 && index <= 5) return { side: 'blueside', type: 'pick', idx: index - 1 };
    if (index >= 6 && index <= 10) return { side: 'redside', type: 'pick', idx: index - 6 };
    if (index >= 11 && index <= 15) return { side: 'blueside', type: 'ban', idx: index - 11 };
    if (index >= 16 && index <= 20) return { side: 'redside', type: 'ban', idx: index - 16 };
    return null;
}

function getHeroFromData(index) {
    if (!currentDraftData) return "";
    const loc = getJsonLocation(index);
    if (!loc) return "";
    return currentDraftData[loc.side][loc.type][loc.idx].hero || "";
}

function setHeroToData(index, heroImg) {
    if (!currentDraftData) return;
    const loc = getJsonLocation(index);
    if (loc) {
        currentDraftData[loc.side][loc.type][loc.idx].hero = heroImg;
    }
}

// ==========================================
// 5. INITIALIZATION
// ==========================================

async function loadHeroes() {
    try {
        const response = await fetch('/database/herolist.json');
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error('Error loading herolist.json:', error);
        return [];
    }
}

async function initializePage() {
    allHeroes = await loadHeroes();
    
    // Connect WS akan handle fetch data awal juga
    connectWebSocket(); 

    // Setup Listeners
    for (let i = 1; i <= 20; i++) {
        const input = document.getElementById(`search-${i}`);
        const dropdown = document.getElementById(`dropdown-items-${i}`);
        if (input && dropdown) {
            input.setAttribute('autocomplete', 'off');
            input.setAttribute('autocorrect', 'off');
            input.setAttribute('autocapitalize', 'off');
            input.setAttribute('spellcheck', 'false');
            input.addEventListener('input', () => filterDropdown(i));
            input.addEventListener('keydown', (e) => handleHeroKeydown(e, i));
            input.addEventListener('blur', () => hideDropdown(i));
        }
    }
    
    const correctionBtn = document.getElementById('correction');
    if (correctionBtn) correctionBtn.addEventListener('click', toggleCorrectionMode);
    
    // Control Buttons
    document.getElementById('start').addEventListener('click', () => handleControlAction("start"));
    document.getElementById('stop').addEventListener('click', () => handleControlAction("stop"));
    document.getElementById('nextPhase').addEventListener('click', () => handleControlAction("nextPhase"));
    document.getElementById('reset').addEventListener('click', () => handleControlAction("reset"));
}

document.addEventListener('DOMContentLoaded', initializePage);

// ==========================================
// 6. UI LOGIC & STATE
// ==========================================

function applyServerDataToUI() {
    if (!currentDraftData) return;

    currentPhaseIndex = parseInt(currentDraftData.current_phase) || 0;
    
    // Sinkronisasi Timer Lokal
    TimerManager.syncState();

    // Update Input Text dari gambar hero
    for (let i = 1; i <= 20; i++) {
        const heroImg = getHeroFromData(i);
        const input = document.getElementById(`search-${i}`);
        if (input) {
            // Kita hanya update value jika user sedang TIDAK mengetik (document.activeElement)
            if (document.activeElement !== input) {
                input.value = getHeroName(heroImg);
            }
        }
    }
    updateDropdownState();
}

function updateDropdownState() {
    // Unlock all pick and ban inputs at all times (no phase rules)
    for (let i = 1; i <= 20; i++) {
        const input = document.getElementById(`search-${i}`);
        if (input) input.disabled = false;
    }

    const correctionButton = document.getElementById('correction');
    if (correctionButton) correctionButton.textContent = 'Free Mode (Unlocked)';
}

function toggleCorrectionMode() {
    correctionMode = true;
    updateDropdownState();
}

// ==========================================
// 7. DROPDOWN & SELECTION LOGIC
// ==========================================

function updateActiveDropdownItem(index) {
    const dropdown = document.getElementById(`dropdown-items-${index}`);
    if (!dropdown) return;
    const items = dropdown.querySelectorAll('div.hero-option');
    if (items.length === 0) return;

    let activeIdx = activeDropdownIndex[index] ?? 0;
    if (activeIdx < 0) activeIdx = items.length - 1;
    if (activeIdx >= items.length) activeIdx = 0;
    activeDropdownIndex[index] = activeIdx;

    items.forEach((item, idx) => {
        if (idx === activeIdx) {
            item.classList.add('dropdown-item-active');
            item.scrollIntoView({ block: 'nearest' });
        } else {
            item.classList.remove('dropdown-item-active');
        }
    });
}

function focusAdjacentHeroInput(index, direction) {
    const groups = [
        [1, 2, 3, 4, 5],
        [6, 7, 8, 9, 10],
        [11, 12, 13, 14, 15],
        [16, 17, 18, 19, 20]
    ];
    const group = groups.find(g => g.includes(index));
    if (!group) return;
    const pos = group.indexOf(index) + direction;
    if (pos >= 0 && pos < group.length) {
        const nextInput = document.getElementById(`search-${group[pos]}`);
        if (nextInput) {
            nextInput.focus();
            nextInput.select();
        }
    }
}

function handleHeroKeydown(e, index) {
    const dropdown = document.getElementById(`dropdown-items-${index}`);
    const isOpen = dropdown && dropdown.style.display === 'block';
    const items = isOpen ? dropdown.querySelectorAll('div.hero-option') : [];

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (isOpen && items.length > 0) {
            activeDropdownIndex[index] = (activeDropdownIndex[index] ?? -1) + 1;
            updateActiveDropdownItem(index);
        } else {
            focusAdjacentHeroInput(index, 1);
        }
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (isOpen && items.length > 0) {
            activeDropdownIndex[index] = (activeDropdownIndex[index] ?? 0) - 1;
            updateActiveDropdownItem(index);
        } else {
            focusAdjacentHeroInput(index, -1);
        }
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (isOpen && items.length > 0) {
            const activeIdx = activeDropdownIndex[index] ?? 0;
            const target = items[activeIdx] || items[0];
            if (target) {
                target.click();
                focusAdjacentHeroInput(index, 1);
            }
        } else {
            focusAdjacentHeroInput(index, 1);
        }
    } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        dropdown.style.display = 'none';
    }
}

function getRestrictedHeroReason(heroImg, currentSlotIndex) {
    if (!heroImg) return null;
    for (let i = 11; i <= 20; i++) {
        if (i !== currentSlotIndex && getHeroFromData(i) === heroImg) {
            return 'BANNED';
        }
    }
    for (let i = 1; i <= 10; i++) {
        if (i !== currentSlotIndex && getHeroFromData(i) === heroImg) {
            return 'ALREADY PICKED';
        }
    }
    return null;
}

function filterDropdown(index) {
    let input = document.getElementById(`search-${index}`);
    let dropdown = document.getElementById(`dropdown-items-${index}`);
    let searchText = input.value.toLowerCase();

    if (allHeroes.length === 0) return;
    dropdown.innerHTML = "";
    activeDropdownIndex[index] = 0;

    if (searchText.length > 0) {
        const matchedHeroes = allHeroes.filter(hero => hero.name.toLowerCase().includes(searchText));
        const availableHeroes = [];
        const blockedHeroes = [];

        matchedHeroes.forEach(hero => {
            const reason = getRestrictedHeroReason(hero.img, index);
            if (reason) blockedHeroes.push({ hero, reason });
            else availableHeroes.push(hero);
        });

        if (availableHeroes.length > 0 || blockedHeroes.length > 0) {
            dropdown.style.display = "block";

            availableHeroes.forEach((hero, idx) => {
                let option = document.createElement("div");
                option.className = "hero-option";
                option.textContent = hero.name;
                if (idx === 0) option.classList.add('dropdown-item-active');

                option.onmouseenter = function() {
                    activeDropdownIndex[index] = idx;
                    updateActiveDropdownItem(index);
                };
                
                // --- ON CLICK HERO ---
                option.onclick = async function() {
                    // Guard against race conditions
                    if (getRestrictedHeroReason(hero.img, index)) return;

                    // 1. Update State Lokal (Draft - Image)
                    setHeroToData(index, hero.img); 
                    
                    // 2. Update UI Controller Langsung (Biar responsif)
                    input.value = hero.name;
                    dropdown.style.display = "none";
                    
                    // 3. Update Match Data (Names) di background
                    await updateMatchDataHero(index, hero.name);

                    // 4. Free mode: save draft immediately with no phase restrictions
                    await saveDraftData();
                };
                dropdown.appendChild(option);
            });

            blockedHeroes.forEach(({ hero, reason }) => {
                let notice = document.createElement("div");
                notice.className = "dropdown-item-disabled";
                notice.textContent = `${hero.name} (${reason})`;
                dropdown.appendChild(notice);
            });
        } else {
            dropdown.style.display = "none";
        }
    } else {
        dropdown.style.display = "none";
    }
}

function isCurrentPhaseDropdown(index) {
    if (currentPhaseIndex >= dropdownOrder.length) return false;
    const currentPhase = dropdownOrder[currentPhaseIndex];
    const dropdowns = Array.isArray(currentPhase.dropdown) ? currentPhase.dropdown : [currentPhase.dropdown];
    return dropdowns.includes(`dropdowns-${index}`);
}

async function checkPhaseCompletion() {
    if (currentPhaseIndex >= dropdownOrder.length) {
        await saveDraftData();
        return;
    }

    const currentPhase = dropdownOrder[currentPhaseIndex];
    const dropdowns = Array.isArray(currentPhase.dropdown) ? currentPhase.dropdown : [currentPhase.dropdown];
    
    // Cek apakah semua slot di phase ini sudah terisi
    const allFilled = dropdowns.every(dropdownId => {
        const idx = parseInt(dropdownId.split('-')[1]);
        return getHeroFromData(idx) !== "";
    });

    if (allFilled) {
        // Jika penuh, lanjut ke phase berikutnya
        handleControlAction("nextPhase"); 
    } else {
        // Jika belum (untuk phase double pick), simpan saja perkembangannya
        await saveDraftData(); 
    }
}

function hideDropdown(index) {
    setTimeout(async () => {
        const dropdown = document.getElementById(`dropdown-items-${index}`);
        if (dropdown && !dropdown.contains(document.activeElement)) {
            dropdown.style.display = 'none';
        }
        const input = document.getElementById(`search-${index}`);
        if (input && document.activeElement !== input && input.value.trim() === "" && getHeroFromData(index) !== "") {
            setHeroToData(index, "");
            await updateMatchDataHero(index, "");
            await saveDraftData();
        }
    }, 200);
}

// ==========================================
// 8. SWAP LOGIC
// ==========================================

async function swapHeroes() {
    if (selected1 !== null && selected2 !== null) {
        let hero1 = getHeroFromData(selected1);
        let hero2 = getHeroFromData(selected2);

        // Swap di State Lokal
        setHeroToData(selected1, hero2);
        setHeroToData(selected2, hero1);

        // Swap UI Controller
        document.getElementById(`search-${selected1}`).value = getHeroName(hero2);
        document.getElementById(`search-${selected2}`).value = getHeroName(hero1);

        // Swap Data Nama di Server
        await swapMatchDataHeroes(selected1, selected2);

        resetSelection();
        await saveDraftData();
    }
}

function getHeroName(imgSrc) {
    if (!imgSrc) return "";
    let hero = allHeroes.find(h => h.img === imgSrc);
    return hero ? hero.name : "";
}

function selectDropdown(index) {
    let button = document.querySelector(`#dropdowns-${index} .swap-button`);
    if (selected1 === null) {
        selected1 = index;
        if(button) button.classList.add("selected");
    } else if (selected2 === null && selected1 !== index) {
        selected2 = index;
        if(button) button.classList.add("selected");
        swapHeroes();
    } else {
        resetSelection();
    }
}

function resetSelection() {
    if (selected1 !== null) {
        let btn = document.querySelector(`#dropdowns-${selected1} .swap-button`);
        if(btn) btn.classList.remove("selected");
    }
    if (selected2 !== null) {
        let btn = document.querySelector(`#dropdowns-${selected2} .swap-button`);
        if(btn) btn.classList.remove("selected");
    }
    selected1 = null;
    selected2 = null;
}

// ==========================================
// 9. ISOLATED TIMER MANAGER
// ==========================================

const TimerManager = {
    interval: null,
    
    start: function() {
        if (this.interval) return; // Mencegah double timer
        
        this.interval = setInterval(() => {
            if (currentDraftData && currentDraftData.timer_running) {
                let currentTime = parseInt(currentDraftData.timer);
                
                if (currentTime > 0) {
                    currentTime--;
                    currentDraftData.timer = currentTime.toString();
                    this.updateUI();
                    
                    // Sync detik ke Overlay HANYA via WebSocket (tanpa save JSON)
                    if (ws && ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({
                            type: 'update',
                            data: {
                                draftdata: { 
                                    timer: currentDraftData.timer, 
                                    timer_running: true 
                                }
                            }
                        }));
                    }
                } else {
                    this.stop(); // Berhenti otomatis di 0
                }
            }
        }, 1000);
    },

    stop: function() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
        if (currentDraftData) currentDraftData.timer_running = false;
        this.updateUI();
    },

    reset: function(defaultTime = "60") {
        this.stop();
        if (currentDraftData) {
            currentDraftData.timer = defaultTime;
            currentDraftData.timer_running = false;
        }
        this.updateUI();
    },

    updateUI: function() {
        const timerText = document.getElementById('timer-display'); 
        if (timerText && currentDraftData) {
            timerText.textContent = currentDraftData.timer;
        }
    },

    syncState: function() {
        this.updateUI();
        if (currentDraftData && currentDraftData.timer_running) {
            this.start();
        } else {
            this.stop();
        }
    }
};

// ==========================================
// 10. CONTROLS (START, STOP, RESET, NEXT)
// ==========================================

async function handleControlAction(action) {
    if (!currentDraftData) return;

    if (action === "start") {
        currentDraftData.timer_running = true;
        TimerManager.start();
    } 
    else if (action === "stop") {
        currentDraftData.timer_running = false;
        TimerManager.stop();
    } 
    else if (action === "nextPhase") {
        if (currentPhaseIndex < dropdownOrder.length) {
            currentDraftData.current_phase = currentPhaseIndex + 1;
            TimerManager.reset("60"); 
            currentDraftData.timer_running = true;
            TimerManager.start();
        }
    } 
    else if (action === "reset") {
        currentDraftData.current_phase = 0;
        TimerManager.reset("60");
        correctionMode = false;
        
        // Reset Draft Data (Gambar)
        const empty = [ { "hero": "" }, { "hero": "" }, { "hero": "" }, { "hero": "" }, { "hero": "" } ];
        currentDraftData.blueside.ban = JSON.parse(JSON.stringify(empty));
        currentDraftData.blueside.pick = JSON.parse(JSON.stringify(empty));
        currentDraftData.redside.ban = JSON.parse(JSON.stringify(empty));
        currentDraftData.redside.pick = JSON.parse(JSON.stringify(empty));
        
        // Reset Match Data (Team Names, Scores, Logos, Nicknames, Lanes, Heroes & Bans) via API
        await resetMatchDataHeroes();
        resetSelection();
        applyServerDataToUI();
    }
    
    // Save state utama ke server.
    await saveDraftData();
}
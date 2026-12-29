// controlnicknamelogo.js (Versi API Node.js - Preserving Other Data + Lane Support)

// Variabel global untuk menyimpan state logo di memori browser
let currentBlueLogo = "";
let currentRedLogo = "";
let playerTeamsMap = {};
let teamFolderSocket = null;

// --- FUNGSI TEAM FOLDER (PLAYER PHOTOS BY TEAM) ---

function applyTeamFoldersData(data) {
    const teams = (data && Array.isArray(data.teams)) ? data.teams : [];
    playerTeamsMap = {};
    teams.forEach(t => {
        playerTeamsMap[t.folder] = t.players || [];
    });

    ['blue', 'red'].forEach(side => {
        const select = document.getElementById(`team-folder-${side}`);
        if (!select) return;
        const previousVal = select.value;

        select.innerHTML = '<option value="">-- Select Team Folder --</option>';
        teams.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.folder;
            opt.textContent = `${t.folder} (${(t.players || []).length})`;
            select.appendChild(opt);
        });

        if (previousVal && playerTeamsMap[previousVal]) {
            select.value = previousVal;
        }
        updatePlayerDatalist(side, select.value);
    });
}

async function loadTeamFolders() {
    try {
        const res = await fetch('/api/player-teams');
        if (!res.ok) return;
        const data = await res.json();
        applyTeamFoldersData(data);
    } catch (error) {
        console.error("Gagal memuat folder tim:", error);
    }
}

async function refreshTeamFolders() {
    await loadTeamFolders();
}

function updatePlayerDatalist(side, folderName) {
    const datalist = document.getElementById(`${side}-player-list`);
    if (!datalist) return;
    datalist.innerHTML = '';

    const players = folderName ? (playerTeamsMap[folderName] || []) : [];
    players.forEach(p => {
        const opt = document.createElement('option');
        opt.value = p.name;
        datalist.appendChild(opt);
    });
}

function resolvePlayerPhotoPath(folderName, playerName) {
    if (!folderName || !playerName || !playerName.trim()) return "";
    const players = playerTeamsMap[folderName] || [];
    const target = playerName.trim().toLowerCase();
    const match = players.find(p => p.name.toLowerCase() === target);
    if (match) {
        return `Assets/player/${encodeURIComponent(folderName)}/${encodeURIComponent(match.file)}`;
    }
    return `Assets/player/${encodeURIComponent(folderName)}/${encodeURIComponent(playerName.trim())}.png`;
}

async function handleTeamFolderChange(side) {
    const select = document.getElementById(`team-folder-${side}`);
    if (!select) return;
    const folderName = select.value;
    updatePlayerDatalist(side, folderName);

    if (folderName) {
        const teamNameInputId = side === 'blue' ? 'name-input-1' : 'name-input-8';
        const playerStartIdx = side === 'blue' ? 3 : 10;
        const teamNameInput = document.getElementById(teamNameInputId);
        if (teamNameInput) teamNameInput.value = folderName;

        const players = playerTeamsMap[folderName] || [];
        for (let i = 0; i < 5; i++) {
            const input = document.getElementById(`name-input-${playerStartIdx + i}`);
            if (input) {
                input.value = players[i] ? players[i].name : "";
            }
        }
    }

    await saveToServer();
}

function setupTeamFolderWebSocket() {
    try {
        teamFolderSocket = new WebSocket(`ws://${window.location.host}`);
        teamFolderSocket.onmessage = (event) => {
            try {
                const msg = JSON.parse(event.data);
                if (msg.type === 'player_teams_update' && msg.data) {
                    applyTeamFoldersData(msg.data);
                }
                if (msg.type === 'tourlogo_update') {
                    updateTourLogoPreview(msg.timestamp || Date.now());
                }
            } catch (e) {}
        };
        teamFolderSocket.onclose = () => {
            setTimeout(setupTeamFolderWebSocket, 3000);
        };
    } catch (e) {}
}

// --- FUNGSI UTAMA: LOAD & SAVE DATA ---

// Mengambil data dari Server dan mengisi Input Form
async function loadFromServer() {
    try {
        const response = await fetch('/api/matchdata');
        const data = await response.json();

        // Cek struktur data agar tidak error
        if (!data.teamdata) return;

        const blue = data.teamdata.blueteam;
        const red = data.teamdata.redteam;

        // --- LOAD BLUE TEAM (Nama, Skor, Logo, Team Folder) ---
        document.getElementById('name-input-1').value = blue.teamname || "";
        document.getElementById('name-input-2').value = blue.score || "";
        currentBlueLogo = blue.logo || ""; 
        const blueFolderSelect = document.getElementById('team-folder-blue');
        if (blueFolderSelect) {
            const savedBlueFolder = blue.teamfolder || "";
            if (savedBlueFolder && playerTeamsMap[savedBlueFolder]) {
                blueFolderSelect.value = savedBlueFolder;
            } else {
                blueFolderSelect.value = "";
            }
            updatePlayerDatalist('blue', blueFolderSelect.value);
        }

        // Player Name & Lane Biru (Index 3-7)
        for(let i=0; i<5; i++) {
            // Load Nama
            const playerName = (blue.playerlist && blue.playerlist[i]) ? blue.playerlist[i].name : "";
            document.getElementById(`name-input-${3+i}`).value = playerName;
            
            // Load Lane (NEW) - Default 'none'
            const playerLane = (blue.playerlist && blue.playerlist[i]) ? blue.playerlist[i].lane : "none";
            const laneSelect = document.getElementById(`lane-select-${3+i}`);
            if (laneSelect) laneSelect.value = playerLane;
        }

        // --- LOAD RED TEAM (Nama, Skor, Logo, Team Folder) ---
        document.getElementById('name-input-8').value = red.teamname || "";
        document.getElementById('name-input-9').value = red.score || "";
        currentRedLogo = red.logo || ""; 
        const redFolderSelect = document.getElementById('team-folder-red');
        if (redFolderSelect) {
            const savedRedFolder = red.teamfolder || "";
            if (savedRedFolder && playerTeamsMap[savedRedFolder]) {
                redFolderSelect.value = savedRedFolder;
            } else {
                redFolderSelect.value = "";
            }
            updatePlayerDatalist('red', redFolderSelect.value);
        }

        // Player Name & Lane Merah (Index 10-14)
        for(let i=0; i<5; i++) {
            // Load Nama
            const playerName = (red.playerlist && red.playerlist[i]) ? red.playerlist[i].name : "";
            document.getElementById(`name-input-${10+i}`).value = playerName;

            // Load Lane (NEW) - Default 'none'
            const playerLane = (red.playerlist && red.playerlist[i]) ? red.playerlist[i].lane : "none";
            const laneSelect = document.getElementById(`lane-select-${10+i}`);
            if (laneSelect) laneSelect.value = playerLane;
        }

    } catch (error) {
        console.error("Gagal memuat data:", error);
    }
}

// FUNGSI SAVE YANG AMAN
async function saveToServer() {
    try {
        // 1. AMBIL DATA TERBARU DARI SERVER DULU
        const getResponse = await fetch('/api/matchdata');
        let fullData = await getResponse.json();

        // 2. MODIFIKASI HANYA FIELD YANG DIURUS TOOL INI
        
        // --- Update Blue Team ---
        const blueFolder = document.getElementById('team-folder-blue')?.value || "";
        fullData.teamdata.blueteam.teamname = document.getElementById('name-input-1').value;
        fullData.teamdata.blueteam.teamfolder = blueFolder;
        fullData.teamdata.blueteam.score = document.getElementById('name-input-2').value;
        fullData.teamdata.blueteam.logo = currentBlueLogo; 

        // Update Player Names & Lanes Biru
        for(let i=0; i<5; i++) {
            if (!fullData.teamdata.blueteam.playerlist[i]) fullData.teamdata.blueteam.playerlist[i] = {}; 
            
            // Simpan Nama & Photo Path
            const pName = document.getElementById(`name-input-${3+i}`).value;
            fullData.teamdata.blueteam.playerlist[i].name = pName;
            fullData.teamdata.blueteam.playerlist[i].photo = resolvePlayerPhotoPath(blueFolder, pName);
            
            // Simpan Lane (NEW)
            const laneVal = document.getElementById(`lane-select-${3+i}`).value;
            fullData.teamdata.blueteam.playerlist[i].lane = laneVal;
        }

        // --- Update Red Team ---
        const redFolder = document.getElementById('team-folder-red')?.value || "";
        fullData.teamdata.redteam.teamname = document.getElementById('name-input-8').value;
        fullData.teamdata.redteam.teamfolder = redFolder;
        fullData.teamdata.redteam.score = document.getElementById('name-input-9').value;
        fullData.teamdata.redteam.logo = currentRedLogo;

        // Update Player Names & Lanes Merah
        for(let i=0; i<5; i++) {
            if (!fullData.teamdata.redteam.playerlist[i]) fullData.teamdata.redteam.playerlist[i] = {}; 
            
            // Simpan Nama & Photo Path
            const pName = document.getElementById(`name-input-${10+i}`).value;
            fullData.teamdata.redteam.playerlist[i].name = pName;
            fullData.teamdata.redteam.playerlist[i].photo = resolvePlayerPhotoPath(redFolder, pName);

            // Simpan Lane (NEW)
            const laneVal = document.getElementById(`lane-select-${10+i}`).value;
            fullData.teamdata.redteam.playerlist[i].lane = laneVal;
        }

        // 3. KIRIM DATA LENGKAP KEMBALI KE SERVER
        await fetch('/api/matchdata', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fullData)
        });

    } catch (error) {
        console.error("Gagal menyimpan data (Save Error):", error);
    }
}

// --- EVENT HANDLERS ---

// Auto Save saat mengetik atau mengganti dropdown + Keyboard Navigation (ArrowUp/ArrowDown/Enter)
const playerDropdownActiveIdx = {};

function getPlayerSuggestionsForInput(input) {
    const listId = input.dataset.listId || input.getAttribute('list');
    if (!listId) return [];
    const datalist = document.getElementById(listId);
    if (!datalist) return [];
    return Array.from(datalist.querySelectorAll('option')).map(o => o.value).filter(Boolean);
}

function getOrCreatePlayerDropdown(index, input) {
    let dd = document.getElementById(`player-dropdown-${index}`);
    if (!dd && input && input.parentElement) {
        dd = document.createElement('div');
        dd.id = `player-dropdown-${index}`;
        dd.className = 'dropdown-items';
        input.parentElement.appendChild(dd);
    }
    return dd;
}

function updateActivePlayerItem(index) {
    const dd = document.getElementById(`player-dropdown-${index}`);
    if (!dd) return;
    const items = dd.querySelectorAll('div');
    if (items.length === 0) return;

    let activeIdx = playerDropdownActiveIdx[index] ?? 0;
    if (activeIdx < 0) activeIdx = items.length - 1;
    if (activeIdx >= items.length) activeIdx = 0;
    playerDropdownActiveIdx[index] = activeIdx;

    items.forEach((item, idx) => {
        if (idx === activeIdx) {
            item.classList.add('dropdown-item-active');
            item.scrollIntoView({ block: 'nearest' });
        } else {
            item.classList.remove('dropdown-item-active');
        }
    });
}

function renderPlayerDropdown(index, input, showAll = false) {
    const allSuggestions = getPlayerSuggestionsForInput(input);
    const dd = getOrCreatePlayerDropdown(index, input);
    if (!dd) return;

    if (allSuggestions.length === 0) {
        dd.style.display = 'none';
        return;
    }

    const query = input.value.trim().toLowerCase();
    const matches = showAll || !query
        ? allSuggestions
        : allSuggestions.filter(name => name.toLowerCase().includes(query));

    dd.innerHTML = '';
    playerDropdownActiveIdx[index] = 0;

    if (matches.length === 0) {
        dd.style.display = 'none';
        return;
    }

    matches.forEach((name, idx) => {
        const option = document.createElement('div');
        option.textContent = name;
        if (idx === 0) option.classList.add('dropdown-item-active');

        option.onmouseenter = () => {
            playerDropdownActiveIdx[index] = idx;
            updateActivePlayerItem(index);
        };
        option.onmousedown = (e) => {
            e.preventDefault();
            input.value = name;
            dd.style.display = 'none';
            saveToServer();
            focusAdjacentNameInput(index, 1);
        };
        dd.appendChild(option);
    });
    dd.style.display = 'block';
}

function focusAdjacentNameInput(index, direction) {
    const groups = [
        [1, 2, 3, 4, 5, 6, 7],
        [8, 9, 10, 11, 12, 13, 14]
    ];
    const group = groups.find(g => g.includes(index));
    if (!group) return;
    const pos = group.indexOf(index) + direction;
    if (pos >= 0 && pos < group.length) {
        const nextInput = document.getElementById(`name-input-${group[pos]}`);
        if (nextInput) {
            nextInput.focus();
            nextInput.select();
        }
    }
}

function setupAutoSave() {
    // Listener untuk Input Nama (1-14)
    for (let i = 1; i <= 14; i++) {
        const input = document.getElementById(`name-input-${i}`);
        if (input) {
            input.setAttribute('autocomplete', 'off');
            input.setAttribute('autocorrect', 'off');
            input.setAttribute('autocapitalize', 'off');
            input.setAttribute('spellcheck', 'false');
            // Switch native datalist to custom keyboard-navigable dropdown
            const listAttr = input.getAttribute('list');
            if (listAttr) {
                input.dataset.listId = listAttr;
                input.removeAttribute('list');
            }

            input.addEventListener('input', () => {
                saveToServer();
                if (input.dataset.listId) renderPlayerDropdown(i, input, false);
            });

            input.addEventListener('focus', () => {
                if (input.dataset.listId) renderPlayerDropdown(i, input, true);
            });

            input.addEventListener('blur', () => {
                setTimeout(() => {
                    const dd = document.getElementById(`player-dropdown-${i}`);
                    if (dd) dd.style.display = 'none';
                }, 150);
            });

            input.addEventListener('keydown', (e) => {
                const dd = document.getElementById(`player-dropdown-${i}`);
                const isOpen = dd && dd.style.display === 'block';
                const items = isOpen ? dd.querySelectorAll('div') : [];

                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (isOpen && items.length > 0) {
                        playerDropdownActiveIdx[i] = (playerDropdownActiveIdx[i] ?? -1) + 1;
                        updateActivePlayerItem(i);
                    } else if (input.dataset.listId && getPlayerSuggestionsForInput(input).length > 0) {
                        renderPlayerDropdown(i, input, true);
                    } else {
                        focusAdjacentNameInput(i, 1);
                    }
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (isOpen && items.length > 0) {
                        playerDropdownActiveIdx[i] = (playerDropdownActiveIdx[i] ?? 0) - 1;
                        updateActivePlayerItem(i);
                    } else {
                        focusAdjacentNameInput(i, -1);
                    }
                } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (isOpen && items.length > 0) {
                        const activeIdx = playerDropdownActiveIdx[i] ?? 0;
                        const target = items[activeIdx] || items[0];
                        if (target) {
                            input.value = target.textContent;
                            dd.style.display = 'none';
                            saveToServer();
                            focusAdjacentNameInput(i, 1);
                        }
                    } else {
                        saveToServer();
                        focusAdjacentNameInput(i, 1);
                    }
                } else if (e.key === 'Escape' && isOpen) {
                    e.preventDefault();
                    dd.style.display = 'none';
                }
            });
        }
    }

    // Listener untuk Dropdown Lane (3-7 & 10-14)
    const laneIndices = [3, 4, 5, 6, 7, 10, 11, 12, 13, 14];
    laneIndices.forEach(i => {
        const select = document.getElementById(`lane-select-${i}`);
        if (select) {
            select.addEventListener('change', saveToServer); // Gunakan 'change' untuk dropdown
        }
    });

    // Listener untuk Dropdown Team Folder
    const blueFolderSelect = document.getElementById('team-folder-blue');
    if (blueFolderSelect) {
        blueFolderSelect.addEventListener('change', () => handleTeamFolderChange('blue'));
    }
    const redFolderSelect = document.getElementById('team-folder-red');
    if (redFolderSelect) {
        redFolderSelect.addEventListener('change', () => handleTeamFolderChange('red'));
    }
}

// Handle Upload Logo
function setupLogoUpload() {
    document.getElementById('file1').addEventListener('change', function() {
        const file = this.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                currentBlueLogo = e.target.result; 
                saveToServer(); 
            };
            reader.readAsDataURL(file);
        }
    });

    document.getElementById('file2').addEventListener('change', function() {
        const file = this.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                currentRedLogo = e.target.result;
                saveToServer();
            };
            reader.readAsDataURL(file);
        }
    });
}

// --- LOGIKA TOMBOL (Reset, Switch, Swap) ---

async function resetNames() {
    // 1. Reset Nama
    for (let i = 1; i <= 14; i++) {
        const input = document.getElementById(`name-input-${i}`);
        if(input) input.value = "";
    }

    // 2. Reset Lane ke 'none'
    const laneIndices = [3, 4, 5, 6, 7, 10, 11, 12, 13, 14];
    laneIndices.forEach(i => {
        const select = document.getElementById(`lane-select-${i}`);
        if(select) select.value = "none";
    });

    // 3. Reset Team Folder
    const blueFolderSelect = document.getElementById('team-folder-blue');
    const redFolderSelect = document.getElementById('team-folder-red');
    if (blueFolderSelect) blueFolderSelect.value = "";
    if (redFolderSelect) redFolderSelect.value = "";
    updatePlayerDatalist('blue', "");
    updatePlayerDatalist('red', "");

    await saveToServer(); 
}

async function resetImages() {
    currentBlueLogo = "";
    currentRedLogo = "";
    document.getElementById('file1').value = ""; 
    document.getElementById('file2').value = ""; 
    await saveToServer();
}

async function switchNames() {
    // 1. Ambil nilai UI saat ini (lokal) - Nama, Score, & Team Folder
    let blueTeamName = document.getElementById('name-input-1').value;
    let blueScore = document.getElementById('name-input-2').value;
    let blueFolder = document.getElementById('team-folder-blue')?.value || "";
    
    // Ambil Player & Lane Biru
    let bluePlayers = [];
    let blueLanes = [];
    for(let i=3; i<=7; i++) {
        bluePlayers.push(document.getElementById(`name-input-${i}`).value);
        blueLanes.push(document.getElementById(`lane-select-${i}`).value);
    }

    // Ambil Player & Lane Merah
    let redTeamName = document.getElementById('name-input-8').value;
    let redScore = document.getElementById('name-input-9').value;
    let redFolder = document.getElementById('team-folder-red')?.value || "";
    let redPlayers = [];
    let redLanes = [];
    for(let i=10; i<=14; i++) {
        redPlayers.push(document.getElementById(`name-input-${i}`).value);
        redLanes.push(document.getElementById(`lane-select-${i}`).value);
    }

    // 2. Tukar Nilai di UI
    // Set Sisi Biru dengan data Merah
    document.getElementById('name-input-1').value = redTeamName;
    document.getElementById('name-input-2').value = redScore;
    if (document.getElementById('team-folder-blue')) {
        document.getElementById('team-folder-blue').value = redFolder;
        updatePlayerDatalist('blue', redFolder);
    }
    for(let i=0; i<5; i++) {
        document.getElementById(`name-input-${3+i}`).value = redPlayers[i];
        document.getElementById(`lane-select-${3+i}`).value = redLanes[i];
    }

    // Set Sisi Merah dengan data Biru
    document.getElementById('name-input-8').value = blueTeamName;
    document.getElementById('name-input-9').value = blueScore;
    if (document.getElementById('team-folder-red')) {
        document.getElementById('team-folder-red').value = blueFolder;
        updatePlayerDatalist('red', blueFolder);
    }
    for(let i=0; i<5; i++) {
        document.getElementById(`name-input-${10+i}`).value = bluePlayers[i];
        document.getElementById(`lane-select-${10+i}`).value = blueLanes[i];
    }

    // 3. Simpan
    await saveToServer();
}

async function switchImages() {
    let temp = currentBlueLogo;
    currentBlueLogo = currentRedLogo;
    currentRedLogo = temp;
    await saveToServer();
}

// SWAP INDIVIDUAL (Logic Swap Player + Lane)
let firstSwapSelection = null;

function handleSwapClick(index, button) {
    if (firstSwapSelection === null) {
        // Klik Pertama (Pilih sumber)
        firstSwapSelection = { index: index, button: button };
        button.textContent = "Cancel";
        button.style.backgroundColor = '#ffc107';
    } else {
        // Klik Kedua (Pilih target)
        if (firstSwapSelection.index === index) {
            // Jika klik tombol yang sama -> Cancel
            resetSwapUI();
            return;
        }

        // Ambil Elemen Input & Select
        const input1 = document.getElementById(`name-input-${firstSwapSelection.index}`);
        const lane1 = document.getElementById(`lane-select-${firstSwapSelection.index}`);
        
        const input2 = document.getElementById(`name-input-${index}`);
        const lane2 = document.getElementById(`lane-select-${index}`);

        // Swap Nama
        const tempVal = input1.value;
        input1.value = input2.value;
        input2.value = tempVal;

        // Swap Lane (Pastikan elemen ada sebelum swap)
        if (lane1 && lane2) {
            const tempLane = lane1.value;
            lane1.value = lane2.value;
            lane2.value = tempLane;
        }

        saveToServer(); 
        resetSwapUI();
    }
}

function resetSwapUI() {
    if (firstSwapSelection) {
        firstSwapSelection.button.textContent = "Swap";
        firstSwapSelection.button.style.backgroundColor = '';
        firstSwapSelection = null;
    }
    const allButtons = document.querySelectorAll('button[id^="swap-btn-"]');
    allButtons.forEach(btn => {
        btn.textContent = "Swap";
        btn.style.backgroundColor = '';
    });
}

// --- TOURNAMENT LOGO UPLOAD ---

function updateTourLogoPreview(ts) {
    const preview = document.getElementById('tourlogo-preview');
    if (preview) {
        preview.src = `Assets/Other/tourlogo.png?t=${ts || Date.now()}`;
    }
}

function setupTourLogoUpload() {
    const input = document.getElementById('tourlogo-file');
    const status = document.getElementById('tourlogo-status');
    if (!input) return;

    input.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (status) {
            status.style.color = '#eab308';
            status.textContent = 'Uploading...';
        }

        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await fetch('/api/upload-tourlogo', {
                method: 'POST',
                body: formData
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Upload failed');

            updateTourLogoPreview(data.timestamp || Date.now());
            if (status) {
                status.style.color = '#00FF8C';
                status.textContent = 'Updated!';
            }
        } catch (err) {
            console.error('Tourlogo upload error:', err);
            if (status) {
                status.style.color = '#ff4d4d';
                status.textContent = 'Error!';
            }
        }
    });
}

async function resetTourLogo() {
    const status = document.getElementById('tourlogo-status');
    const input = document.getElementById('tourlogo-file');
    try {
        const res = await fetch('/api/reset-tourlogo', { method: 'POST' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Reset failed');

        if (input) input.value = '';
        updateTourLogoPreview(data.timestamp || Date.now());
        if (status) {
            status.style.color = '#00FF8C';
            status.textContent = 'Reset!';
        }
    } catch (err) {
        if (status) {
            status.style.color = '#eab308';
            status.textContent = err.message;
        }
    }
}

// --- INITIALIZATION ---

async function initializeApp() {
    await loadTeamFolders();
    await loadFromServer(); 
    setupAutoSave(); 
    setupLogoUpload(); 
    setupTourLogoUpload();
    setupTeamFolderWebSocket();
}

window.onload = initializeApp;
// server.js - PORT 3000 (Safe & Rare) & Strict IP Filter
// FULL REVISED VERSION - Fix WebSocket Freezing, Lag on LAN, Race Conditions, Manual IP Selector & Recursive GitHub Sync

const WebSocket = require('ws');
const http = require('http');
const express = require('express');
const fs = require('fs').promises; 
const fsSync = require('fs');      
const path = require('path');
const os = require('os');
const multer = require('multer');  

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static('public'));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'hub.html'));
});

// ==========================================
// 1. ASYNC QUEUE WRITER
// ==========================================
class AsyncQueue {
    constructor() {
        this.queue = Promise.resolve();
    }
    enqueue(task) {
        this.queue = this.queue.then(task).catch(err => {
            console.error('Queue Error:', err);
        });
        return this.queue;
    }
}
const fileQueue = new AsyncQueue();

// ==========================================
// 2. FOLDER & FILE PREPARATION
// ==========================================
const dbDir = path.join(__dirname, 'public/database');
const savedMatchDir = path.join(dbDir, 'savedmatch'); 
const unifiedDir = path.join(__dirname, 'public/Assets/costum/Theme');
const flagDir = path.join(__dirname, 'public/Assets/nationalflag');
const playerDir = path.join(__dirname, 'public/Assets/player');
const highlightsDir = path.join(__dirname, 'public/Assets/highlights');

if (!fsSync.existsSync(dbDir)) fsSync.mkdirSync(dbDir, { recursive: true });
if (!fsSync.existsSync(savedMatchDir)) fsSync.mkdirSync(savedMatchDir, { recursive: true });
if (!fsSync.existsSync(unifiedDir)) fsSync.mkdirSync(unifiedDir, { recursive: true });
if (!fsSync.existsSync(flagDir)) fsSync.mkdirSync(flagDir, { recursive: true });
if (!fsSync.existsSync(playerDir)) fsSync.mkdirSync(playerDir, { recursive: true });
if (!fsSync.existsSync(highlightsDir)) fsSync.mkdirSync(highlightsDir, { recursive: true });

const matchDataPath  = path.join(dbDir, 'matchdatateam.json');
const draftDataPath  = path.join(dbDir, 'matchdraft.json');
const prevDraftPath  = path.join(dbDir, 'previousmatchdraft.json');
const mapDrawPath    = path.join(dbDir, 'mapdraw.json');
const mvpDataPath    = path.join(dbDir, 'mvpdata.json');
const notifPath      = path.join(dbDir, 'notification.json');
const schedulePath   = path.join(dbDir, 'schedule.json');
const itemsPath      = path.join(dbDir, 'items.json');
const flagJsonPath   = path.join(dbDir, 'flags.json'); 
const themePath      = path.join(unifiedDir, 'theme.json');
const playerLanePath = path.join(dbDir, 'playerlane.json'); 
const ingameScorePath = path.join(dbDir, 'ingamescore.json'); 
const highlightsConfigPath = path.join(dbDir, 'highlights.json');
const upcomingPath = path.join(dbDir, 'upcoming.json');

const storageUnified = multer.diskStorage({
    destination: (req, file, cb) => { cb(null, unifiedDir); },
    filename: (req, file, cb) => { cb(null, file.originalname); }
});
const uploadUnified = multer({ storage: storageUnified });

const storageFlag = multer.diskStorage({
    destination: (req, file, cb) => { cb(null, flagDir); },
    filename: (req, file, cb) => { cb(null, file.originalname); }
});
const uploadFlag = multer({ storage: storageFlag });

const storageHighlight = multer.diskStorage({
    destination: (req, file, cb) => { cb(null, highlightsDir); },
    filename: (req, file, cb) => { cb(null, file.originalname); }
});
const uploadHighlight = multer({ storage: storageHighlight });
const uploadTourLogo = multer({ storage: multer.memoryStorage() });
const otherAssetsDir = path.join(__dirname, 'public/Assets/Other');
const tourLogoPath = path.join(otherAssetsDir, 'tourlogo.png');
const tourLogoDefaultPath = path.join(otherAssetsDir, 'tourlogo.default.png');

// ==========================================
// 3. DEFAULT DATA GENERATORS
// ==========================================
const defaultMatchData = {
    "game_duration": "00:00", "game_number": 0, "winmatches": "none",
    "teamdata": {
        "blueteam": { "teamname": "BLUE TEAM", "teamfolder": "", "score": "0", "logo": "", "totalgold": 0, "turret": 0, "lord": 0, "turtle": 0, "playerlist": Array(5).fill().map(() => ({ "name": "Player", "hero": "", "level": 0, "KDA": "0/0/0", "gold": 0, "spell": "idle", "banhero": "", "itemlist": ["idle","idle","idle","idle","idle","idle"] })) },
        "redteam": { "teamname": "RED TEAM", "teamfolder": "", "score": "0", "logo": "", "totalgold": 0, "turret": 0, "lord": 0, "turtle": 0, "playerlist": Array(5).fill().map(() => ({ "name": "Player", "hero": "", "level": 0, "KDA": "0/0/0", "gold": 0, "spell": "idle", "banhero": "", "itemlist": ["idle","idle","idle","idle","idle","idle"] })) }
    }
};

const defaultTheme = {
    fontFile: "Renegade Pursuit.otf", useCustomFont: false, fontSizeMultiplier: 1.0, 
    images: { heroPickBg: "", lowerBg: "", lowerMidBg: "" },
    colors: { bluePrimary: "#00d2ff", blueDark: "#003e4d", redPrimary: "#ff2a2a", redDark: "#4d0000", scoreBlue: "#00d2ff", scoreRed: "#ff2a2a", upperBg: "#000000", lowerBg: "#0a0a0a", lowerMidBg: "#111111", heroPickBg: "#1e1e1e", logoTeamBg: "#000000", postDraftBg: "#1a1a1a", playerNameBg: "#000000", laneLogoBg: "rgba(0,0,0,0.8)", timerBlue: "#00d2ff", timerMid: "#ffffff", timerRed: "#ff2a2a", playerName: "#ffffff", phaseText: "#ffffff", laneIconType: "white", laneLogoBorder: "#ffffff", auraBan: "#ff0000", auraPick: "#ffffff", globalBorder: "rgba(255, 255, 255, 0.2)" },
    gradients: { upperBg: { enabled: false, colorB: "#333333", angle: 90 }, lowerBg: { enabled: false, colorB: "#333333", angle: 90 }, lowerMidBg: { enabled: false, colorB: "#333333", angle: 90 }, heroPickBg: { enabled: false, colorB: "#333333", angle: 90 }, logoTeamBg: { enabled: false, colorB: "#333333", angle: 90 }, sbBgTeamName: { enabled: false, colorB: "#333333", angle: 90 }, sbBgLogo: { enabled: false, colorB: "#333333", angle: 90 }, sbBgScore: { enabled: false, colorB: "#333333", angle: 90 }, sbBgCombined: { enabled: false, colorB: "#333333", angle: 90 }, sbBgBox1: { enabled: false, colorB: "#333333", angle: 90 }, sbBgSecondary: { enabled: false, colorB: "#333333", angle: 90 } },
    scoreboard: { teamNameBlue: "#00d2ff", teamNameRed: "#ff2a2a", bgTeamName: "#1e1e1e", bgLogo: "#000000", bgScore: "#000000", bgCombined: "#0a0a0a", bgBox1: "#1e1e1e", bgSecondary: "#1e1e1e", borderBottom: "rgba(255, 255, 255, 0.2)", activeFlag: "indonesia.png", disableGlow: false, disableShadow: false },
    opacity: { upper: 100, lower: 100, heroPick: 100, logoTeam: 60, postDraft: 100 },
    toggles: { hideLaneLogo: false, disableGlow: false, hidePattern: false, hidePostDraftBg: false, disableBoxShadow: false },
    animations: { banType: "pulse", pickType: "pulse", heroAnim: "fade" }
};

const defaultDraftData = {
    "draftdata": {
        "timer": "60", "timer_running": false, "current_phase": 0,
        "blueside": { "ban": [{},{},{},{},{}], "pick": [{},{},{},{},{}] },
        "redside": { "ban": [{},{},{},{},{}], "pick": [{},{},{},{},{}] }
    }
};

const defaultIngameScore = {
    mode: "manual",
    autoSyncKills: true,
    autoSyncGold: false,
    blue: { kills: 0, gold: "0", turret: 0, lord: 0, turtle: 0 },
    red: { kills: 0, gold: "0", turret: 0, lord: 0, turtle: 0 },
    timer: { seconds: 0, running: false, updatedAt: null }
};

const defaultUpcoming = {
    team1: { name: "TEAM ONE", logo: "" },
    team2: { name: "TEAM TWO", logo: "" },
    format: "BEST OF 3",
    timerFormat: "mmss",
    timer: { seconds: 300, duration: 300, running: false, updatedAt: null }
};

if (!fsSync.existsSync(matchDataPath)) fsSync.writeFileSync(matchDataPath, JSON.stringify(defaultMatchData, null, 2));
if (!fsSync.existsSync(draftDataPath)) fsSync.writeFileSync(draftDataPath, JSON.stringify(defaultDraftData, null, 2));
if (!fsSync.existsSync(prevDraftPath)) fsSync.writeFileSync(prevDraftPath, JSON.stringify(defaultDraftData, null, 2));
if (!fsSync.existsSync(themePath)) fsSync.writeFileSync(themePath, JSON.stringify(defaultTheme, null, 2)); 
if (!fsSync.existsSync(mapDrawPath)) fsSync.writeFileSync(mapDrawPath, JSON.stringify({ "drawdata": { "status": "idle" } }, null, 2));
if (!fsSync.existsSync(mvpDataPath)) fsSync.writeFileSync(mvpDataPath, JSON.stringify({ "mvp": null }, null, 2));
if (!fsSync.existsSync(schedulePath)) fsSync.writeFileSync(schedulePath, JSON.stringify({}, null, 2));
if (!fsSync.existsSync(notifPath)) fsSync.writeFileSync(notifPath, JSON.stringify({}, null, 2));
if (!fsSync.existsSync(playerLanePath)) fsSync.writeFileSync(playerLanePath, JSON.stringify({}, null, 2));
if (!fsSync.existsSync(ingameScorePath)) fsSync.writeFileSync(ingameScorePath, JSON.stringify(defaultIngameScore, null, 2));
if (!fsSync.existsSync(upcomingPath)) fsSync.writeFileSync(upcomingPath, JSON.stringify(defaultUpcoming, null, 2));

if (!fsSync.existsSync(itemsPath)) {
    const defaultItems = [ "winter_truncheon", "immortality", "athena_shield", "blade_armor", "antique_cuirass", "oracle", "radiant_armor", "twilight_armor", "guardian_helmet", "sky_guardian_helmet", "thunder_belt", "cursed_helmet" ];
    fsSync.writeFileSync(itemsPath, JSON.stringify(defaultItems, null, 2));
}

// ==========================================
// 4. IN-MEMORY CACHE
// ==========================================
let cache = {
    matchdata: defaultMatchData, matchdraft: defaultDraftData, theme: defaultTheme,
    mapdraw: { "drawdata": { "status": "idle" } }, mvp: { "mvp": null }, schedule: {},
    ingamescore: defaultIngameScore, upcoming: defaultUpcoming
};

async function loadCache() {
    try { cache.matchdata = JSON.parse(await fs.readFile(matchDataPath, 'utf8')); } catch(e) {}
    try { cache.matchdraft = JSON.parse(await fs.readFile(draftDataPath, 'utf8')); } catch(e) {}
    try { cache.theme = JSON.parse(await fs.readFile(themePath, 'utf8')); } catch(e) {}
    try { cache.mapdraw = JSON.parse(await fs.readFile(mapDrawPath, 'utf8')); } catch(e) {}
    try { cache.mvp = JSON.parse(await fs.readFile(mvpDataPath, 'utf8')); } catch(e) {}
    try { cache.schedule = JSON.parse(await fs.readFile(schedulePath, 'utf8')); } catch(e) {}
    try { cache.ingamescore = JSON.parse(await fs.readFile(ingameScorePath, 'utf8')); } catch(e) {}
    try { cache.upcoming = JSON.parse(await fs.readFile(upcomingPath, 'utf8')); } catch(e) {}
    console.log(">> In-Memory Cache Loaded!");
}
loadCache();

async function initFlagDB() {
    if (!fsSync.existsSync(flagJsonPath)) {
        try {
            const files = await fs.readdir(flagDir);
            const imageFiles = files.filter(file => /\.(png|jpg|jpeg|webp)$/i.test(file));
            await fs.writeFile(flagJsonPath, JSON.stringify(imageFiles, null, 2));
        } catch (error) { await fs.writeFile(flagJsonPath, JSON.stringify([], null, 2)); }
    }
}
initFlagDB();

// ==========================================
// 5. HELPER FUNCTIONS
// ==========================================
function getLocalIp() {
    const nets = os.networkInterfaces();
    let candidateIp = 'localhost';
    const virtualKeywords = ['virtual', 'vmware', 'vbox', 'virtualbox', 'wsl', 'hyper-v', 'vethernet', 'docker', 'vpn', 'zerotier', 'tap', 'tun'];
    for (const name of Object.keys(nets)) {
        const isVirtual = virtualKeywords.some(keyword => name.toLowerCase().includes(keyword));
        if (!isVirtual) {
            for (const net of nets[name]) {
                if (net.family === 'IPv4' && !net.internal) {
                    if (name.toLowerCase().includes('wi-fi') || name.toLowerCase().includes('ethernet')) { return net.address; }
                    candidateIp = net.address;
                }
            }
        }
    }
    return candidateIp;
}

function broadcast(data) {
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
}

// ==========================================
// 6. WEBSOCKET SERVER
// ==========================================
function heartbeat() { this.isAlive = true; }

wss.on('connection', ws => {
    ws.isAlive = true;
    ws.on('pong', heartbeat);

    ws.on('message', message => {
        try {
            const msg = JSON.parse(message);
            if (msg.type === 'update') {
                wss.clients.forEach(client => {
                    if (client !== ws && client.readyState === WebSocket.OPEN) {
                        client.send(JSON.stringify(msg));
                    }
                });
            }
        } catch (e) { console.error('WebSocket Message Error:', e); }
    });
});

const interval = setInterval(function ping() {
    wss.clients.forEach(function each(ws) {
        if (ws.isAlive === false) return ws.terminate(); 
        ws.isAlive = false; ws.ping(); 
    });
}, 30000);

wss.on('close', function close() { clearInterval(interval); });

// ==========================================
// 7. API ROUTES
// ==========================================

// --- GITHUB ASSET UPDATER (WITH PROGRESS & STRUCTURAL PLACEMENT) ---
app.post('/api/sync-github', async (req, res) => {
    try {
        const configPath = path.join(__dirname, 'github_config.json');
        
        if (!fsSync.existsSync(configPath)) {
            return res.status(400).json({ message: 'github_config.json not found on server.' });
        }

        const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
        const { owner, repo, branch, token } = config;

        const apiHeaders = {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'FalseOverlayTool-Updater'
        };

        const rawHeaders = {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github.v3.raw'
        };

        const rawBaseUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}`;

        // 1. Fetch update.json (Manifest)
        const manifestResponse = await fetch(`${rawBaseUrl}/update.json`, { headers: rawHeaders });
        if (!manifestResponse.ok) throw new Error('Failed to read update.json from GitHub');
        
        const rawText = await manifestResponse.text();
        if (!rawText.trim()) throw new Error("update.json is empty or invalid!");
        
        const manifest = JSON.parse(rawText);
        const targets = manifest.files; 

        // 2. Fetch repo structure
        const treeUrl = `https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`;
        const treeResponse = await fetch(treeUrl, { headers: apiHeaders });
        if (!treeResponse.ok) throw new Error('Failed to read repository structure from GitHub API');
        
        const treeData = await treeResponse.json();
        const allRepoFiles = treeData.tree.filter(item => item.type === 'blob').map(item => item.path);

        let filesToDownload = new Set();

        // 3. Match targets
        for (const target of targets) {
            if (allRepoFiles.includes(target)) {
                filesToDownload.add(target);
            } else {
                const folderPrefix = target.endsWith('/') ? target : `${target}/`;
                const matchedFiles = allRepoFiles.filter(file => file.startsWith(folderPrefix));
                matchedFiles.forEach(file => filesToDownload.add(file));
            }
        }

        let updatedCount = 0;
        let errors = [];
        const totalFiles = filesToDownload.size;

        if (totalFiles === 0) {
            return res.json({ message: "No files matched the update target.", version: manifest.version });
        }

        // 4. Download and map exactly to the local directory structure
        for (const filePath of filesToDownload) {
            try {
                const fileUrl = `${rawBaseUrl}/${filePath}`;
                const fileRes = await fetch(fileUrl, { headers: rawHeaders });
                
                if (!fileRes.ok) {
                    errors.push(`${filePath} (Not Found)`);
                    continue;
                }

                const arrayBuffer = await fileRes.arrayBuffer();
                const buffer = Buffer.from(arrayBuffer);

                // This logic exactly mirrors the GitHub repo folder path to the local project path
                const targetLocalPath = path.join(__dirname, filePath);
                const targetDir = path.dirname(targetLocalPath);
                
                if (!fsSync.existsSync(targetDir)) {
                    await fs.mkdir(targetDir, { recursive: true });
                }

                await fileQueue.enqueue(() => fs.writeFile(targetLocalPath, buffer));
                
                updatedCount++;
                
                // Broadcast Progress to active WebSockets
                broadcast({
                    type: 'sync_progress',
                    current: updatedCount,
                    total: totalFiles,
                    filename: filePath
                });

            } catch (err) {
                errors.push(`${filePath} (Error: ${err.message})`);
            }
        }

        res.json({ 
            message: `Update Complete. ${updatedCount} files updated.`, 
            version: manifest.version,
            errors: errors.length > 0 ? errors : null
        });

    } catch (error) {
        console.error("GitHub Sync Error:", error);
        res.status(500).json({ message: 'Failed to synchronize with GitHub.', error: error.message });
    }
});

// --- IN-GAME SCOREBOARD API ---
app.get('/api/ingamescore', (req, res) => { res.json(cache.ingamescore); });
app.post('/api/ingamescore', (req, res) => {
    try {
        cache.ingamescore = req.body;
        broadcast({ type: 'ingamescore_update', data: cache.ingamescore });
        const payload = JSON.stringify(cache.ingamescore, null, 2);
        fileQueue.enqueue(() => fs.writeFile(ingameScorePath, payload));
        res.json({ message: 'In-game score saved' });
    } catch (error) { res.status(500).json({ message: 'Error saving in-game score' }); }
});

// --- UPCOMING MATCH API ---
app.get('/api/upcoming', (req, res) => { res.json(cache.upcoming); });
app.post('/api/upcoming', (req, res) => {
    try {
        cache.upcoming = req.body;
        broadcast({ type: 'upcoming_update', data: cache.upcoming });
        const payload = JSON.stringify(cache.upcoming, null, 2);
        fileQueue.enqueue(() => fs.writeFile(upcomingPath, payload));
        res.json({ message: 'Upcoming match saved' });
    } catch (error) { res.status(500).json({ message: 'Error saving upcoming match' }); }
});

// --- MATCH DATA API ---
app.get('/api/matchdata', (req, res) => { res.json(cache.matchdata); });
app.post('/api/matchdata', (req, res) => {
    try {
        cache.matchdata = req.body; 
        broadcast({ type: 'matchdata_update', data: cache.matchdata }); 
        broadcast({ type: 'update', data: { matchdata: cache.matchdata } }); 
        
        const payload = JSON.stringify(cache.matchdata, null, 2);
        fileQueue.enqueue(() => fs.writeFile(matchDataPath, payload));
        res.json({ message: 'Match data saved' });
    } catch (error) { res.status(500).json({ message: 'Error saving match data' }); }
});

// --- MATCH DRAFT API ---
app.get('/api/matchdraft', (req, res) => { res.json(cache.matchdraft); });
app.post('/api/matchdraft', (req, res) => {
    try {
        cache.matchdraft = req.body; 
        broadcast({ type: 'draftdata_update', data: cache.matchdraft.draftdata });
        
        const payload = JSON.stringify(cache.matchdraft, null, 2);
        fileQueue.enqueue(() => fs.writeFile(draftDataPath, payload));
        res.json({ message: 'Draft data saved' });
    } catch (error) { res.status(500).json({ message: 'Error saving draft' }); }
});

// --- THEME API ---
app.get('/api/theme', (req, res) => { res.json(cache.theme); });
app.post('/api/theme', (req, res) => {
    try {
        cache.theme = req.body; 
        broadcast({ type: 'theme_update', data: cache.theme });
        
        const payload = JSON.stringify(cache.theme, null, 2);
        fileQueue.enqueue(() => fs.writeFile(themePath, payload));
        res.json({ message: 'Theme saved' });
    } catch (error) { res.status(500).json({ message: 'Error saving theme' }); }
});

app.post('/api/theme-reset', (req, res) => {
    try {
        cache.theme = defaultTheme; 
        broadcast({ type: 'theme_update', data: cache.theme });
        
        const payload = JSON.stringify(cache.theme, null, 2);
        fileQueue.enqueue(() => fs.writeFile(themePath, payload));
        res.json({ message: 'Theme Reset to Default', theme: cache.theme });
    } catch (error) { res.status(500).json({ message: 'Error resetting theme' }); }
});

// --- UNIFIED UPLOAD API (Theme Assets) ---
app.post('/api/upload-asset', uploadUnified.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    
    const targetField = req.body.targetField; 
    const ext = path.extname(req.file.originalname).toLowerCase();
    
    try {
        if (!cache.theme.images) cache.theme.images = {};

        if (targetField === 'font' && (ext === '.ttf' || ext === '.otf')) {
            cache.theme.fontFile = req.file.originalname; 
            cache.theme.useCustomFont = true;
        } 
        else if (['.png', '.jpg', '.jpeg'].includes(ext)) {
            if (targetField === 'heroPickBg') cache.theme.images.heroPickBg = req.file.originalname;
            else if (targetField === 'lowerBg') cache.theme.images.lowerBg = req.file.originalname;
            else if (targetField === 'lowerMidBg') cache.theme.images.lowerMidBg = req.file.originalname;
        }
        
        broadcast({ type: 'theme_update', data: cache.theme });
        
        const payload = JSON.stringify(cache.theme, null, 2);
        fileQueue.enqueue(() => fs.writeFile(themePath, payload));
        
        res.json({ message: 'Asset uploaded successfully', filename: req.file.originalname, updatedTheme: cache.theme });
    } catch (error) {
        console.error("Upload Error:", error);
        res.status(500).json({ message: 'Error updating theme config' });
    }
});

// --- PLAYER TEAM FOLDERS API & WATCHER ---
async function scanPlayerTeamFolders() {
    try {
        if (!fsSync.existsSync(playerDir)) {
            await fs.mkdir(playerDir, { recursive: true });
        }
        const entries = await fs.readdir(playerDir, { withFileTypes: true });
        const folders = entries
            .filter(entry => entry.isDirectory())
            .map(entry => entry.name)
            .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

        const teams = [];
        for (const folder of folders) {
            const folderPath = path.join(playerDir, folder);
            try {
                const files = await fs.readdir(folderPath, { withFileTypes: true });
                const players = files
                    .filter(f => f.isFile() && /\.(png|jpg|jpeg|webp)$/i.test(f.name))
                    .filter(f => !/^(noplayer|playertemp)\./i.test(f.name))
                    .map(f => ({
                        name: path.parse(f.name).name,
                        file: f.name
                    }))
                    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
                teams.push({ folder, players });
            } catch (err) {
                teams.push({ folder, players: [] });
            }
        }
        return { teams };
    } catch (error) {
        console.error("Error scanning player team folders:", error);
        return { teams: [] };
    }
}

app.get('/api/player-teams', async (req, res) => {
    const data = await scanPlayerTeamFolders();
    res.json(data);
});

let playerWatchTimer = null;
function watchPlayerFolders() {
    const triggerBroadcast = () => {
        if (playerWatchTimer) clearTimeout(playerWatchTimer);
        playerWatchTimer = setTimeout(async () => {
            const data = await scanPlayerTeamFolders();
            broadcast({ type: 'player_teams_update', data });
        }, 300);
    };

    try {
        fsSync.watch(playerDir, { recursive: true }, triggerBroadcast);
    } catch (err) {
        try {
            fsSync.watch(playerDir, triggerBroadcast);
        } catch (fallbackErr) {
            console.error("Player folder watcher error:", fallbackErr);
        }
    }
}
watchPlayerFolders();

// --- FLAG API ---
app.get('/api/flags', async (req, res) => {
    try {
        const files = await fs.readdir(flagDir);
        const imageFiles = files.filter(file => /\.(png|jpg|jpeg|webp)$/i.test(file));
        fileQueue.enqueue(() => fs.writeFile(flagJsonPath, JSON.stringify(imageFiles, null, 2)));
        res.json(imageFiles);
    } catch (error) { res.json([]); }
});

app.post('/api/upload-flag', uploadFlag.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    try {
        const files = await fs.readdir(flagDir);
        const imageFiles = files.filter(file => /\.(png|jpg|jpeg|webp)$/i.test(file));
        fileQueue.enqueue(() => fs.writeFile(flagJsonPath, JSON.stringify(imageFiles, null, 2)));
        res.json({ message: 'Flag uploaded successfully', filename: req.file.originalname, list: imageFiles });
    } catch (error) { res.status(500).json({ message: 'Error uploading flag' }); }
});

// --- TOURNAMENT LOGO API ---
app.post('/api/upload-tourlogo', uploadTourLogo.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    try {
        if (!fsSync.existsSync(otherAssetsDir)) {
            await fs.mkdir(otherAssetsDir, { recursive: true });
        }
        if (fsSync.existsSync(tourLogoPath) && !fsSync.existsSync(tourLogoDefaultPath)) {
            await fs.copyFile(tourLogoPath, tourLogoDefaultPath);
        }
        await fileQueue.enqueue(() => fs.writeFile(tourLogoPath, req.file.buffer));
        const ts = Date.now();
        broadcast({ type: 'tourlogo_update', timestamp: ts });
        res.json({ message: 'Tournament logo updated', timestamp: ts });
    } catch (error) {
        console.error('Tourlogo upload error:', error);
        res.status(500).json({ message: 'Error uploading tournament logo' });
    }
});

app.post('/api/reset-tourlogo', async (req, res) => {
    try {
        if (!fsSync.existsSync(tourLogoDefaultPath)) {
            return res.status(404).json({ message: 'No default tournament logo backup found' });
        }
        await fileQueue.enqueue(() => fs.copyFile(tourLogoDefaultPath, tourLogoPath));
        const ts = Date.now();
        broadcast({ type: 'tourlogo_update', timestamp: ts });
        res.json({ message: 'Tournament logo reset to default', timestamp: ts });
    } catch (error) {
        console.error('Tourlogo reset error:', error);
        res.status(500).json({ message: 'Error resetting tournament logo' });
    }
});

// --- EXTRAS API ---
app.get('/api/items', async (req, res) => {
    try { const data = await fs.readFile(itemsPath, 'utf8'); res.json(JSON.parse(data)); } catch (error) { res.json([]); }
});

app.get('/api/schedule', (req, res) => { res.json(cache.schedule); });
app.post('/api/schedule', (req, res) => {
    try {
        cache.schedule = req.body;
        broadcast({ type: 'schedule_update', data: cache.schedule });
        fileQueue.enqueue(() => fs.writeFile(schedulePath, JSON.stringify(cache.schedule, null, 2)));
        res.json({ message: 'Schedule saved' });
    } catch (error) { res.status(500).json({ message: 'Error' }); }
});

app.get('/api/mapdraw', (req, res) => { res.json(cache.mapdraw); });
app.post('/api/mapdraw', (req, res) => {
    try {
        cache.mapdraw = req.body;
        broadcast({ type: 'mapdraw_update', data: cache.mapdraw.drawdata });
        fileQueue.enqueue(() => fs.writeFile(mapDrawPath, JSON.stringify(cache.mapdraw, null, 2)));
        res.json({ message: 'Map saved' });
    } catch (error) { res.status(500).json({ message: 'Error' }); }
});

app.get('/api/mvp', (req, res) => { res.json(cache.mvp); });
app.post('/api/mvp', (req, res) => {
    try {
        cache.mvp = req.body;
        broadcast({ type: 'mvp_update', data: cache.mvp.mvp });
        fileQueue.enqueue(() => fs.writeFile(mvpDataPath, JSON.stringify(cache.mvp, null, 2)));
        res.json({ message: 'MVP saved' });
    } catch (error) { res.status(500).json({ message: 'Error' }); }
});

app.post('/api/notification', (req, res) => {
    try {
        const payload = { currentVideo: req.body.videoId, timestamp: Date.now() };
        broadcast({ type: 'notification_trigger', videoId: req.body.videoId });
        fileQueue.enqueue(() => fs.writeFile(notifPath, JSON.stringify(payload, null, 2)));
        res.json({ message: 'Notification triggered' });
    } catch (error) { res.status(500).json({ message: 'Error' }); }
});

app.post('/api/save-match-record', async (req, res) => {
    try {
        fileQueue.enqueue(async () => {
            if (!fsSync.existsSync(savedMatchDir)) await fs.mkdir(savedMatchDir, { recursive: true });
            for (let i = 6; i >= 1; i--) {
                const currentFile = path.join(savedMatchDir, `matchdata${i}.json`);
                const nextFile = path.join(savedMatchDir, `matchdata${i + 1}.json`);
                try { await fs.access(currentFile); await fs.rename(currentFile, nextFile); } catch (err) {}
            }
            const destPath = path.join(savedMatchDir, 'matchdata1.json');
            await fs.writeFile(destPath, JSON.stringify(cache.matchdata, null, 2));
        });
        res.json({ message: 'Match archived successfully (Queued)' });
    } catch (error) { res.status(500).json({ message: 'Error archiving match data' }); }
});

app.post('/api/archive-draft', (req, res) => {
    try {
        fileQueue.enqueue(() => fs.writeFile(prevDraftPath, JSON.stringify(cache.matchdraft, null, 2)));
        broadcast({ type: 'analyzer_update' });
        res.json({ message: 'Draft archived (Queued)' });
    } catch (error) { res.status(500).json({ message: 'Error archiving draft' }); }
});

app.get('/api/previousdraft', async (req, res) => {
    try { const data = await fs.readFile(prevDraftPath, 'utf8'); res.json(JSON.parse(data)); } catch (error) { res.status(500).json({ message: 'Error reading prev draft' }); }
});

app.post('/api/analyzer-control', (req, res) => {
    broadcast({ type: 'analyzer_control', action: req.body.action });
    res.json({ message: `Analyzer command sent` });
});

app.post('/api/delete-all-records', async (req, res) => {
    try {
        fileQueue.enqueue(async () => {
            if (fsSync.existsSync(savedMatchDir)) {
                const files = await fs.readdir(savedMatchDir);
                for (const file of files) {
                    await fs.unlink(path.join(savedMatchDir, file));
                }
            }
        });
        res.json({ message: 'All match records deleted successfully (Queued)' });
    } catch (error) {
        console.error("Delete all records error:", error);
        res.status(500).json({ message: 'Error deleting match records' });
    }
});

// --- HIGHLIGHTS / INSTANT REPLAY API ---
const defaultVideosDir = path.join(os.homedir(), 'Videos');
let highlightsConfig = {
    replayFolder: fsSync.existsSync(defaultVideosDir) ? defaultVideosDir : highlightsDir,
    bannerText: 'MATCH HIGHLIGHTS',
    speed: 1,
    muted: false
};

if (fsSync.existsSync(highlightsConfigPath)) {
    try {
        const savedCfg = JSON.parse(fsSync.readFileSync(highlightsConfigPath, 'utf8'));
        highlightsConfig = { ...highlightsConfig, ...savedCfg };
    } catch (e) {}
} else {
    fsSync.writeFileSync(highlightsConfigPath, JSON.stringify(highlightsConfig, null, 2));
}

let highlightState = {
    active: false,
    playing: false,
    currentClip: null,
    queue: [],
    speed: highlightsConfig.speed || 1,
    muted: !!highlightsConfig.muted,
    bannerText: highlightsConfig.bannerText || 'MATCH HIGHLIGHTS',
    timestamp: Date.now()
};

const VIDEO_EXT_RE = /\.(mp4|webm|mov|mkv|m4v)$/i;

function getVideoMimeType(filename) {
    const ext = path.extname(filename).toLowerCase();
    if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
    if (ext === '.webm') return 'video/webm';
    if (ext === '.mov') return 'video/quicktime';
    if (ext === '.mkv') return 'video/x-matroska';
    return 'application/octet-stream';
}

async function listClipsFromDir(dirPath, sourceTag) {
    if (!dirPath || !fsSync.existsSync(dirPath)) return [];
    try {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });
        const clips = [];
        for (const entry of entries) {
            if (!entry.isFile() || !VIDEO_EXT_RE.test(entry.name)) continue;
            try {
                const fullPath = path.join(dirPath, entry.name);
                const stat = await fs.stat(fullPath);
                clips.push({
                    source: sourceTag,
                    filename: entry.name,
                    name: entry.name.replace(/\.[^.]+$/, ''),
                    size: stat.size,
                    mtime: stat.mtimeMs,
                    url: `/api/highlights/video/${sourceTag}/${encodeURIComponent(entry.name)}`
                });
            } catch (e) {}
        }
        return clips;
    } catch (e) {
        return [];
    }
}

app.get('/api/highlights/config', (req, res) => {
    res.json({
        ...highlightsConfig,
        folderExists: !!(highlightsConfig.replayFolder && fsSync.existsSync(highlightsConfig.replayFolder))
    });
});

app.post('/api/highlights/config', (req, res) => {
    try {
        const body = req.body || {};
        if (typeof body.replayFolder === 'string') highlightsConfig.replayFolder = body.replayFolder.trim();
        if (typeof body.bannerText === 'string') {
            highlightsConfig.bannerText = body.bannerText.trim() || 'MATCH HIGHLIGHTS';
            highlightState.bannerText = highlightsConfig.bannerText;
        }
        if (typeof body.speed === 'number') {
            highlightsConfig.speed = body.speed;
            highlightState.speed = body.speed;
        }
        if (typeof body.muted === 'boolean') {
            highlightsConfig.muted = body.muted;
            highlightState.muted = body.muted;
        }
        fileQueue.enqueue(() => fs.writeFile(highlightsConfigPath, JSON.stringify(highlightsConfig, null, 2)));
        broadcast({ type: 'highlight_update', command: 'config', state: highlightState });
        res.json({
            message: 'Highlights config saved',
            config: highlightsConfig,
            folderExists: !!(highlightsConfig.replayFolder && fsSync.existsSync(highlightsConfig.replayFolder))
        });
    } catch (error) {
        res.status(500).json({ message: 'Error saving highlights config' });
    }
});

app.get('/api/highlights/clips', async (req, res) => {
    try {
        const folderClips = await listClipsFromDir(highlightsConfig.replayFolder, 'folder');
        const sameDir = highlightsConfig.replayFolder && path.resolve(highlightsConfig.replayFolder).toLowerCase() === path.resolve(highlightsDir).toLowerCase();
        const uploadedClips = sameDir ? [] : await listClipsFromDir(highlightsDir, 'upload');
        const allClips = [...folderClips, ...uploadedClips].sort((a, b) => b.mtime - a.mtime);
        res.json({
            replayFolder: highlightsConfig.replayFolder,
            folderExists: !!(highlightsConfig.replayFolder && fsSync.existsSync(highlightsConfig.replayFolder)),
            clips: allClips
        });
    } catch (error) {
        res.status(500).json({ message: 'Error listing highlight clips', clips: [] });
    }
});

app.post('/api/highlights/upload', uploadHighlight.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'No video file uploaded' });
    res.json({
        message: 'Highlight clip uploaded',
        clip: {
            source: 'upload',
            filename: req.file.originalname,
            name: req.file.originalname.replace(/\.[^.]+$/, ''),
            url: `/api/highlights/video/upload/${encodeURIComponent(req.file.originalname)}`
        }
    });
});

app.get('/api/highlights/video/:source/:filename', (req, res) => {
    try {
        const source = req.params.source;
        const safeName = path.basename(req.params.filename);
        const baseDir = source === 'upload' ? highlightsDir : highlightsConfig.replayFolder;
        if (!baseDir) return res.status(404).send('Folder not configured');

        const filePath = path.join(baseDir, safeName);
        if (!fsSync.existsSync(filePath)) return res.status(404).send('Clip not found');

        const stat = fsSync.statSync(filePath);
        const fileSize = stat.size;
        const mime = getVideoMimeType(safeName);
        const range = req.headers.range;

        if (range) {
            const parts = range.replace(/bytes=/, '').split('-');
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
            if (isNaN(start) || isNaN(end) || start >= fileSize || end >= fileSize) {
                return res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
            }
            const chunkSize = (end - start) + 1;
            res.writeHead(206, {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunkSize,
                'Content-Type': mime
            });
            fsSync.createReadStream(filePath, { start, end }).pipe(res);
        } else {
            res.writeHead(200, {
                'Content-Length': fileSize,
                'Content-Type': mime,
                'Accept-Ranges': 'bytes'
            });
            fsSync.createReadStream(filePath).pipe(res);
        }
    } catch (error) {
        console.error('Video stream error:', error);
        res.status(500).send('Error streaming video');
    }
});

app.get('/api/highlights/state', (req, res) => {
    res.json(highlightState);
});

app.post('/api/highlights/control', (req, res) => {
    try {
        const { action, clip, queue, speed, muted, bannerText } = req.body || {};

        if (typeof bannerText === 'string') {
            highlightState.bannerText = bannerText.trim() || 'MATCH HIGHLIGHTS';
        }
        if (typeof speed === 'number' && speed > 0) {
            highlightState.speed = speed;
        }
        if (typeof muted === 'boolean') {
            highlightState.muted = muted;
        }
        if (Array.isArray(queue)) {
            highlightState.queue = queue;
        }

        if (action === 'play' && clip) {
            highlightState.active = true;
            highlightState.playing = true;
            highlightState.currentClip = clip;
            highlightState.timestamp = Date.now();
        } else if (action === 'play_queue') {
            if (highlightState.queue.length > 0) {
                const nextClip = highlightState.queue.shift();
                highlightState.active = true;
                highlightState.playing = true;
                highlightState.currentClip = nextClip;
                highlightState.timestamp = Date.now();
            }
        } else if (action === 'next' || action === 'ended') {
            if (highlightState.queue.length > 0) {
                const nextClip = highlightState.queue.shift();
                highlightState.active = true;
                highlightState.playing = true;
                highlightState.currentClip = nextClip;
                highlightState.timestamp = Date.now();
            } else {
                highlightState.active = false;
                highlightState.playing = false;
                highlightState.currentClip = null;
                highlightState.timestamp = Date.now();
            }
        } else if (action === 'pause') {
            highlightState.playing = false;
        } else if (action === 'resume') {
            if (highlightState.currentClip) {
                highlightState.active = true;
                highlightState.playing = true;
            }
        } else if (action === 'stop') {
            highlightState.active = false;
            highlightState.playing = false;
            highlightState.currentClip = null;
            highlightState.timestamp = Date.now();
        } else if (action === 'clear_queue') {
            highlightState.queue = [];
        }

        broadcast({ type: 'highlight_update', command: action || 'sync', state: highlightState });
        res.json({ message: 'OK', state: highlightState });
    } catch (error) {
        console.error('Highlight control error:', error);
        res.status(500).json({ message: 'Error controlling highlights' });
    }
});

// --- IP MANAGEMENT API ---
app.get('/api/ips', (req, res) => {
    const nets = os.networkInterfaces();
    const ips = [];
    for (const name of Object.keys(nets)) {
        for (const net of nets[name]) {
            if (net.family === 'IPv4' && !net.internal) {
                ips.push({ name: name, ip: net.address });
            }
        }
    }
    res.json(ips);
});

app.post('/api/set-ip', (req, res) => {
    try {
        const newIp = req.body.ip;
        fsSync.writeFileSync(path.join(__dirname, 'public/serverip.txt'), newIp);
        res.json({ message: 'IP updated to ' + newIp });
    } catch (error) { 
        res.status(500).json({ message: 'Error saving IP' }); 
    }
});

// ==========================================
// 8. START SERVER
// ==========================================
const port = process.env.PORT || 3000;
const ipFilePath = path.join(__dirname, 'public/serverip.txt');

let localIp = getLocalIp();
const activeIps = new Set(['localhost', '127.0.0.1']);
const allNets = os.networkInterfaces();
for (const name of Object.keys(allNets)) {
    for (const net of allNets[name]) {
        if (net.family === 'IPv4' && !net.internal) activeIps.add(net.address);
    }
}
if (fsSync.existsSync(ipFilePath)) {
    const savedIp = fsSync.readFileSync(ipFilePath, 'utf8').trim();
    if (savedIp && activeIps.has(savedIp)) {
        localIp = savedIp;
    }
}

server.listen(port, async () => {
    console.log('=============================================');
    console.log(` SERVER STARTED (False MLBB OVERLAY TOOL V5) `);
    console.log(` Local:   http://localhost:${port}`);
    console.log(` Network: http://${localIp}:${port}`);
    console.log(` Status:  Cache & Async Queue Active! `);
    console.log('=============================================');

    try { await fs.writeFile(ipFilePath, localIp); } catch (error) {}
});
// public/script/displaynicknamelogo.js

// 1. Inisialisasi WebSocket ke Server
const socket = new WebSocket(`ws://${window.location.host}`);

// 2. Fungsi untuk mengambil data dari Server (matchdatateam.json)
async function fetchDataAndUpdate() {
    try {
        const response = await fetch('/api/matchdata');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const data = await response.json();
        updateUI(data);
    } catch (error) {
        console.error("Gagal mengambil data match:", error);
    }
}

// 3. Fungsi Mapping Data JSON ke HTML
function updateUI(data) {
    if (!data || !data.teamdata) return;

    const blue = data.teamdata.blueteam;
    const red = data.teamdata.redteam;

    // --- TIM BIRU ---
    // Pastikan ID ini ada di HTML (misal: teamnameblue diberi id="name-box-1")
    setText('name-box-1', blue.teamname);
    setText('name-box-2', blue.score);
    setImage('displayImage1', blue.logo, "Logo Biru");

    if (blue.playerlist) {
        blue.playerlist.forEach((player, index) => {
            const htmlId = 3 + index; 
            setText(`name-box-${htmlId}`, player.name);
            setMugshot(`name-image-box-${htmlId}`, player.name, blue.teamfolder, player.photo);
        });
    }

    // --- TIM MERAH ---
    setText('name-box-8', red.teamname);
    setText('name-box-9', red.score);
    setImage('displayImage2', red.logo, "Logo Merah");

    if (red.playerlist) {
        red.playerlist.forEach((player, index) => {
            const htmlId = 10 + index; 
            setText(`name-box-${htmlId}`, player.name);
            setMugshot(`name-image-box-${htmlId}`, player.name, red.teamfolder, player.photo);
        });
    }
}

// --- FUNGSI BANTUAN (HELPER) ---

function setText(id, text) {
    const el = document.getElementById(id);
    if (el) {
        // Update teks hanya jika ada perubahan untuk efisiensi
        if (el.textContent !== text) {
            el.textContent = text || "";
            // Panggil resize
            autoResizeText(el);
        } else {
            // Jika teks sama, tetap panggil resize (untuk handle perubahan layout/window resize)
            autoResizeText(el);
        }
    }
}

// BARU: Fungsi Resize yang Lebih Kuat & Akurat
function autoResizeText(element) {
    // Validasi elemen
    if (!element || element.clientWidth === 0) return;

    // 1. Reset styling agar kita bisa mengukur ukuran "asli" berdasarkan CSS
    element.style.fontSize = ""; 
    element.style.whiteSpace = "nowrap"; // Wajib satu baris
    element.style.overflow = "hidden";   // Sembunyikan overflow saat perhitungan
    
    // 2. Ambil ukuran saat ini dari CSS (misal dari clamp/cqi)
    const style = window.getComputedStyle(element);
    let currentSize = parseFloat(style.fontSize);
    
    // Setting batas
    const minSize = 8; // Pixel
    
    // Padding horizontal (kiri + kanan) penting agar teks tidak menempel ke pinggir
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const availableWidth = element.clientWidth - padding;

    // 3. Loop Pengecilan
    // Selama lebar konten teks (scrollWidth) lebih besar dari lebar wadah (clientWidth)
    while ((element.scrollWidth > element.clientWidth) && currentSize > minSize) {
        currentSize -= 1; // Turunkan 1px setiap iterasi (bisa 0.5 jika ingin lebih presisi)
        element.style.fontSize = `${currentSize}px`;
    }

    // 4. Double Check (Safety)
    // Terkadang browser butuh 1 cycle render lagi, jika masih overflow, kurangi sedikit lagi
    if (element.scrollWidth > element.clientWidth) {
         currentSize -= 1;
         element.style.fontSize = `${currentSize}px`;
    }
}

function setImage(id, base64Data, altText) {
    const img = document.getElementById(id);
    const defaultLogo = "Assets/other/nologo.png"; 

    if (img) {
        if (base64Data && base64Data.trim() !== "") {
            img.src = base64Data;
        } else {
            img.src = defaultLogo;
        }

        img.onerror = function() {
            this.onerror = null; 
            this.src = defaultLogo;
        };

        img.style.display = "block"; 
        img.alt = altText;
    }
}

function setMugshot(containerId, playerName, teamFolder, explicitPhoto) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = '';
    const img = document.createElement('img');
    const fallback = "Assets/player/noplayer.png";
    const candidates = [];

    const addCandidate = (url) => {
        if (url && !candidates.includes(url)) candidates.push(url);
    };

    if (playerName && playerName.trim() !== "") {
        const cleanName = playerName.trim();
        const encodedName = encodeURIComponent(cleanName);

        if (explicitPhoto && explicitPhoto.trim() !== "") {
            addCandidate(explicitPhoto.trim());
        }

        if (teamFolder && teamFolder.trim() !== "") {
            const encodedFolder = encodeURIComponent(teamFolder.trim());
            addCandidate(`Assets/player/${encodedFolder}/${encodedName}.png`);
            addCandidate(`Assets/player/${encodedFolder}/${encodedName}.webp`);
            addCandidate(`Assets/player/${encodedFolder}/${encodedName}.jpg`);
            addCandidate(`Assets/player/${encodedFolder}/${encodedName}.jpeg`);
        }

        // Backwards compatibility with flat player photos
        addCandidate(`Assets/player/${encodedName}.png`);
    }

    addCandidate(fallback);

    let idx = 0;
    img.onerror = function() {
        idx++;
        if (idx < candidates.length) {
            this.src = candidates[idx];
        } else {
            this.onerror = null;
        }
    };

    img.src = candidates[0];
    container.appendChild(img);
}

// --- LOGIKA KONEKSI REALTIME ---

socket.onopen = () => {
    console.log("Terhubung ke Server Overlay via WebSocket");
    fetchDataAndUpdate(); 
};

function refreshTourLogo(ts) {
    const cacheBust = ts || Date.now();
    const newUrl = `Assets/Other/tourlogo.png?t=${cacheBust}`;

    document.querySelectorAll('img').forEach(img => {
        const src = img.getAttribute('src') || '';
        if (src.toLowerCase().includes('tourlogo.png')) {
            img.src = newUrl;
        }
    });

    document.querySelectorAll('.uppermid').forEach(el => {
        const bg = window.getComputedStyle(el).backgroundImage || '';
        if (bg.toLowerCase().includes('tourlogo.png')) {
            el.style.backgroundImage = `url("${newUrl}")`;
        }
    });
}

socket.onmessage = (event) => {
    try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'matchdata_update') {
            fetchDataAndUpdate();
        }
        if (msg.type === 'tourlogo_update') {
            refreshTourLogo(msg.timestamp);
        }
    } catch (e) {
        console.error("Error parsing WebSocket message:", e);
    }
};

socket.onclose = () => {
    console.log("Terputus dari server.");
    setTimeout(() => {
        window.location.reload(); 
    }, 3000);
};
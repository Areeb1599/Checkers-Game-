/* ════════════════════════════════════════════════════════════════════
   Checkers Master – main.js  (Phase 2E)
   Modes : Local 2-Player | Play vs AI (Easy / Medium / Hard)
   ════════════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════════════════════════
   AUDIO ENGINE  (Web Audio API — no external files)
   ══════════════════════════════════════════════════════════════════════ */

let soundEnabled = (localStorage.getItem('checkers-sound') !== 'off');

let _audioCtx = null;
function getAudioCtx() {
    if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (_audioCtx.state === 'suspended') _audioCtx.resume();
    return _audioCtx;
}

/* Softer, pleasanter sound definitions — arrays of notes with delays */
const SOUND_DEFS = {
    click:   [{ freq: 520,  type: 'sine',     duration: 0.06, gainPeak: 0.12 }],
    move:    [{ freq: 300,  type: 'triangle', duration: 0.10, gainPeak: 0.18, freqEnd: 220 }],
    capture: [
        { freq: 260, type: 'triangle', duration: 0.09, gainPeak: 0.28, freqEnd: 160, delay: 0 },
        { freq: 180, type: 'sine',     duration: 0.12, gainPeak: 0.18, freqEnd: 120, delay: 0.05 }
    ],
    king: [
        { freq: 523,  type: 'sine', duration: 0.22, gainPeak: 0.22, delay: 0 },
        { freq: 659,  type: 'sine', duration: 0.22, gainPeak: 0.22, delay: 0.10 },
        { freq: 784,  type: 'sine', duration: 0.30, gainPeak: 0.24, delay: 0.20 }
    ],
    win: [
        { freq: 523,  type: 'sine', duration: 0.18, gainPeak: 0.22, delay: 0 },
        { freq: 659,  type: 'sine', duration: 0.18, gainPeak: 0.22, delay: 0.12 },
        { freq: 784,  type: 'sine', duration: 0.18, gainPeak: 0.22, delay: 0.24 },
        { freq: 1047, type: 'sine', duration: 0.35, gainPeak: 0.24, delay: 0.36 }
    ],
    lose: [
        { freq: 392, type: 'sine', duration: 0.28, gainPeak: 0.18, delay: 0 },
        { freq: 330, type: 'sine', duration: 0.28, gainPeak: 0.16, delay: 0.18 },
        { freq: 262, type: 'sine', duration: 0.45, gainPeak: 0.16, delay: 0.36 }
    ],
};

function playNote(ctx, note, when) {
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = note.type;
    osc.frequency.setValueAtTime(note.freq, when);
    if (note.freqEnd !== undefined)
        osc.frequency.linearRampToValueAtTime(note.freqEnd, when + note.duration);
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(note.gainPeak, when + 0.015);
    gain.gain.linearRampToValueAtTime(0, when + note.duration);
    osc.start(when);
    osc.stop(when + note.duration + 0.02);
}

function playSound(name) {
    if (!soundEnabled) return;
    const notes = SOUND_DEFS[name];
    if (!notes) return;
    try {
        const ctx = getAudioCtx();
        notes.forEach(n => playNote(ctx, n, ctx.currentTime + (n.delay || 0)));
    } catch (e) { /* audio unavailable */ }
}

function applySoundIconState() {
    const btn  = document.getElementById('sound-btn');
    const icon = btn.querySelector('.ctrl-icon');
    icon.textContent = soundEnabled ? '🔊' : '🔇';
    btn.classList.toggle('muted', !soundEnabled);
}

document.getElementById('sound-btn').addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('checkers-sound', soundEnabled ? 'on' : 'off');
    applySoundIconState();
    if (soundEnabled) playSound('click');
});

/* ══════════════════════════════════════════════════════════════════════
   TOAST & CONFETTI
   ══════════════════════════════════════════════════════════════════════ */

function showToast(message, icon) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = icon ? `${icon} ${message}` : message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 2000);
}

function spawnConfetti() {
    const layer  = document.getElementById('confetti-layer');
    const colors = ['#d4a843','#f3e9da','#a14b3c','#6fae6b','#b8923a','#ce93d8'];
    for (let i = 0; i < 18; i++) {
        const p = document.createElement('div');
        p.className = 'confetti-piece';
        p.style.left = `${Math.random() * 100}vw`;
        p.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        p.style.animationDuration = `${0.85 + Math.random() * 0.65}s`;
        p.style.transform = `rotate(${Math.random() * 360}deg)`;
        layer.appendChild(p);
        setTimeout(() => p.remove(), 1600);
    }
}

/* ══════════════════════════════════════════════════════════════════════
   PERSISTENCE LAYER
   ══════════════════════════════════════════════════════════════════════ */

/* ── Stats ──────────────────────────────────────────────────────────── */
function loadStats() {
    try {
        return JSON.parse(localStorage.getItem('cm-stats')) || {};
    } catch { return {}; }
}

function saveStats(s) {
    localStorage.setItem('cm-stats', JSON.stringify(s));
}

function getStats() {
    const defaults = {
        gamesPlayed: 0, winsVsAI: 0, lossesVsAI: 0,
        localWhiteWins: 0, localBlackWins: 0,
        bestStreak: 0, currentStreak: 0,
        totalCaptures: 0, kingsCreated: 0, kingsCaptured: 0
    };
    return Object.assign({}, defaults, loadStats());
}

/* ── XP / Rank ──────────────────────────────────────────────────────── */
const RANKS = [
    { name: 'Beginner',    minXP: 0    },
    { name: 'Rookie',      minXP: 50   },
    { name: 'Skilled',     minXP: 150  },
    { name: 'Pro',         minXP: 350  },
    { name: 'Master',      minXP: 700  },
    { name: 'Grandmaster', minXP: 1200 },
];

function getXP() {
    return parseInt(localStorage.getItem('cm-xp') || '0', 10);
}

function addXP(amount) {
    const prev    = getXP();
    const next    = prev + amount;
    localStorage.setItem('cm-xp', String(next));

    const prevRank = getRank(prev).name;
    const nextRank = getRank(next).name;
    if (prevRank !== nextRank) {
        showToast(`Rank up! ${nextRank}`, '⬆️');
        spawnConfetti();
    }
    return next;
}

function getRank(xp) {
    let rank = RANKS[0];
    for (const r of RANKS) { if (xp >= r.minXP) rank = r; }
    return rank;
}

function getNextRank(xp) {
    return RANKS.find(r => r.minXP > xp) || null;
}

/* ── Achievements ───────────────────────────────────────────────────── */
const ACHIEVEMENT_DEFS = [
    { id: 'first_win',      icon: '🥇', name: 'First Win',       desc: 'Win your first game vs AI' },
    { id: 'first_king',     icon: '👑', name: 'First King',      desc: 'Create your first king' },
    { id: 'capture_10',     icon: '⚔️', name: 'Capture Master',  desc: 'Capture 10 pieces total' },
    { id: 'king_hunter',    icon: '🎯', name: 'King Hunter',     desc: 'Capture a king' },
    { id: 'streak_3',       icon: '🔥', name: 'Streak Starter',  desc: 'Win 3 AI games in a row' },
    { id: 'comeback',       icon: '💪', name: 'Comeback Player', desc: 'Win after losing 6+ pieces' },
    { id: 'no_mercy',       icon: '😤', name: 'No Mercy',        desc: 'Win with opponent at 0 pieces' },
];

function getUnlockedAchievements() {
    try { return JSON.parse(localStorage.getItem('cm-achievements')) || []; }
    catch { return []; }
}

function unlockAchievement(id) {
    const unlocked = getUnlockedAchievements();
    if (unlocked.includes(id)) return;
    unlocked.push(id);
    localStorage.setItem('cm-achievements', JSON.stringify(unlocked));
    const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
    if (def) {
        showToast(`Achievement: ${def.name}!`, def.icon);
        playSound('win');
    }
    renderAchievements();
}

/* ── Daily Challenge ────────────────────────────────────────────────── */
const DAILY_CHALLENGES = [
    { id: 'win_ai',       desc: 'Win 1 game vs AI',          target: 1, stat: 'dailyWinsAI' },
    { id: 'kings_2',      desc: 'Create 2 kings in a day',   target: 2, stat: 'dailyKings' },
    { id: 'capture_5',    desc: 'Capture 5 pieces today',    target: 5, stat: 'dailyCaptures' },
    { id: 'win_medium',   desc: 'Beat the Medium AI today',  target: 1, stat: 'dailyMediumWins' },
    { id: 'capture_3',    desc: 'Capture 3 pieces in one game', target: 3, stat: 'dailySingleGameCaptures' },
];

function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function getDailyChallenge() {
    const idx = Array.from(getTodayKey()).reduce((a, c) => a + c.charCodeAt(0), 0)
                % DAILY_CHALLENGES.length;
    return DAILY_CHALLENGES[idx];
}

function getDailyData() {
    try {
        const raw = JSON.parse(localStorage.getItem('cm-daily') || '{}');
        if (raw.date !== getTodayKey()) {
            // New day — reset progress but keep completed dates list
            return { date: getTodayKey(), progress: 0, completed: false };
        }
        return raw;
    } catch {
        return { date: getTodayKey(), progress: 0, completed: false };
    }
}

function saveDailyData(d) {
    localStorage.setItem('cm-daily', JSON.stringify(d));
}

function incrementDailyStat(stat, amount = 1) {
    const challenge = getDailyChallenge();
    if (challenge.stat !== stat) return;
    const data = getDailyData();
    if (data.completed) return;

    data.progress = Math.min((data.progress || 0) + amount, challenge.target);
    if (data.progress >= challenge.target && !data.completed) {
        data.completed = true;
        saveDailyData(data);
        addXP(40);
        showToast('Daily Challenge Complete! +40 XP', '📅');
        spawnConfetti();
        playSound('win');
        renderDailyChallenge();
        return;
    }
    saveDailyData(data);
    renderDailyChallenge();
}

/* ── Themes ─────────────────────────────────────────────────────────── */
const THEME_DEFS = [
    {
        id: 'classic', name: 'Classic Wood', icon: null,
        colors: ['#6d4c34','#f3e9da','#5d4037','#2a1c12'],
        unlockCondition: null
    },
    {
        id: 'neon', name: 'Dark Neon', icon: '⚡',
        colors: ['#12122a','#1a1a3a','#00e5ff','#050510'],
        unlockCondition: s => s.winsVsAI >= 3,
        lockText: '3 AI wins'
    },
    {
        id: 'gold', name: 'Royal Gold', icon: '👑',
        colors: ['#2a1e00','#fff8dc','#ffd700','#1a1200'],
        unlockCondition: s => s.winsVsAI >= 5,
        lockText: '5 AI wins'
    },
    {
        id: 'marble', name: 'Marble', icon: '🔮',
        colors: ['#37474f','#f5f5f5','#ce93d8','#1c313a'],
        unlockCondition: s => s.kingsCreated >= 10,
        lockText: '10 kings'
    },
];

function getActiveTheme() {
    return localStorage.getItem('cm-theme') || 'classic';
}

function applyTheme(id) {
    document.body.dataset.theme = (id === 'classic') ? '' : id;
    if (id === 'classic') delete document.body.dataset.theme;
    localStorage.setItem('cm-theme', id);
    renderThemes();
}

/* ══════════════════════════════════════════════════════════════════════
   HOME SCREEN RENDER FUNCTIONS
   ══════════════════════════════════════════════════════════════════════ */

function renderRankBar() {
    const xp   = getXP();
    const rank = getRank(xp);
    const next = getNextRank(xp);

    document.getElementById('rank-label').textContent = rank.name;
    document.getElementById('xp-label').textContent   = `${xp} XP`;

    let pct = 100, nextText = 'Max rank reached!';
    if (next) {
        const span = next.minXP - rank.minXP;
        const prog = xp - rank.minXP;
        pct = Math.round((prog / span) * 100);
        nextText = `${next.minXP - xp} XP to ${next.name}`;
    }
    document.getElementById('rank-fill').style.width = `${pct}%`;
    document.getElementById('rank-next').textContent  = nextText;
}

function renderStats() {
    const s    = getStats();
    const grid = document.getElementById('stats-grid');
    const rows = [
        { value: s.gamesPlayed,    label: 'Games Played' },
        { value: s.winsVsAI,       label: 'AI Wins' },
        { value: s.lossesVsAI,     label: 'AI Losses' },
        { value: s.bestStreak,     label: 'Best Streak' },
        { value: s.currentStreak,  label: 'Win Streak' },
        { value: s.totalCaptures,  label: 'Captures' },
        { value: s.kingsCreated,   label: 'Kings Made' },
        { value: s.kingsCaptured,  label: 'Kings Taken' },
        { value: s.localWhiteWins, label: 'White Wins' },
        { value: s.localBlackWins, label: 'Black Wins' },
    ];
    grid.innerHTML = rows.map(r =>
        `<div class="stat-item">
            <span class="stat-value">${r.value}</span>
            <span class="stat-label">${r.label}</span>
        </div>`
    ).join('');
}

function renderAchievements() {
    const unlocked = getUnlockedAchievements();
    const list = document.getElementById('ach-list');
    list.innerHTML = ACHIEVEMENT_DEFS.map(a => {
        const done = unlocked.includes(a.id);
        return `<div class="ach-item ${done ? 'unlocked' : ''}">
            <span class="ach-icon">${done ? a.icon : '🔒'}</span>
            <span class="ach-name">${a.name}</span>
            <span class="ach-check">${done ? '✅' : ''}</span>
        </div>`;
    }).join('');
}

function renderDailyChallenge() {
    const challenge = getDailyChallenge();
    const data      = getDailyData();
    const progress  = data.progress || 0;
    const pct       = Math.min(100, Math.round((progress / challenge.target) * 100));

    document.getElementById('daily-desc').textContent     = `🎯 ${challenge.desc}`;
    document.getElementById('daily-fill').style.width     = `${pct}%`;
    document.getElementById('daily-fraction').textContent = `${progress} / ${challenge.target}`;

    const doneEl = document.getElementById('daily-done');
    doneEl.style.display = data.completed ? 'block' : 'none';
}

function renderThemes() {
    const stats    = getStats();
    const active   = getActiveTheme();
    const grid     = document.getElementById('theme-grid');

    grid.innerHTML = THEME_DEFS.map(t => {
        const locked = t.unlockCondition && !t.unlockCondition(stats);
        const swatchHTML = t.colors.map(c =>
            `<span style="background:${c}"></span>`).join('');

        return `<button
            class="theme-btn ${active === t.id ? 'active' : ''} ${locked ? 'locked' : ''}"
            data-theme-id="${t.id}"
            ${locked ? 'disabled' : ''}>
            <div class="theme-swatch">${swatchHTML}</div>
            <span>${t.icon ? t.icon + ' ' : ''}${t.name}</span>
            ${locked ? `<span class="theme-lock">🔒 ${t.lockText}</span>` : ''}
        </button>`;
    }).join('');

    grid.querySelectorAll('.theme-btn:not(.locked)').forEach(btn => {
        btn.addEventListener('click', () => {
            playSound('click');
            applyTheme(btn.dataset.themeId);
        });
    });
}

function renderHomeScreen() {
    renderRankBar();
    renderStats();
    renderAchievements();
    renderDailyChallenge();
    renderThemes();
}

/* ── Collapsible panel helpers ──────────────────────────────────────── */
function setupPanel(toggleId, bodyId, arrowId) {
    const btn   = document.getElementById(toggleId);
    const body  = document.getElementById(bodyId);
    const arrow = document.getElementById(arrowId);
    if (!btn || !body) return;

    btn.addEventListener('click', () => {
        playSound('click');
        const isOpen = body.classList.toggle('open');
        if (arrow) arrow.classList.toggle('open', isOpen);
    });
}

/* ══════════════════════════════════════════════════════════════════════
   GAME STATE
   ══════════════════════════════════════════════════════════════════════ */
const gameState = {
    board:             [],
    currentPlayer:     'white',
    selectedPiece:     null,
    legalMoves:        [],
    mustJump:          false,
    jumpPossibilities: [],
    pieceCount:        { white: 12, black: 12 },
    gameMode:          'local',
    aiDifficulty:      'medium',
    aiPlayer:          'black',
    aiThinking:        false,
    gameOver:          false,
    hasGameStarted:    false,
    consecutiveJumps:  { active: false, piece: null },
    // Per-game tracking for achievements / daily / stats
    session: {
        capturesMadeThisGame: 0,
        piecesLostThisGame:   0,
    }
};

/* ══════════════════════════════════════════════════════════════════════
   BUTTON LISTENERS — MODE SELECTION
   ══════════════════════════════════════════════════════════════════════ */

document.getElementById('local-btn').addEventListener('click', () => {
    playSound('click');
    setGameMode('local');
});

document.getElementById('ai-btn').addEventListener('click', () => {
    playSound('click');
    document.getElementById('difficulty-selector').classList.add('visible');
});

document.getElementById('easy-btn').addEventListener('click', () => {
    playSound('click');
    gameState.aiDifficulty = 'easy';
    setGameMode('ai');
});
document.getElementById('medium-btn').addEventListener('click', () => {
    playSound('click');
    gameState.aiDifficulty = 'medium';
    setGameMode('ai');
});
document.getElementById('hard-btn').addEventListener('click', () => {
    playSound('click');
    gameState.aiDifficulty = 'hard';
    setGameMode('ai');
});

/* ── New Game button ────────────────────────────────────────────────── */
document.getElementById('reset-btn').addEventListener('click', () => {
    playSound('click');
    if (gameState.gameOver || !gameState.hasGameStarted) {
        initializeBoard();
        return;
    }
    showConfirmDialog({
        title:       'Start a new game?',
        message:     'Your current progress will be lost.',
        confirmText: 'New Game',
        cancelText:  'Cancel',
        onConfirm:   () => initializeBoard()
    });
});

/* ── Back to Menu button ────────────────────────────────────────────── */
document.getElementById('back-btn').addEventListener('click', () => {
    playSound('click');
    if (gameState.hasGameStarted && !gameState.gameOver) {
        showConfirmDialog({
            title:       'Return to menu?',
            message:     'Your current game will be lost.',
            confirmText: 'Return to Menu',
            cancelText:  'Cancel',
            onConfirm:   () => showMenu()
        });
        return;
    }
    showMenu();
});

/* ── Play Again ─────────────────────────────────────────────────────── */
document.getElementById('modal-play-again').addEventListener('click', () => {
    playSound('click');
    hideModal();
    initializeBoard();
});

/* ══════════════════════════════════════════════════════════════════════
   MODAL HELPERS
   ══════════════════════════════════════════════════════════════════════ */

function showGameOverModal(title, body, trophy, trophyClass, xpGained) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').textContent  = body;

    const trophyEl = document.getElementById('modal-trophy');
    trophyEl.textContent = trophy || '🏆';
    trophyEl.className   = 'modal-trophy' + (trophyClass ? ' ' + trophyClass : '');

    const xpEl = document.getElementById('modal-xp-gain');
    const xpTx = document.getElementById('modal-xp-text');
    if (xpGained > 0) {
        xpTx.textContent  = `+${xpGained} XP earned!`;
        xpEl.style.display = 'block';
    } else {
        xpEl.style.display = 'none';
    }

    document.getElementById('modal-overlay').style.display = 'flex';
}

function hideModal() {
    document.getElementById('modal-overlay').style.display = 'none';
}

function showConfirmDialog(opts) {
    const overlay = document.getElementById('confirm-overlay');
    const yesBtn  = document.getElementById('confirm-yes');
    const noBtn   = document.getElementById('confirm-no');

    document.getElementById('confirm-title').textContent = opts.title;
    document.getElementById('confirm-body').textContent  = opts.message;
    yesBtn.textContent = opts.confirmText;
    noBtn.textContent  = opts.cancelText;

    overlay.style.display = 'flex';

    function cleanup() {
        overlay.style.display = 'none';
        yesBtn.removeEventListener('click', handleYes);
        noBtn.removeEventListener('click',  handleNo);
    }
    function handleYes() { playSound('click'); cleanup(); opts.onConfirm(); }
    function handleNo()  { playSound('click'); cleanup(); }

    yesBtn.addEventListener('click', handleYes);
    noBtn.addEventListener('click',  handleNo);
}

/* ══════════════════════════════════════════════════════════════════════
   SCREEN MANAGEMENT
   ══════════════════════════════════════════════════════════════════════ */

function setGameMode(mode) {
    gameState.gameMode = mode;
    document.getElementById('mode-selector').style.display  = 'none';
    document.getElementById('game-container').classList.add('visible');
    initializeBoard();
}

function showMenu() {
    hideModal();
    document.getElementById('mode-selector').style.display = 'flex';
    document.getElementById('difficulty-selector').classList.remove('visible');
    document.getElementById('game-container').classList.remove('visible');
    document.getElementById('board').innerHTML = '';

    gameState.board              = [];
    gameState.pieceCount         = { white: 12, black: 12 };
    gameState.selectedPiece      = null;
    gameState.legalMoves         = [];
    gameState.mustJump           = false;
    gameState.jumpPossibilities  = [];
    gameState.gameOver           = false;
    gameState.hasGameStarted     = false;
    gameState.consecutiveJumps   = { active: false, piece: null };
    gameState.currentPlayer      = 'white';
    gameState.aiThinking         = false;
    gameState.session            = { capturesMadeThisGame: 0, piecesLostThisGame: 0 };

    renderHomeScreen();
    updateTurnIndicator();
}

/* ══════════════════════════════════════════════════════════════════════
   BOARD INITIALIZATION
   ══════════════════════════════════════════════════════════════════════ */

function initializeBoard() {
    hideModal();
    const boardEl = document.getElementById('board');
    boardEl.innerHTML = '';

    gameState.board              = [];
    gameState.pieceCount         = { white: 12, black: 12 };
    gameState.selectedPiece      = null;
    gameState.legalMoves         = [];
    gameState.mustJump           = false;
    gameState.jumpPossibilities  = [];
    gameState.gameOver           = false;
    gameState.hasGameStarted     = false;
    gameState.consecutiveJumps   = { active: false, piece: null };
    gameState.currentPlayer      = 'white';
    gameState.aiThinking         = false;
    gameState.session            = { capturesMadeThisGame: 0, piecesLostThisGame: 0 };

    for (let row = 0; row < 8; row++) {
        gameState.board[row] = [];
        for (let col = 0; col < 8; col++) {
            const isDark = (row + col) % 2 === 1;
            const square = document.createElement('div');
            square.className   = `square ${isDark ? 'black' : 'white'}`;
            square.dataset.row = row;
            square.dataset.col = col;

            if (isDark) {
                if (row < 3) {
                    square.appendChild(createPiece('black-piece', row, col));
                    gameState.board[row][col] = { player: 'black', isKing: false };
                } else if (row > 4) {
                    square.appendChild(createPiece('white-piece', row, col));
                    gameState.board[row][col] = { player: 'white', isKing: false };
                } else {
                    gameState.board[row][col] = null;
                }
            } else {
                gameState.board[row][col] = null;
            }

            square.addEventListener('click', handleSquareClick);
            boardEl.appendChild(square);
        }
    }

    updateTurnIndicator();
    checkForMandatoryJumps();

    document.querySelectorAll('.piece').forEach((piece, i) => {
        piece.style.opacity = '0';
        setTimeout(() => {
            piece.style.transition = 'opacity 0.35s ease';
            piece.style.opacity    = '1';
        }, i * 22);
    });

    if (gameState.gameMode === 'ai' && gameState.currentPlayer === gameState.aiPlayer) {
        setTimeout(makeAIMove, 1000);
    }
}

/* ══════════════════════════════════════════════════════════════════════
   PIECE FACTORY
   ══════════════════════════════════════════════════════════════════════ */

function createPiece(pieceClass, row, col) {
    const el = document.createElement('div');
    el.className   = `piece ${pieceClass}`;
    el.dataset.row = row;
    el.dataset.col = col;
    el.addEventListener('click', handlePieceClick);
    return el;
}

/* ══════════════════════════════════════════════════════════════════════
   TURN INDICATOR
   ══════════════════════════════════════════════════════════════════════ */

function updateTurnIndicator() {
    const turnText   = document.getElementById('current-turn');
    const turnDot    = document.getElementById('turn-dot');
    const thinkingEl = document.getElementById('thinking-indicator');

    let label = gameState.currentPlayer.charAt(0).toUpperCase()
              + gameState.currentPlayer.slice(1) + "'s Turn";

    if (gameState.gameMode === 'ai' && gameState.currentPlayer === gameState.aiPlayer) {
        label = gameState.aiThinking ? 'AI is thinking…' : "AI's Turn";
        thinkingEl.classList.toggle('visible', gameState.aiThinking);
    } else {
        thinkingEl.classList.remove('visible');
    }

    turnText.textContent = label;
    turnDot.className    = `turn-dot ${gameState.currentPlayer}-turn`;
}

/* ══════════════════════════════════════════════════════════════════════
   INPUT HANDLERS
   ══════════════════════════════════════════════════════════════════════ */

function handlePieceClick(event) {
    event.stopPropagation();
    if (gameState.gameOver || gameState.aiThinking) return;
    if (gameState.gameMode === 'ai' && gameState.currentPlayer === gameState.aiPlayer) return;

    const row = parseInt(event.target.dataset.row);
    const col = parseInt(event.target.dataset.col);

    if (gameState.consecutiveJumps.active) {
        const locked = gameState.consecutiveJumps.piece;
        if (row !== locked.row || col !== locked.col) animateShake(event.target);
        return;
    }

    if (!gameState.board[row][col] || gameState.board[row][col].player !== gameState.currentPlayer) {
        animateShake(event.target);
        return;
    }

    if (gameState.mustJump) {
        const canJump = gameState.jumpPossibilities.some(p => p.row === row && p.col === col);
        if (!canJump) { animateShake(event.target); return; }
    }

    selectPiece(row, col, event.target);
}

function handleSquareClick(event) {
    if (gameState.gameOver || gameState.aiThinking || !gameState.selectedPiece) return;
    if (gameState.gameMode === 'ai' && gameState.currentPlayer === gameState.aiPlayer) return;

    const row = parseInt(event.target.dataset.row);
    const col = parseInt(event.target.dataset.col);

    if (gameState.legalMoves.some(m => m.row === row && m.col === col)) {
        movePiece(row, col);
    }
}

function selectPiece(row, col, el) {
    clearSelection();
    gameState.selectedPiece = { row, col };
    el.classList.add('selected', 'bounce');
    setTimeout(() => el.classList.remove('bounce'), 400);
    showLegalMoves(row, col);
}

function clearSelection() {
    document.querySelectorAll('.piece.selected').forEach(p => p.classList.remove('selected'));
    document.querySelectorAll('.legal-move').forEach(m => m.remove());
    gameState.selectedPiece = null;
    gameState.legalMoves    = [];
}

function animateShake(el) {
    el.classList.add('shake');
    setTimeout(() => el.classList.remove('shake'), 400);
}

/* ══════════════════════════════════════════════════════════════════════
   LEGAL MOVES
   ══════════════════════════════════════════════════════════════════════ */

function showLegalMoves(row, col) {
    gameState.legalMoves = [];
    const piece = gameState.board[row]?.[col];
    if (!piece) return;

    const forceJumpOnly = gameState.mustJump || gameState.consecutiveJumps.active;

    if (forceJumpOnly) {
        getJumpMoves(row, col, piece).forEach(m => {
            gameState.legalMoves.push(m);
            renderLegalMoveDot(m.row, m.col);
        });
    } else {
        getRegularMoves(row, col, piece).forEach(m => {
            gameState.legalMoves.push(m);
            renderLegalMoveDot(m.row, m.col);
        });
        getJumpMoves(row, col, piece).forEach(m => {
            gameState.legalMoves.push(m);
            renderLegalMoveDot(m.row, m.col);
        });
    }
}

function renderLegalMoveDot(row, col) {
    const square = document.querySelector(`.square[data-row="${row}"][data-col="${col}"]`);
    if (!square) return;
    const dot = document.createElement('div');
    dot.className = 'legal-move';
    dot.addEventListener('click', () => {
        if (gameState.gameOver || gameState.aiThinking) return;
        if (gameState.gameMode === 'ai' && gameState.currentPlayer === gameState.aiPlayer) return;
        movePiece(row, col);
    });
    square.appendChild(dot);
}

/* ══════════════════════════════════════════════════════════════════════
   MOVE CALCULATION
   ══════════════════════════════════════════════════════════════════════ */

function getRegularMoves(row, col, piece) {
    const moves = [], dir = piece.player === 'white' ? -1 : 1;
    const dirs = [
        { row: row + dir, col: col - 1 },
        { row: row + dir, col: col + 1 }
    ];
    if (piece.isKing) {
        dirs.push(
            { row: row - dir, col: col - 1 },
            { row: row - dir, col: col + 1 }
        );
    }
    dirs.forEach(d => {
        if (isOnBoard(d.row, d.col) && !gameState.board[d.row][d.col])
            moves.push({ row: d.row, col: d.col, isJump: false });
    });
    return moves;
}

function getJumpMoves(row, col, piece) {
    const moves = [], dir = piece.player === 'white' ? -1 : 1;
    const opp   = piece.player === 'white' ? 'black' : 'white';
    const jDirs = [
        { over: { row: row + dir,     col: col - 1 }, land: { row: row + 2*dir, col: col - 2 } },
        { over: { row: row + dir,     col: col + 1 }, land: { row: row + 2*dir, col: col + 2 } },
    ];
    if (piece.isKing) jDirs.push(
        { over: { row: row - dir, col: col - 1 }, land: { row: row - 2*dir, col: col - 2 } },
        { over: { row: row - dir, col: col + 1 }, land: { row: row - 2*dir, col: col + 2 } }
    );
    jDirs.forEach(d => {
        const overOk = isOnBoard(d.over.row, d.over.col)
                    && gameState.board[d.over.row][d.over.col]?.player === opp;
        const landOk = isOnBoard(d.land.row, d.land.col)
                    && !gameState.board[d.land.row][d.land.col];
        if (overOk && landOk)
            moves.push({ row: d.land.row, col: d.land.col, isJump: true,
                         jumpedRow: d.over.row, jumpedCol: d.over.col });
    });
    return moves;
}

function isOnBoard(row, col) {
    return row >= 0 && row < 8 && col >= 0 && col < 8;
}

/* ══════════════════════════════════════════════════════════════════════
   PIECE MOVEMENT
   ══════════════════════════════════════════════════════════════════════ */

function movePiece(toRow, toCol) {
    if (!gameState.selectedPiece) return;

    const fromRow = gameState.selectedPiece.row;
    const fromCol = gameState.selectedPiece.col;
    const piece   = gameState.board[fromRow]?.[fromCol];
    const move    = gameState.legalMoves.find(m => m.row === toRow && m.col === toCol);
    if (!piece || !move) return;

    gameState.hasGameStarted = true;

    // ── Update logical board ────────────────────────────────────────
    gameState.board[toRow][toCol]     = { ...piece };
    gameState.board[fromRow][fromCol] = null;

    const promoted =
        (piece.player === 'white' && toRow === 0) ||
        (piece.player === 'black' && toRow === 7);
    if (promoted) gameState.board[toRow][toCol].isKing = true;

    // ── Update DOM ──────────────────────────────────────────────────
    const pieceEl  = document.querySelector(`.piece[data-row="${fromRow}"][data-col="${fromCol}"]`);
    const toSquare = document.querySelector(`.square[data-row="${toRow}"][data-col="${toCol}"]`);
    if (!pieceEl || !toSquare) return;

    pieceEl.dataset.row = toRow;
    pieceEl.dataset.col = toCol;

    if (promoted && !pieceEl.classList.contains('king')) {
        pieceEl.classList.add('king', 'bounce', 'king-shine');
        setTimeout(() => pieceEl.classList.remove('bounce', 'king-shine'), 900);
        playSound('king');
        showToast('King Created!', '👑');
        spawnConfetti();

        // Stats + achievements + daily
        const s = getStats();
        s.kingsCreated = (s.kingsCreated || 0) + 1;
        saveStats(s);
        addXP(10);
        incrementDailyStat('dailyKings');
        if (s.kingsCreated === 1) unlockAchievement('first_king');
        if (s.kingsCreated >= 10) renderThemes(); // Marble may unlock
    } else {
        playSound('move');
    }

    toSquare.appendChild(pieceEl);

    // ── Handle captures ─────────────────────────────────────────────
    let canJumpAgain = false;
    if (move.isJump) {
        const wasKing = !!gameState.board[move.jumpedRow][move.jumpedCol]?.isKing;
        gameState.board[move.jumpedRow][move.jumpedCol] = null;

        const jumpedPlayer = piece.player === 'white' ? 'black' : 'white';
        gameState.pieceCount[jumpedPlayer]--;

        // Track pieces lost by the *current* player's opponent for comeback check
        if (piece.player === gameState.aiPlayer) {
            // AI captured a human piece
            gameState.session.piecesLostThisGame++;
        }

        const capturedEl = document.querySelector(
            `.piece[data-row="${move.jumpedRow}"][data-col="${move.jumpedCol}"]`
        );
        if (capturedEl) {
            capturedEl.classList.add(wasKing ? 'capture-animation-king' : 'capture-animation');
            setTimeout(() => capturedEl.remove(), 600);
        }

        playSound('capture');
        if (wasKing) showToast('King Captured!', '😢');

        // Stats + daily + achievements
        gameState.session.capturesMadeThisGame++;
        const s = getStats();
        s.totalCaptures = (s.totalCaptures || 0) + 1;
        if (wasKing) {
            s.kingsCaptured = (s.kingsCaptured || 0) + 1;
            saveStats(s);
            unlockAchievement('king_hunter');
            addXP(8);
        } else {
            saveStats(s);
            addXP(3);
        }

        incrementDailyStat('dailyCaptures');
        if (s.totalCaptures >= 10) unlockAchievement('capture_10');

        // Daily: single-game capture challenge
        if (gameState.session.capturesMadeThisGame >= 3)
            incrementDailyStat('dailySingleGameCaptures');

        canJumpAgain = getJumpMoves(toRow, toCol, gameState.board[toRow][toCol]).length > 0
                    && !promoted;

        if (canJumpAgain) showToast('Great Capture!', '🔥');
    }

    clearSelection();

    // ── Multi-jump continuation ─────────────────────────────────────
    if (canJumpAgain) {
        gameState.consecutiveJumps.active = true;
        gameState.consecutiveJumps.piece  = { row: toRow, col: toCol };

        if (gameState.gameMode === 'ai' && gameState.currentPlayer === gameState.aiPlayer) {
            setTimeout(continueAIMultiJump, 600);
            return;
        }

        const el = document.querySelector(`.piece[data-row="${toRow}"][data-col="${toCol}"]`);
        if (el) {
            el.classList.add('selected', 'bounce');
            setTimeout(() => el.classList.remove('bounce'), 400);
        }
        showLegalMoves(toRow, toCol);
        return;
    }

    // ── End of turn ─────────────────────────────────────────────────
    gameState.consecutiveJumps.active = false;
    gameState.consecutiveJumps.piece  = null;
    gameState.currentPlayer = gameState.currentPlayer === 'white' ? 'black' : 'white';
    updateTurnIndicator();

    if (checkGameOver()) return;
    checkForMandatoryJumps();

    if (gameState.gameMode === 'ai' && gameState.currentPlayer === gameState.aiPlayer) {
        setTimeout(makeAIMove, 1000);
    }
}

/* ══════════════════════════════════════════════════════════════════════
   MANDATORY-JUMP CHECK
   ══════════════════════════════════════════════════════════════════════ */

function checkForMandatoryJumps() {
    gameState.mustJump          = false;
    gameState.jumpPossibilities = [];
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const cell = gameState.board[r][c];
            if (cell && cell.player === gameState.currentPlayer) {
                if (getJumpMoves(r, c, cell).length > 0) {
                    gameState.mustJump = true;
                    gameState.jumpPossibilities.push({ row: r, col: c });
                }
            }
        }
    }
}

/* ══════════════════════════════════════════════════════════════════════
   GAME-OVER DETECTION & STATS RECORDING
   ══════════════════════════════════════════════════════════════════════ */

function checkGameOver() {
    if (gameState.pieceCount.white === 0) {
        recordGameEnd('black');
        return true;
    }
    if (gameState.pieceCount.black === 0) {
        recordGameEnd('white');
        return true;
    }

    let canMove = false;
    outer:
    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            const cell = gameState.board[r][c];
            if (cell && cell.player === gameState.currentPlayer) {
                if (getRegularMoves(r, c, cell).length > 0 || getJumpMoves(r, c, cell).length > 0) {
                    canMove = true; break outer;
                }
            }
        }
    }

    if (!canMove) {
        const winner = gameState.currentPlayer === 'white' ? 'black' : 'white';
        recordGameEnd(winner);
        return true;
    }
    return false;
}

/* Build a human-readable reason string for the result */
function buildReasonText(winner) {
    const loserCount  = gameState.pieceCount[winner === 'white' ? 'black' : 'white'];
    const winnerCount = gameState.pieceCount[winner];
    if (loserCount === 0) {
        return `All opponent pieces captured. ${winner.charAt(0).toUpperCase() + winner.slice(1)}: ${winnerCount} remaining.`;
    }
    const loser = winner === 'white' ? 'Black' : 'White';
    return `${loser} has no legal moves remaining.`;
}

function recordGameEnd(winner) {
    gameState.gameOver = true;

    const s = getStats();
    s.gamesPlayed = (s.gamesPlayed || 0) + 1;

    let xpGained = 5; // base XP for playing
    let title, body, trophy = '🏆', trophyClass = '';

    if (gameState.gameMode === 'ai') {
        const humanWon = winner === 'white'; // human always plays white vs AI

        if (humanWon) {
            s.winsVsAI      = (s.winsVsAI || 0) + 1;
            s.currentStreak = (s.currentStreak || 0) + 1;
            s.bestStreak    = Math.max(s.bestStreak || 0, s.currentStreak);
            xpGained += 20;
            addXP(xpGained);

            title  = 'You Win! 🎉';
            body   = `${buildReasonText(winner)} Great strategy — well played!`;
            trophy = '🏆';
            playSound('win');
            spawnConfetti();

            // Achievements
            if (s.winsVsAI === 1)              unlockAchievement('first_win');
            if (s.currentStreak >= 3)          unlockAchievement('streak_3');
            if (gameState.pieceCount.black === 0) unlockAchievement('no_mercy');
            if (gameState.session.piecesLostThisGame >= 6) unlockAchievement('comeback');

            // Daily
            incrementDailyStat('dailyWinsAI');
            if (gameState.aiDifficulty === 'medium') incrementDailyStat('dailyMediumWins');

            // Neon/Gold theme unlock refresh
            renderThemes();

        } else {
            s.lossesVsAI    = (s.lossesVsAI || 0) + 1;
            s.currentStreak = 0;
            addXP(xpGained);

            title      = 'You Lost';
            body       = `${buildReasonText(winner)} Try again and take revenge!`;
            trophy     = '🤖';
            trophyClass = 'modal-trophy-sad';
            playSound('lose');
        }
    } else {
        // Local 2-player
        if (winner === 'white') s.localWhiteWins = (s.localWhiteWins || 0) + 1;
        else                    s.localBlackWins = (s.localBlackWins || 0) + 1;
        addXP(xpGained);

        const winnerLabel = winner.charAt(0).toUpperCase() + winner.slice(1);
        title  = `${winnerLabel} Wins!`;
        body   = buildReasonText(winner);
        trophy = '🏆';
        playSound('win');
        spawnConfetti();
    }

    saveStats(s);
    showGameOverModal(title, body, trophy, trophyClass, xpGained);
}

/* ══════════════════════════════════════════════════════════════════════
   AI LOGIC
   ══════════════════════════════════════════════════════════════════════ */

function makeAIMove() {
    if (gameState.gameOver) return;
    gameState.aiThinking = true;
    updateTurnIndicator();

    setTimeout(() => {
        const move = calculateAIMove();
        if (!move) {
            gameState.aiThinking = false;
            updateTurnIndicator();
            return;
        }

        const pieceEl = document.querySelector(`.piece[data-row="${move.fromRow}"][data-col="${move.fromCol}"]`);
        gameState.selectedPiece = { row: move.fromRow, col: move.fromCol };
        if (pieceEl) pieceEl.classList.add('selected');
        showLegalMoves(move.fromRow, move.fromCol);

        setTimeout(() => {
            gameState.aiThinking = false;
            updateTurnIndicator();
            movePiece(move.toRow, move.toCol);
        }, 500);
    }, 700);
}

function continueAIMultiJump() {
    if (gameState.gameOver) return;
    const { row, col } = gameState.consecutiveJumps.piece;
    const jumps = getJumpMoves(row, col, gameState.board[row][col]);

    if (jumps.length === 0) {
        gameState.consecutiveJumps.active = false;
        gameState.consecutiveJumps.piece  = null;
        gameState.currentPlayer = gameState.currentPlayer === 'white' ? 'black' : 'white';
        updateTurnIndicator();
        if (checkGameOver()) return;
        checkForMandatoryJumps();
        return;
    }

    const ranked = jumps.map(j => ({
        fromRow: row, fromCol: col, toRow: j.row, toCol: j.col,
        isJump: true, value: evaluateMove(row, col, j.row, j.col, true)
    })).sort((a, b) => b.value - a.value);

    const chosen = pickMoveByDifficulty(ranked);

    const pieceEl = document.querySelector(`.piece[data-row="${row}"][data-col="${col}"]`);
    gameState.selectedPiece = { row, col };
    if (pieceEl) pieceEl.classList.add('selected');
    showLegalMoves(row, col);

    setTimeout(() => { movePiece(chosen.toRow, chosen.toCol); }, 500);
}

function pickMoveByDifficulty(sorted) {
    if (sorted.length === 1) return sorted[0];
    if (gameState.aiDifficulty === 'easy' && Math.random() < 0.5)
        return sorted[Math.floor(Math.random() * (sorted.length - 1)) + 1];
    if (gameState.aiDifficulty === 'medium' && Math.random() < 0.2)
        return sorted[Math.floor(Math.random() * Math.min(3, sorted.length))];
    return sorted[0];
}

function calculateAIMove() {
    let candidates = [];
    if (gameState.mustJump) {
        for (const pos of gameState.jumpPossibilities) {
            getJumpMoves(pos.row, pos.col, gameState.board[pos.row][pos.col]).forEach(j => {
                candidates.push({
                    fromRow: pos.row, fromCol: pos.col, toRow: j.row, toCol: j.col,
                    isJump: true, value: evaluateMove(pos.row, pos.col, j.row, j.col, true)
                });
            });
        }
    } else {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const cell = gameState.board[r][c];
                if (cell && cell.player === gameState.aiPlayer) {
                    getRegularMoves(r, c, cell).forEach(m => candidates.push({
                        fromRow: r, fromCol: c, toRow: m.row, toCol: m.col,
                        isJump: false, value: evaluateMove(r, c, m.row, m.col, false)
                    }));
                    getJumpMoves(r, c, cell).forEach(m => candidates.push({
                        fromRow: r, fromCol: c, toRow: m.row, toCol: m.col,
                        isJump: true, value: evaluateMove(r, c, m.row, m.col, true)
                    }));
                }
            }
        }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.value - a.value);
    return pickMoveByDifficulty(candidates);
}

function evaluateMove(fromRow, fromCol, toRow, toCol, isJump) {
    let value = 0;
    const piece = gameState.board[fromRow][fromCol];
    if (isJump)        value += 10;
    if (piece.isKing)  value += 5;
    if (!piece.isKing &&
        ((piece.player === 'black' && toRow === 7) ||
         (piece.player === 'white' && toRow === 0))) value += 8;
    if (!piece.isKing)
        value += piece.player === 'black' ? toRow * 0.5 : (7 - toRow) * 0.5;
    if (toCol === 0 || toCol === 7) value += 2;
    value += Math.random() * 0.5;
    return value;
}

/* ══════════════════════════════════════════════════════════════════════
   INITIAL BOOT
   ══════════════════════════════════════════════════════════════════════ */

// Wire up collapsible panels
setupPanel('daily-toggle', 'daily-body', 'daily-arrow');
setupPanel('stats-toggle', 'stats-body', 'stats-arrow');
setupPanel('ach-toggle',   'ach-body',   'ach-arrow');
setupPanel('theme-toggle', 'theme-body', 'theme-arrow');

// Apply saved theme
applyTheme(getActiveTheme());

// Apply saved sound state
applySoundIconState();

// Boot into menu
showMenu();

(function () {
  'use strict';

  const STATE_KEY = 'ielts_with_me_2026_v3';
  const PAYWALL_ENABLED = (window.IELTS_PRO_CONFIG ? window.IELTS_PRO_CONFIG.paywallEnabled !== false : true);
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem(STATE_KEY) || '{}'); } catch (e) { return {}; }
  })();

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function yesterdayStr() {
    const d = new Date(Date.now() - 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  const state = {
    view: 'home', // home | module | diagnostic | vocab | listening | speaking | writing | calc | arcade | hot
    shelf: 'START',
    activeModId: null,
    activeVolId: null,
    stepIdx: 0,
    fullMode: false,
    // Persistence
    doneModules: saved.doneModules || {},
    liked: saved.liked || {},
    learnedVocab: saved.learnedVocab || {},
    srs: saved.srs || {}, // { [en]: { box: 1..4, nextDue: ts } }
    drafts: saved.drafts || { t1: '', t2: '' },
    diag: saved.diag || { bestScore: null, bestBand: null },
    xp: saved.xp || 0,
    streak: saved.streak || 1,
    lastActiveDay: saved.lastActiveDay || '',
    bestMatch: saved.bestMatch || 0,
    isPro: !PAYWALL_ENABLED ? true : !!saved.isPro,
    proCode: saved.proCode || '',
    proPlanId: saved.proPlanId || '1y',
    proOrderRef: saved.proOrderRef || ('IELTS' + Math.floor(1000 + Math.random() * 9000)),
    doneChecks: saved.doneChecks || {},
    wheelSpinsToday: (saved.wheelSpinsToday && saved.wheelSpinsToday.date === todayStr()) ? saved.wheelSpinsToday : { date: todayStr(), count: 0 },
    inlinePicks: {},
    sfxOn: saved.sfxOn !== false,
    reminder: saved.reminder || { enabled: false, time: '20:30', note: 'Chỉ 2 phút IELTS thôi — giữ lửa Streak nhé! 🔥', lastFired: '' },
    daily: (saved.daily && saved.daily.date === todayStr()) ? saved.daily : { date: todayStr(), game: false, vocab: false, hot: false, bonusGiven: false },
    // Runtime UI
    loadedVols: {},
    nudgeIdx: Math.floor(Math.random() * 10),
    diagStep: 0,
    diagAnswers: {},
    i101Step: 0,
    i101Answers: {},
    fcCat: 'ALL',
    fcIdx: 0,
    fcFlipped: false,
    vqActive: false,
    vqList: [],
    vqIdx: 0,
    vqAnswers: {},
    activeScriptIdx: null,
    spkIdx: 0,
    spkTimer: null,
    wTab: 't1',
    wType: 'ALL',
    activeSample: null,
    wTimer: null,
    // Arcade
    arcadeGame: null, // null | 'match' | 'vietlish' | 'lightning' | 'wheel'
    gameTimer: null,
    wheelAngle: 0,
    wheelPick: null,
    wheelSpinning: false,
    // Hot 2026 & Pre-IELTS
    activeHotId: null,
    preStep: 0,
    cheatTab: 't1',
    recUrl: null,
    recBusy: false,
    missionsOpen: false
  };

  function persist() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        doneModules: state.doneModules,
        liked: state.liked,
        learnedVocab: state.learnedVocab,
        srs: state.srs,
        drafts: state.drafts,
        diag: state.diag,
        xp: state.xp,
        streak: state.streak,
        lastActiveDay: state.lastActiveDay,
        bestMatch: state.bestMatch,
        isPro: PAYWALL_ENABLED ? state.isPro : !!saved.isPro,
        proCode: state.proCode,
        proOrderRef: state.proOrderRef,
        doneChecks: state.doneChecks,
        wheelSpinsToday: state.wheelSpinsToday,
        sfxOn: state.sfxOn,
        reminder: state.reminder,
        daily: state.daily
      }));
    } catch (e) {}
  }

  function ensureTodayStreak() {
    const td = todayStr();
    if (state.daily.date !== td) state.daily = { date: td, game: false, vocab: false, hot: false, bonusGiven: false };
    if (!state.wheelSpinsToday || state.wheelSpinsToday.date !== td) state.wheelSpinsToday = { date: td, count: 0 };
    if (state.lastActiveDay === td) return;
    if (state.lastActiveDay === yesterdayStr()) state.streak = (state.streak || 0) + 1;
    else if (state.lastActiveDay) state.streak = 1;
    else state.streak = state.streak || 1;
    state.lastActiveDay = td;
    persist();
  }

  function getLevelTitle() {
    if (state.xp >= 1200) return '👑 Band 8+ Master';
    if (state.xp >= 500) return '🚀 Band 7 Hunter';
    if (state.xp >= 180) return '🔥 Band Climber';
    return '🌱 Band Starter';
  }

  function awardXp(pts, msg) {
    ensureTodayStreak();
    state.xp += pts;
    persist();
    updateChrome();
    if (msg) toast(`${msg} (+${pts} XP)`);
  }

  function completeMission(key) {
    ensureTodayStreak();
    if (state.daily[key]) return;
    state.daily[key] = true;
    persist();
    playSfx('win');
    if (state.daily.game && state.daily.vocab && state.daily.hot && !state.daily.bonusGiven) {
      state.daily.bonusGiven = true;
      state.xp += 100;
      persist();
      launchConfetti();
      toast('🎉 Hoàn thành CẢ 3 nhiệm vụ ngày! (+100 XP bonus!)');
    } else {
      toast('✅ Hoàn thành 1 nhiệm vụ ngày hôm nay!');
    }
    updateChrome();
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  function clearTimers() {
    if (state.spkTimer) { clearInterval(state.spkTimer); state.spkTimer = null; }
    if (state.wTimer) { clearInterval(state.wTimer); state.wTimer = null; }
    if (state.gameTimer) { clearInterval(state.gameTimer); state.gameTimer = null; }
  }

  // =========================================================
  // WEB AUDIO SYNTH SFX (100% OFFLINE — ZERO AUDIO FILES!)
  // =========================================================
  let audioCtx = null;
  function playTone(freq, dur, type, delay) {
    if (!state.sfxOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime + (delay || 0);
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  function playSfx(kind) {
    if (kind === 'pop') playTone(520, 0.08, 'sine');
    else if (kind === 'correct') { playTone(523, 0.11, 'triangle', 0); playTone(659, 0.14, 'triangle', 0.07); }
    else if (kind === 'wrong') { playTone(230, 0.15, 'sawtooth', 0); playTone(185, 0.16, 'sawtooth', 0.08); }
    else if (kind === 'spin') { playTone(440, 0.06, 'sine', 0); playTone(554, 0.06, 'sine', 0.12); playTone(659, 0.09, 'sine', 0.24); }
    else if (kind === 'win') {
      playTone(523, 0.12, 'triangle', 0); playTone(659, 0.12, 'triangle', 0.09);
      playTone(784, 0.14, 'triangle', 0.18); playTone(1046, 0.28, 'triangle', 0.27);
    }
  }

  // Lightweight Celebration Confetti
  function launchConfetti() {
    const cv = document.getElementById('confettiCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const W = cv.width = window.innerWidth;
    const H = cv.height = window.innerHeight;
    const colors = ['#3B9EFF', '#F27457', '#2EC27E', '#F5B041', '#8B5CF6', '#FFA8B6'];
    const parts = Array.from({ length: 70 }, () => ({
      x: W * 0.5 + (Math.random() - 0.5) * 180,
      y: H * 0.28,
      vx: (Math.random() - 0.5) * 11,
      vy: -Math.random() * 9 - 3,
      sz: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.25,
      c: colors[Math.floor(Math.random() * colors.length)]
    }));
    let frames = 0;
    function tick() {
      ctx.clearRect(0, 0, W, H);
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.28; p.rot += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.c; ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 0.65);
        ctx.restore();
      });
      if (++frames < 95) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, W, H);
    }
    tick();
  }

  // =========================================================
  // 22 KAWAII PASTEL INLINE SVGs
  // =========================================================
  function kawaiiFace(cx, cy, s) {
    const r = s || 1;
    return `
      <circle cx="${cx - 7 * r}" cy="${cy}" r="${2.1 * r}" fill="#3B3734"/>
      <circle cx="${cx + 7 * r}" cy="${cy}" r="${2.1 * r}" fill="#3B3734"/>
      <ellipse cx="${cx - 11.5 * r}" cy="${cy + 3.2 * r}" rx="${3.2 * r}" ry="${1.8 * r}" fill="#FFA6B2" opacity="0.75"/>
      <ellipse cx="${cx + 11.5 * r}" cy="${cy + 3.2 * r}" rx="${3.2 * r}" ry="${1.8 * r}" fill="#FFA6B2" opacity="0.75"/>
      <path d="M ${cx - 3.5 * r} ${cy + 3.5 * r} Q ${cx} ${cy + 7.2 * r} ${cx + 3.5 * r} ${cy + 3.5 * r}" fill="none" stroke="#3B3734" stroke-width="${1.9 * r}" stroke-linecap="round"/>
    `;
  }
  function renderCuteArt(key) {
    const S = 'stroke="#3B3734" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
    const arts = {
      pencil: `<svg viewBox="0 0 100 100"><g transform="rotate(-38 50 50)"><rect x="36" y="18" width="28" height="48" rx="6" fill="#FFD966" ${S}/><rect x="36" y="12" width="28" height="12" rx="4" fill="#FFA8B6" ${S}/><rect x="36" y="21" width="28" height="7" fill="#DCE6F2" ${S}/><polygon points="36,66 64,66 50,86" fill="#FFE6C7" ${S}/><polygon points="45,79 55,79 50,86" fill="#3B3734"/>${kawaiiFace(50,44,0.85)}</g></svg>`,
      compass: `<svg viewBox="0 0 100 100"><circle cx="50" cy="52" r="32" fill="#B8E0FF" ${S}/><circle cx="50" cy="52" r="24" fill="#FFFFFF" stroke="#3B3734" stroke-width="2"/><circle cx="50" cy="18" r="5" fill="#FFD966" ${S}/><polygon points="50,30 56,52 50,74 44,52" fill="#F27457" opacity="0.28"/>${kawaiiFace(50,52,0.9)}</svg>`,
      trophy: `<svg viewBox="0 0 100 100"><path d="M28 28 Q16 28 18 42 Q20 52 32 52" fill="none" ${S}/><path d="M72 28 Q84 28 82 42 Q80 52 68 52" fill="none" ${S}/><rect x="38" y="64" width="24" height="10" rx="3" fill="#FFD966" ${S}/><rect x="30" y="73" width="40" height="11" rx="5" fill="#F5B041" ${S}/><path d="M28 24 H72 V44 Q72 64 50 64 Q28 64 28 44 Z" fill="#FFE082" ${S}/>${kawaiiFace(50,42,0.9)}</svg>`,
      bulb: `<svg viewBox="0 0 100 100"><path d="M50 10 V17 M18 42 H11 M89 42 H82 M26 20 L21 15 M74 20 L79 15" stroke="#F5B041" stroke-width="3.4" stroke-linecap="round"/><path d="M50 20 C32 20 22 33 22 46 C22 57 31 64 36 72 H64 C69 64 78 57 78 46 C78 33 68 20 50 20 Z" fill="#FFF099" ${S}/><rect x="37" y="72" width="26" height="9" rx="4" fill="#DCE6F2" ${S}/><rect x="41" y="81" width="18" height="7" rx="3.5" fill="#C4D3E3" ${S}/>${kawaiiFace(50,47,0.95)}</svg>`,
      blocks: `<svg viewBox="0 0 100 100"><rect x="18" y="48" width="32" height="32" rx="8" fill="#A8E6CF" ${S}/><rect x="50" y="48" width="32" height="32" rx="8" fill="#B8E0FF" ${S}/><rect x="34" y="20" width="32" height="32" rx="8" fill="#FFD3B6" ${S}/>${kawaiiFace(50,35,0.72)}${kawaiiFace(34,63,0.65)}${kawaiiFace(66,63,0.65)}</svg>`,
      lens: `<svg viewBox="0 0 100 100"><line x1="62" y1="62" x2="83" y2="83" stroke="#C99A6B" stroke-width="11" stroke-linecap="round"/><line x1="62" y1="62" x2="83" y2="83" stroke="#3B3734" stroke-width="2.4" stroke-linecap="round"/><circle cx="44" cy="44" r="27" fill="#D4ECFF" ${S}/><circle cx="44" cy="44" r="20" fill="#F2F9FF"/>${kawaiiFace(44,44,0.9)}</svg>`,
      headphones: `<svg viewBox="0 0 100 100"><path d="M22 54 C22 26 78 26 78 54" fill="none" stroke="#3B3734" stroke-width="8" stroke-linecap="round"/><path d="M22 54 C22 26 78 26 78 54" fill="none" stroke="#99CCFF" stroke-width="4" stroke-linecap="round"/><rect x="14" y="46" width="16" height="28" rx="8" fill="#FFBCD1" ${S}/><rect x="70" y="46" width="16" height="28" rx="8" fill="#FFBCD1" ${S}/><circle cx="50" cy="60" r="20" fill="#FFFDF8" ${S}/>${kawaiiFace(50,59,0.8)}</svg>`,
      map: `<svg viewBox="0 0 100 100"><polygon points="16,32 39,24 61,32 84,24 84,74 61,82 39,74 16,82" fill="#D9F5E3" ${S}/><line x1="39" y1="24" x2="39" y2="74" stroke="#3B3734" stroke-width="2"/><line x1="61" y1="32" x2="61" y2="82" stroke="#3B3734" stroke-width="2"/><path d="M50 18 C39 18 33 26 33 35 C33 48 50 61 50 61 C50 61 67 48 67 35 C67 26 61 18 50 18 Z" fill="#FF8C75" ${S}/>${kawaiiFace(50,35,0.68)}</svg>`,
      mic: `<svg viewBox="0 0 100 100"><line x1="50" y1="68" x2="50" y2="82" ${S}/><line x1="34" y1="82" x2="66" y2="82" ${S}/><path d="M28 48 C28 65 72 65 72 48" fill="none" ${S}/><rect x="33" y="16" width="34" height="44" rx="17" fill="#C9B8FF" ${S}/>${kawaiiFace(50,40,0.85)}</svg>`,
      book: `<svg viewBox="0 0 100 100"><rect x="20" y="18" width="60" height="66" rx="10" fill="#B8E0FF" ${S}/><rect x="20" y="18" width="14" height="66" rx="6" fill="#7AB8F5" ${S}/><rect x="39" y="29" width="33" height="12" rx="5" fill="#FFFDF8" stroke="#3B3734" stroke-width="2"/>${kawaiiFace(55,58,0.85)}</svg>`,
      chart: `<svg viewBox="0 0 100 100"><path d="M68 42 H76 C84 42 84 62 76 62 H68" fill="none" stroke="#3B3734" stroke-width="6" stroke-linecap="round"/><path d="M68 42 H76 C84 42 84 62 76 62 H68" fill="none" stroke="#FFB8C6" stroke-width="2.6"/><rect x="20" y="30" width="50" height="50" rx="12" fill="#FFD1DC" ${S}/><rect x="29" y="45" width="8" height="14" rx="3" fill="#7AB8F5" stroke="#3B3734" stroke-width="1.6"/><rect x="41" y="39" width="8" height="20" rx="3" fill="#82E0AA" stroke="#3B3734" stroke-width="1.6"/><rect x="53" y="34" width="8" height="25" rx="3" fill="#FFD966" stroke="#3B3734" stroke-width="1.6"/>${kawaiiFace(45,67,0.72)}</svg>`,
      pie: `<svg viewBox="0 0 100 100"><path d="M22 46 Q50 18 78 46 Z" fill="#FFC1E3" ${S}/><circle cx="50" cy="24" r="6.5" fill="#F27457" ${S}/><polygon points="24,46 76,46 70,80 30,80" fill="#B8E0FF" ${S}/>${kawaiiFace(50,62,0.85)}</svg>`,
      gears: `<svg viewBox="0 0 100 100"><circle cx="40" cy="52" r="24" fill="#B5EAD7" ${S}/><circle cx="70" cy="34" r="14" fill="#FFD966" ${S}/>${kawaiiFace(40,52,0.82)}${kawaiiFace(70,34,0.48)}</svg>`,
      letter: `<svg viewBox="0 0 100 100"><rect x="14" y="26" width="72" height="50" rx="11" fill="#FFF0F3" ${S}/><path d="M16 30 L50 56 L84 30" fill="none" ${S}/><circle cx="50" cy="56" r="10" fill="#F27457" ${S}/>${kawaiiFace(50,41,0.72)}</svg>`,
      quill: `<svg viewBox="0 0 100 100"><path d="M74 16 C48 18 28 38 24 68 L20 84 L38 78 C64 74 82 52 74 16 Z" fill="#C9B8FF" ${S}/><path d="M22 82 Q44 54 68 24" fill="none" stroke="#3B3734" stroke-width="2.2" stroke-linecap="round"/>${kawaiiFace(49,49,0.8)}</svg>`,
      cloud: `<svg viewBox="0 0 100 100"><path d="M26 62 C16 62 12 52 18 44 C20 34 30 30 38 34 C44 22 62 22 68 34 C78 32 86 42 82 52 C86 60 78 66 70 66 H28 Z" fill="#DCEEFF" ${S}/><circle cx="34" cy="76" r="3.5" fill="#7AB8F5" stroke="#3B3734" stroke-width="1.6"/><circle cx="50" cy="80" r="3.5" fill="#7AB8F5" stroke="#3B3734" stroke-width="1.6"/><circle cx="66" cy="76" r="3.5" fill="#7AB8F5" stroke="#3B3734" stroke-width="1.6"/>${kawaiiFace(50,48,0.9)}</svg>`,
      chat: `<svg viewBox="0 0 100 100"><path d="M22 24 H78 C84 24 88 28 88 34 V60 C88 66 84 70 78 70 H42 L24 84 V70 H22 C16 70 12 66 12 60 V34 C12 28 16 24 22 24 Z" fill="#FFE6A7" ${S}/>${kawaiiFace(50,47,0.95)}</svg>`,
      clock: `<svg viewBox="0 0 100 100"><circle cx="28" cy="24" r="9" fill="#FFD1DC" ${S}/><circle cx="72" cy="24" r="9" fill="#FFD1DC" ${S}/><circle cx="50" cy="54" r="30" fill="#FFFDF8" ${S}/><circle cx="50" cy="54" r="24" fill="#FFF5D6"/><line x1="50" y1="36" x2="50" y2="54" ${S}/><line x1="50" y1="54" x2="62" y2="54" ${S}/>${kawaiiFace(50,62,0.72)}</svg>`,
      calc: `<svg viewBox="0 0 100 100"><rect x="22" y="14" width="56" height="72" rx="14" fill="#B8E0FF" ${S}/><rect x="31" y="23" width="38" height="19" rx="6" fill="#FFFFFF" stroke="#3B3734" stroke-width="2"/><circle cx="37" cy="54" r="5" fill="#FFD966" stroke="#3B3734" stroke-width="1.8"/><circle cx="50" cy="54" r="5" fill="#A8E6CF" stroke="#3B3734" stroke-width="1.8"/><circle cx="63" cy="54" r="5" fill="#FFA8B6" stroke="#3B3734" stroke-width="1.8"/>${kawaiiFace(50,71,0.75)}</svg>`,
      rocket: `<svg viewBox="0 0 100 100"><path d="M38 68 Q50 90 62 68 Z" fill="#FFD966" ${S}/><polygon points="28,60 18,74 34,70" fill="#F27457" ${S}/><polygon points="72,60 82,74 66,70" fill="#F27457" ${S}/><path d="M50 14 C32 28 30 54 34 70 H66 C70 54 68 28 50 14 Z" fill="#FFFFFF" ${S}/><path d="M50 14 C42 20 39 27 37 32 H63 C61 27 58 20 50 14 Z" fill="#F27457" ${S}/><circle cx="50" cy="48" r="9" fill="#B8E0FF" ${S}/>${kawaiiFace(50,61,0.6)}</svg>`,
      globe: `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="34" fill="#99D1FF" ${S}/><path d="M26 36 Q38 30 42 42 Q44 50 32 54 Q20 50 26 36 Z" fill="#9CE5BA" stroke="#3B3734" stroke-width="1.8"/><path d="M56 26 Q72 28 74 44 Q64 48 56 40 Z" fill="#9CE5BA" stroke="#3B3734" stroke-width="1.8"/>${kawaiiFace(50,52,0.85)}</svg>`,
      check: `<svg viewBox="0 0 100 100"><rect x="20" y="18" width="60" height="68" rx="14" fill="#FFFDF8" ${S}/><rect x="36" y="12" width="28" height="14" rx="6" fill="#FFD966" ${S}/><path d="M32 42 L38 48 L48 37" fill="none" stroke="#2EC27E" stroke-width="3.6" stroke-linecap="round"/><line x1="54" y1="43" x2="68" y2="43" stroke="#CBD5E1" stroke-width="4" stroke-linecap="round"/>${kawaiiFace(50,64,0.85)}</svg>`,
      gamepad: `<svg viewBox="0 0 100 100"><rect x="14" y="30" width="72" height="44" rx="22" fill="#C9B8FF" ${S}/><line x1="28" y1="52" x2="40" y2="52" stroke="#3B3734" stroke-width="4" stroke-linecap="round"/><line x1="34" y1="46" x2="34" y2="58" stroke="#3B3734" stroke-width="4" stroke-linecap="round"/><circle cx="64" cy="48" r="4" fill="#FFD966" stroke="#3B3734" stroke-width="1.6"/><circle cx="72" cy="56" r="4" fill="#FFA8B6" stroke="#3B3734" stroke-width="1.6"/>${kawaiiFace(50,54,0.58)}</svg>`
    };
    return arts[key] || arts.book;
  }

  // =========================================================
  // METADATA & DATA REFERENCES
  // =========================================================
  const MOD_META = {
    M01: { short: 'Tổng quan & Điểm', en: 'Exam Overview & Scoring', art: 'compass', tint: 'tint-sky', mins: '15p' },
    M02: { short: 'Tiêu chí Band 5–9', en: 'Band 5–9 Descriptors', art: 'trophy', tint: 'tint-butter', mins: '20p' },
    M03: { short: 'Lộ trình & Sổ lỗi', en: 'Study Plan & Error Log', art: 'check', tint: 'tint-mint', mins: '15p' },
    M04: { short: 'Ngữ pháp ăn điểm', en: 'High-Score Grammar', art: 'blocks', tint: 'tint-peach', mins: '25p' },
    M05: { short: 'Paraphrase & Hedging', en: 'Paraphrasing in Writing', art: 'bulb', tint: 'tint-butter', mins: '25p' },
    M06: { short: '30 bẫy Vietlish', en: '30 Vietlish Traps', art: 'cloud', tint: 'tint-lav', mins: '25p' },
    M07: { short: 'Chiến thuật & Bẫy', en: '6 Distractor Traps', art: 'headphones', tint: 'tint-sky', mins: '20p' },
    M08: { short: 'Part 1: Điền chi tiết', en: 'Form & Detail Filling', art: 'check', tint: 'tint-mint', mins: '25p' },
    M09: { short: 'Part 2: Bản đồ', en: 'Maps & Directions', art: 'map', tint: 'tint-peach', mins: '25p' },
    M10: { short: 'Part 3: Thảo luận', en: 'Academic Discussions', art: 'chat', tint: 'tint-butter', mins: '25p' },
    M11: { short: 'Part 4: Bài giảng', en: 'Lecture Signposting', art: 'bulb', tint: 'tint-lav', mins: '25p' },
    M12: { short: 'Giọng đọc & Mini-Test', en: 'Accents & Mini-Test', art: 'globe', tint: 'tint-sky', mins: '30p' },
    M13: { short: 'Chiến lược Reading', en: 'Reading Strategies', art: 'lens', tint: 'tint-sky', mins: '20p' },
    M14: { short: 'T/F/NG & Y/N/NG', en: 'True/False/Not Given', art: 'check', tint: 'tint-peach', mins: '25p' },
    M15: { short: 'Matching Headings', en: 'Matching Headings', art: 'book', tint: 'tint-butter', mins: '25p' },
    M16: { short: 'MCQ & Matching', en: 'Multiple Choice & Match', art: 'blocks', tint: 'tint-lav', mins: '25p' },
    M17: { short: 'Điền từ & Sơ đồ', en: 'Summary & Diagrams', art: 'gears', tint: 'tint-mint', mins: '25p' },
    M18: { short: 'Đề đọc 3 bài', en: 'Full 3-Passage Practice', art: 'rocket', tint: 'tint-sky', mins: '60p' },
    M19: { short: 'Reading GT Bổ sung', en: 'GT Reading Supplement', art: 'letter', tint: 'tint-lav', mins: '40p', gt: true },
    M20: { short: 'Khung 4 đoạn & Overview', en: '4-Para Frame & Overview', art: 'compass', tint: 'tint-sky', mins: '20p' },
    M21: { short: 'Biểu đồ Xu hướng', en: 'Trend Charts (Line/Bar)', art: 'chart', tint: 'tint-peach', mins: '25p' },
    M22: { short: 'Biểu đồ Tĩnh & Kết hợp', en: 'Static & Mixed Charts', art: 'pie', tint: 'tint-butter', mins: '25p' },
    M23: { short: 'Quy trình & Bản đồ', en: 'Process & Map Reports', art: 'gears', tint: 'tint-mint', mins: '25p' },
    M24: { short: 'Thư GT Bổ sung', en: 'GT Letter Supplement', art: 'letter', tint: 'tint-lav', mins: '30p', gt: true },
    M25: { short: 'Kho Mẫu 01–13', en: 'Task 1 Models 01–13', art: 'chart', tint: 'tint-sky', mins: '13 mẫu' },
    M26: { short: 'Kho Mẫu 14–25', en: 'Task 1 Models 14–25', art: 'pie', tint: 'tint-peach', mins: '12 mẫu' },
    M27: { short: '5 dạng & Dàn ý 5p', en: '5 Essay Types & Planning', art: 'quill', tint: 'tint-sky', mins: '20p' },
    M28: { short: 'Đoạn PEEL & Gỡ bí ý tưởng', en: 'PEEL Paragraphs & Idea Bank', art: 'cloud', tint: 'tint-butter', mins: '25p' },
    M29: { short: 'Nâng cấp Band 6→8', en: 'Band 6 → 8.5 Upgrade', art: 'rocket', tint: 'tint-mint', mins: '25p' },
    M30: { short: 'Từ vựng Chủ đề 01–10', en: 'Topic Vocab 01–10', art: 'bulb', tint: 'tint-peach', mins: '150 từ' },
    M31: { short: 'Từ vựng Chủ đề 11–20', en: 'Topic Vocab 11–20', art: 'blocks', tint: 'tint-lav', mins: '150 từ' },
    M32: { short: 'Bài luận 01–18', en: 'Model Essays 01–18', art: 'book', tint: 'tint-sky', mins: '18 bài' },
    M33: { short: 'Bài luận 19–36', en: 'Model Essays 19–36', art: 'book', tint: 'tint-mint', mins: '18 bài' },
    M34: { short: 'Bài luận 37–53', en: 'Model Essays 37–53', art: 'book', tint: 'tint-butter', mins: '17 bài' },
    M35: { short: 'Phát âm & Nhịp nói', en: 'Pronunciation & Rhythm', art: 'headphones', tint: 'tint-peach', mins: '20p' },
    M36: { short: 'Part 1: 30 Chủ đề', en: '30 Topics · 90 Q&As', art: 'chat', tint: 'tint-sky', mins: '90 Q&A' },
    M37: { short: 'Part 2: 25 Cue Cards', en: 'Story Recycling & 25 Cards', art: 'mic', tint: 'tint-lav', mins: '25 thẻ' },
    M38: { short: 'Part 3: 7 dạng câu', en: '7 Question Types · 21 Q&As', art: 'bulb', tint: 'tint-butter', mins: '21 Q&A' },
    M39: { short: 'Thành ngữ & 2 đề nói', en: '40 Idioms & 2 Mock Scripts', art: 'trophy', tint: 'tint-mint', mins: '40 cụm' },
    M40: { short: 'Đề thi thử số 1', en: 'Academic Mock Test 1', art: 'rocket', tint: 'tint-sky', mins: '2h45p' },
    M41: { short: 'Đề thi thử số 2', en: 'Academic Mock Test 2', art: 'trophy', tint: 'tint-peach', mins: '2h45p' },
    M42: { short: 'Đề GT & Ngày thi', en: 'GT Mini & Exam Checklist', art: 'clock', tint: 'tint-lav', mins: 'Checklist', gt: true }
  };

  const SHELVES = [
    { id: 'START', vi: 'Khởi đầu', en: 'Start', emoji: '👋', cls: 'tab-sky', cap: 'Tìm hiểu IELTS, đo trình độ & xây gốc vững chắc', capEn: 'IELTS 101, placement test & Band 1.0–4.5 foundation' },
    { id: 'READ', vi: 'Đọc hiểu', en: 'Read', emoji: '📖', cls: 'tab-mint', cap: 'Chiến lược đọc, 11 dạng câu hỏi & đề luyện Academic / GT', capEn: 'Reading strategy, all question types & full practice' },
    { id: 'LISTEN', vi: 'Luyện nghe', en: 'Listen', emoji: '🎧', cls: 'tab-lav', cap: '6 bẫy Distractor, Parts 1–4 & Phòng nghe 20 Audio Scripts', capEn: '6 distractor traps, Parts 1–4 & 20 multi-voice scripts' },
    { id: 'WRITE', vi: 'Viết bài', en: 'Write', emoji: '✍️', cls: 'tab-amber', cap: 'Nền tảng viết, Task 1, Task 2, gỡ bí ý tưởng, 78 mẫu & phòng viết', capEn: 'Writing foundations, Task 1, Task 2, 78 models & scanner' },
    { id: 'SPEAK', vi: 'Luyện nói', en: 'Speak', emoji: '🎙️', cls: 'tab-coral', cap: 'Phát âm, Part 1–2–3, 25 Cue Cards, thu âm & vòng quay 2026', capEn: 'Pronunciation, Parts 1–3, 25 Cue Cards & voice recorder' },
    { id: 'PLAY', vi: 'Chơi & Thi', en: 'Play', emoji: '🎮', cls: 'tab-pink', cap: '4 mini-game 60s, thẻ từ SRS, Hot 2026 & Đề thi thử Full Mock', capEn: '60s mini-games, SRS flashcards, Hot 2026 & Full Mocks' }
  ];

  const TOOLS_BY_ID = {
    preielts: { id: 'preielts', title: 'Mất gốc 1.0→4.5', en: 'Zero to Band 4.5', meta: '8 bước · Mini-quiz', art: 'compass', tint: 'tint-mint', badge: '1→4.5' },
    ielts101: { id: 'ielts101', title: 'Tìm hiểu về IELTS', en: 'IELTS 101 Quiz', meta: '10 câu thể lệ', art: 'book', tint: 'tint-sky', badge: '101' },
    diagnostic: { id: 'diagnostic', title: 'Kiểm tra trình độ', en: 'Real Placement Test', meta: '15 câu · 4 kỹ năng', art: 'check', tint: 'tint-lav', badge: 'TEST' },
    calc: { id: 'calc', title: 'Tính điểm Band', en: 'Band Calculator', meta: 'Academic & GT', art: 'calc', tint: 'tint-butter', badge: '4–9' },
    vocab: { id: 'vocab', title: 'Thẻ từ vựng SRS', en: 'SRS Flashcards', meta: '398 từ · 398 words', art: 'bulb', tint: 'tint-butter', badge: 'SRS' },
    hot: { id: 'hot', title: 'Xu hướng 2026', en: '2026 Hot Topics', meta: '10 chủ đề · Luật mới', art: 'rocket', tint: 'tint-peach', badge: 'NEW' },
    listening: { id: 'listening', title: 'Phòng luyện Nghe', en: 'Audio Script Lab', meta: '20 bài · Đa giọng TTS', art: 'headphones', tint: 'tint-lav', badge: 'TTS' },
    speaking: { id: 'speaking', title: 'Luyện Nói Part 2', en: 'Speaking Simulator', meta: '25 thẻ · Thu âm', art: 'mic', tint: 'tint-peach', badge: 'REC' },
    wheel: { id: 'game_wheel', game: 'wheel', title: 'Vòng Quay Speaking', en: '2026 Speaking Wheel', meta: '18 đề Hot + Timer', art: 'gamepad', tint: 'tint-lav', badge: 'SPIN' },
    lightning: { id: 'game_lightning', game: 'lightning', title: 'Thử thách 30s TFNG', en: '30s TFNG & Traps', meta: 'Phản xạ Đọc & Nghe', art: 'lens', tint: 'tint-mint', badge: '30S' },
    writing_pad: { id: 'writing_pad', title: 'Tập viết & Soát lỗi', en: 'Writing Pad & Scanner', meta: 'Đếm từ · Quét Vietlish', art: 'quill', tint: 'tint-peach', badge: 'SCAN' },
    writing_samples: { id: 'writing_samples', title: 'Kho 78 bài mẫu', en: 'Model Bank (T1 & T2)', meta: '25 T1 · 53 T2', art: 'chart', tint: 'tint-butter', badge: '78' }
  };

  const catalog = window.IELTS_CATALOG || { volumes: [], modules: [] };
  const vocabBank = window.IELTS_VOCAB_BANK || [];
  const sampleBank = window.IELTS_SAMPLE_BANK || { task1: [], task2: [], scripts: [], speaking: { p2: [] } };
  const diagData = window.IELTS_DIAGNOSTIC || { md: '', answerMd: '', quickQuiz: [] };
  const arcade = window.IELTS_ARCADE_2026 || { paraphrasePairs: [], vietlishSprints: [], lightningCases: [], hotTopics2026: [], updates2026: [], nudges: {}, cheatSheet: { tabs: [] }, spinTopics: [], preIeltsDeck: [] };
  const mockKeys = window.IELTS_MOCK_KEYS || {};
  const proCfg = window.IELTS_PRO_CONFIG || { bank: {}, plans: [], freeModules: [], freeHotIds: [], freeGames: [], freeVocabLimit: 140, freeTask1Limit: 9, freeTask2Limit: 18, freeScriptsLimit: 7, freeCueLimit: 9, demoCodes: ['IELTSPRO2026'] };

  // =========================================================
  // 35% FREE / 65% PRO GATE HELPERS
  // =========================================================
  function isModuleLocked(modId) { return !state.isPro && !(proCfg.freeModules || []).includes(modId); }
  function getPartialConfig(modId) { return (proCfg.partialModules && proCfg.partialModules[modId]) || null; }
  function isStepLocked(modId, card) {
    if (state.isPro) return false;
    const p = getPartialConfig(modId);
    if (!p) return false;
    if (p.mode === 'cue3') {
      const m = String(card && card.label || '').match(/Cue Card\s+(\d+)/i);
      return m ? Number(m[1]) > 3 : false;
    }
    if (p.mode === 'mock10') {
      const probe = String((card && card.label) || '') + ' ' + String((card && card.raw) || '').slice(0, 140);
      return /PHẦN\s+[BCD]|ACADEMIC READING|ACADEMIC WRITING|SPEAKING|Tự đánh giá/i.test(probe);
    }
    return false;
  }
  function isHotLocked(id) { return !state.isPro && !(proCfg.freeHotIds || []).includes(id); }
  function isGameLocked(id) { return !state.isPro && !(proCfg.freeGames || []).includes(id); }
  function isVocabLocked(idx) { return !state.isPro && idx >= (proCfg.freeVocabLimit || 140); }
  function isSampleLocked(tab, idx) { return !state.isPro && idx >= (tab === 't1' ? (proCfg.freeTask1Limit || 9) : (proCfg.freeTask2Limit || 18)); }
  function isScriptLocked(idx) { return !state.isPro && idx >= (proCfg.freeScriptsLimit || 7); }
  function isCueLocked(idx) { return !state.isPro && idx >= (proCfg.freeCueLimit || 9); }

  // =========================================================
  // HELPERS: BAND CALC, TTS, NUDGES, MARKDOWN, CHUNKER
  // =========================================================
  function rawToBand(raw, type) {
    raw = Math.max(0, Math.min(40, Number(raw) || 0));
    if (type === 'listening') {
      if (raw >= 39) return 9.0; if (raw >= 37) return 8.5; if (raw >= 35) return 8.0;
      if (raw >= 32) return 7.5; if (raw >= 30) return 7.0; if (raw >= 26) return 6.5;
      if (raw >= 23) return 6.0; if (raw >= 18) return 5.5; if (raw >= 16) return 5.0;
      if (raw >= 13) return 4.5; if (raw >= 10) return 4.0; if (raw >= 6) return 3.5;
      if (raw >= 4) return 3.0; return raw > 0 ? 2.5 : 0;
    }
    if (type === 'reading_ac') {
      if (raw >= 39) return 9.0; if (raw >= 37) return 8.5; if (raw >= 35) return 8.0;
      if (raw >= 33) return 7.5; if (raw >= 30) return 7.0; if (raw >= 27) return 6.5;
      if (raw >= 23) return 6.0; if (raw >= 19) return 5.5; if (raw >= 15) return 5.0;
      if (raw >= 13) return 4.5; if (raw >= 10) return 4.0; if (raw >= 8) return 3.5;
      if (raw >= 6) return 3.0; return raw > 0 ? 2.5 : 0;
    }
    if (raw >= 40) return 9.0; if (raw >= 39) return 8.5; if (raw >= 37) return 8.0;
    if (raw >= 36) return 7.5; if (raw >= 34) return 7.0; if (raw >= 32) return 6.5;
    if (raw >= 30) return 6.0; if (raw >= 27) return 5.5; if (raw >= 23) return 5.0;
    if (raw >= 19) return 4.5; if (raw >= 15) return 4.0; if (raw >= 12) return 3.5;
    if (raw >= 9) return 3.0; return raw > 0 ? 2.5 : 0;
  }
  function roundOverall(avg) {
    const f = Math.floor(avg), fr = avg - f;
    return fr < 0.25 ? f : (fr < 0.75 ? f + 0.5 : f + 1.0);
  }

  let speechActive = false;
  function stopSpeech() {
    speechActive = false;
    if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
  }
  function speakText(text) {
    if (!('speechSynthesis' in window)) { toast('Mở bằng Edge/Chrome để nghe giọng đọc TTS nhé!'); return; }
    stopSpeech();
    const rate = parseFloat(document.getElementById('ttsRate')?.value || '1');
    const eng = document.getElementById('ttsEngine')?.value || 'online-uk';
    const lang = eng === 'online-us' ? 'en-US' : eng === 'online-au' ? 'en-AU' : 'en-GB';
    const voices = window.speechSynthesis.getVoices() || [];
    const pick = voices.find(v => v.lang && v.lang.toLowerCase() === lang.toLowerCase())
      || voices.find(v => v.lang && v.lang.toLowerCase().startsWith('en'));
    const clean = String(text || '').replace(/\[DISTRACTOR[^\]]*\]/gi, '').replace(/\[ANSWER[^\]]*\]/gi, '').replace(/[#*_`>|]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const chunks = clean.match(/.{1,210}(\.|\?|!|$|\s)/g) || [clean];
    speechActive = true; let i = 0;
    function next() {
      if (!speechActive || i >= chunks.length) { speechActive = false; return; }
      const u = new SpeechSynthesisUtterance(chunks[i++].trim());
      u.lang = lang; u.rate = rate; if (pick) u.voice = pick;
      u.onend = next; u.onerror = next; window.speechSynthesis.speak(u);
    }
    next();
  }

  // Multi-voice dialogue playback for Listening Audio Lab (alternates pitch & voice per speaker!)
  function speakDialogue(scriptText) {
    if (!('speechSynthesis' in window)) { toast('Mở bằng Edge/Chrome để nghe giọng đọc TTS nhé!'); return; }
    stopSpeech();
    const rate = parseFloat(document.getElementById('ttsRate')?.value || '1');
    const eng = document.getElementById('ttsEngine')?.value || 'online-uk';
    const lang = eng === 'online-us' ? 'en-US' : eng === 'online-au' ? 'en-AU' : 'en-GB';
    const voices = (window.speechSynthesis.getVoices() || []).filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
    const rawLines = String(scriptText || '').replace(/\r\n/g, '\n').split('\n')
      .map(l => l.replace(/\[DISTRACTOR[^\]]*\]/gi, '').replace(/\[ANSWER[^\]]*\]/gi, '').replace(/^\s*>\s?/, '').trim())
      .filter(l => l && !/^#{1,4}\s/.test(l) && !/^---+$/.test(l));
    const speakerMap = {};
    const pitches = [0.92, 1.14, 1.0, 0.85, 1.2];
    let spkCount = 0;
    const queue = [];
    rawLines.forEach(ln => {
      const m = ln.match(/^\*{0,2}([A-Z][A-Za-z .]{1,22}):\*{0,2}\s*(.+)$/);
      let spk = 'Narrator', spoken = ln;
      if (m) { spk = m[1].trim(); spoken = m[2].trim(); }
      spoken = spoken.replace(/[#*_`]/g, '').trim();
      if (!spoken) return;
      if (speakerMap[spk] === undefined) { speakerMap[spk] = spkCount++; }
      const sIdx = speakerMap[spk];
      const parts = spoken.match(/.{1,210}(\.|\?|!|$|\s)/g) || [spoken];
      parts.forEach(p => queue.push({ text: p.trim(), sIdx }));
    });
    if (!queue.length) return speakText(scriptText);
    speechActive = true;
    let i = 0;
    function next() {
      if (!speechActive || i >= queue.length) { speechActive = false; return; }
      const it = queue[i++];
      const u = new SpeechSynthesisUtterance(it.text);
      u.lang = lang; u.rate = rate;
      u.pitch = pitches[it.sIdx % pitches.length];
      if (voices.length) u.voice = voices[it.sIdx % voices.length];
      u.onend = next; u.onerror = next;
      window.speechSynthesis.speak(u);
    }
    next();
  }

  function getCurrentNudgePoolKey() {
    const h = new Date().getHours();
    const allDone = state.daily.game && state.daily.vocab && state.daily.hot;
    return allDone ? 'celebrate'
      : (h >= 19 && !state.daily.game && !state.daily.vocab) ? ((arcade.nudges && arcade.nudges.streakRisk) ? 'streakRisk' : 'evening')
      : (h < 11) ? 'morning'
      : (h < 17) ? 'afternoon'
      : (h < 22) ? 'evening'
      : 'late';
  }
  function getCurrentNudge() {
    const key = getCurrentNudgePoolKey();
    const arr = (arcade.nudges && arcade.nudges[key]) || ['Hôm nay học nhẹ 2 phút thôi là siêu giỏi rồi! ✨'];
    return arr[state.nudgeIdx % arr.length];
  }
  function getCurrentNudgeEn() {
    const key = getCurrentNudgePoolKey();
    const arr = (arcade.nudgesEn && arcade.nudgesEn[key]) || ['Just 2 quick minutes today keeps your momentum strong!'];
    return arr[state.nudgeIdx % arr.length];
  }

  function renderMd(md, collapseVi) {
    if (!md) return '<p>Chưa có nội dung.</p>';
    const lines = String(md).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const out = []; let i = 0;
    function inline(t) {
      let s = esc(t);
      s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
      s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
      s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      return s;
    }
    while (i < lines.length) {
      const tr = lines[i].trim();
      if (!tr || tr === '<!-- PAGE_BREAK -->' || tr === '<!-- COMPACT_KEY -->') { i++; continue; }
      if (/^---+$/.test(tr)) { out.push('<hr>'); i++; continue; }
      const im = tr.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (im) {
        let src = im[2].trim();
        const fm = src.match(/Task1_Sample_\d+\.png/i);
        if (fm) src = 'assets/task1_charts/' + fm[0];
        out.push(`<img src="${esc(src)}" alt="${esc(im[1])}" loading="lazy">`);
        i++; continue;
      }
      if (collapseVi && /^\*(?:Dịch nghĩa|Bản dịch|Nghĩa tiếng Việt)[^*]*\*:/i.test(tr) && tr.length > 180) {
        out.push(`<details class="cozy-toggle mint"><summary>🇻🇳 Xem bản dịch tiếng Việt</summary><p>${inline(tr.replace(/^\*[^*]+\*:\s*/i, ''))}</p></details>`);
        i++; continue;
      }
      const hm = tr.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        const lvl = hm[1].length, txt = hm[2].trim();
        const cls = /Bẫy|Pitfalls|Vietlish|Lỗi/i.test(txt) ? 'accent-orange' : /Bản dịch|Model|Sample|Speaking|Bài mẫu|Dịch/i.test(txt) ? 'accent-green' : '';
        out.push(`<h${lvl} class="${cls}">${inline(txt)}</h${lvl}>`);
        i++; continue;
      }
      if (/^\*\*(?:Score|Điểm số|Band Score Tracker):\*\*/.test(tr)) { out.push(`<div class="score-bar">${inline(tr)}</div>`); i++; continue; }
      if (/^>\s?/.test(tr)) {
        const ql = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) { ql.push(inline(lines[i].trim().replace(/^>\s?/, ''))); i++; }
        out.push(`<blockquote>${ql.join('<br>')}</blockquote>`); continue;
      }
      if (tr.startsWith('|') && i + 1 < lines.length && /^\|?[\s:|\-]+\|?$/.test(lines[i + 1].trim()) && lines[i + 1].includes('-')) {
        const parseRow = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        const head = parseRow(lines[i]); i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(parseRow(lines[i])); i++; }
        let html = '<table><thead><tr>' + head.map(h => `<th>${inline(h)}</th>`).join('') + '</tr></thead><tbody>';
        rows.forEach(r => { html += '<tr>' + head.map((_, idx) => `<td>${inline(r[idx] || '')}</td>`).join('') + '</tr>'; });
        out.push(html + '</tbody></table>'); continue;
      }
      if (/^[-*]\s+/.test(tr)) {
        out.push('<ul>');
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) { out.push(`<li>${inline(lines[i].trim().replace(/^[-*]\s+/, ''))}</li>`); i++; }
        out.push('</ul>'); continue;
      }
      if (/^\d+\.\s+/.test(tr)) {
        out.push('<ol>');
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) { out.push(`<li>${inline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`); i++; }
        out.push('</ol>'); continue;
      }
      out.push(`<p>${inline(tr)}</p>`); i++;
    }
    return out.join('\n');
  }

  function cleanStepLabel(raw) {
    let t = String(raw || '').replace(/^#{1,4}\s*/, '').replace(/\*[^*]*\*/g, '').replace(/\([^)]*$/g, '').trim();
    t = t.replace(/\s*\([^)]{10,}\)\s*$/g, '').trim();
    if (t.length > 48) {
      const cut = t.slice(0, 48);
      const sp = cut.lastIndexOf(' ');
      t = (sp > 22 ? cut.slice(0, sp) : cut).trim() + '…';
    }
    return t || 'Nội dung';
  }

  function splitModuleIntoCards(md, modId) {
    if (!md) return [{ label: 'Giới thiệu', raw: 'Chưa có nội dung.', section: '' }];
    const cleaned = md.replace(/\r\n/g, '\n').replace(/^#\s+[^\n]+\n+(?:>\s*[^\n]+\n+)?/, '').trim();
    const h2Blocks = cleaned.split(/(?=^##\s+)/m)
      .map(b => b.replace(/^\s*(?:---+\s*)+/, '').trim())
      .filter(b => b.replace(/[-*\s>]/g, '').length > 15 && /^##\s+/m.test(b));
    const cards = [];
    const itemSplitMods = new Set(['M25','M26','M30','M31','M32','M33','M34','M36','M37','M38','M40','M41']);
    for (const blk of h2Blocks) {
      const h2Title = cleanStepLabel((blk.match(/^##\s+([^\n]+)/) || [, 'Nội dung'])[1]);
      if (itemSplitMods.has(modId) && blk.length > 2600) {
        const subRe = modId === 'M37' ? /(?=^#{3,4}\s+Cue Card\s+\d)/m
          : modId === 'M36' ? /(?=^#{3,4}\s+(?:Topic\s+\d+|\d+\.))/m
          : /(?=^###\s+)/m;
        const subs = blk.split(subRe).map(s => s.trim()).filter(s => s.replace(/[-*\s>]/g, '').length > 20);
        if (subs.length > 1) {
          subs.forEach(s => {
            if (s.length < 180 && /^###\s+Nh/.test(s)) return;
            cards.push({ label: cleanStepLabel((s.match(/^#{2,4}\s+([^\n]+)/) || [, h2Title])[1]), raw: s, section: h2Title });
          });
          continue;
        }
      }
      if (blk.length > 3200) {
        const subs = blk.split(/(?=^###\s+)/m).map(s => s.trim()).filter(s => s.replace(/[-*\s>]/g, '').length > 20);
        if (subs.length > 1) {
          subs.forEach(s => cards.push({ label: cleanStepLabel((s.match(/^#{2,3}\s+([^\n]+)/) || [, h2Title])[1]), raw: s, section: h2Title }));
          continue;
        }
      }
      cards.push({ label: h2Title, raw: blk, section: h2Title });
    }
    return cards.length ? cards : [{ label: 'Nội dung', raw: cleaned, section: '' }];
  }

  function loadVolume(volId, cb) {
    if (state.loadedVols[volId]) return cb(state.loadedVols[volId]);
    const key = 'IELTS_VOL_DATA_' + volId;
    if (window[key]) { state.loadedVols[volId] = window[key]; return cb(window[key]); }
    const sc = document.createElement('script');
    sc.src = 'data/' + volId.toLowerCase() + '.js?v=12';
    sc.onload = () => { state.loadedVols[volId] = window[key] || { modules: {}, answerKey: '' }; cb(state.loadedVols[volId]); };
    sc.onerror = () => { toast('Không tải được dữ liệu ' + volId); cb({ modules: {}, answerKey: '' }); };
    document.head.appendChild(sc);
  }

  function extractModuleAnswer(volAnsMd, modId) {
    if (!volAnsMd) return '';
    const re = new RegExp(`^##\\s+(?:Module\\s+)?${modId}\\b`, 'im');
    const lines = volAnsMd.replace(/\r\n/g, '\n').split('\n');
    let start = -1;
    for (let i = 0; i < lines.length; i++) { if (re.test(lines[i])) { start = i; break; } }
    if (start === -1) return volAnsMd.length < 22000 ? volAnsMd : '';
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
      if (/^##\s+(?:Module\s+)?M\d{2}\b/i.test(lines[i])) { end = i; break; }
    }
    return lines.slice(start, end).join('\n');
  }

  // SRS helpers
  function getDueVocabCount() {
    const now = Date.now();
    return vocabBank.filter(v => {
      const rec = state.srs[v.en];
      return rec && rec.nextDue <= now;
    }).length;
  }

  // =========================================================
  // TOP CHROME & MODALS
  // =========================================================
  function updateChrome() {
    const done = Object.keys(state.doneModules).filter(k => state.doneModules[k]).length;
    document.getElementById('progressCount').textContent = `${done}/${catalog.modules.length || 42}`;
    document.getElementById('streakNum').textContent = state.streak || 1;
    document.getElementById('xpNum').textContent = state.xp || 0;
    document.getElementById('homeBtn').classList.toggle('hidden', state.view === 'home');
    const sfxState = document.getElementById('sfxState');
    if (sfxState) sfxState.textContent = state.sfxOn ? 'ON' : 'OFF';
    const proMenuState = document.getElementById('proMenuState');
    if (proMenuState) proMenuState.textContent = state.isPro ? (PAYWALL_ENABLED ? 'PRO ✓' : '100%') : 'FREE';
    const proBtn = document.getElementById('proPillBtn');
    const proTxt = document.getElementById('proPillText');
    if (proBtn && proTxt) {
      proBtn.classList.toggle('hidden', !PAYWALL_ENABLED || state.isPro);
      proBtn.classList.toggle('unlocked', state.isPro);
      proTxt.textContent = state.isPro ? 'PRO ✓' : 'Nâng cấp · PRO';
    }
  }
  function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
  function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

  function renderDots(total, cur) {
    const maxDots = 9;
    let start = 0, end = total;
    if (total > maxDots) {
      start = Math.max(0, cur - 4);
      end = Math.min(total, start + maxDots);
      if (end - start < maxDots) start = Math.max(0, end - maxDots);
    }
    let html = '';
    for (let i = start; i < end; i++) {
      html += `<button type="button" class="${i === cur ? 'dot active' : (i < cur ? 'dot visited' : 'dot')}" data-dot="${i}" aria-label="Bước ${i + 1}"></button>`;
    }
    return `<div class="dots-row">${html}</div>${total > maxDots ? `<span class="dot-count">${cur + 1}/${total}</span>` : ''}`;
  }
  function bindDots(c, cb) { c.querySelectorAll('[data-dot]').forEach(d => { d.onclick = () => { playSfx('pop'); cb(Number(d.dataset.dot)); }; }); }

  // =========================================================
  // VIEW 1: LIVELY HOME SCREEN ("IELTS With Me")
  // =========================================================
  function renderHome() {
    clearTimers(); stopSpeech(); ensureTodayStreak();
    state.view = 'home';
    window.scrollTo(0, 0);
    updateChrome();
    const root = document.getElementById('appRoot');
    const curShelf = SHELVES.find(s => s.id === state.shelf) || SHELVES[0];

    function renderSectionHead(tag, vi, en) {
      return `<h2 class="shelf-heading">${tag ? `<span class="sec-tag">${esc(tag)}</span>` : ''}${vi} <small>· ${esc(en)}</small></h2>`;
    }
    function renderToolCard(t) {
      if (!t) return '';
      if (t.game) {
        const lk = isGameLocked(t.game);
        return `
          <div class="cute-card ${lk ? 'locked' : ''}" data-game="${t.game}">
            <span class="card-badge ${lk ? 'pro' : 'hot'}">${lk ? '🔒 PRO' : esc(t.badge)}</span>
            <div class="card-art-bubble ${t.tint}">${renderCuteArt(t.art)}</div>
            <div>
              <div class="cute-card-title">${esc(t.title)}</div>
              <div class="cute-card-en">${esc(t.en || '')}</div>
              <div class="cute-card-meta">${esc(t.meta)}</div>
            </div>
          </div>`;
      }
      return `
        <div class="cute-card" data-tool="${t.id}">
          <span class="card-badge ${t.badge === 'FUN' || t.badge === 'NEW' ? 'hot' : 'tool'}">${esc(t.badge)}</span>
          <div class="card-art-bubble ${t.tint}">${renderCuteArt(t.art)}</div>
          <div>
            <div class="cute-card-title">${esc(t.title)}</div>
            <div class="cute-card-en">${esc(t.en || '')}</div>
            <div class="cute-card-meta">${esc(t.meta)}</div>
          </div>
        </div>`;
    }
    function modsByIds(ids) {
      return ids.map(id => catalog.modules.find(m => m.id === id)).filter(Boolean);
    }

    let bodyHtml = '';
    if (state.shelf === 'START') {
      const likedMods = catalog.modules.filter(m => state.liked[m.id]);
      const startTools = [TOOLS_BY_ID.preielts, TOOLS_BY_ID.ielts101, TOOLS_BY_ID.diagnostic, TOOLS_BY_ID.calc];
      const overviewMods = modsByIds(['M01', 'M02', 'M03']);
      bodyHtml = `
        <section class="shelf-section">
          ${renderSectionHead('BƯỚC 1', '🚀 Khởi động nhanh', 'Getting Started')}
          <div class="cute-grid">${startTools.map(renderToolCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('BƯỚC 2', '🗺️ Tổng quan kỳ thi &amp; Lộ trình', 'Overview & Roadmap')}
          <div class="cute-grid">${overviewMods.map(renderModCard).join('')}</div>
        </section>
        ${likedMods.length ? `
          <section class="shelf-section">
            ${renderSectionHead('ĐÃ LƯU', '❤️ Bài học yêu thích', `Saved Favorites (${likedMods.length})`)}
            <div class="cute-grid">${likedMods.map(renderModCard).join('')}</div>
          </section>
        ` : ''}
      `;
    } else if (state.shelf === 'READ') {
      bodyHtml = `
        <section class="shelf-section">
          ${renderSectionHead('A · CHIẾN LƯỢC', '🧭 Kỹ thuật Đọc &amp; Paraphrase', 'Strategy & Paraphrasing')}
          <div class="cute-grid">${modsByIds(['M13']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('B · DẠNG CÂU HỎI', '🧩 Chinh phục 11 dạng bài Đọc', 'All Question Types')}
          <div class="cute-grid">${modsByIds(['M14', 'M15', 'M16', 'M17']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('C · LUYỆN ĐỀ', '📖 Đề Đọc trọn bộ &amp; Phản xạ nhanh', 'Full Practice & Drill')}
          <div class="cute-grid">${modsByIds(['M18', 'M19']).map(renderModCard).join('')}${renderToolCard(TOOLS_BY_ID.lightning)}</div>
        </section>
      `;
    } else if (state.shelf === 'LISTEN') {
      bodyHtml = `
        <section class="shelf-section">
          ${renderSectionHead('A · BẪY &amp; CHIẾN THUẬT', '🎯 Kiến trúc bài Nghe &amp; 6 Bẫy', 'Format & 6 Distractor Traps')}
          <div class="cute-grid">${modsByIds(['M07']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('B · PARTS 1–4', '🎧 Chinh phục từng phần bài Nghe', 'Parts 1–4 Breakdown')}
          <div class="cute-grid">${modsByIds(['M08', 'M09', 'M10', 'M11']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('C · PHÒNG NGHE', '🌍 Luyện giọng đọc &amp; Audio Scripts', 'Accents & Audio Lab')}
          <div class="cute-grid">${modsByIds(['M12']).map(renderModCard).join('')}${renderToolCard(TOOLS_BY_ID.listening)}</div>
        </section>
      `;
    } else if (state.shelf === 'WRITE') {
      bodyHtml = `
        <section class="shelf-section">
          ${renderSectionHead('A · NỀN TẢNG VIẾT', '🧱 Paraphrase, Ngữ pháp &amp; 30 Lỗi Vietlish', 'Writing Foundations')}
          <div class="cute-grid">${modsByIds(['M05', 'M04', 'M06', 'M02']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('B · TASK 1', '📊 Biểu đồ, Quy trình, Bản đồ &amp; 25 Mẫu', 'Writing Task 1 (7)')}
          <div class="cute-grid">${modsByIds(['M20', 'M21', 'M22', 'M23', 'M24', 'M25', 'M26']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('C · TASK 2', '✍️ Dạng đề, Xây đoạn PEEL, Gỡ bí ý tưởng &amp; 53 Bài luận', 'Writing Task 2 (8)')}
          <div class="cute-grid">${modsByIds(['M27', 'M28', 'M29', 'M30', 'M31', 'M32', 'M33', 'M34']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('D · THỰC HÀNH', '🛠️ Phòng tập viết &amp; Tra cứu bài mẫu', 'Writing Studio & Tools')}
          <div class="cute-grid">${renderToolCard(TOOLS_BY_ID.writing_pad)}${renderToolCard(TOOLS_BY_ID.writing_samples)}</div>
        </section>
      `;
    } else if (state.shelf === 'SPEAK') {
      bodyHtml = `
        <section class="shelf-section">
          ${renderSectionHead('A · NỀN TẢNG NÓI', '🗣️ Phát âm, Trôi chảy &amp; Tiêu chí chấm', 'Pronunciation & Criteria')}
          <div class="cute-grid">${modsByIds(['M35', 'M02']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('B · PARTS 1–2–3', '💬 Giao tiếp, 25 Cue Cards &amp; Thành ngữ', 'Parts 1–3 & Idioms')}
          <div class="cute-grid">${modsByIds(['M36', 'M37', 'M38', 'M39']).map(renderModCard).join('')}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('C · PHÒNG NÓI', '🎙️ Thu âm Part 2 &amp; Vòng quay 2026', 'Speaking Practice Tools')}
          <div class="cute-grid">${renderToolCard(TOOLS_BY_ID.speaking)}${renderToolCard(TOOLS_BY_ID.wheel)}</div>
        </section>
      `;
    } else if (state.shelf === 'PLAY') {
      bodyHtml = `
        ${renderArcadeGridHtml()}
        <section class="shelf-section">
          ${renderSectionHead('B · ÔN NHANH', '🧠 Thẻ từ SRS &amp; Xu hướng Hot 2026', 'Vocab SRS & 2026 Updates')}
          <div class="cute-grid">${renderToolCard(TOOLS_BY_ID.vocab)}${renderToolCard(TOOLS_BY_ID.hot)}</div>
        </section>
        <section class="shelf-section">
          ${renderSectionHead('C · THI THỬ', '🏆 Đề thi thử Full 4 kỹ năng &amp; Ngày thi', 'Full Mock Tests (3)')}
          <div class="cute-grid">${modsByIds(['M40', 'M41', 'M42']).map(renderModCard).join('')}</div>
        </section>
      `;
    } else {
      const mods = catalog.modules.filter(m => m.volId === state.shelf);
      bodyHtml = `
        <section class="shelf-section">
          <h2 class="shelf-heading">${curShelf.emoji} ${esc(curShelf.vi)} <small>· ${esc(curShelf.en)} (${mods.length})</small></h2>
          <div class="cute-grid">${mods.map(renderModCard).join('')}</div>
        </section>
      `;
    }

    const doneDaily = [state.daily.game, state.daily.vocab, state.daily.hot].filter(Boolean).length;
    root.innerHTML = `
      <section class="hero-cozy">
        <div class="hero-title-row">
          <div class="hero-mascot">${renderCuteArt('pencil')}</div>
          <h1>IELTS With Me</h1>
        </div>
        <p class="hero-sub">Tự học IELTS thông minh từ Band 1.0 → 9.0<span class="hero-sub-en">Smart IELTS Self-Study · Band 1.0 → 9.0</span></p>

        <div class="daily-bar-mini">
          <button type="button" class="dbm-left" id="nextNudgeBtn" title="Chạm để đổi câu nhắc · Tap for next tip">
            <span class="dbm-bulb">💡</span>
            <span class="dbm-text">${esc(getCurrentNudge())}</span>
          </button>
          <button type="button" class="dbm-toggle" id="toggleMissionsBtn">🎯 Nhiệm vụ ${doneDaily}/3 · Missions ${state.missionsOpen ? '▴' : '▾'}</button>
        </div>

        ${state.missionsOpen ? `
          <div class="missions-drawer">
            <div class="missions-card">
              <div class="missions-head">
                <span>${getLevelTitle()} · 🔥 Streak ${state.streak} ngày</span>
                <span class="xp-tag">Bonus +100 XP</span>
              </div>
              <p class="nudge-en" style="margin:0 0 8px">${esc(getCurrentNudgeEn())}</p>
              <button type="button" class="mission-item ${state.daily.game ? 'done' : ''}" data-mgo="arcade">
                <span>${state.daily.game ? '✅' : '⚡'} Chơi 1 ván Mini-Game · Play 1 Game</span><span class="m-xp">+25 XP</span>
              </button>
              <button type="button" class="mission-item ${state.daily.vocab ? 'done' : ''}" data-mgo="vocab">
                <span>${state.daily.vocab ? '✅' : '🧠'} Ôn thẻ từ vựng SRS · Review Vocab</span><span class="m-xp">+10 XP</span>
              </button>
              <button type="button" class="mission-item ${state.daily.hot ? 'done' : ''}" data-mgo="hot">
                <span>${state.daily.hot ? '✅' : '🔥'} Đọc 1 chủ đề Hot 2026 · Read Topic</span><span class="m-xp">+20 XP</span>
              </button>
              <div class="nudge-actions" style="margin-top:8px">
                <button type="button" class="mini-link" id="nextNudgeDrawerBtn">Đổi câu nhắc · Next 💬</button>
                <button type="button" class="mini-link" id="quickRemindBtn">Đặt giờ nhắc · Remind ⏰</button>
              </div>
            </div>
          </div>
        ` : ''}

        <div class="shelf-tabs" role="tablist">
          ${SHELVES.map(s => `
            <button type="button" class="shelf-pill ${s.cls || ''} ${state.shelf === s.id ? 'active' : ''}" data-shelf="${s.id}">
              <span class="pill-emo">${s.emoji}</span>
              <span class="pill-stack">
                <span class="pill-vi">${esc(s.vi)}</span>
                <span class="pill-en">${esc(s.en)}</span>
              </span>
            </button>
          `).join('')}
        </div>
        <div class="shelf-caption">${esc(curShelf.cap)}<span class="en-sub">${esc(curShelf.capEn)}</span></div>
      </section>
      ${bodyHtml}
    `;

    document.getElementById('nextNudgeBtn').onclick = () => { playSfx('pop'); state.nudgeIdx++; renderHome(); };
    document.getElementById('toggleMissionsBtn').onclick = () => { playSfx('pop'); state.missionsOpen = !state.missionsOpen; renderHome(); };
    const nnd = document.getElementById('nextNudgeDrawerBtn');
    if (nnd) nnd.onclick = () => { playSfx('pop'); state.nudgeIdx++; renderHome(); };
    const qr = document.getElementById('quickRemindBtn');
    if (qr) qr.onclick = () => { playSfx('pop'); openReminderModal(); };
    root.querySelectorAll('[data-mgo]').forEach(b => { b.onclick = () => { playSfx('pop'); openTool(b.dataset.mgo); }; });
    root.querySelectorAll('[data-shelf]').forEach(b => { b.onclick = () => { playSfx('pop'); state.shelf = b.dataset.shelf; renderHome(); }; });
    root.querySelectorAll('[data-tool]').forEach(c => { c.onclick = () => { playSfx('pop'); openTool(c.dataset.tool); }; });
    root.querySelectorAll('[data-game]').forEach(c => {
      c.onclick = () => {
        playSfx('pop');
        if (isGameLocked(c.dataset.game)) return openProModal('Mở khóa toàn bộ 4 mini-game 60 giây (Thử Thách 30s TTS & Vòng Quay Speaking 2026)');
        state.arcadeGame = c.dataset.game; openTool('arcade', true);
      };
    });
    root.querySelectorAll('[data-ht]').forEach(c => {
      c.onclick = () => {
        playSfx('pop');
        if (isHotLocked(c.dataset.ht)) return openProModal('Mở khóa trọn bộ 10 chủ đề dự đoán IELTS Hot 2026');
        state.activeHotId = c.dataset.ht; openTool('hot', true);
      };
    });
    bindModCards(root);
  }

  function renderModCard(m) {
    const meta = MOD_META[m.id] || { short: m.title, art: 'book', tint: 'tint-sky', mins: '20p' };
    const isDone = !!state.doneModules[m.id];
    const isLiked = !!state.liked[m.id];
    const locked = isModuleLocked(m.id);
    const partial = !state.isPro ? getPartialConfig(m.id) : null;
    const isHotFree = !locked && (proCfg.hotFreeModules || []).includes(m.id);
    const badgeCls = locked ? 'pro' : isDone ? 'done' : partial ? 'trial' : isHotFree ? 'hot' : meta.gt ? 'gt' : 'new';
    const badgeTxt = locked ? '🔒 PRO' : isDone ? 'DONE' : partial ? `🎁 ${partial.badge}` : isHotFree ? '🔥 HOT' : meta.gt ? 'GT' : 'NEW';
    return `
      <div class="cute-card ${locked ? 'locked' : ''}" data-mod="${m.id}" data-vol="${m.volId}">
        <span class="card-badge ${badgeCls}">${badgeTxt}</span>
        <button class="heart-btn ${isLiked ? 'liked' : ''}" type="button" data-heart="${m.id}" aria-label="Yêu thích">${isLiked ? '♥' : '♡'}</button>
        <div class="card-art-bubble ${meta.tint}">${renderCuteArt(meta.art)}</div>
        <div>
          <div class="cute-card-title">${esc(meta.short)}</div>
          ${meta.en ? `<div class="cute-card-en">${esc(meta.en)}</div>` : ''}
          <div class="cute-card-meta">${esc(m.id)} · ${esc(meta.mins)}</div>
        </div>
      </div>
    `;
  }
  function bindModCards(container) {
    container.querySelectorAll('[data-heart]').forEach(hb => {
      hb.onclick = (e) => {
        e.stopPropagation();
        playSfx('pop');
        const id = hb.dataset.heart;
        state.liked[id] = !state.liked[id];
        persist();
        hb.classList.toggle('liked', state.liked[id]);
        hb.textContent = state.liked[id] ? '♥' : '♡';
        toast(state.liked[id] ? 'Đã thả tim lưu bài!' : 'Đã bỏ tim');
      };
    });
    container.querySelectorAll('[data-mod]').forEach(card => {
      card.onclick = () => { playSfx('pop'); openModule(card.dataset.mod, card.dataset.vol, 0); };
    });
  }

  // =========================================================
  // VIEW 2: ARCADE — 4 LIVELY 60-SECOND MINI-GAMES
  // =========================================================
  function renderArcadeGridHtml() {
    const games = [
      { id: 'match', title: 'Ghép Paraphrase 60s', en: 'Speed Paraphrase Match', meta: '45 cặp đồng nghĩa · Best ' + (state.bestMatch || 0), art: 'bulb', tint: 'tint-sky', badge: '60S' },
      { id: 'vietlish', title: 'Săn Bẫy Vietlish', en: 'Vietlish Trap Sprint', meta: '30 câu Band 6 → 8.5', art: 'lens', tint: 'tint-peach', badge: 'SPRINT' },
      { id: 'lightning', title: 'Thử Thách 30s', en: '30s TFNG & Audio Traps', meta: 'TFNG & Listening Distractor', art: 'headphones', tint: 'tint-mint', badge: 'TTS' },
      { id: 'wheel', title: 'Vòng Quay Speaking', en: '2026 Speaking Wheel', meta: '18 đề Hot 2026 + Timer', art: 'gamepad', tint: 'tint-lav', badge: 'SPIN' }
    ];
    return `
      <section class="shelf-section">
        <h2 class="shelf-heading"><span class="sec-tag">A · MINI-GAME</span>🎮 Chơi Nhanh 60 Giây <small>· 60-Second IELTS Arcade</small></h2>
        <div class="cute-grid">
          ${games.map(g => {
            const lk = isGameLocked(g.id);
            const trialTxt = !state.isPro ? (g.id === 'lightning' ? `THỬ ${proCfg.freeLightningLimit || 3} CÂU` : g.id === 'wheel' ? `${proCfg.freeWheelSpinsPerDay || 2} LƯỢT/NGÀY` : '') : '';
            const bCls = lk ? 'pro' : trialTxt ? 'trial' : 'hot';
            const bTxt = lk ? '🔒 PRO' : (trialTxt || esc(g.badge));
            return `
            <div class="cute-card ${lk ? 'locked' : ''}" data-game="${g.id}">
              <span class="card-badge ${bCls}">${bTxt}</span>
              <div class="card-art-bubble ${g.tint}">${renderCuteArt(g.art)}</div>
              <div>
                <div class="cute-card-title">${esc(g.title)}</div>
                <div class="cute-card-en">${esc(g.en)}</div>
                <div class="cute-card-meta">${esc(g.meta)}</div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderArcade() {
    const root = document.getElementById('appRoot');
    if (!state.arcadeGame) {
      root.innerHTML = `<div class="tool-hero"><div class="card-art-bubble tint-lav" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('gamepad')}</div><h2>Arcade IELTS 60 Giây <span class="en-sub">60-Second IELTS Arcade</span></h2><p>Chơi 1 ván siêu nhanh mỗi khi rảnh · Play a quick round anytime to lock in Band 8+ habits!</p></div>${renderArcadeGridHtml()}`;
      root.querySelectorAll('[data-game]').forEach(c => {
        c.onclick = () => {
          playSfx('pop');
          if (isGameLocked(c.dataset.game)) return openProModal('Mở khóa toàn bộ 4 mini-game 60 giây (Thử Thách 30s TTS & Vòng Quay Speaking 2026)');
          state.arcadeGame = c.dataset.game; renderArcade(); window.scrollTo({ top: 0, behavior: 'smooth' });
        };
      });
      return;
    }
    if (state.arcadeGame === 'match') runMatchGame();
    else if (state.arcadeGame === 'vietlish') runVietlishSprint();
    else if (state.arcadeGame === 'lightning') runLightningGame();
    else if (state.arcadeGame === 'wheel') runSpeakingWheel();
  }

  // Game 1: Speed Paraphrase Match (60s)
  function runMatchGame() {
    clearTimers();
    const root = document.getElementById('appRoot');
    let timeLeft = 60, score = 0, combo = 0, sel = null, wavePairs = [], matchedIds = new Set();

    function nextWave() {
      matchedIds = new Set(); sel = null;
      const pool = (arcade.paraphrasePairs || []).slice().sort(() => Math.random() - 0.5).slice(0, 5);
      wavePairs = pool.map((p, idx) => ({ id: idx, a: p.a, b: p.b, vi: p.vi }));
    }

    function paint() {
      const left = wavePairs.slice().sort((x, y) => x.a.localeCompare(y.a));
      const right = wavePairs.slice().sort((x, y) => x.b.localeCompare(y.b));
      root.innerHTML = `
        <div class="tool-stage">
          <div class="stepper-toolbar">
            <button class="pill-btn" id="gBack" type="button">← Chọn game · Games</button>
            <span class="step-kicker amber">⚡ Ghép Paraphrase 60s · Match</span>
          </div>
          <div class="step-card">
            <div class="game-hud">
              <span class="hud-pill timer" id="mTime">⏱ ${timeLeft}s</span>
              <span class="hud-pill score">⭐ ${score} cặp · pairs</span>
              <span class="hud-pill ${combo >= 2 ? 'combo' : ''}">🔥 Combo x${Math.max(1, combo)}</span>
            </div>
            <p style="text-align:center;font-size:13.5px;font-weight:700;color:var(--muted);margin:0 0 12px">Chạm 1 cụm thường (kem) + 1 cụm Band 8 (xanh) đồng nghĩa!<span class="en-sub">Tap 1 everyday phrase (cream) + 1 Band 8 synonym (blue)!</span></p>
            <div class="match-grid">
              <div class="match-col">${left.map(p => `<button type="button" class="match-tile ${matchedIds.has(p.id) ? 'matched' : ''} ${sel && sel.side === 'a' && sel.id === p.id ? 'selected' : ''}" data-side="a" data-id="${p.id}" ${matchedIds.has(p.id) ? 'disabled' : ''}>${esc(p.a)}</button>`).join('')}</div>
              <div class="match-col">${right.map(p => `<button type="button" class="match-tile b-side ${matchedIds.has(p.id) ? 'matched' : ''} ${sel && sel.side === 'b' && sel.id === p.id ? 'selected' : ''}" data-side="b" data-id="${p.id}" ${matchedIds.has(p.id) ? 'disabled' : ''}>${esc(p.b)}</button>`).join('')}</div>
            </div>
          </div>
        </div>
      `;
      document.getElementById('gBack').onclick = () => { clearTimers(); state.arcadeGame = null; renderArcade(); };
      root.querySelectorAll('.match-tile:not(:disabled)').forEach(btn => {
        btn.onclick = () => {
          const side = btn.dataset.side, id = Number(btn.dataset.id);
          if (!sel || sel.side === side) { playSfx('pop'); sel = { side, id }; paint(); return; }
          if (sel.id === id) {
            matchedIds.add(id); score++; combo++; sel = null;
            playSfx('correct');
            const p = wavePairs.find(x => x.id === id);
            if (p) toast(`✓ ${p.a} = ${p.b} (${p.vi})`);
            if (matchedIds.size === wavePairs.length) nextWave();
            paint();
          } else {
            combo = 0; sel = null;
            playSfx('wrong');
            btn.classList.add('wrong');
            setTimeout(paint, 260);
          }
        };
      });
    }

    function finish() {
      clearTimers();
      playSfx('win');
      if (score > (state.bestMatch || 0)) { state.bestMatch = score; persist(); }
      awardXp(Math.max(15, score * 4), `Ghép được ${score} cặp!`);
      completeMission('game');
      if (score >= 5) launchConfetti();
      root.innerHTML = `<div class="tool-stage"><div class="step-card" style="text-align:center">
        <div class="card-art-bubble tint-butter">${renderCuteArt('trophy')}</div>
        <h2 style="margin:6px 0;font-weight:900">Hết 60 giây! · Time's Up! 🎉</h2>
        <div class="calc-badge-circle"><strong>${score}</strong><span>Cặp · Pairs</span></div>
        <p style="font-weight:700;color:var(--muted)">Kỷ lục · Best: <strong>${state.bestMatch} cặp</strong></p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <button class="cta-pill" id="mReplay">Chơi lại · Play Again →</button>
          <button class="pill-btn" id="mBack">Chọn game · Games</button>
        </div>
      </div></div>`;
      document.getElementById('mReplay').onclick = runMatchGame;
      document.getElementById('mBack').onclick = () => { state.arcadeGame = null; renderArcade(); };
    }

    nextWave(); paint();
    state.gameTimer = setInterval(() => {
      timeLeft--;
      const el = document.getElementById('mTime');
      if (el) el.textContent = `⏱ ${timeLeft}s`;
      if (timeLeft <= 0) finish();
    }, 1000);
  }

  // Game 2: Vietlish Trap Sprint (10 fast Qs)
  function runVietlishSprint() {
    const root = document.getElementById('appRoot');
    const qs = (arcade.vietlishSprints || []).slice().sort(() => Math.random() - 0.5).slice(0, 10);
    let idx = 0, score = 0, combo = 0, picked = null;

    function paint() {
      if (idx >= qs.length) {
        playSfx('win');
        awardXp(20 + score * 3, `Bắt trọn ${score}/${qs.length} bẫy!`);
        completeMission('game');
        if (score >= 7) launchConfetti();
        root.innerHTML = `<div class="tool-stage"><div class="step-card" style="text-align:center">
          <div class="card-art-bubble tint-mint">${renderCuteArt('trophy')}</div>
          <h2>Săn Bẫy Xong! · Sprint Done! 🕵️</h2>
          <div class="calc-badge-circle"><strong>${score}/${qs.length}</strong><span>Đúng · Correct</span></div>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button class="cta-pill" id="vReplay">Chơi bộ mới · New Set →</button>
            <button class="pill-btn" id="vBack">Chọn game · Games</button>
          </div>
        </div></div>`;
        document.getElementById('vReplay').onclick = runVietlishSprint;
        document.getElementById('vBack').onclick = () => { state.arcadeGame = null; renderArcade(); };
        return;
      }
      const q = qs[idx];
      const answered = picked !== null;
      root.innerHTML = `<div class="tool-stage">
        <div class="stepper-toolbar">
          <button class="pill-btn" id="vExit" type="button">← Chọn game · Games</button>
          <span class="step-kicker coral">🕵️ Săn Bẫy Vietlish · ${idx + 1}/${qs.length}</span>
        </div>
        <div class="step-card">
          <div class="game-hud">
            <span class="hud-pill score">⭐ ${score}/${qs.length}</span>
            <span class="hud-pill ${combo >= 2 ? 'combo' : ''}">🔥 Combo x${Math.max(1, combo)}</span>
            <span class="hud-pill">🎯 ${esc(q.bad)}</span>
          </div>
          <h3 style="font-size:18px;font-weight:900;margin:8px 0 12px">${esc(q.q)}${q.qEn ? `<span class="en-sub">${esc(q.qEn)}</span>` : ''}</h3>
          ${q.opts.map((o, oi) => {
            let cls = 'quiz-choice';
            if (answered) { if (oi === q.a) cls += ' correct'; else if (oi === picked) cls += ' wrong'; }
            return `<button type="button" class="${cls}" data-vo="${oi}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`;
          }).join('')}
          ${answered ? `<div class="why-box ${picked === q.a ? '' : 'bad'}">💡 <strong>Vì sao +1.5 Band? · Why:</strong> ${esc(q.why)}${q.whyEn ? `<span class="en-sub">${esc(q.whyEn)}</span>` : ''}</div>` : ''}
          <div class="stepper-footer">
            <div class="dots-nav">${renderDots(qs.length, idx)}</div>
            <button class="cta-pill" id="vNext" ${answered ? '' : 'disabled style="opacity:.45"'}>${idx === qs.length - 1 ? 'Xem điểm · Score 🎉' : 'Câu tiếp · Next →'}</button>
          </div>
        </div>
      </div>`;
      document.getElementById('vExit').onclick = () => { state.arcadeGame = null; renderArcade(); };
      root.querySelectorAll('[data-vo]').forEach(b => {
        b.onclick = () => {
          picked = Number(b.dataset.vo);
          if (picked === q.a) { score++; combo++; playSfx('correct'); }
          else { combo = 0; playSfx('wrong'); }
          paint();
        };
      });
      document.getElementById('vNext').onclick = () => { idx++; picked = null; paint(); };
    }
    paint();
  }

  // Game 3: Lightning 30s (TFNG + Listening Distractor TTS!)
  function runLightningGame() {
    const root = document.getElementById('appRoot');
    const freeLimit = proCfg.freeLightningLimit || 3;
    const isTrial = !state.isPro;
    const totalLimit = isTrial ? freeLimit : 8;
    const qs = (arcade.lightningCases || []).slice().sort(() => Math.random() - 0.5).slice(0, totalLimit);
    let idx = 0, score = 0, picked = null;

    function paint() {
      if (idx >= qs.length) {
        stopSpeech(); playSfx('win');
        awardXp((isTrial ? 10 : 20) + score * 4, `Vượt ${score}/${qs.length} bẫy!`);
        completeMission('game');
        if (score >= Math.ceil(qs.length * 0.75)) launchConfetti();
        if (isTrial) {
          root.innerHTML = `<div class="tool-stage"><div class="step-card" style="text-align:center">
            <div class="card-art-bubble tint-sky">${renderCuteArt('headphones')}</div>
            <h2 style="margin:6px 0;font-weight:900">Bạn vừa né xuất sắc ${score}/${qs.length} bẫy! · Great Job! 🎉</h2>
            <div class="calc-badge-circle"><strong>${score}/${qs.length}</strong><span>Thử · Trial</span></div>
            <div class="lock-panel" style="margin-top:12px">
              <div style="font-size:26px;margin-bottom:4px">👑</div>
              <p style="color:var(--ink);font-weight:800;margin:0 0 12px">Bạn đã xong ${freeLimit} câu dùng thử! Nâng cấp PRO để mở đủ 20 tình huống TFNG &amp; Listening Distractor TTS không giới hạn.<span class="en-sub">Free ${freeLimit}-question trial complete! Unlock all 20 TFNG &amp; Audio Trap cases with PRO.</span></p>
              <button class="cta-pill" id="lUnlockBtn" type="button">👑 Mở khóa PRO · Unlock PRO</button>
            </div>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:10px">
              <button class="pill-btn" id="lBack">← Chọn game · Games</button>
            </div>
          </div></div>`;
          document.getElementById('lUnlockBtn').onclick = () => openProModal('Mở khóa trọn bộ 20 tình huống Thử Thách 30s (TFNG & Listening Distractor TTS)!');
          document.getElementById('lBack').onclick = () => { state.arcadeGame = null; renderArcade(); };
          return;
        }
        root.innerHTML = `<div class="tool-stage"><div class="step-card" style="text-align:center">
          <div class="card-art-bubble tint-sky">${renderCuteArt('headphones')}</div>
          <h2>Hoàn thành Thử Thách 30s! · All Done! 🎯</h2>
          <div class="calc-badge-circle"><strong>${score}/${qs.length}</strong><span>Đúng · Correct</span></div>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button class="cta-pill" id="lReplay">Thử bộ khác · Play Again →</button>
            <button class="pill-btn" id="lBack">Chọn game · Games</button>
          </div>
        </div></div>`;
        document.getElementById('lReplay').onclick = runLightningGame;
        document.getElementById('lBack').onclick = () => { state.arcadeGame = null; renderArcade(); };
        return;
      }
      const q = qs[idx];
      const answered = picked !== null;
      root.innerHTML = `<div class="tool-stage">
        <div class="stepper-toolbar">
          <button class="pill-btn" id="lExit" type="button">← Chọn game · Games</button>
          <span class="step-kicker mint">🎯 ${esc(q.kind)} · ${idx + 1}/${qs.length}${isTrial ? ' (Thử · Trial)' : ''}</span>
        </div>
        <div class="step-card">
          ${q.tts ? `<button class="cta-pill sm" id="lPlayBtn" type="button" style="margin-bottom:12px">🔊 Nghe hội thoại · Play Audio (TTS)</button>` : ''}
          <blockquote style="background:var(--cream);border-left:4px solid var(--sky);padding:12px 15px;border-radius:14px;margin:0 0 12px;font-weight:700">${esc(q.text)}${q.textEn ? `<span class="en-sub">${esc(q.textEn)}</span>` : ''}</blockquote>
          <h3 style="font-size:17.5px;font-weight:900;margin:8px 0 10px">${esc(q.q)}</h3>
          ${q.opts.map((o, oi) => {
            let cls = 'quiz-choice';
            if (answered) { if (oi === q.a) cls += ' correct'; else if (oi === picked) cls += ' wrong'; }
            return `<button type="button" class="${cls}" data-lo="${oi}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`;
          }).join('')}
          ${answered ? `<div class="why-box ${picked === q.a ? '' : 'bad'}">💡 ${esc(q.why)}${q.whyEn ? `<span class="en-sub">${esc(q.whyEn)}</span>` : ''}</div>` : ''}
          ${answered && q.tts ? `<details class="cozy-toggle mint"><summary>👀 Xem lời thoại · Audio Transcript</summary><p style="font-weight:700">${esc(q.tts)}</p></details>` : ''}
          <div class="stepper-footer">
            <div class="dots-nav">${renderDots(qs.length, idx)}</div>
            <button class="cta-pill" id="lNext" ${answered ? '' : 'disabled style="opacity:.45"'}>${idx === qs.length - 1 ? 'Xem điểm · Score 🎉' : 'Tiếp theo · Next →'}</button>
          </div>
        </div>
      </div>`;
      document.getElementById('lExit').onclick = () => { stopSpeech(); state.arcadeGame = null; renderArcade(); };
      const lp = document.getElementById('lPlayBtn');
      if (lp) lp.onclick = () => speakText(q.tts);
      root.querySelectorAll('[data-lo]').forEach(b => {
        b.onclick = () => { picked = Number(b.dataset.lo); if (picked === q.a) { score++; playSfx('correct'); } else playSfx('wrong'); paint(); };
      });
      document.getElementById('lNext').onclick = () => { stopSpeech(); idx++; picked = null; paint(); };
    }
    paint();
  }

  // Game 4: Animated Speaking Spin Wheel (2026 Hot Topics!)
  function runSpeakingWheel() {
    clearTimers();
    const root = document.getElementById('appRoot');
    const items = arcade.spinTopics || [];
    const n = items.length || 1;
    const seg = 360 / n;

    function buildWheelSvg() {
      let paths = '';
      for (let i = 0; i < n; i++) {
        const a0 = (i * seg - 90) * Math.PI / 180;
        const a1 = ((i + 1) * seg - 90) * Math.PI / 180;
        const x0 = 150 + 144 * Math.cos(a0), y0 = 150 + 144 * Math.sin(a0);
        const x1 = 150 + 144 * Math.cos(a1), y1 = 150 + 144 * Math.sin(a1);
        const mid = ((i + 0.5) * seg - 90) * Math.PI / 180;
        const tx = 150 + 104 * Math.cos(mid), ty = 150 + 104 * Math.sin(mid);
        paths += `<path d="M150,150 L${x0.toFixed(1)},${y0.toFixed(1)} A144,144 0 0,1 ${x1.toFixed(1)},${y1.toFixed(1)} Z" fill="${items[i].color}" stroke="#FFFFFF" stroke-width="2"/>`;
        paths += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="11" font-weight="800" fill="#252836">${i + 1}</text>`;
      }
      return `<svg class="wheel-svg" id="wheelSvg" viewBox="0 0 300 300" style="transform:rotate(${state.wheelAngle}deg)">${paths}<circle cx="150" cy="150" r="24" fill="#252836"/><text x="150" y="151" text-anchor="middle" dominant-baseline="middle" font-size="12" font-weight="900" fill="#FFFFFF">GO</text></svg>`;
    }

    ensureTodayStreak();
    const maxSpins = proCfg.freeWheelSpinsPerDay || 2;
    const usedSpins = state.wheelSpinsToday.count || 0;
    const leftSpins = Math.max(0, maxSpins - usedSpins);
    const pick = state.wheelPick;
    root.innerHTML = `<div class="tool-stage">
      <div class="stepper-toolbar">
        <button class="pill-btn" id="wExit" type="button">← Chọn game · Games</button>
        <span class="step-kicker">🎰 Vòng Quay Speaking · Wheel 2026</span>
      </div>
      <div class="step-card" style="text-align:center">
        ${!state.isPro ? `<div style="margin-bottom:20px"><span class="hud-pill ${leftSpins > 0 ? 'score' : 'timer'}" id="wheelQuotaPill">🎁 Còn ${leftSpins}/${maxSpins} lượt miễn phí hôm nay · Free spins left</span></div>` : ''}
        <div class="wheel-wrap">
          <div class="wheel-pointer"></div>
          ${buildWheelSvg()}
        </div>
        <button class="cta-pill" id="spinBtn" type="button">${state.wheelSpinning ? 'Đang quay · Spinning…' : (!state.isPro && leftSpins <= 0 ? '👑 Mở PRO để quay tiếp · Unlock PRO' : '🎰 Quay đề · Spin Now!')}</button>
        ${pick ? `
          <div style="margin-top:18px;padding:16px;border-radius:20px;background:var(--sky-soft);border:1.5px solid #C7E2FF;animation:popIn .25s ease">
            <span class="step-kicker amber">${esc(pick.part)}</span>
            <h3 style="font-size:19px;font-weight:900;margin:8px 0">${esc(pick.prompt)}</h3>
            <div class="kw-chips">${pick.kw.map(k => `<span class="kw-chip">✨ ${esc(k)}</span>`).join('')}</div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px">
              <button class="pill-btn dark" id="wSpeakQ" type="button">🔊 Nghe câu hỏi · Listen</button>
              <button class="pill-btn" id="wTimerBtn" type="button">⏱ Tập nói 45s · Timer</button>
            </div>
            <div id="wTimerOut" style="font-size:20px;font-weight:900;color:var(--coral);margin-top:8px"></div>
          </div>
        ` : '<p style="margin-top:14px;color:var(--muted);font-weight:700">Bấm quay để nhận 1 câu hỏi IELTS 2026 + 3 từ khóa Band 8!<span class="en-sub">Spin for a random 2026 prompt + 3 Band 8 keywords!</span></p>'}
      </div>
    </div>`;

    document.getElementById('wExit').onclick = () => { clearTimers(); state.arcadeGame = null; renderArcade(); };
    document.getElementById('spinBtn').onclick = () => {
      if (state.wheelSpinning) return;
      ensureTodayStreak();
      if (!state.isPro && (state.wheelSpinsToday.count || 0) >= maxSpins) {
        playSfx('pop');
        return openProModal('Bạn đã dùng hết 2 lượt quay miễn phí hôm nay! Nâng cấp PRO để quay không giới hạn 18 chủ đề Speaking Hot 2026.');
      }
      if (!state.isPro) {
        state.wheelSpinsToday.count = (state.wheelSpinsToday.count || 0) + 1;
        persist();
      }
      state.wheelSpinning = true;
      playSfx('spin');
      const winIdx = Math.floor(Math.random() * n);
      const targetAngle = 360 * 5 + (360 - (winIdx + 0.5) * seg);
      state.wheelAngle = Math.ceil(state.wheelAngle / 360) * 360 + targetAngle;
      const svg = document.getElementById('wheelSvg');
      if (svg) svg.style.transform = `rotate(${state.wheelAngle}deg)`;
      setTimeout(() => {
        state.wheelSpinning = false;
        state.wheelPick = items[winIdx];
        awardXp(15, 'Quay trúng đề mới!');
        completeMission('game');
        renderArcade();
      }, 3900);
    };
    if (pick) {
      document.getElementById('wSpeakQ').onclick = () => speakText(pick.prompt);
      document.getElementById('wTimerBtn').onclick = () => {
        clearTimers(); let rem = 45;
        const out = document.getElementById('wTimerOut');
        out.textContent = `⏱ ${rem}s`;
        state.gameTimer = setInterval(() => {
          rem--; if (out) out.textContent = `⏱ ${rem}s`;
          if (rem <= 0) { clearTimers(); playSfx('win'); toast('Xuất sắc! Hết 45 giây nói tự tin 🎉'); }
        }, 1000);
      };
    }
  }

  // =========================================================
  // VIEW 3: HOT 2026 HUB (TREND PACKS + 2026 EXAM UPDATES)
  // =========================================================
  function renderHotGridHtml() {
    return `
      <section class="shelf-section">
        <h2 class="shelf-heading">🚀 Cập Nhật Thi IELTS 2026 <small>· 2026 Exam Updates</small></h2>
        <div class="updates-grid">
          ${(arcade.updates2026 || []).map(u => `
            <div class="update-card">
              <strong>${u.emoji} ${esc(u.title)}</strong>
              ${u.titleEn ? `<span class="update-en">${esc(u.titleEn)}</span>` : ''}
              <p>${esc(u.text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')}</p>
              ${u.textEn ? `<p class="en-sub" style="margin-top:4px">${esc(u.textEn).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')}</p>` : ''}
            </div>
          `).join('')}
        </div>
      </section>
      <section class="shelf-section">
        <h2 class="shelf-heading">🔥 10 Chủ Đề Dự Đoán Hot 2026 <small>· Trending Forecast Topics</small></h2>
        <div class="cute-grid">
          ${(arcade.hotTopics2026 || []).map(ht => {
            const lk = isHotLocked(ht.id);
            return `
            <div class="cute-card ${lk ? 'locked' : ''}" data-ht="${ht.id}">
              <span class="card-badge ${lk ? 'pro' : 'hot'}">${lk ? '🔒 PRO' : esc(ht.tag.split('·')[0].trim())}</span>
              <div class="card-art-bubble ${ht.tint}">${ht.emoji}</div>
              <div>
                <div class="cute-card-title">${esc(ht.title)}</div>
                ${ht.titleEn ? `<div class="cute-card-en">${esc(ht.titleEn)}</div>` : ''}
                <div class="cute-card-meta">3 ideas · 4 colls · Thesis · P3</div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderHotHub() {
    const root = document.getElementById('appRoot');
    if (state.activeHotId) {
      const ht = (arcade.hotTopics2026 || []).find(x => x.id === state.activeHotId);
      if (ht) {
        if (!state.daily.hot) awardXp(20, 'Khám phá Hot 2026!');
        completeMission('hot');
        root.innerHTML = `<div class="tool-stage">
          <div class="stepper-toolbar">
            <button class="pill-btn" id="htBack" type="button">← Kho Hot 2026 · Back</button>
            <span class="step-kicker coral">${esc(ht.tag)}</span>
          </div>
          <div class="step-card">
            <div class="step-card-header">
              <div class="step-header-left">
                <div class="step-mini-art ${ht.tint}" style="font-size:28px">${ht.emoji}</div>
                <div>
                  <h2 class="step-mod-title">${esc(ht.title)}</h2>
                  <div class="step-mod-sub">${ht.titleEn ? esc(ht.titleEn) + ' · ' : ''}Band 8.0+ Quick Idea Pack</div>
                </div>
              </div>
            </div>
            <h3 style="margin:6px 0 8px">💡 3 Ý tưởng sắc bén · Key Ideas</h3>
            <ul style="margin-top:0">${ht.ideas.map((i, idx) => `<li style="margin:6px 0;font-weight:700">${esc(i)}${ht.ideasEn && ht.ideasEn[idx] ? `<span class="en-sub">${esc(ht.ideasEn[idx])}</span>` : ''}</li>`).join('')}</ul>
            <h3 style="margin:14px 0 8px">✨ 4 Collocations ăn điểm · Tap to Listen</h3>
            <div style="display:grid;gap:8px">
              ${ht.colls.map((c, idx) => `
                <button type="button" class="mission-item" data-hc="${idx}">
                  <span><strong>${esc(c.en)}</strong> <small style="color:var(--muted)">${esc(c.ipa)}</small> — ${esc(c.vi)}</span>
                  <span style="color:var(--sky)">🔊</span>
                </button>
              `).join('')}
            </div>
            <h3 style="margin:16px 0 6px">✍️ Task 2 Thesis mẫu · Model Thesis</h3>
            <blockquote style="background:var(--sky-soft);border-left:4px solid var(--sky);padding:11px 14px;border-radius:14px;margin:0;font-weight:700">${esc(ht.thesis)}</blockquote>
            <h3 style="margin:16px 0 6px">🎙️ Speaking Part 3 Q&amp;A · Model Answer</h3>
            <div style="background:var(--mint-soft);border:1.5px solid #B7EED1;padding:12px 15px;border-radius:16px">
              <div style="font-weight:900;margin-bottom:4px">Q: ${esc(ht.p3q)}</div>
              <div style="font-weight:600;margin-bottom:8px">A: "${esc(ht.p3a)}"</div>
              <button class="pill-btn dark" id="htSpeakP3" type="button" style="height:34px;font-size:12.5px">🔊 Nghe mẫu · Listen to Model</button>
            </div>
          </div>
        </div>`;
        document.getElementById('htBack').onclick = () => { state.activeHotId = null; renderHotHub(); };
        root.querySelectorAll('[data-hc]').forEach(b => { b.onclick = () => speakText(ht.colls[Number(b.dataset.hc)].en); });
        document.getElementById('htSpeakP3').onclick = () => speakText(ht.p3a);
        return;
      }
    }
    root.innerHTML = `<div class="tool-hero"><div class="card-art-bubble tint-peach" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('rocket')}</div><h2>IELTS Hot 2026 Hub</h2><p>Chủ đề mới nhất + cập nhật luật thi · Trending topics &amp; 2026 exam rules!</p></div>${renderHotGridHtml()}`;
    root.querySelectorAll('[data-ht]').forEach(c => {
      c.onclick = () => {
        playSfx('pop');
        if (isHotLocked(c.dataset.ht)) return openProModal('Mở khóa trọn bộ 10 chủ đề dự đoán IELTS Hot 2026');
        state.activeHotId = c.dataset.ht; renderHotHub(); window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });
  }

  // =========================================================
  // VIEW 4: STEPPER CARD READER (ALL 42 MODULES)
  // =========================================================
  function openModule(modId, volId, startStep) {
    if (isModuleLocked(modId)) {
      const meta = MOD_META[modId] || { short: modId };
      openProModal(`Mở khóa ${modId} · ${meta.short} cùng toàn bộ 27 modules PRO (Full Mock Tests, 25 Task 1, 53 Task 2, Speaking Part 2/3)`);
      return;
    }
    clearTimers(); stopSpeech();
    state.view = 'module'; state.activeModId = modId; state.activeVolId = volId;
    state.stepIdx = startStep || 0; state.fullMode = false;
    window.scrollTo(0, 0);
    updateChrome();
    const root = document.getElementById('appRoot');
    root.innerHTML = '<div class="loading-cozy">Đang mở thẻ bài xinh…</div>';
    loadVolume(volId, (volData) => {
      const md = (volData.modules && volData.modules[modId]) || '';
      const cards = splitModuleIntoCards(md, modId);
      const ansMd = extractModuleAnswer(volData.answerKey || '', modId);
      renderModuleView(modId, volId, md, cards, ansMd);
    });
  }

  function enhanceInlinePractice(container, modId, ansMd) {
    if (!container) return;
    let mode = '';
    const nodes = container.querySelectorAll('h2, h3, h4, p, li');
    nodes.forEach((el, idx) => {
      const tag = el.tagName;
      const txt = (el.textContent || '').trim();
      if (tag === 'H2' || tag === 'H3' || tag === 'H4') {
        if (/YES\s*\/\s*NO\s*\/\s*NOT\s*GIVEN/i.test(txt)) mode = 'yn';
        else if (/TRUE\s*\/\s*FALSE\s*\/\s*NOT\s*GIVEN/i.test(txt)) mode = 'tf';
        else mode = '';
        return;
      }
      if (el.closest('table') || el.closest('blockquote') || txt.length < 18 || txt.length > 360) return;
      let opts = null;
      if (/\bA\.\s+.+\bB\.\s+.+\bC\.\s+/.test(txt)) {
        opts = /\bD\.\s+/.test(txt) ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C'];
      } else if ((mode === 'tf' || /TRUE\s*\/\s*FALSE\s*\/\s*NOT\s*GIVEN/i.test(txt)) && /^(?:\d+[.)]\s+|Q\d+|Nhận định|Statement)/i.test(txt)) {
        opts = ['TRUE', 'FALSE', 'NOT GIVEN'];
      } else if ((mode === 'yn' || /YES\s*\/\s*NO\s*\/\s*NOT\s*GIVEN/i.test(txt)) && /^(?:\d+[.)]\s+|Q\d+|Nhận định|Statement)/i.test(txt)) {
        opts = ['YES', 'NO', 'NOT GIVEN'];
      }
      if (!opts) return;
      const pickKey = `${modId}_${state.stepIdx}_${idx}`;
      const row = document.createElement('div');
      row.className = 'inline-pick-row';
      opts.forEach(opt => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'inline-pick-btn' + (state.inlinePicks[pickKey] === opt ? ' picked' : '');
        b.textContent = opt;
        b.onclick = () => {
          state.inlinePicks[pickKey] = opt;
          playSfx('pop');
          row.querySelectorAll('.inline-pick-btn').forEach(x => x.classList.toggle('picked', x === b));
          if (ansMd && !row.querySelector('.inline-ans-hint')) {
            const h = document.createElement('button');
            h.type = 'button';
            h.className = 'mini-link inline-ans-hint';
            h.textContent = '💡 Đối chiếu đáp án';
            h.onclick = () => {
              const btn = document.getElementById('openAnsBtn');
              if (btn) btn.click();
            };
            row.appendChild(h);
          }
        };
        row.appendChild(b);
      });
      el.appendChild(row);
    });
  }

  function renderLessonVisual(modId) {
    if (modId === 'M09') {
      return `<div class="lesson-visual-box">
        <svg viewBox="0 0 640 270" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Listening Map Example">
          <rect width="640" height="270" rx="16" fill="#F2FBF6"/>
          <!-- Roads -->
          <rect x="292" y="18" width="44" height="234" fill="#E5E7EB"/>
          <rect x="44" y="124" width="552" height="38" fill="#E5E7EB"/>
          <line x1="314" y1="22" x2="314" y2="248" stroke="#FFFFFF" stroke-width="2.5" stroke-dasharray="10,8"/>
          <line x1="48" y1="143" x2="592" y2="143" stroke="#FFFFFF" stroke-width="2.5" stroke-dasharray="10,8"/>
          <!-- Compass -->
          <g transform="translate(592,42)">
            <circle r="24" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
            <polygon points="0,-16 5,0 0,-3 -5,0" fill="#F27457"/>
            <text y="-18" text-anchor="middle" font-size="9" font-weight="900" fill="#B84228">N</text>
            <text y="22" text-anchor="middle" font-size="8" font-weight="800" fill="#64748B">S</text>
            <text x="17" y="3" text-anchor="middle" font-size="8" font-weight="800" fill="#64748B">E</text>
            <text x="-17" y="3" text-anchor="middle" font-size="8" font-weight="800" fill="#64748B">W</text>
          </g>
          <!-- Library -->
          <rect x="74" y="178" width="180" height="62" rx="12" fill="#DCEEFF" stroke="#3B9EFF" stroke-width="2"/>
          <text x="164" y="205" text-anchor="middle" font-size="14" font-weight="900" fill="#1968B5">📚 Library</text>
          <text x="164" y="223" text-anchor="middle" font-size="10.5" font-weight="700" fill="#3B6E9C">go straight past</text>
          <!-- Central Lake -->
          <ellipse cx="470" cy="70" rx="88" ry="38" fill="#B8E0FF" stroke="#3B9EFF" stroke-width="2"/>
          <text x="470" y="74" text-anchor="middle" font-size="13.5" font-weight="900" fill="#1968B5">💧 Central Lake</text>
          <!-- Café (Target) -->
          <rect x="378" y="176" width="164" height="62" rx="12" fill="#FFE6C7" stroke="#F27457" stroke-width="2.5"/>
          <text x="460" y="203" text-anchor="middle" font-size="14" font-weight="900" fill="#B84228">☕ Café (Answer!)</text>
          <text x="460" y="222" text-anchor="middle" font-size="10.5" font-weight="800" fill="#9A341E">opposite the lake</text>
          <!-- Sports Hall -->
          <rect x="74" y="34" width="180" height="68" rx="12" fill="#E9E0FF" stroke="#8B5CF6" stroke-width="2"/>
          <text x="164" y="64" text-anchor="middle" font-size="13.5" font-weight="900" fill="#5D33C5">🏟️ Sports Hall</text>
          <text x="164" y="83" text-anchor="middle" font-size="10.5" font-weight="700" fill="#6D48D4">north-west corner</text>
          <!-- Route arrow -->
          <defs><marker id="m09Arr" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#F27457"/></marker></defs>
          <path d="M314,242 L314,143 L452,143 L452,172" fill="none" stroke="#F27457" stroke-width="4" stroke-dasharray="8,5" marker-end="url(#m09Arr)"/>
          <rect x="256" y="242" width="116" height="22" rx="11" fill="#252836"/>
          <text x="314" y="257" text-anchor="middle" font-size="10.5" font-weight="800" fill="#FFFFFF">▲ South Entrance</text>
          <rect x="334" y="109" width="106" height="20" rx="10" fill="#F27457"/>
          <text x="387" y="123" text-anchor="middle" font-size="10" font-weight="800" fill="#FFFFFF">take the first right</text>
        </svg>
        <div class="lesson-visual-cap">🗺️ Minh họa trực quan bẫy định hướng Listening Part 2 · Trace compass + landmarks step by step!</div>
      </div>`;
    }
    if (modId === 'M17') {
      return `<div class="lesson-visual-box">
        <svg viewBox="0 0 640 250" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Reading Wind Turbine Diagram">
          <rect width="640" height="250" rx="16" fill="#F0F7FF"/>
          <!-- Ground -->
          <rect x="0" y="198" width="640" height="52" rx="0" fill="#D9F5E3"/>
          <line x1="0" y1="198" x2="640" y2="198" stroke="#2EC27E" stroke-width="2.5"/>
          <!-- Wind arrows -->
          <path d="M52,72 L138,72 M38,98 L128,98 M60,124 L138,124" stroke="#3B9EFF" stroke-width="3" stroke-linecap="round"/>
          <polygon points="138,67 148,72 138,77" fill="#3B9EFF"/>
          <polygon points="128,93 138,98 128,103" fill="#3B9EFF"/>
          <polygon points="138,119 148,124 138,129" fill="#3B9EFF"/>
          <text x="86" y="56" text-anchor="middle" font-size="12" font-weight="900" fill="#1968B5">💨 Wind</text>
          <!-- Tower -->
          <polygon points="244,198 256,88 274,88 286,198" fill="#E2E8F0" stroke="#475569" stroke-width="2"/>
          <!-- Nacelle housing -->
          <rect x="234" y="66" width="128" height="36" rx="10" fill="#FFFFFF" stroke="#334155" stroke-width="2.2"/>
          <!-- Blades -->
          <path d="M234,84 C210,32 195,24 198,84 Z" fill="#FFFFFF" stroke="#334155" stroke-width="2"/>
          <path d="M234,84 C205,132 212,162 238,96 Z" fill="#FFFFFF" stroke="#334155" stroke-width="2"/>
          <circle cx="234" cy="84" r="9" fill="#FFD966" stroke="#334155" stroke-width="2"/>
          <!-- Gearbox & Generator inside nacelle -->
          <rect x="256" y="74" width="34" height="20" rx="4" fill="#FFD966" stroke="#92400E" stroke-width="1.5"/>
          <rect x="302" y="73" width="44" height="22" rx="4" fill="#A8E6CF" stroke="#166534" stroke-width="1.5"/>
          <line x1="243" y1="84" x2="256" y2="84" stroke="#334155" stroke-width="3"/>
          <line x1="290" y1="84" x2="302" y2="84" stroke="#334155" stroke-width="3"/>
          <!-- Underground cable -->
          <path d="M268,198 L268,224 L478,224" fill="none" stroke="#F27457" stroke-width="4" stroke-dasharray="7,5"/>
          <rect x="480" y="206" width="120" height="34" rx="10" fill="#FFE6C7" stroke="#F27457" stroke-width="2"/>
          <text x="540" y="227" text-anchor="middle" font-size="11.5" font-weight="900" fill="#B84228">⚡ Power Grid</text>
          <!-- Callout badges -->
          <g font-size="11" font-weight="800">
            <line x1="198" y1="36" x2="150" y2="28" stroke="#64748B" stroke-width="1.5"/>
            <rect x="36" y="14" width="142" height="28" rx="14" fill="#FFFFFF" stroke="#3B9EFF" stroke-width="1.6"/>
            <text x="107" y="32" text-anchor="middle" fill="#1968B5">① Rotor Blades</text>
            <line x1="273" y1="66" x2="306" y2="32" stroke="#64748B" stroke-width="1.5"/>
            <rect x="278" y="14" width="146" height="28" rx="14" fill="#FFF8DC" stroke="#F5B041" stroke-width="1.6"/>
            <text x="351" y="32" text-anchor="middle" fill="#7C5200">② Gearbox (speed)</text>
            <line x1="346" y1="84" x2="438" y2="96" stroke="#64748B" stroke-width="1.5"/>
            <rect x="438" y="80" width="176" height="32" rx="14" fill="#EAFBF2" stroke="#2EC27E" stroke-width="1.6"/>
            <text x="526" y="100" text-anchor="middle" fill="#166534">③ Generator (electricity)</text>
            <rect x="302" y="156" width="184" height="30" rx="14" fill="#FFF1EB" stroke="#F27457" stroke-width="1.6"/>
            <text x="394" y="175" text-anchor="middle" fill="#B84228">④ Underground Cable</text>
          </g>
        </svg>
        <div class="lesson-visual-cap">⚙️ Mẫu sơ đồ kỹ thuật Reading Diagram Labelling · Track arrows ① → ④ &amp; check word limits!</div>
      </div>`;
    }
    if (modId === 'M23') {
      return `<div class="lesson-visual-box">
        <svg viewBox="0 0 640 278" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Task 1 Process and Map Visual">
          <rect width="640" height="278" rx="16" fill="#FFFDF8"/>
          <!-- Top: Man-made Process Flow -->
          <rect x="16" y="14" width="608" height="104" rx="14" fill="#F0F7FF" stroke="#CBE4FF" stroke-width="1.5"/>
          <text x="32" y="36" font-size="12" font-weight="900" fill="#1968B5">1. PROCESS (Man-Made → Passive Voice: is / are + V3)</text>
          <g font-size="11" font-weight="800" text-anchor="middle">
            <rect x="30" y="50" width="96" height="50" rx="12" fill="#FFFFFF" stroke="#3B9EFF" stroke-width="1.8"/>
            <text x="78" y="72" fill="#1968B5">1. Beans</text><text x="78" y="88" fill="#64748B">are harvested</text>
            <text x="137" y="80" font-size="16" fill="#F27457">→</text>
            <rect x="148" y="50" width="96" height="50" rx="12" fill="#FFFFFF" stroke="#3B9EFF" stroke-width="1.8"/>
            <text x="196" y="72" fill="#1968B5">2. Sorted</text><text x="196" y="88" fill="#64748B">&amp; dried</text>
            <text x="255" y="80" font-size="16" fill="#F27457">→</text>
            <rect x="266" y="50" width="96" height="50" rx="12" fill="#FFF8DC" stroke="#F5B041" stroke-width="1.8"/>
            <text x="314" y="72" fill="#7C5200">3. Roasted</text><text x="314" y="88" fill="#64748B">at 200°C</text>
            <text x="373" y="80" font-size="16" fill="#F27457">→</text>
            <rect x="384" y="50" width="96" height="50" rx="12" fill="#EAFBF2" stroke="#2EC27E" stroke-width="1.8"/>
            <text x="432" y="72" fill="#166534">4. Ground</text><text x="432" y="88" fill="#64748B">into powder</text>
            <text x="491" y="80" font-size="16" fill="#F27457">→</text>
            <rect x="502" y="50" width="106" height="50" rx="12" fill="#FFF1EB" stroke="#F27457" stroke-width="1.8"/>
            <text x="555" y="72" fill="#B84228">5. Packaged</text><text x="555" y="88" fill="#64748B">&amp; shipped</text>
          </g>
          <!-- Bottom: Map Transformation -->
          <rect x="16" y="132" width="608" height="132" rx="14" fill="#F3EEFF" stroke="#DDD0FF" stroke-width="1.5"/>
          <text x="32" y="154" font-size="12" font-weight="900" fill="#5D33C5">2. MAP CHANGE (1995 → 2025: demolished · converted into · constructed)</text>
          <!-- Before 1995 -->
          <rect x="34" y="166" width="236" height="84" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.8"/>
          <text x="152" y="183" text-anchor="middle" font-size="11" font-weight="900" fill="#64748B">1995 (BEFORE)</text>
          <rect x="46" y="191" width="96" height="46" rx="8" fill="#FEF3C7" stroke="#F5B041"/>
          <text x="94" y="218" text-anchor="middle" font-size="11" font-weight="800" fill="#7C5200">🌾 Farmland</text>
          <rect x="156" y="191" width="102" height="46" rx="8" fill="#E2E8F0" stroke="#64748B"/>
          <text x="207" y="218" text-anchor="middle" font-size="11" font-weight="800" fill="#334155">🏭 Old Factory</text>
          <!-- Arrow -->
          <text x="320" y="214" text-anchor="middle" font-size="24" font-weight="900" fill="#8B5CF6">⇒</text>
          <!-- After 2025 -->
          <rect x="370" y="166" width="236" height="84" rx="12" fill="#FFFFFF" stroke="#8B5CF6" stroke-width="1.8"/>
          <text x="488" y="183" text-anchor="middle" font-size="11" font-weight="900" fill="#5D33C5">2025 (AFTER)</text>
          <rect x="382" y="191" width="96" height="46" rx="8" fill="#DCEEFF" stroke="#3B9EFF"/>
          <text x="430" y="218" text-anchor="middle" font-size="11" font-weight="800" fill="#1968B5">🏠 Housing</text>
          <rect x="492" y="191" width="102" height="46" rx="8" fill="#D9F5E3" stroke="#2EC27E"/>
          <text x="543" y="218" text-anchor="middle" font-size="11" font-weight="800" fill="#166534">🌳 Green Park</text>
        </svg>
        <div class="lesson-visual-cap">🔄 Khung trực quan Task 1 Process &amp; Maps · Passive Voice &amp; Transformation Verbs!</div>
      </div>`;
    }
    return '';
  }

  function renderModuleView(modId, volId, fullMd, cards, ansMd) {
    const root = document.getElementById('appRoot');
    const meta = MOD_META[modId] || { short: modId, art: 'book', tint: 'tint-sky', mins: '' };
    const isDone = !!state.doneModules[modId];
    const total = cards.length;
    state.stepIdx = Math.max(0, Math.min(total - 1, state.stepIdx));
    const cur = cards[state.stepIdx];
    const isLast = state.stepIdx === total - 1;
    const partial = !state.isPro ? getPartialConfig(modId) : null;
    const stepLocked = isStepLocked(modId, cur);
    const kickerCls = /Bẫy|Tự đánh giá|Pitfalls|Checklist/i.test(cur.label) ? 'coral'
      : /Mẫu|Model|Sample|Cue Card|Essay|Speaking/i.test(cur.label) ? 'mint'
      : /Ngôn ngữ|Language|Từ vựng/i.test(cur.label) ? 'amber' : '';
    const qc = (arcade.moduleQuickChecks && arcade.moduleQuickChecks[modId]) || null;
    const showQc = !state.fullMode && !stepLocked && !!qc && state.stepIdx === Math.min(1, total - 1);
    const qcStateKey = `${modId}_qc_pick`;

    root.innerHTML = `
      <div class="stepper-shell">
        <div class="stepper-toolbar">
          <div class="st-group">
            <div class="jump-wrap">
              <button class="pill-btn dark" id="jumpBtn" type="button"><span>🧭</span> <span>Bước ${state.stepIdx + 1}/${total} · Step ▾</span></button>
              <div id="jumpMenu" class="jump-menu hidden">
                ${cards.map((c, idx) => `<button type="button" class="jump-item ${idx === state.stepIdx ? 'active' : ''}" data-j="${idx}"><span class="jump-num">${idx + 1}</span><span>${isStepLocked(modId, c) ? '🔒 ' : ''}${esc(c.label)}</span></button>`).join('')}
              </div>
            </div>
            <button class="pill-btn" id="readAloudBtn" type="button">🔊 Đọc · Read</button>
            <button class="pill-btn" id="toggleFullBtn" type="button">${state.fullMode ? '🃏 Dạng thẻ · Cards' : '📄 Toàn bài · Full'}</button>
          </div>
          <div class="st-group">
            ${mockKeys[modId] ? `<button class="pill-btn cheat-pill" id="openGraderBtn" type="button">${partial && partial.mode === 'mock10' ? '✅ Tự chấm (10c) · Grade' : '✅ Tự chấm · Grade'}</button>` : ''}
            ${ansMd ? `<button class="pill-btn" id="openAnsBtn" type="button">${partial && partial.mode === 'mock10' ? '🔒 Đáp án · Key' : '💡 Đáp án · Key'}</button>` : ''}
            <button class="pill-btn ${isDone ? 'dark' : ''}" id="markDoneBtn" type="button">${isDone ? '✓ Đã xong · Done' : '☐ Xong · Done'}</button>
          </div>
        </div>
        <article class="step-card">
          <div class="step-card-header">
            <div class="step-header-left">
              <div class="step-mini-art ${meta.tint}">${renderCuteArt(meta.art)}</div>
              <div>
                <span class="step-kicker ${kickerCls}">${esc(modId)} · ${state.fullMode ? 'Toàn bài · Full' : `Bước ${state.stepIdx + 1}/${total}`}</span>
                <h2 class="step-mod-title">${esc(meta.short)}${meta.en ? ` <span class="en-inline">· ${esc(meta.en)}</span>` : ''}</h2>
                <div class="step-mod-sub">${esc(cur.label)}</div>
              </div>
            </div>
          </div>
          ${stepLocked ? `
            <div class="lock-panel">
              <div style="font-size:42px;margin-bottom:6px">🔒</div>
              <h3 style="margin:4px 0 8px;font-weight:900">${esc(cur.label)} thuộc gói PRO</h3>
              <p style="color:var(--muted);font-weight:700;margin:0 0 16px">${esc((partial && partial.desc) || 'Nâng cấp PRO để mở khóa toàn bộ nội dung bài học này!')}</p>
              <button class="cta-pill" id="stepUnlockBtn" type="button">👑 Mở khóa PRO ngay</button>
            </div>
          ` : `
            ${(state.stepIdx === Math.min(1, total - 1) || state.fullMode) ? renderLessonVisual(modId) : ''}
            <div class="cozy-md">${renderMd(state.fullMode ? fullMd : cur.raw, !state.fullMode)}</div>
            ${showQc ? `<div class="quick-check-box" id="quickCheckBox"></div>` : ''}
          `}
          ${state.fullMode ? '' : `
            <div class="stepper-footer">
              <div class="dots-nav">
                <button class="circle-btn" id="prevStepBtn" type="button" ${state.stepIdx === 0 ? 'disabled' : ''}>‹</button>
                ${renderDots(total, state.stepIdx)}
                <button class="circle-btn" id="nextArrowBtn" type="button" ${isLast ? 'disabled' : ''}>›</button>
              </div>
              <button class="cta-pill ${isLast ? 'mint' : ''}" id="primaryStepCta" type="button">${isLast ? '🎉 Hoàn thành · Finish (+50 XP)' : 'Tiếp theo · Next →'}</button>
            </div>
          `}
        </article>
      </div>
    `;

    const jb = document.getElementById('jumpBtn'), jm = document.getElementById('jumpMenu');
    jb.onclick = (e) => { e.stopPropagation(); jm.classList.toggle('hidden'); };
    jm.querySelectorAll('[data-j]').forEach(el => { el.onclick = () => { playSfx('pop'); state.stepIdx = Number(el.dataset.j); state.fullMode = false; renderModuleView(modId, volId, fullMd, cards, ansMd); window.scrollTo({ top: 0, behavior: 'smooth' }); }; });
    document.getElementById('readAloudBtn').onclick = () => {
      if (stepLocked) return openProModal((partial && partial.desc) || 'Nâng cấp PRO để nghe thẻ này!');
      if (speechActive) { stopSpeech(); toast('Đã dừng đọc'); } else { toast('Đang đọc thẻ…'); speakText(cur.raw); }
    };
    document.getElementById('toggleFullBtn').onclick = () => {
      if (partial) return openProModal(partial.desc);
      state.fullMode = !state.fullMode;
      renderModuleView(modId, volId, fullMd, cards, ansMd);
    };
    const oa = document.getElementById('openAnsBtn');
    if (oa) oa.onclick = () => {
      if (partial && partial.mode === 'mock10') return openProModal('Mở khóa Đáp án & Giải thích đầy đủ cả 80 câu Mock Test 1 + Mock Test 2!');
      document.getElementById('answerModalTitle').textContent = `💡 Đáp án & Giải thích — ${modId}`;
      document.getElementById('answerModalBody').innerHTML = renderMd(ansMd, false);
      openModal('answerModal');
    };
    const og = document.getElementById('openGraderBtn');
    if (og) og.onclick = () => openMockGrader(modId);
    const su = document.getElementById('stepUnlockBtn');
    if (su) su.onclick = () => openProModal((partial && partial.desc) || 'Mở khóa toàn bộ gói PRO!');
    if (!stepLocked && !state.fullMode) {
      enhanceInlinePractice(root.querySelector('.cozy-md'), modId, ansMd);
    }
    if (showQc) {
      const box = document.getElementById('quickCheckBox');
      const paintQc = () => {
        const picked = state.inlinePicks[qcStateKey];
        const answered = picked !== undefined;
        const ok = picked === qc.a;
        box.innerHTML = `
          <div class="qc-title">
            <span>⚡ Thử tài nhanh 15s · Quick Check · ${esc(modId)}</span>
            <span class="xp-tag">${state.doneChecks[modId] ? '✓ Đã nhận XP' : '+10 XP'}</span>
          </div>
          <p class="qc-q">${esc(qc.q)}${qc.qEn ? `<span class="en-sub">${esc(qc.qEn)}</span>` : ''}</p>
          ${qc.opts.map((o, oi) => {
            let cls = 'qc-opt';
            if (answered) { if (oi === qc.a) cls += ' correct'; else if (oi === picked) cls += ' wrong'; }
            const optEn = (qc.optsEn && qc.optsEn[oi] && qc.optsEn[oi] !== o) ? `<span class="en-sub">${esc(qc.optsEn[oi])}</span>` : '';
            return `<button type="button" class="${cls}" data-qc="${oi}" ${answered ? 'disabled' : ''}>${esc(o)}${optEn}</button>`;
          }).join('')}
          ${answered ? `<div class="qc-why ${ok ? '' : 'bad'}">💡 <strong>Bí quyết ghi điểm · Takeaway:</strong> ${esc(qc.why)}${qc.whyEn ? `<span class="en-sub">${esc(qc.whyEn)}</span>` : ''}</div>` : ''}
        `;
        box.querySelectorAll('[data-qc]').forEach(btn => {
          btn.onclick = () => {
            const val = Number(btn.dataset.qc);
            state.inlinePicks[qcStateKey] = val;
            const isRight = val === qc.a;
            playSfx(isRight ? 'correct' : 'wrong');
            if (!state.doneChecks[modId]) {
              state.doneChecks[modId] = true;
              persist();
              awardXp(isRight ? 10 : 5, isRight ? 'Thử tài nhanh chuẩn xác!' : 'Đã rút kinh nghiệm hay!');
            }
            paintQc();
          };
        });
      };
      paintQc();
    }
    document.getElementById('markDoneBtn').onclick = () => {
      const was = !!state.doneModules[modId];
      state.doneModules[modId] = !was; persist(); updateChrome();
      if (!was) { playSfx('win'); launchConfetti(); awardXp(50, `Hoàn thành ${modId}!`); }
      renderModuleView(modId, volId, fullMd, cards, ansMd);
    };
    if (!state.fullMode) {
      const goStep = (n) => { stopSpeech(); playSfx('pop'); state.stepIdx = Math.max(0, Math.min(total - 1, n)); renderModuleView(modId, volId, fullMd, cards, ansMd); window.scrollTo({ top: 0, behavior: 'smooth' }); };
      document.getElementById('prevStepBtn').onclick = () => goStep(state.stepIdx - 1);
      document.getElementById('nextArrowBtn').onclick = () => goStep(state.stepIdx + 1);
      bindDots(root, goStep);
      document.getElementById('primaryStepCta').onclick = () => {
        if (isLast) {
          if (!state.doneModules[modId]) { state.doneModules[modId] = true; awardXp(50, `Xong ${meta.short}!`); launchConfetti(); }
          persist(); updateChrome(); playSfx('win');
          const idx = catalog.modules.findIndex(m => m.id === modId);
          if (idx >= 0 && idx < catalog.modules.length - 1) openModule(catalog.modules[idx + 1].id, catalog.modules[idx + 1].volId, 0);
          else renderHome();
        } else goStep(state.stepIdx + 1);
      };
    }
  }

  // =========================================================
  // VIEW 5: STUDIO TOOLS (ROUTER)
  // =========================================================
  function openTool(toolId, keepActive) {
    if (toolId === 'writing_pad') { state.wTab = 'pad'; state.activeSample = null; return openTool('writing', true); }
    if (toolId === 'writing_samples') { state.wTab = 't1'; state.activeSample = null; return openTool('writing', true); }
    clearTimers(); stopSpeech();
    state.view = toolId;
    if (toolId === 'arcade' && !keepActive) state.arcadeGame = null;
    if (toolId === 'hot' && !keepActive) state.activeHotId = null;
    updateChrome();
    if (toolId === 'preielts') renderPreIelts();
    else if (toolId === 'ielts101') renderIelts101();
    else if (toolId === 'arcade') renderArcade();
    else if (toolId === 'hot') renderHotHub();
    else if (toolId === 'diagnostic') renderDiagnostic();
    else if (toolId === 'vocab') renderVocab();
    else if (toolId === 'listening') renderListening();
    else if (toolId === 'speaking') renderSpeaking();
    else if (toolId === 'writing') renderWriting();
    else if (toolId === 'calc') renderCalc();
    window.scrollTo(0, 0);
  }

  // Pre-IELTS 8-Step Foundation Deck (Band 1.0 -> 4.5) + Inline Mini-Checks
  function renderPreIelts() {
    const root = document.getElementById('appRoot');
    const deck = arcade.preIeltsDeck || [];
    const total = deck.length || 1;
    state.preStep = Math.max(0, Math.min(total - 1, state.preStep));
    const cur = deck[state.preStep];
    const isLast = state.preStep === total - 1;
    const checks = cur.checks || [];
    const checksHtml = checks.length ? `
      <div class="pre-check-box">
        <div class="qc-title"><span>⚡ Luyện nhanh ${checks.length} câu · Quick Practice</span><span class="xp-tag">Bước ${state.preStep + 1}</span></div>
        ${checks.map((ck, ci) => {
          const pkKey = `pre_${state.preStep}_${ci}`;
          const picked = state.inlinePicks[pkKey];
          const answered = picked !== undefined;
          const ok = picked === ck.a;
          return `
            <div class="pre-check-item">
              <p class="qc-q">${ci + 1}. ${esc(ck.q)}</p>
              <div class="pre-opts-grid">
                ${ck.opts.map((o, oi) => {
                  let cls = 'qc-opt';
                  if (answered) { if (oi === ck.a) cls += ' correct'; else if (oi === picked) cls += ' wrong'; }
                  return `<button type="button" class="${cls}" data-preck="${ci}" data-preopt="${oi}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`;
                }).join('')}
              </div>
              ${answered ? `<div class="qc-why ${ok ? '' : 'bad'}">💡 ${esc(ck.why)}</div>` : ''}
            </div>`;
        }).join('')}
      </div>
    ` : '';
    root.innerHTML = `<div class="tool-stage">
      <div class="tool-hero"><div class="card-art-bubble tint-mint" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('compass')}</div><h2>Lấy gốc Band 1.0 → 4.5 <span class="en-sub">Zero to Band 4.5 Foundation Deck</span></h2><p>${total} bước căn bản kèm bài tập nhỏ · ${total} core steps with quick practice!</p></div>
      <div class="step-card">
        <span class="step-kicker mint">Bước · Step ${state.preStep + 1} / ${total}</span>
        <h3 style="font-size:20px;font-weight:900;margin:8px 0 4px">${esc(cur.title)}${cur.titleEn ? `<span class="en-sub">${esc(cur.titleEn)}</span>` : ''}</h3>
        <div style="font-size:13px;font-weight:700;color:var(--muted);margin-bottom:12px">${esc(cur.sub)}${cur.subEn ? ` · ${esc(cur.subEn)}` : ''}</div>
        <div class="cozy-md">
          <table><thead><tr><th>Trọng tâm · Focus</th><th>Nhớ nhanh · Key Rule</th><th>Ví dụ · Example (🔊)</th></tr></thead><tbody>
          ${cur.rows.map((r, ri) => `<tr><td><strong>${esc(r[0])}</strong></td><td>${esc(r[1])}</td><td>${esc(r[2])} <button type="button" class="mini-link" data-pis="${ri}">🔊</button></td></tr>`).join('')}
          </tbody></table>
        </div>
        ${checksHtml}
        <div class="stepper-footer">
          <div class="dots-nav"><button class="circle-btn" id="piPrev" type="button" ${state.preStep === 0 ? 'disabled' : ''}>‹</button>${renderDots(total, state.preStep)}<button class="circle-btn" id="piNext" type="button" ${isLast ? 'disabled' : ''}>›</button></div>
          <button class="cta-pill ${isLast ? 'mint' : ''}" id="piCta" type="button">${isLast ? '🎉 Lên Band 5+ · Start!' : 'Bước tiếp · Next →'}</button>
        </div>
      </div>
    </div>`;
    root.querySelectorAll('[data-pis]').forEach(b => { b.onclick = () => speakText(cur.rows[Number(b.dataset.pis)][2]); });
    root.querySelectorAll('[data-preck]').forEach(b => {
      b.onclick = () => {
        const ci = Number(b.dataset.preck), oi = Number(b.dataset.preopt);
        state.inlinePicks[`pre_${state.preStep}_${ci}`] = oi;
        playSfx(oi === checks[ci].a ? 'correct' : 'wrong');
        renderPreIelts();
      };
    });
    document.getElementById('piPrev').onclick = () => { state.preStep--; renderPreIelts(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    document.getElementById('piNext').onclick = () => { state.preStep++; renderPreIelts(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    bindDots(root, (i) => { state.preStep = i; renderPreIelts(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    document.getElementById('piCta').onclick = () => {
      if (isLast) { playSfx('win'); launchConfetti(); awardXp(40, 'Hoàn thành 8 bước lấy gốc 1.0→4.5!'); state.shelf = 'START'; renderHome(); }
      else { state.preStep++; renderPreIelts(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    };
  }

  // IELTS 101 Quiz — "Cùng tìm hiểu về IELTS" (10 Exam Format Questions)
  function renderIelts101() {
    const root = document.getElementById('appRoot');
    const qs = diagData.ielts101Quiz || [], total = qs.length;
    if (!total) { state.shelf = 'START'; return renderHome(); }
    if (state.i101Step >= total) {
      let score = 0; qs.forEach((q, i) => { if (state.i101Answers[i] === q.a) score++; });
      const pct = Math.round((score / total) * 100);
      playSfx('win'); launchConfetti(); awardXp(20, 'Hoàn thành IELTS 101!');
      root.innerHTML = `<div class="tool-stage"><div class="step-card" style="text-align:center">
        <div class="card-art-bubble tint-sky" style="margin-top:4px">${renderCuteArt('trophy')}</div>
        <h2>Đã hiểu rõ thể lệ IELTS! · IELTS 101 Done! 🎉</h2>
        <div class="calc-badge-circle"><strong>${score}/${total}</strong><span>${pct}% đúng</span></div>
        <p style="font-weight:700;color:var(--muted)">Giờ bạn có thể làm tiếp Bài Kiểm Tra Trình Độ Thật (15 câu tiếng Anh) để biết Band hiện tại nhé!<span class="en-sub">Next, take the 15-question Real Placement Test to estimate your current level.</span></p>
        <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:16px">
          <button class="pill-btn" id="retryI101">Làm lại · Retry</button>
          <button class="cta-pill mint" id="goDiagBtn">🎯 Test trình độ thật · 15Q →</button>
        </div>
      </div></div>`;
      document.getElementById('retryI101').onclick = () => { state.i101Step = 0; state.i101Answers = {}; renderIelts101(); };
      document.getElementById('goDiagBtn').onclick = () => { state.diagStep = 0; state.diagAnswers = {}; openTool('diagnostic'); };
      return;
    }
    const q = qs[state.i101Step], picked = state.i101Answers[state.i101Step], answered = picked !== undefined;
    root.innerHTML = `<div class="tool-stage">
      <div class="tool-hero"><div class="card-art-bubble tint-sky" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('book')}</div><h2>Cùng tìm hiểu về IELTS <span class="en-sub">IELTS 101 Format Quiz · 10 Questions</span></h2><p>Nắm chắc luật thi, cấu trúc &amp; cách tính điểm trước khi luyện đề!</p></div>
      <div class="step-card">
        <span class="step-kicker">IELTS 101 · Câu ${state.i101Step + 1} / ${total}</span>
        <h3 style="font-size:19px;margin:10px 0 14px;font-weight:900">${esc(q.q)}${q.qVi ? `<span class="en-sub">${esc(q.qVi)}</span>` : ''}</h3>
        ${q.opts.map((o, oi) => `<button type="button" class="quiz-choice ${answered ? (oi === q.a ? 'correct' : oi === picked ? 'wrong' : '') : ''}" data-opt="${oi}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
        ${answered && q.why ? `<div class="why-box ${picked === q.a ? '' : 'bad'}">💡 ${esc(q.why)}${q.whyEn ? `<span class="en-sub">${esc(q.whyEn)}</span>` : ''}</div>` : ''}
        <div class="stepper-footer">
          <div class="dots-nav"><button class="circle-btn" id="i1Prev" type="button" ${state.i101Step === 0 ? 'disabled' : ''}>‹</button>${renderDots(total, state.i101Step)}</div>
          <button class="cta-pill" id="i1Next" type="button">${state.i101Step === total - 1 ? 'Xem kết quả · Results 🎉' : 'Câu tiếp · Next →'}</button>
        </div>
      </div>
    </div>`;
    root.querySelectorAll('[data-opt]').forEach(btn => { btn.onclick = () => { const v = Number(btn.dataset.opt); state.i101Answers[state.i101Step] = v; playSfx(v === q.a ? 'correct' : 'wrong'); renderIelts101(); }; });
    document.getElementById('i1Prev').onclick = () => { state.i101Step--; renderIelts101(); };
    document.getElementById('i1Next').onclick = () => { state.i101Step++; renderIelts101(); };
    bindDots(root, (i) => { state.i101Step = i; renderIelts101(); });
  }

  // Real English Placement Test (15Q across Grammar, Vocab, Micro-Reading & TTS Listening)
  function renderDiagnostic() {
    const root = document.getElementById('appRoot');
    const qs = diagData.quickQuiz || [], total = qs.length;
    if (state.diagStep >= total) {
      stopSpeech();
      let score = 0; qs.forEach((q, i) => { if (state.diagAnswers[i] === q.a) score++; });
      const pct = total ? score / total : 0;
      const band = pct >= 0.87 ? '7.5–8.5+' : pct >= 0.7 ? '6.5–7.0' : pct >= 0.5 ? '5.5–6.0' : pct >= 0.3 ? '4.5–5.0' : '1.0–4.0';
      const advice = pct >= 0.7 ? 'Nền tảng vững! Bấm thẳng tab Viết bài & Luyện nói, sau đó làm Full Mock ở Chơi & Thi.'
        : pct >= 0.45 ? 'Khá ổn! Hãy ôn kỹ M04–M06 (ở tab Viết bài), M07–M14 (Nghe & Đọc) trước khi luyện đề.'
        : 'Bạn nên đi chắc 8 bước Mất gốc 1.0 → 4.5 ngay trong tab Khởi đầu trước nhé!';
      state.diag = { bestScore: score, bestBand: band }; persist(); playSfx('win'); launchConfetti();
      root.innerHTML = `<div class="tool-stage"><div class="step-card" style="text-align:center">
        <div class="card-art-bubble tint-mint" style="margin-top:4px">${renderCuteArt('trophy')}</div>
        <h2>Xong Kiểm Tra Trình Độ! · Placement Done! 🎉</h2>
        <div class="calc-badge-circle"><strong>${band}</strong><span>Band · Est.</span></div>
        <p style="font-weight:700;color:var(--muted)">Bạn đúng · Score: <strong>${score}/${total}</strong> (${Math.round(pct * 100)}%).</p>
        <div class="why-box" style="text-align:left;margin:10px auto 14px;max-width:520px">🧭 <strong>Gợi ý lộ trình:</strong> ${advice}</div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:16px">
          <button class="cta-pill" id="retryDiag">Làm lại · Retry</button>
          <button class="pill-btn" id="openFullDiag">📄 Đề 45p · Full Test</button>
          <button class="pill-btn dark" id="goFoundBtn">Bắt đầu học · Start →</button>
        </div>
      </div></div>`;
      document.getElementById('retryDiag').onclick = () => { state.diagStep = 0; state.diagAnswers = {}; renderDiagnostic(); };
      document.getElementById('openFullDiag').onclick = () => { document.getElementById('answerModalTitle').textContent = '📄 Đề Diagnostic 45 phút & Đáp án'; document.getElementById('answerModalBody').innerHTML = renderMd(diagData.md, false) + '<hr>' + renderMd(diagData.answerMd, false); openModal('answerModal'); };
      document.getElementById('goFoundBtn').onclick = () => { state.shelf = pct < 0.45 ? 'START' : 'READ'; renderHome(); };
      return;
    }
    const q = qs[state.diagStep], picked = state.diagAnswers[state.diagStep], answered = picked !== undefined;
    root.innerHTML = `<div class="tool-stage">
      <div class="tool-hero"><div class="card-art-bubble tint-lav" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('check')}</div><h2>Kiểm tra trình độ thật <span class="en-sub">Real English Placement Test · 15Q</span></h2><p>Đo đúng năng lực Ngữ pháp, Từ vựng, Đọc ngắn &amp; Nghe bẫy TTS!</p></div>
      <div class="step-card">
        <span class="step-kicker mint">${esc(q.skill || 'English')} · Câu ${state.diagStep + 1} / ${total}</span>
        ${q.passage ? `<div class="diag-passage"><strong>📖 Đoạn đọc ngắn:</strong> ${esc(q.passage)}</div>` : ''}
        ${q.tts ? `<div style="margin:12px 0"><button class="cta-pill sm" id="diagPlayBtn" type="button">🔊 Nghe đoạn hội thoại · Play Audio (TTS)</button></div>` : ''}
        <h3 style="font-size:19px;margin:10px 0 14px;font-weight:900">${esc(q.q)}${q.qVi ? `<span class="en-sub">${esc(q.qVi)}</span>` : ''}</h3>
        ${q.opts.map((o, oi) => `<button type="button" class="quiz-choice ${answered ? (oi === q.a ? 'correct' : oi === picked ? 'wrong' : '') : ''}" data-opt="${oi}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
        ${answered && q.why ? `<div class="why-box ${picked === q.a ? '' : 'bad'}">💡 ${esc(q.why)}${q.whyEn ? `<span class="en-sub">${esc(q.whyEn)}</span>` : ''}</div>` : ''}
        ${answered && q.tts ? `<details class="cozy-toggle mint"><summary>👀 Xem lời thoại · Audio Transcript</summary><p style="font-weight:700">${esc(q.tts)}</p></details>` : ''}
        <div class="stepper-footer">
          <div class="dots-nav"><button class="circle-btn" id="dPrev" type="button" ${state.diagStep === 0 ? 'disabled' : ''}>‹</button>${renderDots(total, state.diagStep)}</div>
          <button class="cta-pill" id="dNext" type="button">${state.diagStep === total - 1 ? 'Xem kết quả · Results 🎉' : 'Câu tiếp · Next →'}</button>
        </div>
      </div>
    </div>`;
    const dp = document.getElementById('diagPlayBtn');
    if (dp) dp.onclick = () => speakDialogue(q.tts);
    root.querySelectorAll('[data-opt]').forEach(btn => { btn.onclick = () => { const v = Number(btn.dataset.opt); state.diagAnswers[state.diagStep] = v; playSfx(v === q.a ? 'correct' : 'wrong'); renderDiagnostic(); }; });
    document.getElementById('dPrev').onclick = () => { stopSpeech(); state.diagStep--; renderDiagnostic(); };
    document.getElementById('dNext').onclick = () => { stopSpeech(); state.diagStep++; renderDiagnostic(); };
    bindDots(root, (i) => { stopSpeech(); state.diagStep = i; renderDiagnostic(); });
  }

  // Flashcards with LEITNER SRS!
  function renderVocab() {
    const root = document.getElementById('appRoot');
    const dueCnt = getDueVocabCount();
    const visibleVocab = state.isPro ? vocabBank : vocabBank.slice(0, proCfg.freeVocabLimit || 140);
    const cats = ['ALL'].concat(dueCnt ? ['__DUE__'] : []).concat(Array.from(new Set(visibleVocab.map(v => v.cat))).sort());
    const now = Date.now();
    const pool = state.fcCat === 'ALL' ? visibleVocab
      : state.fcCat === '__DUE__' ? visibleVocab.filter(v => state.srs[v.en] && state.srs[v.en].nextDue <= now)
      : visibleVocab.filter(v => v.cat === state.fcCat);

    if (state.vqActive && state.vqList.length) {
      if (state.vqIdx >= state.vqList.length) {
        let ok = 0; state.vqList.forEach((it, i) => { if (state.vqAnswers[i] === it.item.vi) ok++; });
        playSfx('win'); awardXp(15 + ok * 3, `Quiz xong ${ok}/${state.vqList.length}!`); completeMission('vocab');
        root.innerHTML = `<div class="tool-stage"><div class="step-card" style="text-align:center"><div class="card-art-bubble tint-butter">${renderCuteArt('trophy')}</div><h2>Hoàn thành Quiz từ vựng! · Quiz Done!</h2><div class="calc-badge-circle"><strong>${ok}/${state.vqList.length}</strong><span>Score</span></div><button class="cta-pill" id="backToFc">← Quay lại · Back to Cards</button></div></div>`;
        document.getElementById('backToFc').onclick = () => { state.vqActive = false; renderVocab(); };
        return;
      }
      const cur = state.vqList[state.vqIdx], picked = state.vqAnswers[state.vqIdx], answered = picked !== undefined;
      root.innerHTML = `<div class="tool-stage"><div class="step-card">
        <span class="step-kicker amber">Quiz ${state.vqIdx + 1}/${state.vqList.length}</span>
        <h3 style="font-size:24px;margin:10px 0 4px;font-weight:900">${esc(cur.item.en)}</h3>
        <div style="color:var(--muted);font-weight:700;margin-bottom:12px">${esc(cur.item.ipa || '')} · <button class="pill-btn" style="height:28px;font-size:12px" id="vqSpeak">🔊 Nghe</button></div>
        ${cur.opts.map(o => `<button type="button" class="quiz-choice ${answered ? (o === cur.item.vi ? 'correct' : o === picked ? 'wrong' : '') : ''}" data-vo="${esc(o)}" ${answered ? 'disabled' : ''}>${esc(o)}</button>`).join('')}
        <div class="stepper-footer"><button class="pill-btn" id="vqExit">← Thoát · Exit</button><button class="cta-pill" id="vqNext">${state.vqIdx === state.vqList.length - 1 ? 'Xem điểm · Score 🎉' : 'Tiếp theo · Next →'}</button></div>
      </div></div>`;
      document.getElementById('vqSpeak').onclick = () => speakText(cur.item.en);
      root.querySelectorAll('[data-vo]').forEach(b => { b.onclick = () => { state.vqAnswers[state.vqIdx] = b.dataset.vo; playSfx(b.dataset.vo === cur.item.vi ? 'correct' : 'wrong'); renderVocab(); }; });
      document.getElementById('vqExit').onclick = () => { state.vqActive = false; renderVocab(); };
      document.getElementById('vqNext').onclick = () => { state.vqIdx++; renderVocab(); };
      return;
    }

    if (!pool.length) { state.fcCat = 'ALL'; return renderVocab(); }
    state.fcIdx = ((state.fcIdx % pool.length) + pool.length) % pool.length;
    const item = pool[state.fcIdx];
    const srsRec = state.srs[item.en];

    root.innerHTML = `<div class="tool-stage">
      <div class="tool-hero">
        <div class="card-art-bubble tint-butter" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('bulb')}</div>
        <h2>Thẻ từ SRS <span class="en-sub">Spaced Repetition Flashcards</span></h2>
        <p>Đánh giá mức nhớ sau khi lật thẻ · Rate recall to schedule smart reviews!</p>
      </div>
      <div class="filter-pills">
        <select id="fcCatSel" class="cozy-select">
          ${cats.map(c => `<option value="${esc(c)}" ${state.fcCat === c ? 'selected' : ''}>${c === 'ALL' ? (state.isPro ? 'Tất cả · All (' + vocabBank.length + ')' : 'Miễn phí · Free (' + visibleVocab.length + '/' + vocabBank.length + ')') : c === '__DUE__' ? '🔥 Đến hạn ôn · Due (' + dueCnt + ')' : esc(c)}</option>`).join('')}
        </select>
        ${!state.isPro ? `<button class="pill-btn pro-pill" id="fcUnlockBtn" type="button">🔒 Mở đủ ${vocabBank.length} · Unlock All</button>` : ''}
        <button class="pill-btn" id="fcRand" type="button">🔀 Ngẫu nhiên · Shuffle</button>
        <button class="pill-btn dark" id="fcQuiz" type="button">🎯 Quiz 8 câu · 8Q Quiz</button>
      </div>
      <div class="fc-card ${state.fcFlipped ? 'flipped' : ''}" id="fcFlip">
        <span class="fc-tag">${esc(item.cat)} · ${state.fcIdx + 1}/${pool.length}${srsRec ? ' · Box ' + srsRec.box : ''}</span>
        <div class="fc-word">${esc(item.en)}</div>
        ${item.ipa ? `<div class="fc-ipa">${esc(item.ipa)}</div>` : ''}
        ${state.fcFlipped ? `<div class="fc-vi">${esc(item.vi)}</div>${item.ex ? `<div class="fc-ex">"${esc(item.ex)}"</div>` : ''}` : '<div style="font-size:13px;color:var(--muted);font-weight:700">Chạm để lật xem nghĩa · Tap to flip ✨</div>'}
      </div>
      ${state.fcFlipped ? `
        <div class="srs-row">
          <button type="button" class="srs-btn hard" data-srs="1">😵 Quên · Again (1m)</button>
          <button type="button" class="srs-btn ok" data-srs="2">🤔 Tàm tạm · Good (1d)</button>
          <button type="button" class="srs-btn easy" data-srs="3">😎 Nhớ rõ · Easy (3–7d)</button>
        </div>
      ` : ''}
      <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:14px">
        <button class="circle-btn" id="fcPrev" type="button">‹</button>
        <button class="cta-pill" id="fcSpeak" type="button">🔊 Nghe · Listen</button>
        <button class="circle-btn" id="fcNext" type="button">›</button>
      </div>
    </div>`;

    document.getElementById('fcCatSel').onchange = (e) => { state.fcCat = e.target.value; state.fcIdx = 0; state.fcFlipped = false; renderVocab(); };
    const fcu = document.getElementById('fcUnlockBtn');
    if (fcu) fcu.onclick = () => openProModal(`Mở khóa trọn bộ ${vocabBank.length} từ vựng & collocations Band 7.5–9.0!`);
    document.getElementById('fcFlip').onclick = () => { playSfx('pop'); state.fcFlipped = !state.fcFlipped; renderVocab(); };
    document.getElementById('fcPrev').onclick = () => { state.fcIdx--; state.fcFlipped = false; renderVocab(); };
    document.getElementById('fcNext').onclick = () => { state.fcIdx++; state.fcFlipped = false; renderVocab(); };
    document.getElementById('fcRand').onclick = () => { state.fcIdx = Math.floor(Math.random() * pool.length); state.fcFlipped = false; renderVocab(); };
    document.getElementById('fcSpeak').onclick = () => speakText(item.en + (item.ex && state.fcFlipped ? '. ' + item.ex : ''));
    root.querySelectorAll('[data-srs]').forEach(b => {
      b.onclick = () => {
        const lvl = Number(b.dataset.srs);
        const curBox = (state.srs[item.en]?.box) || 1;
        const newBox = lvl === 1 ? 1 : Math.min(4, curBox + (lvl === 3 ? 1 : 0));
        const waitMs = lvl === 1 ? 60000 : lvl === 2 ? 86400000 : (newBox >= 4 ? 7 : 3) * 86400000;
        state.srs[item.en] = { box: newBox, nextDue: Date.now() + waitMs };
        if (lvl >= 2) state.learnedVocab[item.en] = true;
        persist(); playSfx(lvl === 1 ? 'pop' : 'correct');
        awardXp(lvl === 3 ? 10 : 5);
        completeMission('vocab');
        state.fcIdx++; state.fcFlipped = false; renderVocab();
      };
    });
    document.getElementById('fcQuiz').onclick = () => {
      const picks = pool.slice().sort(() => Math.random() - 0.5).slice(0, Math.min(8, pool.length));
      state.vqList = picks.map(it => {
        const d = vocabBank.filter(v => v.en !== it.en).sort(() => Math.random() - 0.5).slice(0, 3).map(v => v.vi);
        return { item: it, opts: [it.vi].concat(d).sort(() => Math.random() - 0.5) };
      });
      state.vqIdx = 0; state.vqAnswers = {}; state.vqActive = true; renderVocab();
    };
  }

  // Listening Audio Lab
  function renderListening() {
    const root = document.getElementById('appRoot');
    const scripts = sampleBank.scripts || [];
    if (state.activeScriptIdx !== null && scripts[state.activeScriptIdx]) {
      const s = scripts[state.activeScriptIdx];
      root.innerHTML = `<div class="tool-stage">
        <div class="stepper-toolbar"><button class="pill-btn" id="backLsBtn" type="button">← Danh sách · Back</button><span class="step-kicker">${esc(s.vol)}</span></div>
        <div class="step-card" style="text-align:center">
          <div class="card-art-bubble tint-sky" style="margin-top:0">${renderCuteArt('headphones')}</div>
          <h2 style="margin:6px 0 14px;font-size:21px;font-weight:900">${esc(s.title)}</h2>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-bottom:18px">
            <button class="cta-pill" id="playScBtn" type="button">▶ Nghe đa giọng · Play TTS</button>
            <button class="pill-btn" id="stopScBtn" type="button">■ Dừng · Stop</button>
          </div>
          <details class="cozy-toggle mint" style="text-align:left"><summary>👀 Transcript &amp; Bẫy [DISTRACTOR]</summary><div class="cozy-md">${renderMd(s.text, false)}</div></details>
        </div>
      </div>`;
      document.getElementById('backLsBtn').onclick = () => { stopSpeech(); state.activeScriptIdx = null; renderListening(); };
      document.getElementById('playScBtn').onclick = () => { toast('Đang đọc đa giọng: ' + s.title); speakDialogue(s.text); };
      document.getElementById('stopScBtn').onclick = () => { stopSpeech(); toast('Đã dừng audio'); };
      return;
    }
    root.innerHTML = `<div class="tool-hero"><div class="card-art-bubble tint-sky" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('headphones')}</div><h2>Phòng Nghe (20 Audio Scripts) <span class="en-sub">Multi-Voice Listening Lab</span></h2><p>Chọn 1 bài nghe · ${state.isPro ? 'Đã mở đủ 20 bài!' : 'Miễn phí 7/20 bài đầu · Đa giọng Nam/Nữ TTS!'}</p></div>
      <div class="cute-grid">${scripts.map((s, i) => {
        const lk = isScriptLocked(i);
        return `<div class="cute-card ${lk ? 'locked' : ''}" data-sc="${i}"><span class="card-badge ${lk ? 'pro' : 'tool'}">${lk ? '🔒 PRO' : esc(s.vol)}</span><div class="card-art-bubble ${i % 2 === 0 ? 'tint-sky' : 'tint-mint'}">${renderCuteArt(i % 3 === 0 ? 'headphones' : i % 3 === 1 ? 'map' : 'chat')}</div><div><div class="cute-card-title">${esc(s.title.replace(/—/g, '·'))}</div><div class="cute-card-meta">${lk ? 'Mở khóa PRO' : 'Nghe TTS'}</div></div></div>`;
      }).join('')}</div>`;
    root.querySelectorAll('[data-sc]').forEach(c => {
      c.onclick = () => {
        playSfx('pop');
        const idx = Number(c.dataset.sc);
        if (isScriptLocked(idx)) return openProModal('Mở khóa trọn bộ 20 Audio Scripts đa giọng (gồm cả 8 Script của 2 đề Full Mock Test)');
        state.activeScriptIdx = idx; renderListening();
      };
    });
  }

  // Speaking Simulator
  function renderSpeaking() {
    const root = document.getElementById('appRoot');
    const p2 = (sampleBank.speaking && sampleBank.speaking.p2) || [];
    const total = p2.length || 1;
    state.spkIdx = ((state.spkIdx % total) + total) % total;
    const cue = p2[state.spkIdx] || { id: 'CC-01', title: 'Describe a memorable journey', body: '', sample: '' };
    const cueLocked = isCueLocked(state.spkIdx);
    root.innerHTML = `<div class="tool-stage">
      <div class="tool-hero"><div class="card-art-bubble tint-lav" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('mic')}</div><h2>Luyện Nói Part 2 (25 Cue Cards) <span class="en-sub">Speaking Simulator &amp; Voice Recorder</span></h2><p>${state.isPro ? 'Đã mở đủ 25 thẻ!' : 'Miễn phí 9/25 thẻ đầu · Thu âm offline!'}</p></div>
      <div class="step-card">
        ${cueLocked ? `
          <div class="lock-panel">
            <div style="font-size:40px;margin-bottom:6px">🔒</div>
            <h3 style="margin:4px 0 6px;font-weight:900">Cue Card ${state.spkIdx + 1} / ${total} thuộc gói PRO · PRO Only</h3>
            <p style="color:var(--muted);font-weight:700;margin:0 0 14px">Nâng cấp để mở đủ 25 Cue Cards Band 8.0+ kèm phương pháp tái chế 6 câu chuyện gốc &amp; bài mẫu audio!<span class="en-sub">Upgrade to unlock all 25 Band 8.0+ Cue Cards, Story Recycling &amp; audio models.</span></p>
            <button class="cta-pill" id="spkUnlockBtn" type="button">👑 Mở khóa PRO · Unlock</button>
          </div>
        ` : `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px">
          <div class="timer-pill-big" id="spkTime">01:00</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px"><button class="cta-pill sm" id="spkPrep" type="button">1:00 Chuẩn bị · Prep</button><button class="cta-pill sm mint" id="spkTalk" type="button">2:00 Nói · Speak</button><button class="pill-btn" style="height:36px" id="spkStop" type="button">■</button></div>
        </div>
        <span class="step-kicker amber">Cue Card ${state.spkIdx + 1} / ${total}</span>
        <h3 style="font-size:21px;font-weight:900;margin:8px 0 10px">${esc(cue.title)}</h3>
        ${cue.sample ? `<button class="pill-btn dark" id="spkListen" type="button" style="margin-bottom:10px">🔊 Nghe bài mẫu · Play Model</button>` : ''}
        <div class="rec-bar">
          <button class="pill-btn ${state.recBusy ? 'remind-pill' : ''}" id="spkRecBtn" type="button">${state.recBusy ? '⏹ Dừng thu · Stop' : '🔴 Thu âm · Record Voice'}</button>
          ${state.recUrl ? `<audio controls src="${state.recUrl}"></audio>` : '<small style="color:var(--muted);font-weight:700">Thu offline &amp; nghe lại · Record locally to review pronunciation!</small>'}
        </div>
        <details class="cozy-toggle mint"><summary>✨ Từ khóa, bài mẫu &amp; dịch nghĩa · Keywords &amp; Model</summary><div class="cozy-md">${renderMd(cue.body, true)}</div></details>
        `}
        <div class="stepper-footer"><div class="dots-nav"><button class="circle-btn" id="spPrev" type="button">‹</button>${renderDots(total, state.spkIdx)}<button class="circle-btn" id="spNext" type="button">›</button></div><button class="cta-pill" id="spNextCta" type="button">Đổi thẻ · Next Card →</button></div>
      </div>
    </div>`;
    const subBtn = document.getElementById('spkUnlockBtn');
    if (subBtn) {
      subBtn.onclick = () => openProModal('Mở khóa đủ 25 Cue Cards Speaking Part 2 Band 8.0+');
      const go = (n) => { stopSpeech(); clearTimers(); state.spkIdx = n; renderSpeaking(); };
      document.getElementById('spPrev').onclick = () => go(state.spkIdx - 1);
      document.getElementById('spNext').onclick = () => go(state.spkIdx + 1);
      document.getElementById('spNextCta').onclick = () => go(state.spkIdx + 1);
      bindDots(root, go);
      return;
    }
    function runTimer(sec, note, onDone) {
      clearTimers(); let rem = sec; const el = document.getElementById('spkTime');
      const paint = () => { if (el) el.textContent = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`; };
      paint(); toast(note);
      state.spkTimer = setInterval(() => { rem--; paint(); if (rem <= 0) { clearTimers(); playSfx('win'); if (onDone) onDone(); else toast('Hết giờ! Làm tốt lắm 🎉'); } }, 1000);
    }
    document.getElementById('spkPrep').onclick = () => runTimer(60, 'Ghi nhanh từ khóa nhé…', () => runTimer(120, 'Hết giờ chuẩn bị — Bắt đầu NÓI!'));
    document.getElementById('spkTalk').onclick = () => runTimer(120, 'Bắt đầu 2 phút nói tự tin!');
    document.getElementById('spkStop').onclick = () => { clearTimers(); toast('Đã dừng đồng hồ'); };
    const sl = document.getElementById('spkListen'); if (sl) sl.onclick = () => speakText(cue.sample);
    const rb = document.getElementById('spkRecBtn');
    if (rb) rb.onclick = async () => {
      if (state.recBusy && window._ieltsRec) { window._ieltsRec.stop(); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
        toast('Trình duyệt này chưa hỗ trợ thu âm (dùng Chrome/Edge nhé!).'); return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const rec = new MediaRecorder(stream), chunks = [];
        window._ieltsRec = rec;
        rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
        rec.onstop = () => {
          stream.getTracks().forEach(t => t.stop());
          if (state.recUrl) { try { URL.revokeObjectURL(state.recUrl); } catch (e) {} }
          state.recUrl = URL.createObjectURL(new Blob(chunks, { type: 'audio/webm' }));
          state.recBusy = false; playSfx('correct'); toast('Đã thu xong! Bấm ▶ nghe lại nhé!');
          renderSpeaking();
        };
        state.recBusy = true; rec.start(); toast('🔴 Đang thu âm… nói tự nhiên nhé!');
        rb.textContent = '⏹ Dừng thu âm';
      } catch (e) { toast('Bạn chưa cấp quyền micro cho trình duyệt.'); }
    };
    const go = (n) => { stopSpeech(); clearTimers(); state.spkIdx = n; renderSpeaking(); };
    document.getElementById('spPrev').onclick = () => go(state.spkIdx - 1);
    document.getElementById('spNext').onclick = () => go(state.spkIdx + 1);
    document.getElementById('spNextCta').onclick = () => go(state.spkIdx + 1);
    bindDots(root, go);
  }

  // Writing Studio (25 Task 1 w/ single clean PNG + 53 Task 2 + Writing Pad)
  function renderWriting() {
    const root = document.getElementById('appRoot');
    if (state.activeSample) {
      const s = state.activeSample;
      root.innerHTML = `<div class="tool-stage">
        <div class="stepper-toolbar"><button class="pill-btn" id="wBackBtn" type="button">← Quay lại kho mẫu</button><span class="step-kicker">${esc(s.id)} · ${esc(s.type || '')}</span></div>
        <article class="step-card">
          <h2 style="margin:0 0 12px;font-size:21px;font-weight:900">${esc(s.title)}</h2>
          <div class="cozy-md">${s.img ? `<img src="assets/task1_charts/${esc(s.img)}" alt="${esc(s.title)}">` : ''}${renderMd(s.img ? String(s.md || '').replace(/!\[[^\]]*\]\([^)]*Task1_Sample_\d+\.png\)/gi, '') : s.md, true)}</div>
        </article>
      </div>`;
      document.getElementById('wBackBtn').onclick = () => { state.activeSample = null; renderWriting(); };
      return;
    }
    const tabs = `<div class="tool-hero"><div class="card-art-bubble tint-peach" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('quill')}</div><h2>Kho 78 Bài Mẫu &amp; Tập Viết <span class="en-sub">Writing Studio &amp; Vietlish Scanner</span></h2><p>Chọn bài mẫu hoặc gõ luyện tập có đếm từ · Pick a model or write with live word count!</p></div>
      <div class="shelf-tabs" style="margin-bottom:18px"><button class="shelf-pill ${state.wTab === 't1' ? 'active' : ''}" data-wt="t1">📊 25 Task 1</button><button class="shelf-pill ${state.wTab === 't2' ? 'active' : ''}" data-wt="t2">📝 53 Task 2</button><button class="shelf-pill ${state.wTab === 'pad' ? 'active' : ''}" data-wt="pad">✏️ Tập Viết · Pad</button></div>`;
    if (state.wTab === 'pad') {
      root.innerHTML = `${tabs}<div class="tool-stage"><div class="step-card">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px">
          <div class="timer-pill-big" id="wTime">40:00</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="cta-pill sm" id="wt20" type="button">20p (T1)</button><button class="cta-pill sm coral" id="wt40" type="button">40p (T2)</button><button class="pill-btn" style="height:36px" id="wtStop" type="button">■</button></div>
        </div>
        <div class="progress-track"><div class="progress-fill" id="wBar" style="width:0%"></div></div>
        <div id="wCnt" style="font-size:13px;font-weight:800;color:var(--muted);margin-bottom:10px">0 từ · words</div>
        <textarea id="wPad" class="writing-area" placeholder="Gõ bài viết tại đây (tự lưu) / Type your essay here (auto-saved)…">${esc(state.drafts.t2 || '')}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="cta-pill sm mint" id="wScanBtn" type="button">🔍 Quét lỗi · Scan Vietlish &amp; Band</button>
          <button class="pill-btn" style="height:36px" id="wClearBtn" type="button">Xóa nháp · Clear</button>
        </div>
        <div id="wScanOut"></div>
      </div></div>`;
      const pad = document.getElementById('wPad');
      const upd = () => {
        const w = (pad.value.trim().match(/\S+/g) || []).length;
        const bar = document.getElementById('wBar');
        bar.style.width = Math.min(100, Math.round((w / 250) * 100)) + '%';
        bar.classList.toggle('done', w >= 150);
        document.getElementById('wCnt').textContent = `${w} từ · ${w >= 250 ? 'Đủ Task 2!' : w >= 150 ? 'Đủ Task 1!' : 'Cố lên nhé!'}`;
        state.drafts.t2 = pad.value; persist();
      };
      pad.oninput = upd; upd();
      const goW = (sec) => { clearTimers(); let rem = sec; const el = document.getElementById('wTime'); const p = () => { if (el) el.textContent = `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`; }; p(); state.wTimer = setInterval(() => { rem--; p(); if (rem <= 0) { clearTimers(); playSfx('win'); toast('Hết giờ Writing!'); } }, 1000); };
      document.getElementById('wt20').onclick = () => goW(1200);
      document.getElementById('wt40').onclick = () => goW(2400);
      document.getElementById('wtStop').onclick = () => clearTimers();
      document.getElementById('wClearBtn').onclick = () => { pad.value = ''; upd(); document.getElementById('wScanOut').innerHTML = ''; };
      document.getElementById('wScanBtn').onclick = () => {
        const txt = pad.value.trim();
        if (!txt) { toast('Hãy gõ vài câu trước khi quét nhé!'); return; }
        const words = txt.match(/[A-Za-z]+/g) || [];
        const wc = (txt.match(/\S+/g) || []).length;
        const sents = txt.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
        const avgLen = sents.length ? Math.round(wc / sents.length) : 0;
        const rules = [
          [/\balthough\b[^.!?]{1,65}\bbut\b/i, 'Dùng cả "although" và "but" → bỏ "but"! · Never pair "although" with "but".'],
          [/\bbecause\b[^.!?]{1,65}\bso\b/i, 'Dùng cả "because" và "so" → bỏ 1 từ! · Drop either "because" or "so".'],
          [/\bdespite of\b/i, '"despite of" sai → dùng "despite" hoặc "in spite of". · Never use "of" after "despite".'],
          [/\baccording to me\b/i, '"according to me" → "From my perspective" / "In my view". · Avoid for personal stance.'],
          [/\binformations\b|\badvices\b|\bequipments\b|\bresearches\b/i, 'Danh từ không đếm được (information/advice/equipment/research) KHÔNG thêm -s! · Uncountable noun.'],
          [/\bnowadays,\s*in modern society\b/i, 'Cliché lặp nghĩa → "In recent decades" / "Increasingly". · Redundant opener.'],
          [/\bevery coin has two sides\b/i, 'Cliché học vẹt → nêu trực tiếp 2 mặt cụ thể. · Overused cliché.'],
          [/\bi very like\b/i, '"very like" sai → "really like" / "enjoy". · Do not put "very" before a verb.'],
          [/\bmaintain(?:ed)? stable\b/i, '"maintain stable" sai → "remained stable". · Use "remained stable" for trends.'],
          [/\bin my opinion,\s*i (?:believe|think)\b/i, 'Lặp ý "in my opinion + I believe" → chọn 1 cụm duy nhất! · Avoid doubling stance phrases.'],
          [/\b\d+\s*\$/i, 'Đặt "$" TRƯỚC số ($4,758 thay vì 4758$). · Place "$" before the number.'],
          [/\b(?:don't|can't|won't|isn't|aren't|doesn't|didn't)\b/i, 'Viết tắt chưa trang trọng cho Academic → viết đầy đủ (do not, cannot…). · Avoid contractions.'],
          [/\bvery (?:good|bad|big|small|important)\b/i, 'Tránh "very + tính từ thường" → crucial, substantial, severe, negligible. · Upgrade adjective.']
        ];
        const issues = rules.filter(r => r[0].test(txt)).map(r => r[1]);
        const stopW = new Set(['the','and','for','that','this','with','are','was','were','from','have','has','not','but','they','their','will','can','more','than','also','which','into','about','been','such','there','what','when','while','would','could','should','very','some','many','most','only','other','people']);
        const freq = {};
        words.forEach(w => { const lw = w.toLowerCase(); if (lw.length >= 4 && !stopW.has(lw)) freq[lw] = (freq[lw] || 0) + 1; });
        const repeats = Object.entries(freq).filter(e => e[1] >= 4).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const hedging = (txt.match(/\b(may|might|could|tend to|appear to|arguably|likely|often|many|somewhat|conversely|furthermore|moreover|consequently|nevertheless|however|whereas)\b/gi) || []).length;
        const out = document.getElementById('wScanOut');
        out.innerHTML = `<div class="scan-report">
          <div class="scan-stats">
            <span class="hud-pill ${wc >= 250 ? 'score' : 'timer'}">📝 ${wc} từ · words</span>
            <span class="hud-pill">📏 TB · Avg ${avgLen} words/sent</span>
            <span class="hud-pill score">✨ ${hedging} linkers &amp; hedging</span>
          </div>
          ${issues.length ? issues.map(is => `<div class="scan-issue">⚠️ ${esc(is)}</div>`).join('') : '<div class="scan-ok">🎉 Không phát hiện bẫy Vietlish phổ biến! · No common Vietlish traps detected!</div>'}
          ${repeats.length ? `<div class="why-box bad" style="margin-top:8px">🔁 <strong>Từ lặp nhiều · Repeated words (paraphrase!):</strong> ${repeats.map(r => `${esc(r[0])} (×${r[1]})`).join(' · ')}</div>` : ''}
        </div>`;
        playSfx(issues.length ? 'pop' : 'correct');
      };
    } else {
      const list = state.wTab === 't1' ? (sampleBank.task1 || []) : (sampleBank.task2 || []);
      const idxMap = {}; list.forEach((it, idx) => { idxMap[it.id] = idx; });
      const types = ['ALL'].concat(Array.from(new Set(list.map(x => x.type).filter(Boolean))).sort());
      const shown = state.wType === 'ALL' ? list : list.filter(x => x.type === state.wType);
      const tArt = (tp) => /Line|Bar/i.test(tp) ? 'chart' : /Pie|Mixed/i.test(tp) ? 'pie' : /Map/i.test(tp) ? 'map' : /Process/i.test(tp) ? 'gears' : 'book';
      root.innerHTML = `${tabs}<div class="filter-pills"><select id="wTypeSel" class="cozy-select">${types.map(t => `<option value="${esc(t)}" ${state.wType === t ? 'selected' : ''}>${t === 'ALL' ? 'Tất cả (' + list.length + ')' : esc(t)}</option>`).join('')}</select></div>
        <div class="cute-grid">${shown.map((s, i) => {
          const lk = isSampleLocked(state.wTab, idxMap[s.id]);
          return `<div class="cute-card ${lk ? 'locked' : ''}" data-sidx="${esc(s.id)}"><span class="card-badge ${lk ? 'pro' : (state.wTab === 't1' ? 'tool' : 'done')}">${lk ? '🔒 PRO' : esc(s.id)}</span><div class="card-art-bubble ${i % 4 === 0 ? 'tint-sky' : i % 4 === 1 ? 'tint-peach' : i % 4 === 2 ? 'tint-butter' : 'tint-mint'}">${renderCuteArt(state.wTab === 't1' ? tArt(s.type) : 'quill')}</div><div><div class="cute-card-title">${esc(s.title.length > 36 ? s.title.slice(0, 34) + '…' : s.title)}</div><div class="cute-card-meta">${lk ? 'Mở khóa PRO' : esc(s.type || s.topic || '')}</div></div></div>`;
        }).join('')}</div>`;
      document.getElementById('wTypeSel').onchange = (e) => { state.wType = e.target.value; renderWriting(); };
      root.querySelectorAll('[data-sidx]').forEach(c => {
        c.onclick = () => {
          playSfx('pop');
          const id = c.dataset.sidx;
          if (isSampleLocked(state.wTab, idxMap[id])) {
            return openProModal(`Mở khóa trọn bộ ${state.wTab === 't1' ? '25 bài mẫu Task 1 (kèm ảnh biểu đồ gốc)' : '53 bài luận mẫu Task 2 song ngữ EN–VI'}!`);
          }
          state.activeSample = list.find(x => x.id === id) || null; renderWriting(); window.scrollTo({ top: 0, behavior: 'smooth' });
        };
      });
    }
    root.querySelectorAll('[data-wt]').forEach(b => { b.onclick = () => { state.wTab = b.dataset.wt; state.wType = 'ALL'; renderWriting(); }; });
  }

  // Band Calculator
  function renderCalc() {
    const root = document.getElementById('appRoot');
    root.innerHTML = `<div class="tool-stage">
      <div class="tool-hero"><div class="card-art-bubble tint-sky" style="width:74px;height:74px;margin:0 auto">${renderCuteArt('calc')}</div><h2>Tính Band Điểm Chính Thức <span class="en-sub">Official IELTS Band Calculator</span></h2><p>Kéo thanh trượt xem Overall · Drag sliders to calculate (.25 → .5, .75 → .0)</p></div>
      <div class="step-card">
        <div class="filter-pills"><button class="shelf-pill active" id="cAcBtn" type="button">Academic</button><button class="shelf-pill" id="cGtBtn" type="button">General Training</button></div>
        <div class="calc-badge-circle"><strong id="cOv">6.5</strong><span>Overall Band</span></div>
        <div id="cSub" style="text-align:center;font-size:13px;color:var(--muted);font-weight:700;margin-bottom:14px"></div>
        <div class="calc-slider-row"><div style="display:flex;justify-content:space-between;font-weight:800"><span>🎧 Listening</span><span id="cLLbl">30/40 → 7.0</span></div><input type="range" id="cL" min="0" max="40" value="30"></div>
        <div class="calc-slider-row"><div style="display:flex;justify-content:space-between;font-weight:800"><span>📖 Reading</span><span id="cRLbl">30/40 → 7.0</span></div><input type="range" id="cR" min="0" max="40" value="30"></div>
        <div class="calc-slider-row"><div style="display:flex;justify-content:space-between;font-weight:800"><span>✍️ Writing</span><span id="cWLbl">6.5</span></div><input type="range" id="cW" min="0" max="9" step="0.5" value="6.5"></div>
        <div class="calc-slider-row"><div style="display:flex;justify-content:space-between;font-weight:800"><span>🎙️ Speaking</span><span id="cSLbl">6.5</span></div><input type="range" id="cS" min="0" max="9" step="0.5" value="6.5"></div>
      </div>
    </div>`;
    let rMode = 'reading_ac';
    const upd = () => {
      const l = +document.getElementById('cL').value, r = +document.getElementById('cR').value, w = +document.getElementById('cW').value, s = +document.getElementById('cS').value;
      const lb = rawToBand(l, 'listening'), rb = rawToBand(r, rMode), avg = (lb + rb + w + s) / 4;
      document.getElementById('cLLbl').textContent = `${l}/40 → ${lb.toFixed(1)}`;
      document.getElementById('cRLbl').textContent = `${r}/40 → ${rb.toFixed(1)}`;
      document.getElementById('cWLbl').textContent = w.toFixed(1);
      document.getElementById('cSLbl').textContent = s.toFixed(1);
      document.getElementById('cOv').textContent = roundOverall(avg).toFixed(1);
      document.getElementById('cSub').textContent = `Trung bình thô · Raw Average: ${avg.toFixed(2)} (${rMode === 'reading_ac' ? 'Academic' : 'General Training'})`;
    };
    document.getElementById('cAcBtn').onclick = () => { rMode = 'reading_ac'; document.getElementById('cAcBtn').classList.add('active'); document.getElementById('cGtBtn').classList.remove('active'); upd(); };
    document.getElementById('cGtBtn').onclick = () => { rMode = 'reading_gt'; document.getElementById('cGtBtn').classList.add('active'); document.getElementById('cAcBtn').classList.remove('active'); upd(); };
    ['cL','cR','cW','cS'].forEach(id => document.getElementById(id).oninput = upd); upd();
  }

  // =========================================================
  // INTERACTIVE 40-QUESTION MOCK AUTO-GRADER MODAL (M40/M41/M42)
  // =========================================================
  function openMockGrader(modId) {
    const data = mockKeys[modId];
    if (!data) return;
    const isGt = modId === 'M42';
    const isMockTrial = !state.isPro && modId === 'M40';
    const trialLimit = proCfg.freeMockGraderLimit || 10;
    let skill = isGt ? 'R' : 'L';
    function norm(s) { return String(s || '').trim().toLowerCase().replace(/[.,;:!?'"()]/g, '').replace(/\s+/g, ' '); }
    function paint(graded) {
      const list = data[skill] || [];
      const activeList = (isMockTrial && skill === 'L') ? list.slice(0, trialLimit) : list;
      const teaserList = (isMockTrial && skill === 'L') ? list.slice(trialLimit, trialLimit + 6) : [];
      const titleEl = document.getElementById('graderTitle');
      const bodyEl = document.getElementById('graderBody');
      titleEl.textContent = `✅ Phiếu tự chấm — ${modId} (${isGt ? 'GT Reading' : (skill === 'L' ? (isMockTrial ? 'Listening · Thử 10 câu' : 'Listening') : 'Academic Reading')})`;
      const tabs = isGt ? '' : `<div class="filter-pills" style="justify-content:flex-start"><button type="button" class="shelf-pill ${skill === 'L' ? 'active' : ''}" data-gs="L">🎧 Listening (${isMockTrial ? trialLimit + '/' + data.L.length : data.L.length + 'q'})</button><button type="button" class="shelf-pill ${skill === 'R' ? 'active' : ''}" data-gs="R">${isMockTrial ? '🔒 ' : '📖 '}Reading (${data.R.length}q)</button></div>`;
      bodyEl.innerHTML = `
        ${tabs}
        <p style="font-size:13px;font-weight:700;color:var(--muted);margin:0 0 8px">${isMockTrial ? 'Tự chấm thử 10 câu Listening đầu tiên · Try auto-grading Q1–Q10 (case-insensitive)!' : 'Điền đáp án (không phân biệt hoa/thường) rồi bấm chấm · Enter your answers &amp; calculate Band!'}</p>
        <div class="grader-grid" id="graderInputs">
          ${activeList.map(it => {
            const st = graded ? graded[it.q] : null;
            return `<div class="grader-item ${st ? (st.ok ? 'ok' : 'bad') : ''}"><label>${it.q}.</label><input data-gq="${it.q}" placeholder="Answer…" value="${esc(st ? st.val : '')}"></div>`;
          }).join('')}
        </div>
        ${isMockTrial ? `
          <div class="grader-pro-bar">
            <span>🔒 Câu 11–40 &amp; Reading (40q) thuộc PRO · Unlock all 80Q</span>
            <button type="button" class="cta-pill sm" id="graderUnlockBtn">👑 Mở đủ 80q · Unlock</button>
          </div>
          <div class="grader-grid">${teaserList.map(it => `<div class="grader-item locked-row"><label>${it.q}.</label><input disabled placeholder="PRO 🔒"></div>`).join('')}</div>
        ` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button type="button" class="cta-pill" id="runGradeBtn">🎯 ${isMockTrial ? 'Chấm thử 10c · Grade Trial' : 'Chấm & Tính Band · Grade'}</button>
          <button type="button" class="pill-btn" id="clearGradeBtn">Xóa hết · Clear</button>
        </div>
        <div id="graderRes"></div>
      `;
      bodyEl.querySelectorAll('[data-gs]').forEach(b => {
        b.onclick = () => {
          if (isMockTrial && b.dataset.gs === 'R') {
            return openProModal('Bản miễn phí cho tự chấm 10 câu Listening đầu của M40! Nâng cấp PRO để mở đủ 40 câu Listening, 40 câu Reading & Full Mock Test 2.');
          }
          skill = b.dataset.gs; paint(null);
        };
      });
      const gub = document.getElementById('graderUnlockBtn');
      if (gub) gub.onclick = () => openProModal('Mở khóa trọn bộ Phiếu tự chấm 80 câu M40, 80 câu M41 & 20 câu GT M42!');
      document.getElementById('clearGradeBtn').onclick = () => paint(null);
      document.getElementById('runGradeBtn').onclick = () => {
        let ok = 0; const res = {}, wrongs = [];
        activeList.forEach(it => {
          const inp = bodyEl.querySelector(`[data-gq="${it.q}"]`);
          const val = inp ? inp.value : '';
          const nv = norm(val);
          const accepted = (it.alts || [it.ans]).map(norm);
          const isOk = nv && accepted.includes(nv);
          if (isOk) ok++; else wrongs.push({ it, val });
          res[it.q] = { val, ok: isOk };
        });
        paint(res);
        const scaled = (isGt || isMockTrial) ? Math.round((ok / activeList.length) * 40) : ok;
        const band = rawToBand(scaled, isGt ? 'reading_gt' : (skill === 'L' ? 'listening' : 'reading_ac'));
        playSfx('win'); if (ok >= activeList.length * 0.7) launchConfetti();
        awardXp(20 + Math.round(ok / 2), `Tự chấm ${modId}: ${ok}/${activeList.length}!`);
        document.getElementById('graderRes').innerHTML = `
          <div class="calc-badge-circle" style="width:128px;height:128px;margin:14px auto"><strong style="font-size:38px">${band.toFixed(1)}</strong><span>${ok}/${activeList.length} đúng</span></div>
          ${wrongs.length ? `<details class="cozy-toggle mint" open><summary>🔎 Xem lại ${wrongs.length} câu cần sửa · Review Missed</summary>${wrongs.map(w => `<div class="grader-fix"><strong>Câu / Q${w.it.q}:</strong> <em>"${esc(w.val || '—')}"</em> → <strong>${esc(w.it.ans)}</strong> · ${esc(w.it.why)}</div>`).join('')}</details>` : '<div class="scan-ok">🏆 Tuyệt đối 100%! · Perfect Score! Band 9.0 ready!</div>'}
          ${isMockTrial ? `<div style="text-align:center;margin-top:10px"><button type="button" class="cta-pill sm" id="graderUnlockAfterBtn">👑 Mở khóa trọn bộ 40 câu + Reading &amp; M41</button></div>` : ''}
        `;
        const guab = document.getElementById('graderUnlockAfterBtn');
        if (guab) guab.onclick = () => openProModal('Mở khóa trọn bộ Phiếu tự chấm 80 câu M40, 80 câu M41 & 20 câu GT M42!');
      };
    }
    paint(null);
    openModal('graderModal');
  }

  // =========================================================
  // PRO UPGRADE & VIETQR MODAL (35% FREE / 65% PRO)
  // =========================================================
  function openProModal(contextMsg) {
    const titleEl = document.getElementById('proModalTitle');
    const bodyEl = document.getElementById('proModalBody');
    const bank = proCfg.bank || {};
    const plans = proCfg.plans || [];

    if (state.isPro) {
      titleEl.textContent = PAYWALL_ENABLED
        ? '👑 Bạn đang ở chế độ PRO · Full 100% Access'
        : '🔓 Chế độ mở toàn bộ 100% để test · Test Mode';
      bodyEl.innerHTML = `
        <div class="scan-ok" style="text-align:center;margin-bottom:14px">
          ${PAYWALL_ENABLED
            ? '🎉 Đã mở khóa trọn bộ 42 Modules, 25 Task 1, 53 Task 2, 398 từ SRS, 25 Cue Cards, 20 Audio Scripts, 10 Hot 2026 &amp; 2 Full Mock Tests!'
            : '✅ Web đang mở 100% không khóa để bạn test thoải mái mọi bài học, mini-game, audio &amp; phiếu tự chấm!<span class="en-sub">Test mode active: all 42 modules, games, samples &amp; auto-graders are unlocked.</span>'}
          ${PAYWALL_ENABLED && state.proCode ? `<div style="margin-top:4px;font-size:12.5px">Mã đã kích hoạt / Code: <strong>${esc(state.proCode)}</strong></div>` : ''}
        </div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
          <button type="button" class="pill-btn dark" id="proBackFreeBtn">👀 Xem thử bảng giá &amp; Free 35%</button>
          <button type="button" class="cta-pill sm" id="proDoneCloseBtn">Tiếp tục học · Continue →</button>
        </div>
      `;
      document.getElementById('proBackFreeBtn').onclick = () => {
        state.isPro = false; state.proCode = ''; persist(); updateChrome();
        closeModal('proModal'); toast('Đã chuyển về chế độ Free 35% để xem thử!');
        renderHome();
      };
      document.getElementById('proDoneCloseBtn').onclick = () => closeModal('proModal');
      openModal('proModal');
      return;
    }

    titleEl.textContent = '👑 Mở khóa IELTS With Me PRO · Unlock Remaining 65%';
    function paint() {
      const plan = plans.find(p => p.id === state.proPlanId) || plans[plans.length - 1] || { id: '1y', name: 'Gói 1 Năm · 1-Year PRO', price: 499000, label: '499.000đ' };
      const transferContent = `${bank.transferPrefix || 'IELTSPRO'} ${state.proOrderRef}`;
      const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(bank.bankId || 'VCB')}-${encodeURIComponent(bank.accountNo || '')}-compact2.png?amount=${plan.price}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(bank.accountName || '')}`;
      bodyEl.innerHTML = `
        ${contextMsg ? `<div class="pro-ctx">🔒 ${esc(contextMsg)}</div>` : ''}
        <div class="pro-perks">
          <div class="pro-perk">✅ 27 Modules sâu + 2 Full Mocks<span class="en-sub">27 Deep Modules &amp; 2 Full Mocks</span></div>
          <div class="pro-perk">✅ 16 Task 1 &amp; 35 Task 2 còn lại<span class="en-sub">All 25 Charts &amp; 53 Essays</span></div>
          <div class="pro-perk">✅ Đủ 398 từ SRS &amp; 25 Cue Cards<span class="en-sub">Full Vocab Bank &amp; Cue Cards</span></div>
          <div class="pro-perk">✅ Đủ 10 Hot 2026 &amp; 4 Mini-Games<span class="en-sub">Unlimited 2026 Topics &amp; Arcade</span></div>
        </div>
        <div class="pro-plans">
          ${plans.map(p => `
            <button type="button" class="pro-plan ${p.id === plan.id ? 'active' : ''}" data-plan="${esc(p.id)}">
              <div class="pro-plan-top"><strong>${esc(p.name)}</strong><span class="pro-plan-tag">${esc(p.tag)}</span></div>
              <div class="pro-plan-price">${esc(p.label)}</div>
              <div class="pro-plan-desc">${esc(p.desc)}</div>
            </button>
          `).join('')}
        </div>
        <div class="pro-pay-grid">
          <div class="vietqr-box">
            <img src="${qrUrl}" alt="VietQR" onerror="this.style.display='none';this.nextElementSibling.style.display='block'">
            <div class="vietqr-fallback" style="display:none">📱 Mã QR cần mạng<br>Chuyển khoản theo thông tin bên cạnh nhé!</div>
          </div>
          <div>
            <div class="bank-row">Ngân hàng / Bank: <strong>${esc(bank.bankName || bank.bankId)}</strong></div>
            <div class="bank-row">Số TK / Account: <strong>${esc(bank.accountNo)}</strong></div>
            <div class="bank-row">Chủ TK / Name: <strong>${esc(bank.accountName)}</strong></div>
            <div class="bank-row">Số tiền / Amount: <strong style="color:var(--coral)">${esc(plan.label)}</strong></div>
            <div class="bank-row">Nội dung CK / Memo: <strong style="color:var(--sky-dark)">${esc(transferContent)}</strong></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
              <button type="button" class="pill-btn dark" style="height:34px;font-size:12.5px" id="copyBankBtn">📋 Copy thông tin · Copy Info</button>
            </div>
            <div style="font-size:12px;color:var(--muted);font-weight:700;margin-top:6px">${esc(bank.contactNote || '')}</div>
          </div>
        </div>
        <div class="code-box">
          <input id="proCodeInput" type="text" placeholder="Mã kích hoạt / Code (thử: IELTSPRO2026)">
          <button type="button" class="cta-pill mint sm" id="proActivateBtn">🔓 Kích hoạt · Activate PRO</button>
        </div>
        <div id="proCodeMsg" style="font-size:12.5px;font-weight:800;margin-top:6px;text-align:center"></div>
      `;
      bodyEl.querySelectorAll('[data-plan]').forEach(btn => {
        btn.onclick = () => { playSfx('pop'); state.proPlanId = btn.dataset.plan; paint(); };
      });
      document.getElementById('copyBankBtn').onclick = () => {
        const txt = `NH: ${bank.bankName} | STK: ${bank.accountNo} | Ten: ${bank.accountName} | So tien: ${plan.label} | ND: ${transferContent}`;
        if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('Đã copy thông tin chuyển khoản!'));
        else toast(txt);
      };
      document.getElementById('proActivateBtn').onclick = () => {
        const entered = (document.getElementById('proCodeInput').value || '').trim().toUpperCase();
        const valid = (proCfg.demoCodes || []).map(c => c.toUpperCase());
        if (valid.includes(entered)) {
          state.isPro = true; state.proCode = entered; persist(); updateChrome();
          playSfx('win'); launchConfetti(); closeModal('proModal');
          toast('🎉 Kích hoạt PRO thành công! Đã mở khóa 100% nội dung!');
          if (state.view === 'home') renderHome();
          else if (state.view === 'module') openModule(state.activeModId, state.activeVolId, state.stepIdx);
          else openTool(state.view, true);
        } else {
          playSfx('wrong');
          document.getElementById('proCodeMsg').innerHTML = '<span style="color:#B84228">Mã chưa đúng! Bản xem thử: nhập <strong>IELTSPRO2026</strong> nhé.</span>';
        }
      };
    }
    paint();
    openModal('proModal');
  }

  // =========================================================
  // MODALS: 30S POCKET CHEAT-SHEET, SMART REMINDERS (.ICS), SEARCH
  // =========================================================
  function openCheatModal() {
    const tabs = (arcade.cheatSheet && arcade.cheatSheet.tabs) || [];
    const tEl = document.getElementById('cheatTabs'), bEl = document.getElementById('cheatBody');
    const paint = () => {
      const cur = tabs.find(x => x.id === state.cheatTab) || tabs[0];
      tEl.innerHTML = tabs.map(t => `<button type="button" class="shelf-pill ${cur && cur.id === t.id ? 'active' : ''}" data-ct="${t.id}">${esc(t.label)}</button>`).join('');
      bEl.innerHTML = cur ? `<ul class="cheat-list">${cur.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>` : '';
      tEl.querySelectorAll('[data-ct]').forEach(btn => { btn.onclick = () => { playSfx('pop'); state.cheatTab = btn.dataset.ct; paint(); }; });
    };
    paint(); openModal('cheatModal');
  }

  function downloadDailyIcs(timeStr, note) {
    const parts = (timeStr || '20:30').split(':');
    const hh = String(Number(parts[0]) || 20).padStart(2, '0');
    const mm = String(Number(parts[1]) || 30).padStart(2, '0');
    const d = new Date();
    const dtStart = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${hh}${mm}00`;
    const dtEnd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${hh}${String(Math.min(59, Number(mm) + 10)).padStart(2, '0')}00`;
    const safeNote = String(note || 'Học IELTS 2 phút mỗi ngày!').replace(/[\r\n]+/g, ' ');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IELTS With Me//Study Reminder//VI',
      'BEGIN:VEVENT', `UID:ielts-with-me-${Date.now()}@local`,
      `DTSTAMP:${dtStart}Z`, `DTSTART:${dtStart}`, `DTEND:${dtEnd}`,
      'RRULE:FREQ=DAILY',
      'SUMMARY:⏰ IELTS With Me — 2 phút giữ lửa Streak!',
      `DESCRIPTION:${safeNote}`,
      'BEGIN:VALARM', 'TRIGGER:-PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${safeNote}`, 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'IELTS_With_Me_Daily_Reminder.ics';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    toast('📅 Đã tải file lịch .ics! Mở ra để thêm vào Google/iPhone Calendar.');
  }

  function openReminderModal() {
    const r = state.reminder;
    document.getElementById('remindBody').innerHTML = `
      <div class="remind-field"><label>Giờ nhắc học · Daily Time</label><input id="remTime" type="time" value="${esc(r.time || '20:30')}"></div>
      <div class="remind-field"><label>Câu nhắc nhở · Custom Message</label><input id="remNote" type="text" value="${esc(r.note)}"></div>
      <label style="display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:800;margin:10px 0 14px;cursor:pointer">
        <input id="remOn" type="checkbox" ${r.enabled ? 'checked' : ''}> Bật báo nhẹ khi mở tab · In-tab alert
      </label>
      <div style="display:grid;gap:8px">
        <button class="cta-pill" id="remSaveBtn" type="button">💾 Lưu nhắc học · Save</button>
        <button class="pill-btn dark" id="remIcsBtn" type="button" style="justify-content:center">📅 Tải lịch .ics · Add to Calendar</button>
        <button class="pill-btn" id="remCopyBtn" type="button" style="justify-content:center">📋 Copy gửi Zalo · Copy Note</button>
      </div>
    `;
    document.getElementById('remSaveBtn').onclick = () => {
      state.reminder.time = document.getElementById('remTime').value || '20:30';
      state.reminder.note = document.getElementById('remNote').value.trim() || 'Chỉ 2 phút IELTS thôi! 🔥';
      state.reminder.enabled = document.getElementById('remOn').checked;
      state.reminder.lastFired = '';
      persist(); playSfx('correct');
      if (state.reminder.enabled && 'Notification' in window && Notification.permission === 'default') {
        try { Notification.requestPermission(); } catch (e) {}
      }
      toast(`Đã lưu nhắc học lúc ${state.reminder.time}!`);
      closeModal('remindModal');
    };
    document.getElementById('remIcsBtn').onclick = () => {
      downloadDailyIcs(document.getElementById('remTime').value, document.getElementById('remNote').value);
    };
    document.getElementById('remCopyBtn').onclick = () => {
      const txt = `⏰ [${document.getElementById('remTime').value}] ${document.getElementById('remNote').value}`;
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('Đã copy câu nhắc!'));
      else toast(txt);
    };
    openModal('remindModal');
  }

  // In-tab gentle reminder check every 30s
  setInterval(() => {
    const r = state.reminder;
    if (!r || !r.enabled || !r.time) return;
    const d = new Date();
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const td = todayStr();
    if (hm === r.time && r.lastFired !== td) {
      r.lastFired = td; persist(); playSfx('win');
      document.getElementById('reminderBannerText').textContent = `⏰ ${r.note}`;
      document.getElementById('reminderBanner').classList.remove('hidden');
      if ('Notification' in window && Notification.permission === 'granted') {
        try { new Notification('IELTS With Me', { body: r.note }); } catch (e) {}
      }
    }
  }, 30000);

  // Global search
  const searchInput = document.getElementById('globalSearch');
  const searchList = document.getElementById('searchResults');
  function runSearch() {
    const q = searchInput.value.trim().toLowerCase();
    const hits = [];
    if (q.length < 2) {
      (arcade.hotTopics2026 || []).slice(0, 4).forEach(ht => hits.push({ label: `${ht.emoji} ${ht.title}`, sub: isHotLocked(ht.id) ? 'Hot 2026 🔒' : 'Hot 2026', go: () => { if (isHotLocked(ht.id)) return openProModal('Mở khóa trọn bộ 10 chủ đề dự đoán IELTS Hot 2026'); state.activeHotId = ht.id; openTool('hot', true); } }));
      catalog.modules.slice(0, 4).forEach(m => { const meta = MOD_META[m.id] || {}; hits.push({ label: `${m.id} · ${meta.short || m.title}`, sub: isModuleLocked(m.id) ? `${m.volShort} 🔒` : m.volShort, go: () => openModule(m.id, m.volId, 0) }); });
    } else {
      (arcade.hotTopics2026 || []).forEach(ht => { if ((ht.title + ' ' + ht.tag + ' ' + ht.thesis).toLowerCase().includes(q)) hits.push({ label: `${ht.emoji} ${ht.title}`, sub: isHotLocked(ht.id) ? 'Hot 2026 🔒' : 'Hot 2026', go: () => { if (isHotLocked(ht.id)) return openProModal('Mở khóa trọn bộ 10 chủ đề dự đoán IELTS Hot 2026'); state.activeHotId = ht.id; openTool('hot', true); } }); });
      catalog.modules.forEach(m => { const meta = MOD_META[m.id] || {}; if ((m.id + ' ' + m.title + ' ' + (meta.short || '')).toLowerCase().includes(q)) hits.push({ label: `${m.id} · ${meta.short || m.title}`, sub: isModuleLocked(m.id) ? `${m.volShort} 🔒` : m.volShort, go: () => openModule(m.id, m.volId, 0) }); });
      vocabBank.forEach((v, vi) => { if ((v.en + ' ' + v.vi + ' ' + v.cat).toLowerCase().includes(q)) hits.push({ label: `${v.en} — ${v.vi}`, sub: isVocabLocked(vi) ? 'Từ vựng 🔒' : 'Từ vựng', go: () => { if (isVocabLocked(vi)) return openProModal(`Mở khóa trọn bộ ${vocabBank.length} từ vựng & collocations Band 7.5–9.0!`); state.fcCat = v.cat; state.fcIdx = (state.isPro ? vocabBank : vocabBank.slice(0, proCfg.freeVocabLimit || 140)).filter(x => x.cat === v.cat).indexOf(v); state.vqActive = false; openTool('vocab'); } }); });
      (sampleBank.task1 || []).forEach((s, si) => { if ((s.id + ' ' + s.title + ' ' + (s.type || '')).toLowerCase().includes(q)) hits.push({ label: `${s.id} · ${s.title}`, sub: isSampleLocked('t1', si) ? 'Writing 🔒' : 'Writing', go: () => { if (isSampleLocked('t1', si)) return openProModal('Mở khóa trọn bộ 25 bài mẫu Task 1 (kèm ảnh biểu đồ gốc)!'); state.activeSample = s; state.wTab = 't1'; openTool('writing'); } }); });
      (sampleBank.task2 || []).forEach((s, si) => { if ((s.id + ' ' + s.title + ' ' + (s.type || '')).toLowerCase().includes(q)) hits.push({ label: `${s.id} · ${s.title}`, sub: isSampleLocked('t2', si) ? 'Writing 🔒' : 'Writing', go: () => { if (isSampleLocked('t2', si)) return openProModal('Mở khóa trọn bộ 53 bài luận mẫu Task 2 song ngữ EN–VI!'); state.activeSample = s; state.wTab = 't2'; openTool('writing'); } }); });
    }
    searchList.innerHTML = hits.slice(0, 20).map((h, i) => `<div class="search-hit" data-sh="${i}"><strong>${esc(h.label)}</strong><small>${esc(h.sub)}</small></div>`).join('') || '<div class="search-hit">Không tìm thấy kết quả phù hợp.</div>';
    searchList.querySelectorAll('[data-sh]').forEach(el => { el.onclick = () => { closeModal('searchModal'); hits[Number(el.dataset.sh)].go(); }; });
  }

  // Wire global events
  const utilBtn = document.getElementById('utilPopBtn'), utilPop = document.getElementById('utilPopover');
  document.getElementById('homeBtn').onclick = () => { playSfx('pop'); renderHome(); };
  document.getElementById('overallPill').onclick = () => {
    playSfx('pop');
    state.missionsOpen = !state.missionsOpen;
    if (state.view !== 'home') { state.shelf = 'START'; renderHome(); }
    else { renderHome(); }
  };
  document.getElementById('proPillBtn').onclick = () => { playSfx('pop'); openProModal(''); };
  document.getElementById('proMenuBtn').onclick = () => { utilPop.classList.add('hidden'); playSfx('pop'); openProModal(''); };
  document.getElementById('proCloseBtn').onclick = () => closeModal('proModal');
  document.getElementById('cheatOpenBtn').onclick = () => { utilPop.classList.add('hidden'); playSfx('pop'); openCheatModal(); };
  document.getElementById('cheatCloseBtn').onclick = () => closeModal('cheatModal');
  document.getElementById('remindOpenBtn').onclick = () => { utilPop.classList.add('hidden'); playSfx('pop'); openReminderModal(); };
  document.getElementById('remindCloseBtn').onclick = () => closeModal('remindModal');
  document.getElementById('sfxBtn').onclick = () => { state.sfxOn = !state.sfxOn; persist(); updateChrome(); if (state.sfxOn) playSfx('pop'); toast(state.sfxOn ? 'Đã bật âm thanh vui tai 🔔' : 'Đã tắt âm thanh'); };
  document.getElementById('rbPlayBtn').onclick = () => { document.getElementById('reminderBanner').classList.add('hidden'); state.arcadeGame = 'match'; openTool('arcade'); };
  document.getElementById('rbCloseBtn').onclick = () => document.getElementById('reminderBanner').classList.add('hidden');
  document.getElementById('searchOpenBtn').onclick = () => { openModal('searchModal'); runSearch(); setTimeout(() => searchInput.focus(), 60); };
  document.getElementById('searchCloseBtn').onclick = () => closeModal('searchModal');
  document.getElementById('answerCloseBtn').onclick = () => closeModal('answerModal');
  document.getElementById('graderCloseBtn').onclick = () => closeModal('graderModal');
  searchInput.oninput = runSearch;

  utilBtn.onclick = (e) => { e.stopPropagation(); utilPop.classList.toggle('hidden'); };
  document.getElementById('ttsEngine').onchange = updateChrome;
  document.getElementById('ttsRate').onchange = updateChrome;
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.tts-wrap')) utilPop.classList.add('hidden');
    const jm = document.getElementById('jumpMenu'); if (jm && !e.target.closest('.jump-wrap')) jm.classList.add('hidden');
    if (e.target.classList.contains('modal-backdrop')) e.target.classList.add('hidden');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { ['searchModal','answerModal','cheatModal','remindModal','graderModal','proModal'].forEach(closeModal); utilPop.classList.add('hidden'); }
  });

  // Boot!
  ensureTodayStreak();
  updateChrome();
  renderHome();
})();

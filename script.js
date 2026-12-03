(() => {
  'use strict';

  // ---------- ابزارهای کمکی ----------
  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rollDie = () => 1 + Math.floor(Math.random() * 6);
  const board = $('board');
  const PN = { red: 'قرمز', blue: 'آبی', green: 'سبز', yellow: 'زرد' };
  const COLORS = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: ['red', 'green', 'yellow', 'blue'] };
  const COUNTS = { snake: [2, 4], ludo: [2, 3, 4] };

  let game = null;   // وضعیت بازی جاری
  let pref = { style: 'auto', dark: null };
  try { Object.assign(pref, JSON.parse(localStorage.getItem('mm-pref')) || {}); } catch (e) { /* بدون ذخیره */ }

  // ---------- تشخیص پلتفرم و تم ----------
  function detectPlatform() {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    // ویژگی‌های CSS و نوع اشاره‌گر، برای WebView و مرورگرهایی که UA آن‌ها مبهم است
    if (matchMedia('(pointer: coarse)').matches && CSS.supports('-webkit-touch-callout', 'none')) return 'ios';
    return 'desktop';
  }

  function applyTheme() {
    const plat = pref.style === 'auto' ? detectPlatform() : pref.style;
    const dark = pref.dark ?? matchMedia('(prefers-color-scheme: dark)').matches;
    document.body.className = `${plat}${dark ? ' dark' : ''}`;
    $('darkToggle').checked = dark;
    document.querySelectorAll('#styleSeg button').forEach(b => b.classList.toggle('on', b.dataset.style === pref.style));
    document.querySelector('meta[name="theme-color"]').content =
      dark ? '#000000' : (plat === 'android' ? '#fef7ff' : '#f2f2f7');
  }

  function savePref() {
    try { localStorage.setItem('mm-pref', JSON.stringify(pref)); } catch (e) { /* بدون ذخیره */ }
  }

  // ---------- مار و پله: داده‌ها ----------
  const LADDERS = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
  const SNAKES = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
  const JUMPS = { ...LADDERS, ...SNAKES };

  // مختصات خانه n روی شبکه ۱۰×۱۰ (برای خط‌های مار و نردبان)
  function snakeXY(n) {
    const r = Math.floor((n - 1) / 10);
    const c = r % 2 === 0 ? (n - 1) % 10 : 9 - (n - 1) % 10;
    return [c * 10 + 5, (9 - r) * 10 + 5];
  }

  function jumpsSVG() {
    let s = '<svg viewBox="0 0 100 100" preserveAspectRatio="none">';
    for (const [a, b] of Object.entries(LADDERS)) {
      const [x1, y1] = snakeXY(+a), [x2, y2] = snakeXY(b);
      s += `<line class="ladder" x1="${x1 - 1.5}" y1="${y1}" x2="${x2 - 1.5}" y2="${y2}"/>`;
      s += `<line class="ladder" x1="${x1 + 1.5}" y1="${y1}" x2="${x2 + 1.5}" y2="${y2}"/>`;
    }
    for (const [a, b] of Object.entries(SNAKES)) {
      const [x1, y1] = snakeXY(+a), [x2, y2] = snakeXY(b);
      s += `<path class="sn-line" d="M${x1} ${y1} Q${(x1 + x2) / 2 + 10} ${(y1 + y2) / 2} ${x2} ${y2}"/>`;
    }
    return s + '</svg>';
  }

  function buildSnake() {
    board.style.setProperty('--n', 10);
    for (let gr = 0; gr < 10; gr++) {
      const r = 9 - gr;                       // ردیف از پایین
      for (let c = 0; c < 10; c++) {
        const num = r * 10 + (r % 2 === 0 ? c + 1 : 10 - c);
        const cell = document.createElement('div');
        cell.className = 'cell' + ((r + c) % 2 ? ' alt' : '');
        cell.style.gridRow = gr + 1;
        cell.style.gridColumn = c + 1;
        cell.innerHTML = `<span class="num">${num}</span><div class="tokens"></div>`;
        board.append(cell);
        game.cells[num] = cell;
      }
    }
    board.insertAdjacentHTML('beforeend', jumpsSVG());
  }

  function renderSnake() {
    board.querySelectorAll('.tok').forEach(t => t.remove());
    const tray = $('tray');
    tray.innerHTML = '';
    game.pos.forEach((p, i) => {
      const t = document.createElement('i');
      t.className = `tok ${game.colors[i]}`;
      if (p === 0) tray.append(t);
      else game.cells[p].querySelector('.tokens').append(t);
    });
  }

  async function snakeRoll() {
    const g = game, i = g.cur, from = g.pos[i], d = rollDie();
    g.busy = true;
    showDice(d);
    if (from + d > 100) {
      msg(`${d} زیاد است؛ باید دقیقاً به ۱۰۰ برسی`);
      render();
      await sleep(900);
      if (game !== g) return;
      return nextTurn();
    }
    for (let k = 1; k <= d; k++) {
      g.pos[i] = from + k;
      render();
      await sleep(230);
      if (game !== g) return;
    }
    const to = g.pos[i];
    if (to in JUMPS) {
      msg(to in LADDERS ? '🪜 نردبان! بالا رفتی' : '🐍 مار! پایین آمدی');
      await sleep(500);
      if (game !== g) return;
      g.pos[i] = JUMPS[to];
      render();
      await sleep(250);
      if (game !== g) return;
    }
    if (g.pos[i] === 100) return finish(i);
    msg('');
    nextTurn();
  }

  // ---------- منچ: داده‌ها ----------
  // مسیر ۵۲ خانه‌ای به‌صورت [ردیف، ستون] روی شبکه ۱۵×۱۵
  const TRACK = [
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7],
    [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14], [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8],
    [14, 8], [14, 7], [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2],
    [8, 1], [8, 0], [7, 0], [6, 0]
  ];
  const LUDO = {
    red:    { start: 0, base: [0, 0], home: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]] },
    green:  { start: 13, base: [0, 9], home: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]] },
    yellow: { start: 26, base: [9, 9], home: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]] },
    blue:   { start: 39, base: [9, 0], home: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]] }
  };
  const SLOT = [[1, 1], [1, 4], [4, 1], [4, 4]];          // جای ۴ مهره در خانه شروع
  const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);   // خانه‌های امن
  const FINISH = 56;                                       // مهره به این عدد که برسد به خانه پایانی می‌رسد

  // موقعیت مهره: p = -1 در خانه شروع، 0..50 روی مسیر، 51..55 ستون خانگی، 56 پایان
  function ludoCoord(color, p, k) {
    const L = LUDO[color];
    if (p === -1) return [L.base[0] + SLOT[k][0], L.base[1] + SLOT[k][1]];
    if (p <= 50) return TRACK[(L.start + p) % 52];
    return L.home[p - 51];
  }

  function buildLudo() {
    board.style.setProperty('--n', 15);
    board.classList.add('ludo');
    const trackIdx = new Map(TRACK.map(([r, c], i) => [r * 15 + c, i]));
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const cell = document.createElement('div');
        const ti = trackIdx.get(r * 15 + c);
        let cls = 'void';
        const base = Object.entries(LUDO).find(([, v]) =>
          r >= v.base[0] && r < v.base[0] + 6 && c >= v.base[1] && c < v.base[1] + 6);
        const home = Object.entries(LUDO).find(([, v]) => v.home.some(([hr, hc]) => hr === r && hc === c));
        if (ti !== undefined) {
          cls = 'cell trk';
          const st = Object.entries(LUDO).find(([, v]) => v.start === ti);
          if (st) cls += ` start ${st[0]}`;
        } else if (home) {
          cls = `cell zone ${home[0]}`;
        } else if (base) {
          const [name, v] = base;
          const dr = r - v.base[0], dc = c - v.base[1];
          cls = `cell zone ${name}` + ([1, 4].includes(dr) && [1, 4].includes(dc) ? ' slot' : '');
        } else if (r >= 6 && r <= 8 && c >= 6 && c <= 8) {
          cls = 'cell center';
        }
        cell.className = cls.startsWith('cell') ? cls : 'cell void';
        cell.style.gridRow = r + 1;
        cell.style.gridColumn = c + 1;
        cell.innerHTML = '<div class="tokens"></div>';
        board.append(cell);
        game.grid[r * 15 + c] = cell;
      }
    }
  }

  function renderLudo() {
    board.querySelectorAll('.tok').forEach(t => t.remove());
    game.pieces.forEach((arr, pi) => {
      const color = game.colors[pi];
      arr.forEach((p, k) => {
        if (p === FINISH) return;
        const [r, c] = ludoCoord(color, p, k);
        const t = document.createElement('i');
        const movable = game.phase === 'move' && pi === game.cur && game.legal.includes(k);
        t.className = `tok ${color}${movable ? ' mv' : ''}`;
        t.dataset.k = k;
        game.grid[r * 15 + c].querySelector('.tokens').append(t);
      });
    });
  }

  const canMove = (p, d) => p === -1 ? d === 6 : (p < FINISH && p + d <= FINISH);

  async function ludoRoll() {
    const g = game, i = g.cur, d = rollDie();
    g.busy = true;
    g.dice = d;
    showDice(d);
    render();
    const legal = [0, 1, 2, 3].filter(k => canMove(g.pieces[i][k], d));
    if (!legal.length) {
      msg('حرکتی ممکن نیست');
      render();
      await sleep(900);
      if (game !== g) return;
      return nextTurn();
    }
    if (legal.length === 1) {
      msg('');
      await sleep(400);
      if (game !== g) return;
      return ludoMove(legal[0]);
    }
    g.busy = false;
    g.phase = 'move';
    g.legal = legal;
    msg('یکی از مهره‌های روشن را انتخاب کنید');
    render();
  }

  async function ludoMove(k) {
    const g = game, i = g.cur, pl = g.pieces[i], d = g.dice;
    g.busy = true;
    g.phase = 'anim';
    g.legal = [];
    render();
    const steps = pl[k] === -1 ? 1 : d;
    for (let s = 0; s < steps; s++) {
      pl[k] = pl[k] === -1 ? 0 : pl[k] + 1;
      render();
      await sleep(170);
      if (game !== g) return;
    }
    // زدن مهره حریف روی خانه غیرامن
    let captured = null;
    if (pl[k] <= 50) {
      const idx = (LUDO[g.colors[i]].start + pl[k]) % 52;
      if (!SAFE.has(idx)) {
        g.pieces.forEach((other, j) => {
          if (j === i) return;
          other.forEach((q, m) => {
            if (q >= 0 && q <= 50 && (LUDO[g.colors[j]].start + q) % 52 === idx) {
              other[m] = -1;
              captured = g.colors[j];
            }
          });
        });
      }
    }
    msg(captured ? `💥 مهره ${PN[captured]} به خانه شروع برگشت` : '');
    render();
    if (pl.every(q => q === FINISH)) return finish(i);
    nextTurn(d === 6);
  }

  // ---------- مشترک ----------
  function nextTurn(again = false) {
    const g = game;
    if (!again) g.cur = (g.cur + 1) % g.n;
    g.busy = false;
    g.phase = 'roll';
    g.legal = [];
    if (again) msg('۶ آوردی؛ دوباره تاس بینداز');
    render();
  }

  function finish(i) {
    game.over = true;
    game.busy = false;
    $('winText').textContent = `🏆 ${PN[game.colors[i]]} برنده شد!`;
    $('winner').classList.remove('hidden');
    render();
  }

  function render() {
    if (!game) return;
    const g = game;
    if (g.type === 'snake') renderSnake(); else renderLudo();
    $('status').innerHTML = g.over
      ? 'بازی تمام شد'
      : `نوبت: <span class="dot ${g.colors[g.cur]}"></span>${PN[g.colors[g.cur]]}`;
    $('rollBtn').disabled = g.busy || g.over || g.phase !== 'roll';
  }

  function showDice(d) {
    const el = $('dice');
    el.textContent = d;
    el.classList.remove('roll');
    void el.offsetWidth;          // شروع دوباره انیمیشن
    el.classList.add('roll');
  }

  function msg(t) { $('msg').textContent = t; }

  function roll() {
    if (!game || game.busy || game.over || game.phase !== 'roll') return;
    msg('');
    if (game.type === 'snake') snakeRoll(); else ludoRoll();
  }

  function startGame(type, n) {
    $('winner').classList.add('hidden');
    $('setup').classList.add('hidden');
    show('game');
    $('title').textContent = type === 'snake' ? 'مار و پله' : 'منچ';
    board.className = `board ${type === 'snake' ? 'snake' : ''}`;
    board.innerHTML = '';
    $('dice').textContent = '·';
    msg('');
    game = {
      type, n, colors: COLORS[n], cur: 0, busy: false, over: false,
      phase: 'roll', legal: [], dice: 0, cells: [], grid: [],
      pos: COLORS[n].map(() => 0),
      pieces: COLORS[n].map(() => [-1, -1, -1, -1])
    };
    if (type === 'snake') buildSnake(); else buildLudo();
    render();
  }

  function show(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === name));
  }

  function toMenu() {
    game = null;
    $('winner').classList.add('hidden');
    show('menu');
  }

  function restart() {
    if (game) startGame(game.type, game.n);
  }

  // ---------- رویدادها ----------
  document.querySelectorAll('[data-game]').forEach(b => b.onclick = () => {
    const type = b.dataset.game;
    $('countBtns').innerHTML = '';
    COUNTS[type].forEach(n => {
      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.textContent = `${n} نفره`;
      btn.onclick = () => startGame(type, n);
      $('countBtns').append(btn);
    });
    $('setup').classList.remove('hidden');
  });

  document.querySelectorAll('#styleSeg button').forEach(b => b.onclick = () => {
    pref.style = b.dataset.style;
    savePref();
    applyTheme();
  });
  $('darkToggle').onchange = e => { pref.dark = e.target.checked; savePref(); applyTheme(); };

  $('rollBtn').onclick = roll;
  $('backBtn').onclick = toMenu;
  $('menuBtn').onclick = toMenu;
  $('restartBtn').onclick = restart;
  $('againBtn').onclick = restart;

  // انتخاب مهره در منچ
  board.addEventListener('click', e => {
    if (!game || game.type !== 'ludo' || game.phase !== 'move') return;
    const t = e.target.closest('.tok.mv');
    if (t) ludoMove(+t.dataset.k);
  });

  // ---------- راه‌اندازی ----------
  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
  }
  applyTheme();
})();
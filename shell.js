/* 天马 · App 外壳：大厅 → 剧集详情 → 播放器；设置 / 存档 / 图鉴 / 菜单。 */
(function () {
  'use strict';
  const S = window.Story, N = S.nodes, K = S.children, $ = id => document.getElementById(id);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const KEY = 'mochebus-v5', NEND = S.endings.length;
  const DEF = { subs: 'std', fastRate: 2, countdown: 0, haptic: true };
  const mem = { prog: {}, ends: [], choices: {}, from: {}, last: null, saves: [null, null, null], set: Object.assign({}, DEF) };
  let noSave = false;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (s && s.prog) { Object.assign(mem, s); if (!Array.isArray(mem.saves)) mem.saves = [null, null, null]; }
    mem.set = Object.assign({}, DEF, (s && s.set) || {});
  } catch (e) { }
  const q = new URLSearchParams(location.search);
  if (q.get('all')) { noSave = true; S.order.forEach(id => { mem.prog[id] = N[id].dur; }); S.endings.forEach(id => { if (!mem.ends.includes(id)) mem.ends.push(id); }); }
  const persist = () => { if (noSave) return; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { } };
  const app = $('app'), disc = id => mem.prog[id] !== undefined;
  const lbl = id => S.chap(id) + ' · ' + N[id].title;
  const ago = ts => { const d = (Date.now() - ts) / 1000; return d < 60 ? '刚刚' : d < 3600 ? Math.floor(d / 60) + ' 分钟前' : d < 86400 ? Math.floor(d / 3600) + ' 小时前' : Math.floor(d / 86400) + ' 天前'; };
  const lastPlayable = () => (mem.last && N[mem.last.node] && !N[mem.last.node].end) ? mem.last : null;
  function trail() {
    const ids = []; let id = 'open';
    const seen = {}; while (id && disc(id) && !seen[id]) { seen[id] = 1; ids.push(id); const kids = (K[id] || []).filter(disc); id = kids.find(k => mem.choices[id] === k) || (kids.length === 1 ? kids[0] : null); }
    return ids;
  }

  const sv = (d, extra) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>' + d + '</svg>';
  const I = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m8 5 12 7-12 7z"/></svg>',
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
    back: sv('<path d="m15 5-7 7 7 7"/>', ' stroke-width="2.2"'),
    gear: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.9 1.9M16.6 16.6l1.9 1.9M18.5 5.5l-1.9 1.9M7.4 16.6l-1.9 1.9"/>'),
    home: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 3 10.5V21h6.2v-6h5.6v6H21V10.5z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4.2"/><path d="M3.8 21c.6-4.4 4-6.6 8.2-6.6s7.6 2.2 8.2 6.6z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/></svg>',
    save: sv('<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>'),
    refresh: sv('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>', ' stroke-width="2.1"'),
    lock: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10V8a5 5 0 0 1 10 0v2h1.5v11h-13V10zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>',
    share: sv('<path d="M12 15V4M8 8l4-4 4 4M5 13v7h14v-7"/>'),
    plus: sv('<path d="M12 5v14M5 12h14"/>', ' stroke-width="2.2"'),
    cc: sv('<rect x="3" y="5" width="18" height="14" rx="4.5"/><path d="M10.2 10.1a2.3 2.3 0 1 0 0 3.8M16.2 10.1a2.3 2.3 0 1 0 0 3.8"/>', ' stroke-width="1.9"'),
    ff: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.5 5.5v13l8-6.5zM12 5.5v13l8-6.5z"/></svg>',
    timer: sv('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.8h5"/>', ' stroke-width="1.9"'),
    vib: sv('<rect x="8" y="3.5" width="8" height="17" rx="2.5"/><path d="M4.5 8v8M19.5 8v8M2 10.5v3M22 10.5v3"/>', ' stroke-width="1.9"'),
    book: sv('<path d="M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M8.5 9h6M8.5 12.5h6"/>', ' stroke-width="1.9"')
  };

  /* ---------- 缩略图 ---------- */
  const thumbCache = {}, urlCache = {};
  function thumb(id) {
    if (!thumbCache[id]) { const cv = document.createElement('canvas'); cv.width = 90; cv.height = 160; Scenes.render(cv.getContext('2d'), 90, 160, N[id], N[id].dur * .45, N[id].dur * .45); thumbCache[id] = cv; }
    return thumbCache[id];
  }
  const thumbUrl = id => urlCache[id] || (urlCache[id] = thumb(id).toDataURL('image/jpeg', .8));

  /* ---------- 海报（程序绘制的关键画面） ---------- */
  const FONT = '"Helvetica Neue","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
  const rf = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const LG = (c, x0, y0, x1, y1, st) => { const g = c.createLinearGradient(x0, y0, x1, y1); st.forEach(a => g.addColorStop(a[0], a[1])); return g; };
  const RG = (c, x, y, r0, r1, st) => { const g = c.createRadialGradient(x, y, r0, x, y, r1); st.forEach(a => g.addColorStop(a[0], a[1])); return g; };
  function glowAt(c, x, y, r, rgb, a) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = RG(c, x, y, 0, r, [[0, 'rgba(' + rgb + ',' + a + ')'], [1, 'rgba(' + rgb + ',0)']]); c.fillRect(x - r, y - r, r * 2, r * 2); c.restore(); }
  function sil(c, x, base, hh, col) {
    c.fillStyle = col; c.beginPath(); c.ellipse(x, base - hh * .9, hh * .06, hh * .075, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(x - hh * .12, base - hh * .78); c.quadraticCurveTo(x, base - hh * .84, x + hh * .12, base - hh * .78); c.lineTo(x + hh * .14, base - hh * .38); c.lineTo(x + hh * .06, base - hh * .38); c.lineTo(x + hh * .06, base); c.lineTo(x - hh * .06, base); c.lineTo(x - hh * .06, base - hh * .38); c.lineTo(x - hh * .14, base - hh * .38); c.closePath(); c.fill();
  }
  const rrp = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const ART = {
    sea(c, w, h) {
      c.fillStyle = LG(c, 0, 0, 0, h, [[0, '#4db0d0'], [.38, '#0d4a6b'], [1, '#020a14']]); c.fillRect(0, 0, w, h);
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) { const x = w * (.05 + i * .18), sp = w * (.05 + .05 * rf(i)); c.fillStyle = LG(c, 0, 0, 0, h * .8, [[0, 'rgba(190,240,255,.24)'], [1, 'rgba(190,240,255,0)']]); c.beginPath(); c.moveTo(x, 0); c.lineTo(x + sp, 0); c.lineTo(x + sp * 3.5 - w * .15, h * .85); c.lineTo(x - sp * 2 - w * .15, h * .85); c.closePath(); c.fill(); }
      c.restore();
      for (let i = 0; i < 26; i++) { c.strokeStyle = 'rgba(220,250,255,' + (.12 + .3 * rf(i + 9)) + ')'; c.lineWidth = 1; c.beginPath(); c.arc(w * rf(i), h * (.12 + .8 * rf(i + 3)), 2 + rf(i + 5) * w * .018, 0, 7); c.stroke(); }
      glowAt(c, w * .5, h * .58, w * .55, '120,230,255', .6);
      for (let k = 1; k <= 4; k++) { c.strokeStyle = 'rgba(170,245,255,' + .42 / k + ')'; c.lineWidth = 1.4; c.beginPath(); c.arc(w * .5, h * .58, w * .075 * k, 0, 7); c.stroke(); }
      c.fillStyle = '#effdff'; c.beginPath(); c.arc(w * .5, h * .58, w * .024, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 1; c.beginPath(); c.moveTo(w * .5, 0); c.lineTo(w * .5, h * .56); c.stroke();
      sil(c, w * .5, h * 1.02, h * .3, '#010509');
    },
    letter(c, w, h) {
      c.fillStyle = LG(c, 0, 0, 0, h, [[0, '#240609'], [1, '#070203']]); c.fillRect(0, 0, w, h); glowAt(c, w * .5, h * .4, w * .85, '190,30,45', .5);
      c.save(); c.translate(w * .5, h * .4); c.rotate(-.13); const ew = w * .58, eh = ew * .68;
      c.fillStyle = 'rgba(0,0,0,.45)'; rrp(c, -ew / 2 + 8, -eh / 2 + 14, ew, eh, 8); c.fill();
      c.fillStyle = LG(c, 0, -eh / 2, 0, eh / 2, [[0, '#f3e9d8'], [1, '#c9bba3']]); rrp(c, -ew / 2, -eh / 2, ew, eh, 8); c.fill();
      c.fillStyle = '#dccdb4'; c.beginPath(); c.moveTo(-ew / 2, -eh / 2); c.lineTo(0, eh * .08); c.lineTo(ew / 2, -eh / 2); c.closePath(); c.fill();
      glowAt(c, 0, eh * .08, ew * .4, '220,40,50', .7);
      c.fillStyle = RG(c, -3, eh * .05, 2, ew * .1, [[0, '#e0303d'], [1, '#8f0d18']]); c.beginPath(); c.arc(0, eh * .08, ew * .09, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,180,180,.5)'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, eh * .08, ew * .06, 0, 7); c.stroke();
      c.restore();
      for (let i = 0; i < 16; i++) { c.save(); c.translate(w * rf(i + 2), h * (.08 + .5 * rf(i + 8))); c.rotate(rf(i) * 6); c.fillStyle = 'rgba(240,225,200,' + (.15 + .3 * rf(i + 4)) + ')'; c.fillRect(-4, -6, 8 + rf(i) * 6, 11); c.restore(); }
    },
    store(c, w, h) {
      c.fillStyle = LG(c, 0, 0, 0, h, [[0, '#120c2b'], [.55, '#2b1746'], [1, '#8a4560']]); c.fillRect(0, 0, w, h);
      const x = w * .12, y = h * .26, ww = w * .76, hh = h * .36;
      glowAt(c, w * .5, y + hh * .5, w * .95, '255,175,100', .5);
      c.fillStyle = LG(c, 0, y, 0, y + hh, [[0, '#ffe5b4'], [1, '#ffab55']]); rrp(c, x, y, ww, hh, 14); c.fill();
      c.fillStyle = 'rgba(120,60,20,.35)'; for (let i = 1; i < 4; i++) c.fillRect(x + 10, y + hh * i / 4, ww - 20, 3);
      c.fillStyle = 'rgba(150,70,30,.5)'; for (let i = 0; i < 12; i++) c.fillRect(x + 16 + (i % 6) * ww * .13, y + 10 + Math.floor(i / 6) * hh * .24, ww * .08, hh * .14);
      sil(c, w * .56, y + hh, hh * .8, '#2c1409');
      c.strokeStyle = '#ff6fa8'; c.lineWidth = 3; c.shadowColor = '#ff4f94'; c.shadowBlur = 14; rrp(c, w * .3, y - h * .075, w * .4, h * .05, 10); c.stroke(); c.shadowBlur = 0;
      c.strokeStyle = 'rgba(200,215,255,.3)'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 70; i++) { const rx = w * rf(i) * 1.1, ry = h * rf(i + 40); c.moveTo(rx, ry); c.lineTo(rx - 5, ry + 18); } c.stroke();
      c.fillStyle = LG(c, 0, y + hh, 0, h, [[0, 'rgba(255,170,90,.35)'], [1, 'rgba(255,170,90,0)']]); c.fillRect(0, y + hh, w, h - y - hh);
    },
    contract(c, w, h) {
      c.fillStyle = LG(c, 0, 0, 0, h, [[0, '#1d0a26'], [.55, '#6a1f56'], [1, '#e56b95']]); c.fillRect(0, 0, w, h); glowAt(c, w * .5, h * .38, w * .75, '255,160,200', .45);
      c.strokeStyle = 'rgba(255,200,225,.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(w * .4, h * .42, w * .26, 0, 7); c.stroke(); c.beginPath(); c.arc(w * .6, h * .42, w * .26, 0, 7); c.stroke();
      sil(c, w * .36, h * .86, h * .5, '#16061a'); sil(c, w * .64, h * .86, h * .46, '#16061a');
      for (let i = 0; i < 26; i++) { c.save(); c.translate(w * rf(i + 1), h * rf(i + 20) * .85); c.rotate(rf(i) * 6); c.fillStyle = 'rgba(255,196,218,' + (.25 + .4 * rf(i + 5)) + ')'; c.beginPath(); c.ellipse(0, 0, 3 + rf(i + 3) * 5, 1.8 + rf(i + 7) * 2, 0, 0, 7); c.fill(); c.restore(); }
    },
    last(c, w, h) {
      const hz = h * .55; c.fillStyle = LG(c, 0, 0, 0, hz, [[0, '#0c1b16'], [.6, '#3b6347'], [1, '#e6cf84']]); c.fillRect(0, 0, w, hz + 2);
      glowAt(c, w * .5, hz, w * .8, '255,225,140', .6); c.fillStyle = 'rgba(255,245,210,.95)'; c.beginPath(); c.arc(w * .5, hz - h * .015, w * .06, 0, 7); c.fill();
      c.fillStyle = LG(c, 0, hz, 0, h, [[0, '#1b2218'], [1, '#050705']]); c.fillRect(0, hz, w, h - hz);
      c.fillStyle = LG(c, 0, hz, 0, h, [[0, '#3a3f33'], [1, '#0c0e0a']]); c.beginPath(); c.moveTo(w * .47, hz); c.lineTo(w * .53, hz); c.lineTo(w * .98, h); c.lineTo(w * .02, h); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(230,210,120,.6)'; c.lineWidth = 2; c.setLineDash([10, 12]); c.beginPath(); c.moveTo(w * .5, hz); c.lineTo(w * .5, h); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#04070400'; for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) { const k = 1 - i / 6, x = w * .5 + sd * w * (.12 + .34 * k * k), bh = h * (.05 + .2 * k * k); c.fillStyle = '#030604'; c.beginPath(); c.moveTo(x - bh * .22, hz + h * .02); c.lineTo(x, hz - bh); c.lineTo(x + bh * .22, hz + h * .02); c.closePath(); c.fill(); }
      sil(c, w * .5, h * .9, h * .24, '#020403');
    },
    blind(c, w, h) {
      c.fillStyle = LG(c, 0, 0, 0, h, [[0, '#0a0c15'], [1, '#222a40']]); c.fillRect(0, 0, w, h); const cx = w * .5, cy = h * .4;
      for (let k = 1; k <= 5; k++) { c.strokeStyle = 'rgba(130,160,240,' + (.28 - k * .035) + ')'; c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, w * .13 * k, 0, 7); c.stroke(); }
      c.strokeStyle = 'rgba(130,160,240,.18)'; c.beginPath(); c.moveTo(cx - w * .7, cy); c.lineTo(cx + w * .7, cy); c.moveTo(cx, cy - w * .7); c.lineTo(cx, cy + w * .7); c.stroke();
      c.save(); c.translate(cx, cy); c.rotate(-.6); c.fillStyle = LG(c, 0, 0, w * .7, 0, [[0, 'rgba(140,175,255,.5)'], [1, 'rgba(140,175,255,0)']]); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, w * .66, -.55, 0); c.closePath(); c.fill(); c.restore();
      for (let i = 0; i < 6; i++) glowAt(c, cx + (rf(i + 3) - .5) * w * .8, cy + (rf(i + 9) - .5) * w * .8, w * .05, '170,200,255',.8);
      glowAt(c, w * .68, h * .52, w * .16, '255,70,80', .8); c.fillStyle = '#ff7078'; c.beginPath(); c.arc(w * .68, h * .52, 3.5, 0, 7); c.fill();
      sil(c, w * .3, h * .93, h * .34, '#03040a');
    }
  };
  function vignette(c, w, h) { c.fillStyle = RG(c, w / 2, h * .45, h * .3, h * .85, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.5)']]); c.fillRect(0, 0, w, h); }
  function titleArt(c, w, h, title, tint) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; let fs = w * .2; c.font = '900 ' + fs + 'px ' + FONT;
    while (c.measureText(title).width > w * .82 && fs > 10) { fs -= 1; c.font = '900 ' + fs + 'px ' + FONT; }
    const g = c.createLinearGradient(0, h * .66, 0, h * .8); g.addColorStop(0, '#fff'); g.addColorStop(1, tint);
    c.shadowColor = tint; c.shadowBlur = w * .04; c.fillStyle = g; c.fillText(title, w / 2, h * .78); c.shadowBlur = 0;
    c.fillStyle = 'rgba(255,255,255,.65)'; c.font = '700 ' + w * .036 + 'px ' + FONT; try { c.letterSpacing = (w * .02) + 'px'; } catch (e) { } c.fillText('INTERACTIVE', w / 2, h * .865); c.restore();
  }
  const CARDS = [
    { id: 'real', t: '末班地铁', tl: '深夜 · 末班车 · 分支结局', kind: '互动剧', tags: ['互动剧', '悬疑', 'AI'], sub: '一个人的末班车，每个选择都有后果', art: 'real', tint: '#9fe3d5' },
    { id: 'f1', t: '深海来电', tl: '深海 · 信号 · 未知回应', kind: '互动剧', tags: ['互动剧', '科幻', '悬疑'], sub: '来自海底的求救信号', art: 'sea', tint: '#8fe6ff' },
    { id: 'f2', t: '第七封遗书', tl: '遗书 · 七封 · 真相', kind: '互动剧', tags: ['互动剧', '悬疑', '推理'], sub: '每封信都指向同一个人', art: 'letter', tint: '#ff9aa5' },
    { id: 'f3', t: '雨夜便利店', tl: '雨夜 · 便利店 · 温柔', kind: '短剧', tags: ['短剧', '治愈', '都市'], sub: '深夜里最温柔的一盏灯', art: 'store', tint: '#ffc994' },
    { id: 'f4', t: '替身协议', tl: '契约 · 替身 · 真心', kind: '短剧', tags: ['短剧', '恋爱', '豪门'], sub: '契约之外的那一点真心', art: 'contract', tint: '#ffb3d0' },
    { id: 'f5', t: '归途无人', tl: '末日 · 归途 · 生存抉择', kind: '互动剧', tags: ['互动剧', '末日', '生存'], sub: '最后一班离开的车', art: 'last', tint: '#f1de9a' },
    { id: 'f6', t: '盲区', tl: '盲区 · 职场 · 反转', kind: '短剧', tags: ['短剧', '悬疑', '职场'], sub: '看不见的第三个人', art: 'blind', tint: '#aebcff' }
  ];
  const HERO = ['real', 'f1', 'f2', 'f5', 'f6'], byId = id => CARDS.find(c => c.id === id);
  const posterCache = {};
  function poster(card, w, h, withTitle) {
    const k = card.id + w + h + withTitle; if (posterCache[k]) return posterCache[k];
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
    if (card.art === 'real') Scenes.render(c, w, h, N.down, 8.5, 8.5); else { ART[card.art](c, w, h); vignette(c, w, h); }
    const g = c.createLinearGradient(0, h * .5, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); c.fillStyle = g; c.fillRect(0, h * .5, w, h * .5);
    if (withTitle) titleArt(c, w, h, card.t, card.tint);
    return posterCache[k] = cv.toDataURL('image/jpeg', .86);
  }

  /* ---------- 画面切换 ---------- */
  let screen = 'lobby', lbTab = 'home', lbFilter = 'all';
  function show(sc) {
    const prev = screen; screen = sc; closeSheet(); $('rst').hidden = true;
    if (prev === 'player' && sc !== 'player' && window.Player) Player.suspend();
    app.dataset.screen = sc;
    if (sc === 'lobby') renderLobby(); else if (sc === 'detail') renderDetail();
    const el = sc === 'lobby' ? $('scLobby') : sc === 'detail' ? $('scDetail') : $('player');
    el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
  }
  let toastTimer = 0;
  function toast(msg, sub, ms, pct) {
    const t = $('toast'); t.innerHTML = msg + (pct != null ? '<div class="bar"><i style="width:' + pct + '%"></i></div>' : '') + (sub ? '<small>' + sub + '</small>' : '');
    t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms || 2400);
  }
  const buzz = ms => { if (!mem.set.haptic) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };
  const playContinue = () => { const l = lastPlayable(); Player.enter(l ? { node: l.node, t: l.t } : { node: 'open', t: 0 }); };
  const playFresh = () => Player.enter({ node: 'open', t: 0 });
  const openCard = c => { if (c.id === 'real') show('detail'); else toast('《' + c.t + '》敬请期待', '演示版仅开放《末班地铁》', 1900); };

  /* ---------- 大厅 ---------- */
  function laurel(flip) {
    let s = '';
    for (let i = 0; i < 7; i++) { const a = -70 + i * 22, y = 8 + i * 6.5; s += '<ellipse cx="' + (6 + Math.sin(i * .5) * 4) + '" cy="' + y + '" rx="2.6" ry="6" transform="rotate(' + a + ' ' + (6 + Math.sin(i * .5) * 4) + ' ' + y + ')"/>'; }
    return '<svg class="lau" viewBox="0 0 22 60" fill="currentColor" style="' + (flip ? 'transform:scaleX(-1)' : '') + '">' + s + '</svg>';
  }
  const cardHTML = c => '<button class="card" data-id="' + c.id + '"><div class="cv"><img alt="" src="' + poster(c, 300, 400, true) + '"><div class="tg">' + c.tags.map(t => '<i>' + t + '</i>').join('') + '</div></div><b>' + c.t + '</b><small>' + c.sub + '</small></button>';
  function fillGrid(box, list) {
    box.innerHTML = list.map(cardHTML).join(''); box.querySelectorAll('.card').forEach(b => { b.onclick = () => openCard(byId(b.dataset.id)); });
  }
  function renderLobby() {
    const el = $('scLobby'), l = lastPlayable();
    let slides = ''; HERO.forEach((id, i) => {
      const c = byId(id);
      slides += '<div class="slide" data-id="' + id + '">' + (i === 0 ? '<canvas id="heroC"></canvas>' : '<img alt="" src="' + poster(c, 390, 560, false) + '">') +
        '<div class="sg"></div><div class="stx"><div class="badge">' + laurel() + '<div><b>编辑精选</b><small>SELECTED</small></div>' + laurel(1) + '</div>' +
        '<h1 style="--t:' + c.tint + '">' + c.t + '</h1><p>' + c.tl + '</p><button class="view" data-id="' + id + '">' + (i === 0 && l ? '继续观看' : '查看') + '</button></div></div>';
    });
    const dots = HERO.map((_, i) => '<i class="' + (i ? '' : 'on') + '"></i>').join('');
    const tiles = [
      ['save', I.save, '存档', mem.saves.filter(Boolean).length + ' 个'], ['dex', I.star, '结局图鉴', mem.ends.length + ' / ' + NEND],
      ['set', I.gear, '播放设置', ''], ['rst', I.refresh, '清除记录', '']
    ].map(t => '<button class="tile' + (t[0] === 'rst' ? ' danger' : '') + '" data-k="' + t[0] + '"><span class="ti">' + t[1] + '</span><b>' + t[2] + '</b><small>' + t[3] + '</small></button>').join('');
    el.innerHTML =
      '<div class="lb-top" id="lbTop"><nav class="ltabs"><button data-f="all" class="on">精选</button><button data-f="互动剧">互动剧</button><button data-f="短剧">短剧</button></nav></div>' +
      '<div class="lb-scroll" id="lbScroll">' +
      '<div class="pane" data-pane="home"><div class="hero"><div class="track" id="heroTrack">' + slides + '</div><div class="dots" id="heroDots">' + dots + '</div></div><div class="grid2" id="grid"></div></div>' +
      '<div class="pane" data-pane="search" hidden><div class="sbar"><label class="sinput">' + I.search + '<input id="sIn" placeholder="搜索剧名、类型" autocomplete="off"></label></div><div class="hot"><small>大家都在看</small><div id="hotChips"></div></div><div class="grid2" id="sGrid"></div></div>' +
      '<div class="pane" data-pane="me" hidden><div class="me-h"><span class="avatar">天</span><div><b>天马观众</b><small>天马 · 本机观看记录</small></div></div>' +
      (l ? '<button class="mecont" id="meCont"><span class="th" style="background-image:url(' + thumbUrl(l.node) + ')"></span><span class="tx"><small>继续观看</small><b>末班地铁</b><em>' + lbl(l.node) + '</em></span><span class="pl">' + I.play + '</span></button>' : '') +
      '<div class="tiles2">' + tiles + '</div></div></div>' +
      '<nav class="fnav"><i class="pill-bg" id="navBg"></i><button data-t="home" aria-label="精选">' + I.star + '</button><button data-t="search" aria-label="搜索">' + I.search + '</button><button data-t="me" aria-label="我的">' + I.user + '</button></nav>';

    const applyFilter = () => fillGrid($('grid'), CARDS.filter(c => lbFilter === 'all' || c.kind === lbFilter));
    applyFilter();
    $('lbScroll').onscroll = () => $('lbTop').classList.toggle('solid', $('lbScroll').scrollTop > 300);
    el.querySelectorAll('.ltabs button').forEach(b => { b.onclick = () => { lbFilter = b.dataset.f; el.querySelectorAll('.ltabs button').forEach(x => x.classList.toggle('on', x === b)); applyFilter(); }; });
    el.querySelectorAll('.ltabs button').forEach(b => b.classList.toggle('on', b.dataset.f === lbFilter));
    el.querySelectorAll('.view').forEach(b => { b.onclick = e => { e.stopPropagation(); const c = byId(b.dataset.id); if (c.id === 'real' && l) playContinue(); else openCard(c); }; });
    el.querySelectorAll('.slide').forEach(s => { s.onclick = () => openCard(byId(s.dataset.id)); });
    const tr = $('heroTrack'), dEls = el.querySelectorAll('#heroDots i');
    tr.onscroll = () => { const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); heroIdx = i; dEls.forEach((d, k) => d.classList.toggle('on', k === i)); };
    tr.addEventListener('touchstart', () => { heroHold = performance.now() + 9000; }, { passive: true });
    /* 搜索 */
    const hot = $('hotChips'); hot.innerHTML = ['悬疑', '科幻', '末日', '治愈', '恋爱'].map(t => '<button>' + t + '</button>').join('');
    const doSearch = v => { v = v.trim(); fillGrid($('sGrid'), v ? CARDS.filter(c => (c.t + c.tags.join('') + c.sub).includes(v)) : CARDS); };
    doSearch(''); $('sIn').oninput = e => doSearch(e.target.value);
    hot.querySelectorAll('button').forEach(b => { b.onclick = () => { $('sIn').value = b.textContent; doSearch(b.textContent); }; });
    /* 我的 */
    if ($('meCont')) $('meCont').onclick = playContinue;
    el.querySelectorAll('.tile').forEach(b => { b.onclick = () => { const k = b.dataset.k; if (k === 'save') openSheet('sheetSave'); else if (k === 'dex') openSheet('sheetDex'); else if (k === 'set') openSheet('sheetSet'); else askReset(); }; });
    /* 底部浮动导航 */
    const tabs = ['home', 'search', 'me'];
    const tab = t => {
      lbTab = t; el.querySelectorAll('.pane').forEach(p => { p.hidden = p.dataset.pane !== t; });
      el.querySelectorAll('.fnav button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
      $('navBg').style.transform = 'translateX(' + tabs.indexOf(t) * 100 + '%)'; $('lbTop').style.display = t === 'home' ? '' : 'none'; $('lbScroll').scrollTop = 0;
    };
    el.querySelectorAll('.fnav button').forEach(b => { b.onclick = () => tab(b.dataset.t); }); tab(lbTab);
  }
  let heroIdx = 0, heroHold = 0, heroNext = 0;

  /* ---------- 剧集详情 ---------- */
  const SYN = '深夜末班地铁，林夏收到一条陌生短信：「不要在下一站下车。」可车门打开的那一刻，站台尽头有人朝她大喊。你的每一次选择，都会决定她能否活着看见天亮。';
  function renderDetail() {
    const el = $('scDetail'), l = lastPlayable(), tr = trail(), hasSave = mem.saves.some(Boolean) || !!mem.last, played = tr.length > 1 || mem.ends.length > 0;
    const trailHtml = tr.length > 1 ? '<section class="dsec"><h3>我的旅程</h3><div class="hs trail">' + tr.map(id => '<button class="tr" data-id="' + id + '"><span class="tc" style="background-image:url(' + thumbUrl(id) + ')"></span><small>' + S.chap(id) + '</small><b>' + N[id].title + '</b></button>').join('') + '</div></section>' : '';
    let saveHtml = '';
    if (hasSave) {
      const cards = []; if (mem.last) cards.push({ nm: '自动存档', sl: mem.last }); mem.saves.forEach((s, i) => { if (s) cards.push({ nm: '存档 ' + (i + 1), sl: s }); });
      saveHtml = '<section class="dsec"><h3>存档</h3><div class="hs saves">' + cards.map(c => '<button class="sc" data-n="' + c.sl.node + '" data-t="' + c.sl.t + '"><span class="tc" style="background-image:url(' + thumbUrl(c.sl.node) + ')"></span><b>' + c.nm + '</b><small>' + lbl(c.sl.node) + '</small></button>').join('') + '</div></section>';
    }
    const endHtml = mem.ends.length ? '<section class="dsec"><h3>结局收藏<em>' + mem.ends.length + ' / ' + NEND + '</em></h3><div class="hs ends">' + mem.ends.map(id => '<button class="ec" data-id="' + id + '"><span class="tc" style="background-image:url(' + thumbUrl(id) + ')"></span><i>' + N[id].tag + '</i><b>' + N[id].title + '</b></button>').join('') + '<span class="ec more"><span class="tc">?</span></span></div></section>' : '';
    el.innerHTML = '<div class="det-scroll" id="detScroll">' +
      '<div class="d-bar"><button class="rbtn" id="dBack" aria-label="返回">' + I.back + '</button><b class="mini" id="dMini">末班地铁</b><button class="rbtn" id="dShare" aria-label="分享">' + I.share + '</button></div>' +
      '<div class="d-hero" id="dHero"><canvas id="detC"></canvas><div class="hero-g"></div></div>' +
      '<div class="d-main"><div class="d-title"><span class="meta">互动剧<i></i>AI 生成<i></i>悬疑</span><h1>末班地铁</h1><p>一个人的末班车，每一次选择都有后果</p></div>' +
      '<div class="d-cta"><button class="cta" id="dPlay">' + I.play + '<span>' + (l ? '继续观看' : played ? '再玩一次' : '开始观看') + '</span>' + (l ? '<small>' + S.chap(l.node) + '</small>' : '') + '</button><button class="circ" id="aList" aria-label="加入列表">' + I.plus + '</button><button class="circ" id="aSet" aria-label="设置">' + I.gear + '</button></div>' +
      (l ? '<button class="fresh" id="dFresh">从头开始</button>' : '') +
      '<p class="syn" id="syn">' + SYN + '</p>' + trailHtml + saveHtml + endHtml +
      '<div class="d-foot"><button id="dReset">' + I.refresh + '<span>清除观看记录</span></button></div></div></div>';
    $('dBack').onclick = () => show('lobby');
    $('dShare').onclick = () => toast('已复制剧集链接', null, 1500);
    $('aSet').onclick = () => openSheet('sheetSet');
    $('aList').onclick = e => { const b = e.currentTarget; b.classList.toggle('on'); b.innerHTML = b.classList.contains('on') ? sv('<path d="m5 12.5 4.5 4.5L19 7"/>', ' stroke-width="2.4"') : I.plus; toast(b.classList.contains('on') ? '已加入我的列表' : '已移出列表', null, 1300); };
    $('dPlay').onclick = playContinue; if ($('dFresh')) $('dFresh').onclick = playFresh;
    $('dReset').onclick = askReset; $('syn').onclick = () => $('syn').classList.toggle('open');
    el.querySelectorAll('.tr,.ec:not(.more)').forEach(b => { b.onclick = () => Player.enter({ node: b.dataset.id, t: 0 }); });
    el.querySelectorAll('.sc').forEach(b => { b.onclick = () => Player.enter({ node: b.dataset.n, t: +b.dataset.t }); });
    const sc = $('detScroll'), hero = $('dHero'), mini = $('dMini');
    sc.onscroll = () => { const y = sc.scrollTop, k = clamp(1 - y / 360, 0, 1); hero.style.opacity = k; hero.style.transform = 'translateY(' + y * .35 + 'px) scale(' + (1 + (1 - k) * .06) + ')'; mini.style.opacity = y > 250 ? 1 : 0; mini.parentElement.classList.toggle('solid', y > 250); };
    sc.scrollTop = 0;
  }

  /* ---------- 存档 / 图鉴 ---------- */
  function fillSaves(box, canWrite) {
    box.innerHTML = '';
    const card = (name, sl, idx) => {
      const b = document.createElement('div'); b.className = 'svc' + (sl ? '' : ' empty'); const pl = screen === 'player';
      b.innerHTML = (sl ? '<span class="tc" style="background-image:url(' + thumbUrl(sl.node) + ')"></span>' : '<span class="tc">' + I.plus + '</span>') +
        '<div class="cap"><b>' + name + '</b><small>' + (sl ? S.chap(sl.node) + ' · ' + ago(sl.ts || Date.now()) : '空') + '</small></div>';
      if (canWrite && idx >= 0 && pl) { const w = document.createElement('button'); w.className = 'wr'; w.setAttribute('aria-label', '存入'); w.innerHTML = I.save; w.onclick = e => { e.stopPropagation(); const st = Player.state(); mem.saves[idx] = { node: st.node, t: st.t, ts: Date.now() }; persist(); fillSaves(box, canWrite); buzz(12); toast('已存入「' + name + '」', null, 1400); }; b.append(w); }
      b.onclick = () => { if (sl) { closeSheet(); Player.enter({ node: sl.node, t: sl.t }); } else if (canWrite && idx >= 0 && pl) b.querySelector('.wr').click(); };
      box.append(b);
    };
    card('自动存档', mem.last, -1); for (let i = 0; i < 3; i++) card('存档 ' + (i + 1), mem.saves[i], i);
  }
  function fillDex(box) {
    box.innerHTML = '';
    S.endings.forEach(id => {
      const n = N[id], ok = mem.ends.includes(id), b = document.createElement('button');
      b.innerHTML = ok ? '<img alt="" src="' + thumbUrl(id) + '"><div class="cap"><em>' + n.tag + '</em><b>' + n.title + '</b></div>' : '<div class="lock">?</div>';
      b.onclick = () => { if (!ok) { toast('还没走到这里', null, 1400); return; } closeSheet(); Player.enter({ node: id, t: 0 }); };
      box.append(b);
    });
  }

  /* ---------- 设置：图标磁贴，点一下切换 ---------- */
  const TILES = [
    { k: 'subs', ic: I.cc, lb: '字幕', vals: [['std', '标准'], ['lg', '大'], ['off', '关']], on: v => v !== 'off' },
    { k: 'fastRate', ic: I.ff, lb: '倍速', vals: [[1.5, '1.5×'], [2, '2×'], [3, '3×'], [10, '10×']], on: v => v === 10 },
    { k: 'countdown', ic: I.timer, lb: '倒计时', vals: [[0, '关'], [8, '8 秒'], [15, '15 秒']], on: v => v > 0 },
    { k: 'haptic', ic: I.vib, lb: '震动', vals: [[true, '开'], [false, '关']], on: v => !!v }
  ];
  function fillTiles(box) {
    box.innerHTML = ''; box.className = 'stiles';
    TILES.forEach(d => {
      const b = document.createElement('button'), cur = () => d.vals.find(v => v[0] === mem.set[d.k]) || d.vals[0];
      const paint = () => { b.className = 'st' + (d.on(mem.set[d.k]) ? ' on' : ''); b.innerHTML = '<span class="si">' + d.ic + '</span><small>' + d.lb + '</small><b>' + cur()[1] + '</b>'; };
      b.onclick = () => { const i = d.vals.findIndex(v => v[0] === mem.set[d.k]); mem.set[d.k] = d.vals[(i + 1) % d.vals.length][0]; paint(); applySet(); persist(); buzz(8); b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 220); };
      paint(); box.append(b);
    });
  }
  function applySet() { app.classList.toggle('sub-off', mem.set.subs === 'off'); app.classList.toggle('sub-lg', mem.set.subs === 'lg'); }

  /* ---------- 浮层 ---------- */
  const SHEETS = { sheetLog: '对话记录', sheetDex: '结局图鉴', sheetMenu: '', sheetSet: '播放设置', sheetSave: '存档' };
  const mask = $('mask'); let sheetId = ''; const builders = {};
  Object.keys(SHEETS).forEach(id => {
    const s = document.createElement('section'); s.className = 'sheet'; s.id = id; s.hidden = true;
    s.innerHTML = '<div class="grab"></div>' + (SHEETS[id] ? '<div class="sh"><h3>' + SHEETS[id] + '</h3><em></em></div>' : '') + '<div class="bd"></div>';
    $('sheets').append(s);
  });
  const head = (el, t, sub) => { const h = el.querySelector('h3'); if (h) h.textContent = t; const e = el.querySelector('.sh em'); if (e) e.textContent = sub || ''; };
  builders.sheetDex = el => { head(el, '结局图鉴', mem.ends.length + ' / ' + NEND); const bd = el.querySelector('.bd'); bd.innerHTML = '<div class="dex"></div>'; fillDex(bd.firstChild); };
  builders.sheetSet = el => { const bd = el.querySelector('.bd'); bd.innerHTML = '<div></div>'; fillTiles(bd.firstChild); };
  builders.sheetSave = el => { const pl = screen === 'player'; head(el, '存档', pl ? '点右上角存入' : ''); const bd = el.querySelector('.bd'); bd.innerHTML = '<div class="svgrid"></div>'; fillSaves(bd.firstChild, pl); };
  builders.sheetMenu = el => {
    const bd = el.querySelector('.bd'); bd.innerHTML = '<div class="qa"></div><div></div><button class="lred">清除观看记录</button>';
    const qa = bd.firstChild, add = (ic, t, fn) => { const b = document.createElement('button'); b.innerHTML = '<span>' + ic + '</span><small>' + t + '</small>'; b.onclick = fn; qa.append(b); };
    add(I.save, '存档', () => openSheet('sheetSave')); add(I.star, '图鉴', () => openSheet('sheetDex')); add(I.home, '回到主页', () => { closeSheet(); Player.askLeave(); });
    fillTiles(bd.children[1]); bd.lastChild.onclick = askReset;
  };
  function openSheet(id) { if (sheetId) closeSheet(); sheetId = id; mask.hidden = false; const el = $(id); el.hidden = false; el.scrollTop = 0; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); if (builders[id]) builders[id](el); }
  function closeSheet() { if (!sheetId) return; $(sheetId).hidden = true; mask.hidden = true; sheetId = ''; }
  mask.onclick = closeSheet;

  function askReset() { closeSheet(); $('rst').hidden = false; }
  $('rstNo').onclick = () => { $('rst').hidden = true; };
  $('rstYes').onclick = () => {
    noSave = true;
    try { localStorage.setItem(KEY, JSON.stringify({ prog: {}, ends: [], choices: {}, last: null, saves: [null, null, null], set: mem.set })); } catch (e) { }
    location.replace(location.pathname);
  };

  /* ---------- 大厅 / 详情的动态封面 ---------- */
  let amb = 0, lastTs = 0, fr = 0;
  function paint(id, node, t) {
    const cv = $(id); if (!cv) return; const r = cv.getBoundingClientRect(); if (!r.width) return;
    const w = Math.round(r.width * .8), h = Math.round(r.height * .8);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    Scenes.render(cv.getContext('2d'), w, h, N[node], t, amb);
  }
  function loop(ts) {
    requestAnimationFrame(loop); const dt = Math.min(.1, (ts - lastTs) / 1000); lastTs = ts; amb += dt; fr++;
    if (screen === 'lobby' && lbTab === 'home' && !sheetId) {
      if (fr % 2 === 0 && heroIdx === 0) paint('heroC', 'down', 8.5);
      const tr = $('heroTrack'); if (tr && ts > heroNext && ts > heroHold) { heroNext = ts + 5200; if (heroNext > 5300 && fr > 120) tr.scrollTo({ left: ((heroIdx + 1) % HERO.length) * tr.clientWidth, behavior: 'smooth' }); }
    } else if (screen === 'detail' && !sheetId && fr % 2 === 0) paint('detC', 'down', 9);
  }
  requestAnimationFrame(t => { lastTs = t; heroNext = t + 5200; loop(t); });

  window.Shell = {
    mem, persist, show, toast, thumb, thumbUrl, openSheet, closeSheet, applySet, askReset, buzz,
    screen: () => screen, sheet: () => sheetId, busy: () => !!sheetId || !$('rst').hidden,
    reg: (id, fn) => { builders[id] = fn; }, head, q
  };
})();

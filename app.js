/* 末班地铁 · 播放器
 * 时间轴：拖动 = 预览，松手 = 直接跳转；拖动中上滑到画面里 = 取消。
 * 防剧透：时间轴只呈现“已经看过的内容”，未看到的部分只有一段渐隐的尾巴，看不出后面还有几个节点。 */
(function () {
  'use strict';
  const S = window.Story, N = S.nodes, K = S.children, Sh = window.Shell, mem = Sh.mem, set = mem.set, $ = id => document.getElementById(id);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const FONT = '"Helvetica Neue","PingFang SC","Microsoft YaHei",system-ui,sans-serif';
  const NEND = S.endings.length, RED = '#e50914';
  const save = () => Sh.persist();
  let layDirty = true;
  const disc = id => mem.prog[id] !== undefined;
  const full = id => (mem.prog[id] || 0) >= N[id].dur - 1e-3;
  function markProg(id, t) {
    const o = mem.prog[id], wasFull = o !== undefined && full(id);
    if (o === undefined) { mem.prog[id] = t; layDirty = true; } else if (t > o) mem.prog[id] = t;
    if (!wasFull && full(id)) layDirty = true;
  }

  const app = $('app'), stage = $('stage'), sctx = stage.getContext('2d');
  const railC = $('railC'), rctx = railC.getContext('2d'), panelC = $('panelC'), pctx = panelC.getContext('2d');
  const pkC = $('pkC'), kctx = pkC.getContext('2d'), panelEl = $('panel'), railEl = $('rail');

  let W = 390, H = 844, dpr = 1, amb = 0, last = performance.now(), lastSave = 0, PH = 186;
  const RAIL = 48, HEAD = 30, TOP0 = HEAD + 20, PADX = 18, TW = 96, TH = 34, GAPX = 26, ROWP = 44;

  const main = { node: 'open', t: 0, mode: 'watch', playing: true };
  const peek = { open: false, node: 'open', t: 0, cancel: false, cx: 0, cardW: 130, cardH: 231, src: '' };
  let dlgOpen = false, panelOpen = false, panelIdle = 0, chromeUntil = 0;
  let locked = false, temp = false, override = null, subKey = '', sc = null, isPaused = false, gateT = 0, picking = false;

  const held = () => peek.open || Sh.busy() || dlgOpen;
  const curRate = () => (locked || temp ? set.fastRate : 1);
  const showChrome = (ms = 3200) => { chromeUntil = performance.now() + ms; };
  const vibrate = ms => { if (!set.haptic) return; try { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };

  function fit(cv, w, h) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  function resize() {
    const r = app.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
    PH = clamp(Math.round(H * .22), 160, 190); app.style.setProperty('--panelH', PH + 'px');
    fit(stage, W, H); fit(railC, W, RAIL); fit(panelC, W, PH); sizePeek();
  }
  const thumb = Sh.thumb, toast = Sh.toast;
  const grain = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 160; const g = cv.getContext('2d'), d = g.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return cv; })();
  let grainPat = null;

  function showHud(text, armed) { const h = $('hud'); h.hidden = false; h.textContent = text; h.classList.toggle('armed', !!armed); }
  function hideHud() { $('hud').hidden = true; }
  function chapterCard(id) {
    const n = N[id], c = $('chap'); c.querySelector('small').textContent = S.chapters[n.col]; c.querySelector('b').textContent = n.title;
    c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
  }
  function flash(color, strong) { const f = $('flash'); f.style.setProperty('--fc', color); f.style.setProperty('--fa', strong ? .9 : .55); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  function ripple(x, y) { const r = app.getBoundingClientRect(), i = document.createElement('i'); i.className = 'rip'; i.style.left = (x - r.left) + 'px'; i.style.top = (y - r.top) + 'px'; $('player').append(i); setTimeout(() => i.remove(), 620); }
  function route() {
    const r = S.pathOf(main.node); let id = main.node;
    while (K[id]) { const nx = K[id].find(k => mem.choices[id] === k && disc(k)); if (!nx) break; r.push(nx); id = nx; }
    return r;
  }

  /* ---------- 主线 ---------- */
  function setMode(m) { main.mode = m; renderAct(); }
  function goto(id, t, play) {
    override = null; t = clamp(t, 0, N[id].dur);
    S.pathOf(id).forEach(p => { if (p !== id) markProg(p, N[p].dur); if (N[p].parent) mem.choices[N[p].parent] = p; });
    main.node = id; main.t = t; main.playing = play !== false; markProg(id, t);
    if (t >= N[id].dur - 1e-3) endNode(); else { setMode('watch'); if (t < .6) chapterCard(id); }
    showChrome(); layDirty = true; remember(); save();
  }
  function remember() { mem.last = { node: main.node, t: main.t, ts: Date.now() }; }
  const BAD = /坏结局|循环|遗憾|牺牲/;
  function endNode() {
    const n = N[main.node]; main.t = n.dur; markProg(n.id, n.dur); $('chap').classList.remove('on');
    if (K[n.id] && K[n.id].length === 1) { goto(K[n.id][0], 0, true); return; }
    if (K[n.id]) { setMode('gate'); gateT = 0; vibrate(12); }
    else {
      const fresh = !mem.ends.includes(n.id); if (fresh) mem.ends.push(n.id);
      flash(BAD.test(n.tag) ? '#3a0508' : '#fff3da', true); vibrate([20, 40, 30]);
      setMode('ended'); updateDex(); if (fresh) toast('解锁结局「' + n.title + '」', mem.ends.length + ' / ' + NEND);
    }
    remember(); save();
  }
  function choose(id, auto) {
    const n = N[id]; toast((auto ? '时间到，已选「' + n.edge + '」<br>' : '') + '◆ ' + n.memo, n.pct + '% 的观众与你相同', 3000, n.pct); goto(id, 0, true);
  }
  function pick(id, auto) {
    if (picking) return; picking = true;
    $('act').querySelectorAll('.choice[data-id]').forEach(b => b.classList.add(b.dataset.id === id ? 'picked' : 'dim')); vibrate(16);
    setTimeout(() => { picking = false; choose(id, auto); }, 440);
  }
  const svgPlay = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m8 5 12 7-12 7z"/></svg>';
  function renderAct() {
    const a = $('act'); a.innerHTML = ''; app.classList.toggle('gating', main.mode === 'gate'); gateT = 0;
    if (main.mode === 'gate') {
      const n = N[main.node], q = document.createElement('div'); q.className = 'q'; q.innerHTML = n.ask.q + (set.countdown ? '<div class="cd"><i id="cdBar"></i></div>' : ''); a.append(q);
      K[main.node].forEach((id, i) => {
        const b = document.createElement('button'); b.className = 'choice'; b.dataset.id = id;
        b.innerHTML = '<span class="num">' + (i + 1) + '</span><span><b>' + N[id].edge + '</b><small>' + N[id].hint + '</small></span>' + (disc(id) ? '<span class="seen">已走过</span>' : '');
        b.onclick = () => pick(id); a.append(b);
      });
      a.hidden = false;
    } else if (main.mode === 'ended') {
      const n = N[main.node], e = document.createElement('div'); e.className = 'endcard';
      let segs = ''; S.endings.forEach(id => { segs += '<i class="' + (mem.ends.includes(id) ? 'on' : '') + '"></i>'; });
      e.innerHTML = '<span class="tag">' + n.tag + '</span><h2>' + n.title + '</h2><div class="prog">' + segs + '</div><p>结局 ' + mem.ends.length + ' / ' + NEND + '</p>'; a.append(e);
      const add = (cls, html, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.innerHTML = html; b.onclick = fn; a.append(b); };
      add('prime', svgPlay + '回到上一个抉择', () => goto(N[main.node].parent, N[N[main.node].parent].dur, true));
      add('', '从头再看', () => goto('open', 0, true));
      add('', '回到主页', () => askLeave());
      a.hidden = false;
    } else a.hidden = true;
  }
  function updateDex() { $('dexNum').textContent = mem.ends.length + '/' + NEND; }
  function autoPick() { const kids = K[main.node]; pick(kids.reduce((a, b) => N[b].pct > N[a].pct ? b : a), true); }

  function tickMain(dt) {
    if (main.mode !== 'watch' || !main.playing || held()) return;
    const n = N[main.node]; main.t += dt * curRate(); markProg(main.node, Math.min(main.t, n.dur));
    if (main.t >= n.dur) endNode();
  }
  function drawMain() {
    if (peek.open) return;
    const n = N[main.node]; sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Scenes.render(sctx, W, H, n, Math.min(main.t, n.dur - .001), amb);
    if (!grainPat) grainPat = sctx.createPattern(grain, 'repeat');
    sctx.save(); sctx.globalAlpha = .07; sctx.globalCompositeOperation = 'overlay'; sctx.translate(Math.random() * 160, Math.random() * 160); sctx.fillStyle = grainPat; sctx.fillRect(-160, -160, W + 320, H + 320); sctx.restore();
  }
  function updateSubs() {
    let who = '', text = '', hide = false;
    if (override) { who = override.who; text = override.text; }
    else if (main.mode === 'watch' && !peek.open) {
      const n = N[main.node], L = n.lines[S.lineIdx(main.node, main.t)];
      if (L.who === '短信') hide = true; else { who = L.who; text = L.text; }
    } else hide = true;
    const n = N[main.node], sub = S.chapters[n.col] + ' · ' + n.title;
    if ($('epiSub').textContent !== sub) $('epiSub').textContent = sub;
    const key = who + '|' + text + '|' + hide; if (key === subKey) return; subKey = key;
    const el = $('subs'); $('who').textContent = who; $('say').textContent = text;
    el.classList.toggle('nar', !who); el.classList.toggle('hide', hide || !text);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }

  /* ---------- 底部进度线：只画“已看过”的部分，尾巴渐隐，不暴露后续规模 ---------- */
  function railGeom() {
    const R = route(), x0 = 18, bw = W - 36, gap = 4; let sum = 0;
    const lens = R.map(id => { const l = Math.max(.05, id === main.node ? Math.max(mem.prog[id] || 0, main.t) : (mem.prog[id] || 0)); sum += l; return l; });
    const pps = (bw * .78 - gap * (R.length - 1)) / Math.max(sum, 36); let x = x0;
    const segs = R.map((id, i) => { const w = lens[i] * pps, s = { id, x0: x, x1: x + w, len: lens[i] }; x += w + gap; return s; });
    return { R, segs, pps, gap, bx0: x0, bx1: x0 + bw, end: x - gap };
  }
  function xOf(geo, id, t) { const s = geo.segs.find(q => q.id === id); return s ? s.x0 + clamp(t, 0, s.len) * geo.pps : geo.bx0; }
  const railActive = () => !!(sc && sc.from === 'rail' && sc.moved);
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, Math.max(0, w), h, r); c.fill(); }
  function drawRail() {
    const c = rctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, RAIL);
    const geo = railGeom(), act = railActive(), y = RAIL - 17, th = act || isPaused ? 6 : 3, mc = geo.R.indexOf(main.node);
    c.fillStyle = 'rgba(255,255,255,.4)'; rrect(c, W / 2 - 16, 6, 32, 3, 2);
    geo.segs.forEach((s, i) => {
      c.fillStyle = 'rgba(255,255,255,.4)'; rrect(c, s.x0, y - th / 2, s.x1 - s.x0, th, th / 2);
      const f = i < mc ? 1 : i === mc ? clamp(main.t / s.len, 0, 1) : 0;
      if (f > 0) { c.fillStyle = isPaused ? '#fff' : RED; rrect(c, s.x0, y - th / 2, (s.x1 - s.x0) * f, th, th / 2); }
    });
    for (let d = 0; d < 9; d++) { const x = geo.end + 12 + d * 9; if (x > geo.bx1) break; c.fillStyle = 'rgba(255,255,255,' + (.34 * (1 - d / 9)) + ')'; c.beginPath(); c.arc(x, y, 1.5, 0, 7); c.fill(); }
    geo.segs.forEach((s, i) => {
      const id = s.id, past = i < geo.segs.length - 1 && K[id] && K[id].length > 1 && full(id), gate = main.node === id && main.mode === 'gate';
      if (!past && !gate) return;
      const x = s.x1 + geo.gap / 2, r = gate ? 4.6 + 1.2 * Math.sin(amb * 6) : 3.4;
      c.fillStyle = gate ? '#fff' : 'rgba(255,255,255,.85)'; c.beginPath(); c.moveTo(x, y - r - 1); c.lineTo(x + r + 1, y); c.lineTo(x, y + r + 1); c.lineTo(x - r - 1, y); c.closePath(); c.fill();
      if (gate) { c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r + 6, 0, 7); c.stroke(); }
    });
    const px = xOf(geo, main.node, main.t), pr = act ? 7 : isPaused ? 9 : 6.5;
    if (isPaused) {
      c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.arc(px, y, (pr + 6) * (1 + .12 * Math.sin(amb * 5)), 0, 7); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(px, y, pr, 0, 7); c.fill(); c.fillStyle = '#000'; c.fillRect(px - 3.2, y - 3.6, 2.2, 7.2); c.fillRect(px + 1, y - 3.6, 2.2, 7.2);
    } else { c.fillStyle = 'rgba(229,9,20,.3)'; c.beginPath(); c.arc(px, y, pr + 5, 0, 7); c.fill(); c.fillStyle = RED; c.beginPath(); c.arc(px, y, pr, 0, 7); c.fill(); }
    if (act && peek.open) {
      const gx = xOf(geo, peek.node, peek.t), col = peek.cancel ? 'rgba(255,255,255,.4)' : '#fff';
      c.fillStyle = col; c.globalAlpha = .28; c.beginPath(); c.arc(gx, y, 16, 0, 7); c.fill(); c.globalAlpha = 1; c.fillStyle = col; c.beginPath(); c.arc(gx, y, 8, 0, 7); c.fill();
      if (peek.cancel) { c.strokeStyle = '#000'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(gx - 3, y - 3); c.lineTo(gx + 3, y + 3); c.moveTo(gx + 3, y - 3); c.lineTo(gx - 3, y + 3); c.stroke(); }
    }
  }

  /* ---------- 剧情树（点按展开；已看过的节点 + 已走到的抉择点处的“？”） ---------- */
  let lay = { rects: {}, cols: 1, rows: 1 }, sx = 0, sy = 0, userPan = false, followKey = '', snapNext = false;
  function relayout() {
    layDirty = false; const rects = {}; let row = 0, cols = 1;
    (function place(id) {
      const n = N[id], kids = K[id] || [], shown = full(id) ? kids : kids.filter(disc); let r;
      if (!shown.length) r = row++;
      else {
        const rs = shown.map(k => { if (disc(k)) return place(k); const rr2 = row++; rects['fog:' + k] = { fog: true, id: 'fog:' + k, parent: id, col: N[k].col, row: rr2 }; return rr2; });
        r = (rs[0] + rs[rs.length - 1]) / 2;
      }
      rects[id] = { id, col: n.col, row: r, parent: n.parent }; cols = Math.max(cols, n.col + 1); return r;
    })('open');
    Object.values(rects).forEach(r => { cols = Math.max(cols, r.col + 1); });
    lay = { rects, cols, rows: row };
  }
  const rectX = r => PADX + r.col * (TW + GAPX), rectY = r => TOP0 + r.row * ROWP;
  const scrollMax = () => ({ x: Math.max(0, PADX * 2 + lay.cols * TW + (lay.cols - 1) * GAPX - W), y: Math.max(0, lay.rows * ROWP + 6 - (PH - TOP0)) });
  function box(c, x, y, w, h) { c.beginPath(); c.roundRect(x, y, w, h, 10); }
  function drawPanel() {
    if (layDirty) relayout();
    const c = pctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, PH);
    const mx = scrollMax(), fid = peek.open ? peek.node : main.node, fk = fid + (peek.open ? 'p' : 'm'); const snap = snapNext; snapNext = false; if (fk !== followKey) { followKey = fk; userPan = false; }
    const fr = lay.rects[fid];
    if (fr && !userPan && !(sc && sc.from === 'panel')) {
      const vx = rectX(fr) - sx, vy = rectY(fr) - sy;
      if (snap || !(vx >= 8 && vx + TW <= W - 8 && vy >= HEAD + 14 && vy + TH <= PH - 6)) {
        const k = snap ? 1 : .2;
        sx += (clamp(rectX(fr) + TW / 2 - W / 2, 0, mx.x) - sx) * k; sy += (clamp(rectY(fr) + TH / 2 - (TOP0 + (PH - TOP0) / 2), 0, mx.y) - sy) * k;
      }
    }
    sx = clamp(sx, 0, mx.x); sy = clamp(sy, 0, mx.y);
    c.fillStyle = '#fff'; c.font = '800 14px ' + FONT; c.textBaseline = 'alphabetic'; c.fillText('剧情树', 18, 22);
    c.fillStyle = 'rgba(255,255,255,.45)'; c.font = '600 11px ' + FONT; c.textAlign = 'right'; c.fillText(peek.open ? (peek.cancel ? '松手取消' : '松手跳转') : '拖动定位 · 点节点跳转', W - 18, 22); c.textAlign = 'left';
    c.save(); c.beginPath(); c.rect(0, HEAD, W, PH - HEAD); c.clip();
    c.font = '700 10px ' + FONT; c.fillStyle = 'rgba(255,255,255,.34)';
    for (let col = 0; col < lay.cols; col++) c.fillText(S.chapters[col], PADX + col * (TW + GAPX) - sx + 4, HEAD + 12);
    const R = route(), mp = new Set(R), pp = peek.open ? new Set(S.pathOf(peek.node)) : null, rects = Object.values(lay.rects);
    const link = (r, dash, col, lw) => {
      const p = lay.rects[r.parent]; if (!p) return;
      const x1 = rectX(p) + TW - sx, y1 = rectY(p) + TH / 2 - sy, x2 = rectX(r) - sx, y2 = rectY(r) + TH / 2 - sy;
      c.setLineDash(dash); c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x1, y1); c.bezierCurveTo(x1 + GAPX * .85, y1, x2 - GAPX * .85, y2, x2, y2); c.stroke(); c.setLineDash([]);
    };
    rects.forEach(r => { if (r.fog) link(r, [3, 4], 'rgba(255,255,255,.16)', 1.3); else if (!mp.has(r.id)) link(r, [], 'rgba(255,255,255,.18)', 1.4); });
    c.save(); c.shadowColor = 'rgba(229,9,20,.6)'; c.shadowBlur = 7; rects.forEach(r => { if (!r.fog && mp.has(r.id)) link(r, [], RED, 2.4); }); c.restore();
    if (pp) rects.forEach(r => { if (!r.fog && pp.has(r.id) && !mp.has(r.id)) link(r, [5, 4], '#fff', 2.1); });
    rects.forEach(r => {
      const x = rectX(r) - sx, y = rectY(r) - sy; if (x > W || x + TW < 0 || y > PH || y + TH < HEAD) return;
      if (r.fog) {
        c.setLineDash([4, 4]); c.strokeStyle = 'rgba(255,255,255,.26)'; c.lineWidth = 1.2; box(c, x, y, TW, TH); c.stroke(); c.setLineDash([]);
        c.fillStyle = 'rgba(255,255,255,.04)'; box(c, x, y, TW, TH); c.fill();
        c.fillStyle = 'rgba(255,255,255,.45)'; c.font = '700 11px ' + FONT; c.textAlign = 'center'; c.fillText('？ 未走过', x + TW / 2, y + TH / 2 + 4); c.textAlign = 'left'; return;
      }
      const n = N[r.id], onM = mp.has(r.id), isMain = r.id === main.node, isPk = peek.open && r.id === peek.node;
      c.save(); box(c, x, y, TW, TH); c.clip();
      c.drawImage(thumb(r.id), 0, 160 * .3, 90, 90 * TH / TW, x, y, TW, TH);
      if (!onM) { c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(x, y, TW, TH); }
      const g = c.createLinearGradient(0, y + TH * .2, 0, y + TH); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.88)'); c.fillStyle = g; c.fillRect(x, y, TW, TH);
      const seen = clamp((mem.prog[r.id] || 0) / n.dur, 0, 1), pl = isMain ? clamp(main.t / n.dur, 0, 1) : (onM && N[main.node].col > n.col ? 1 : 0);
      c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(x, y + TH - 2.5, TW * seen, 2.5); if (onM && pl > 0) { c.fillStyle = RED; c.fillRect(x, y + TH - 2.5, TW * pl, 2.5); }
      c.restore();
      c.fillStyle = '#fff'; c.font = '700 10.5px ' + FONT; c.fillText(n.label, x + 8, y + TH - 8);
      c.lineWidth = isPk || isMain ? 2.3 : 1.1; c.strokeStyle = isPk ? '#fff' : isMain ? RED : onM ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.2)';
      box(c, x, y, TW, TH); c.stroke();
      if (n.end && mem.ends.includes(n.id)) { c.fillStyle = '#f5c542'; c.font = '11px ' + FONT; c.fillText('★', x + TW - 16, y + 14); }
    });
    const dot = (id, t, fill, big) => { const r = lay.rects[id]; if (!r) return; const f = clamp(t / N[id].dur, 0, 1), px = rectX(r) - sx + 8 + (TW - 16) * f, py = rectY(r) - sy + TH - 1.2; if (big) { c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.arc(px, py, 10 + Math.sin(amb * 6), 0, 7); c.fill(); } c.fillStyle = fill; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(px, py, big ? 4.6 : 5, 0, 7); c.fill(); if (!big) c.stroke(); };
    dot(main.node, main.t, RED, false);
    if (peek.open) dot(peek.node, peek.t, '#fff', true);
    c.restore();
  }
  function goGate(gid) { closePeek(); closePanel(); goto(gid, N[gid].dur, true); toast('回到抉择点', null, 1600); }
  function openPanel() { if (!panelOpen) { followKey = ''; snapNext = true; } panelOpen = true; app.classList.add('paneled'); panelIdle = performance.now() + 6000; }
  function closePanel() { if (peek.open) closePeek(); panelOpen = false; app.classList.remove('paneled'); }

  /* ---------- 预览卡（只在拖动时出现；松手即跳转） ---------- */
  function sizePeek() {
    const h = clamp(H * .34, 170, 330), w = Math.round(h * 9 / 16);
    peek.cardH = Math.round(h); peek.cardW = w; $('pkSay').style.fontSize = clamp(w / 13, 10, 12.5) + 'px';
    const card = $('pkCard'); card.style.width = w + 'px'; card.style.height = peek.cardH + 'px'; fit(pkC, w, peek.cardH);
  }
  function setPeek(id, t) {
    if (!disc(id)) return; let n = N[id];
    if (t >= n.dur - 1e-3 && K[id] && K[id].length === 1 && disc(K[id][0])) { id = K[id][0]; t = 0; n = N[id]; }
    peek.node = id; peek.t = clamp(t, 0, Math.min(n.dur, mem.prog[id]));
  }
  function openPeek(id, t, src) {
    if (!peek.open) { peek.open = true; peek.cancel = false; peek.src = src; app.classList.add('peeking'); $('peek').hidden = false; $('peek').classList.remove('cancel'); sizePeek(); peek.cx = W / 2; moveCard(); }
    setPeek(id, t); syncPeekUI();
  }
  function closePeek() { peek.open = false; peek.cancel = false; sc = null; app.classList.remove('peeking'); $('peek').hidden = true; }
  function moveCard() { const lim = W / 2 - peek.cardW / 2 - 12, dx = clamp(peek.cx - W / 2, -lim, lim); $('pkCard').style.transform = 'translateX(' + dx + 'px)'; }
  function syncPeekUI() {
    const n = N[peek.node];
    $('pkChap').textContent = S.chapters[n.col]; $('pkTitle').textContent = n.title; $('pkTag').textContent = n.end && mem.ends.includes(n.id) ? n.tag : '';
    $('pkHintTxt').textContent = peek.cancel ? '松手取消' : '松手跳转 · 上滑取消';
    $('peek').classList.toggle('cancel', peek.cancel);
  }
  function setCancel(v) { if (peek.cancel === v) return; peek.cancel = v; vibrate(8); syncPeekUI(); }
  let pkSayKey = '';
  function drawPeek() {
    if (!peek.open) return;
    const n = N[peek.node]; kctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Scenes.render(kctx, peek.cardW, peek.cardH, n, Math.min(peek.t, n.dur - .001), amb);
    let text = '';
    if (peek.t >= n.dur - 1e-3) text = K[peek.node] && K[peek.node].length > 1 ? n.ask.q : n.title;
    else { const L = n.lines[S.lineIdx(peek.node, peek.t)]; if (L.who !== '短信') text = (L.who ? L.who + '：' : '') + L.text; }
    if (text !== pkSayKey) { pkSayKey = text; $('pkSay').textContent = text; }
  }
  function commit() {
    const id = peek.node, t = peek.t; closePeek(); closePanel(); goto(id, t, true); vibrate(14);
  }

  /* ---------- 拖动：松手即跳转；上滑到画面里 = 取消 ---------- */
  const rel = e => { const r = app.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - (r.bottom - panelEl.offsetHeight), ay: e.clientY - r.top }; };
  function scrubRail(e) {
    const geo = railGeom(), p = rel(e), x = p.x; let seg = geo.segs.find(s => x < s.x1 + geo.gap / 2) || geo.segs[geo.segs.length - 1];
    let t = clamp((x - seg.x0) / geo.pps, 0, seg.len); if (t < .25) t = 0;
    const was = peek.node; setPeek(seg.id, t); peek.cx = x; moveCard(); if (was !== peek.node) vibrate(6); panelIdle = performance.now() + 6000;
    setCancel(p.y < -RAIL - 20);
  }
  function hitRect(x, y) {
    const cx = x + sx, cy = y + sy; let hit = null;
    Object.values(lay.rects).forEach(r => { if (cx >= rectX(r) - 4 && cx <= rectX(r) + TW + 4 && cy >= rectY(r) - 4 && cy <= rectY(r) + TH + 4) hit = r; });
    return hit;
  }
  function scrubPanel(e) {
    const p = rel(e), cx = p.x + sx, cy = p.y + sy, cand = Object.values(lay.rects).filter(r => !r.fog); if (!cand.length) return;
    let bc = null, bd = 1e9; cand.forEach(r => { const d = Math.abs(cx - (rectX(r) + TW / 2)); if (d < bd - 1) { bd = d; bc = r.col; } });
    const inCol = cand.filter(r => r.col === bc); let best = inCol[0], dd = 1e9; inCol.forEach(r => { const d = Math.abs(cy - (rectY(r) + TH / 2)); if (d < dd) { dd = d; best = r; } });
    let f = clamp((cx - rectX(best) - 10) / (TW - 20), 0, 1); if (f < .06) f = 0; else if (f > .94) f = 1;
    const was = peek.node; setPeek(best.id, f * N[best.id].dur); peek.cx = p.x; moveCard(); if (was !== peek.node) vibrate(6); panelIdle = performance.now() + 6000;
    setCancel(p.y < -30);
  }
  function endScrub() {
    if (!peek.open) { sc = null; return; }
    const cancel = peek.cancel; sc = null;
    if (cancel) { closePeek(); return; }
    commit();
  }
  const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (x) { } };
  railEl.onpointerdown = e => { if (held()) return; cap(railEl, e); sc = { from: 'rail', sx: e.clientX, sy: e.clientY, moved: false }; };
  railEl.onpointermove = e => {
    if (!sc || sc.from !== 'rail') return;
    if (!sc.moved && !sc.swipe) {
      if (Math.abs(e.clientX - sc.sx) > 6) { sc.moved = true; openPanel(); openPeek(main.node, main.t, 'rail'); }
      else if (e.clientY - sc.sy < -18) { sc.swipe = true; openPanel(); }
    }
    if (sc.moved) scrubRail(e);
  };
  railEl.onpointerup = e => { if (!sc || sc.from !== 'rail') return; if (sc.moved) endScrub(); else { const sw = sc.swipe; sc = null; if (!sw) { panelOpen ? closePanel() : openPanel(); } } };
  railEl.onpointercancel = () => { if (sc && sc.moved) closePeek(); sc = null; };
  panelC.onpointerdown = e => { cap(panelC, e); const p = rel(e); sc = { from: 'panel', sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, mode: '', hit: p.y > HEAD ? hitRect(p.x, p.y) : null, startY: p.y, last: e }; };
  panelC.onpointermove = e => {
    if (!sc || sc.from !== 'panel') return; sc.last = e;
    if (!sc.mode && Math.hypot(e.clientX - sc.sx, e.clientY - sc.sy) > 8) {
      if (sc.hit && !sc.hit.fog) { sc.mode = 'scrub'; openPeek(sc.hit.id, 0, 'panel'); } else sc.mode = 'pan';
    }
    if (sc.mode === 'scrub') scrubPanel(e);
    else if (sc.mode === 'pan') { const mx = scrollMax(); sx = clamp(sx - (e.clientX - sc.px), 0, mx.x); sy = clamp(sy - (e.clientY - sc.py), 0, mx.y); userPan = true; panelIdle = performance.now() + 6000; }
    sc.px = e.clientX; sc.py = e.clientY;
  };
  panelC.onpointerup = e => {
    if (!sc || sc.from !== 'panel') return; const s = sc;
    if (s.mode === 'scrub') { endScrub(); return; }
    sc = null;
    if (s.mode === 'pan') { if (s.startY < HEAD && e.clientY - s.sy > 50) closePanel(); return; }
    if (s.hit && s.hit.fog) { goGate(s.hit.parent); return; }
    if (s.hit) { const p = rel(e); let f = clamp((p.x + sx - rectX(s.hit) - 10) / (TW - 20), 0, 1); if (f < .15) f = 0; const n = N[s.hit.id]; closePanel(); goto(s.hit.id, Math.min(f * n.dur, mem.prog[s.hit.id]), true); vibrate(12); }
  };
  panelC.onpointercancel = () => { if (sc && sc.mode === 'scrub') closePeek(); sc = null; };

  /* ---------- 画面手势（四象） ---------- */
  const touch = $('touch');
  let g = null, lastTap = null, tapTimer = 0;
  function seekMark(txt, right) {
    const m = $('seekMark'); m.textContent = txt; m.style.left = right ? 'auto' : '10%'; m.style.right = right ? '10%' : 'auto'; m.hidden = false;
    clearTimeout(seekMark.t); seekMark.t = setTimeout(() => { m.hidden = true; }, 650);
  }
  function lineSeek(dir) {
    const n = N[main.node], i = S.lineIdx(main.node, main.t);
    if (dir < 0) { const k = main.t - n.lines[i].at > 1.2 ? i : Math.max(0, i - 1); main.t = n.lines[k].at; seekMark('◀◀', false); }
    else if (i + 1 < n.lines.length && n.lines[i + 1].at <= (mem.prog[main.node] || 0) + 1e-6) { main.t = n.lines[i + 1].at; seekMark('▶▶', true); }
    else seekMark('已是最新', true);
    main.playing = true;
  }
  const lz = $('lockZone'), sfx = $('speedFx');
  function endFast() { temp = false; lz.classList.remove('show', 'armed'); app.classList.remove('lping'); if (!locked) hideHud(); }
  touch.onpointerdown = e => {
    if (held() || g) return; cap(touch, e);
    const r = app.getBoundingClientRect(), x = e.clientX - r.left;
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, right: x > W / 2, edge: x < 22, moved: false, lp: false, armed: false };
    if (!locked && main.mode === 'watch' && main.playing) g.timer = setTimeout(() => {
      if (g && !g.moved) { g.lp = true; temp = true; vibrate(10); sfx.className = g.right ? 'r' : 'l'; lz.classList.add('show'); app.classList.add('lping'); showHud('▶▶  ' + set.fastRate + '×'); }
    }, 300);
  };
  touch.onpointermove = e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (g.lp) {
      const r = app.getBoundingClientRect(), was = g.armed; g.armed = (e.clientY - r.top) > H * .6; if (g.armed && !was) vibrate(14);
      lz.classList.toggle('armed', g.armed); return;
    }
    if (!g.moved && Math.hypot(dx, dy) > 10) { g.moved = true; clearTimeout(g.timer); }
  };
  touch.onpointerup = e => {
    if (!g || e.pointerId !== g.id) return; clearTimeout(g.timer);
    const dx = e.clientX - g.x, dy = e.clientY - g.y, s = g; g = null;
    if (s.lp) { if (s.armed) { locked = true; vibrate([10, 30, 10]); showHud('▶▶  ' + set.fastRate + '×  已锁定'); } endFast(); return; }
    if (!s.moved) { onTap(s); return; }
    if (s.edge && dx > 70 && Math.abs(dy) < 80) { askLeave(); return; }
    if (main.mode === 'gate') return;
    if (dy < -60 && Math.abs(dx) < 60) openPanel(); else if (dy > 60 && Math.abs(dx) < 60 && panelOpen) closePanel();
  };
  touch.onpointercancel = () => { if (g) clearTimeout(g.timer); g = null; endFast(); };
  function onTap(s) {
    const now = performance.now();
    if (!locked && lastTap && now - lastTap.t < 280 && Math.abs(s.x - lastTap.x) < 60 && main.mode === 'watch') { clearTimeout(tapTimer); lastTap = null; lineSeek(s.right ? 1 : -1); ripple(s.x, s.y); return; }
    lastTap = { t: now, x: s.x }; tapTimer = setTimeout(() => { lastTap = null; singleTap(s); }, locked ? 0 : 250);
  }
  function singleTap(s) {
    if (panelOpen && !peek.open) { closePanel(); return; }
    if (locked) { locked = false; hideHud(); ripple(s.x, s.y); return; }
    if (main.mode === 'watch') { main.playing = !main.playing; ripple(s.x, s.y); vibrate(8); }
    showChrome();
  }

  /* ---------- 记录 / 退出 / 插话 ---------- */
  function buildLog(el) {
    Sh.head(el, '对话记录', ''); const box = el.querySelector('.bd'); box.innerHTML = '<div class="lg"></div>'; const lg = box.firstChild;
    S.pathOf(main.node).forEach(id => {
      const n = N[id], h = document.createElement('div'); h.className = 'g'; h.textContent = S.chapters[n.col] + ' · ' + n.title; lg.append(h);
      n.lines.forEach((L, i) => {
        if (id === main.node && L.at > main.t + 1e-6 && main.mode === 'watch') return;
        const b = document.createElement('button'); b.innerHTML = (L.who ? '<b>' + L.who + '</b>' : '') + L.text;
        if (id === main.node && i === S.lineIdx(id, main.t) && main.mode === 'watch') b.className = 'cur';
        b.onclick = () => { Sh.closeSheet(); goto(id, L.at, true); }; lg.append(b);
      });
    });
    el.scrollTop = el.scrollHeight;
  }
  Sh.reg('sheetLog', buildLog);
  $('btnLog').onclick = () => Sh.openSheet('sheetLog'); $('btnDex').onclick = () => Sh.openSheet('sheetDex'); $('btnMenu').onclick = () => Sh.openSheet('sheetMenu');
  function askLeave() { dlgOpen = true; $('dlg').hidden = false; }
  $('btnBack').onclick = () => askLeave();
  $('dlgStay').onclick = () => { dlgOpen = false; $('dlg').hidden = true; };
  $('dlgLeave').onclick = () => { dlgOpen = false; $('dlg').hidden = true; Sh.show('detail'); };

  document.addEventListener('keydown', e => {
    if (Sh.screen() !== 'player') return;
    if (e.key === 'Escape') { if (peek.open) closePeek(); else if (Sh.sheet()) Sh.closeSheet(); else if (dlgOpen) { dlgOpen = false; $('dlg').hidden = true; } else if (panelOpen) closePanel(); }
    else if (e.target.tagName === 'INPUT') return;
    else if (e.key === ' ' && main.mode === 'watch' && !held()) { e.preventDefault(); main.playing = !main.playing; showChrome(); }
    else if (e.key === 'ArrowLeft' && main.mode === 'watch' && !held()) lineSeek(-1);
    else if (e.key === 'ArrowRight' && main.mode === 'watch' && !held()) lineSeek(1);
  });

  /* ---------- 主循环 ---------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, (ts - last) / 1000); last = ts;
    if (Sh.screen() !== 'player') return;
    amb += dt * (isPaused ? .07 : 1);
    tickMain(dt);
    if (main.mode === 'gate' && set.countdown && !held() && !picking && !panelOpen) {
      gateT += dt; const f = clamp(1 - gateT / set.countdown, 0, 1), bar = $('cdBar');
      if (bar) { bar.style.transform = 'scaleX(' + f + ')'; bar.classList.toggle('hot', f < .3); }
      if (gateT >= set.countdown) autoPick();
    }
    if (sc && sc.from === 'panel' && sc.mode === 'scrub' && sc.last) {
      const p = rel(sc.last), mx = scrollMax();
      if (p.x < 46) sx -= (46 - p.x) * .3; else if (p.x > W - 46) sx += (p.x - (W - 46)) * .3;
      if (p.y < HEAD + 24 && p.y > -50) sy -= (HEAD + 24 - p.y) * .12; else if (p.y > PH - 26) sy += (p.y - (PH - 26)) * .2;
      sx = clamp(sx, 0, mx.x); sy = clamp(sy, 0, mx.y); scrubPanel(sc.last);
    }
    isPaused = main.mode === 'watch' && !main.playing && !held() && !panelOpen;
    drawMain(); drawRail(); if (panelOpen) drawPanel(); drawPeek(); updateSubs();
    if (panelOpen && !peek.open && !sc && ts > panelIdle) closePanel();
    if (ts - lastSave > 2500) { lastSave = ts; remember(); save(); }
    const vis = main.mode !== 'watch' || !main.playing || ts < chromeUntil || panelOpen || locked;
    app.classList.toggle('hidechrome', !vis);
    app.classList.toggle('paused', isPaused);
    app.classList.toggle('fast', (locked || temp) && main.mode === 'watch');
  }

  /* ---------- 对外接口 ---------- */
  function suspend() {
    sc = null; if (peek.open) closePeek(); closePanel(); dlgOpen = false; $('dlg').hidden = true; locked = false; endFast(); hideHud();
    main.playing = false; if (main.mode === 'watch' || main.mode === 'gate' || main.mode === 'ended') { remember(); save(); }
  }
  function enter(o) {
    if (Sh.screen() !== 'player') Sh.show('player');
    resize(); locked = false; endFast(); hideHud(); if (peek.open) closePeek(); panelOpen = false; app.classList.remove('paneled'); dlgOpen = false; $('dlg').hidden = true;
    goto((o && o.node) || 'open', (o && o.t) || 0, true); flash('#000', true);
  }
  window.Player = { enter, suspend, askLeave, state: () => ({ node: main.node, t: main.t, mode: main.mode }) };

  window.addEventListener('resize', resize);
  resize(); updateDex(); Sh.applySet();
  window.__dbg = { main, peek, mem, goto, openPeek, openPanel, disc, lay: () => { if (layDirty) relayout(); return lay; }, setPeek, set, railGeom, route };
  requestAnimationFrame(t => { last = t; frame(t); });

  /* 调试入口：?all=1  ?screen=detail  ?go=1  ?gate=ride  ?node=stay&t=9  ?panel=1 */
  const q = Sh.q, scr = q.get('screen');
  if (q.get('gate') || q.get('node') || q.get('panel') || q.get('go') || scr === 'player') {
    Sh.show('player'); resize(); goto('open', 0, true);
    if (q.get('gate') && N[q.get('gate')]) goto(q.get('gate'), N[q.get('gate')].dur, true);
    else if (q.get('node') && N[q.get('node')]) goto(q.get('node'), +q.get('t') || 0, q.get('pause') !== '1');
    if (q.get('pause') === '1') main.playing = false;
    if (q.get('panel')) openPanel();
  } else Sh.show(scr === 'detail' ? 'detail' : 'lobby');
})();

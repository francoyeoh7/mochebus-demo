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

  let W = 390, H = 844, dpr = 1, amb = 0, last = performance.now(), lastSave = 0, PH = 146;
  const RAIL = 48, PADX = 18, NW = 84, NH = 46, NW_CUR = 136, NH_CUR = 54, NW_OP = 168, NH_OP = 58, NG = 24, MY = 46, RH = 44, RY = 90, TR = 44, TG = 5, TP = 8;

  const main = { node: 'open', t: 0, mode: 'watch', playing: true };
  const peek = { open: false, node: 'open', t: 0, cancel: false, cx: 0, cardW: 130, cardH: 231, src: '' };
  let dlgOpen = false, panelOpen = false, panelIdle = 0, chromeUntil = 0;
  let railUntil = 0;
  let locked = false, temp = false, override = null, subKey = '', sc = null, isPaused = false, gateT = 0, picking = false;

  const held = () => peek.open || Sh.busy() || dlgOpen;
  const curRate = () => (locked || temp ? set.fastRate : 1);
  const showChrome = (ms = 3200) => { chromeUntil = performance.now() + ms; };
  const vibrate = ms => { if (!set.haptic) return; try { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };

  function fit(cv, w, h) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  function resize() {
    const r = app.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
    PH = panelBase(); app.style.setProperty('--panelH', PH + 'px');
    fit(stage, W, H); fit(railC, W, RAIL); fit(panelC, W, PH); sizePeek();
  }
  const thumb = Sh.thumb, toast = Sh.toast;
  const grain = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 160; const g = cv.getContext('2d'), d = g.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return cv; })();
  let grainPat = null;

  function showHud(text, armed) { const h = $('hud'); h.hidden = false; h.textContent = text; h.classList.toggle('armed', !!armed); }
  function hideHud() { $('hud').hidden = true; }
  let chapTimer = 0, echoUntil = 0;
  function chapterCard(id) {
    if (performance.now() < echoUntil) return;
    clearTimeout(chapTimer);
    const n = N[id], c = $('chap'); c.querySelector('small').textContent = S.chap(id); c.querySelector('b').textContent = n.title;
    c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
  }
  function flash(color, strong) { const f = $('flash'); f.style.setProperty('--fc', color); f.style.setProperty('--fa', strong ? .9 : .55); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  function ripple(x, y) { const r = app.getBoundingClientRect(), i = document.createElement('i'); i.className = 'rip'; i.style.left = (x - r.left) + 'px'; i.style.top = (y - r.top) + 'px'; $('player').append(i); setTimeout(() => i.remove(), 620); }
  /* 我走过的这条线：沿“到达时的上一个节点”回溯，再沿我做过的选择向前延伸。节点可以有多个父节点（汇合）。 */
  function chainOf(id) {
    const out = [], seen = {}; let x = id;
    while (x && !seen[x]) { seen[x] = 1; out.unshift(x); const f = mem.from[x]; x = (f && (N[x].parents || []).includes(f)) ? f : N[x].parent; }
    return out;
  }
  function route() {
    const r = chainOf(main.node); let id = main.node;
    while (K[id]) { const nx = K[id].find(k => mem.choices[id] === k && disc(k) && !r.includes(k)); if (!nx) break; r.push(nx); id = nx; }
    return r;
  }
  function prevGate(id) { const ch = chainOf(id); for (let i = ch.length - 2; i >= 0; i--) if (K[ch[i]] && K[ch[i]].length > 1) return ch[i]; return ch[0]; }

  /* ---------- 主线 ---------- */
  function setMode(m) { main.mode = m; renderAct(); }
  function goto(id, t, play, via) {
    override = null; t = clamp(t, 0, N[id].dur); clearTimeout(chapTimer);
    if (via && (N[id].parents || []).includes(via)) { mem.from[id] = via; mem.choices[via] = id; }
    chainOf(id).forEach((p, i, a) => { if (p !== id) markProg(p, N[p].dur); const nx = a[i + 1]; if (nx) { mem.from[nx] = p; mem.choices[p] = nx; } });
    main.node = id; main.t = t; main.playing = play !== false; markProg(id, t);
    if (t >= N[id].dur - 1e-3) endNode(); else { setMode('watch'); if (t < .6) chapterCard(id); }
    showChrome(); layDirty = true; remember(); save();
  }
  function remember() { mem.last = { node: main.node, t: main.t, ts: Date.now() }; }
  const BAD = /坏结局|循环|遗憾|牺牲/;
  function endNode() {
    const n = N[main.node]; main.t = n.dur; markProg(n.id, n.dur); $('chap').classList.remove('on');
    if (K[n.id] && K[n.id].length === 1) { goto(K[n.id][0], 0, true, n.id); return; }
    if (K[n.id]) { endFast(); setMode('gate'); gateT = 0; vibrate(12); }
    else {
      locked = false; endFast(); hideHud();
      const fresh = !mem.ends.includes(n.id); if (fresh) mem.ends.push(n.id);
      flash(BAD.test(n.tag) ? '#3a0508' : '#fff3da', true); vibrate([20, 40, 30]);
      setMode('ended'); if (fresh) toast('解锁结局「' + n.title + '」', mem.ends.length + ' / ' + NEND);
    }
    remember(); save();
  }
  function showEcho(n, auto) {
    const e = $('echo'), parts = (n.memo || '').split('：'), key = parts.length > 1 ? parts[0] : '你的选择', body = parts.length > 1 ? parts.slice(1).join('：') : parts[0];
    e.querySelector('.k').textContent = key; e.querySelector('.m').textContent = body;
    e.querySelector('.t').textContent = (auto ? '时间到，已替你选择 · ' : '') + n.pct + '% 的观众与你相同';
    e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); echoUntil = performance.now() + 3600; $('chap').classList.remove('on');
  }
  function choose(id, auto) { showEcho(N[id], auto); goto(id, 0, true, main.node); }
  function pick(id, auto) {
    if (picking) return; picking = true;
    $('act').querySelectorAll('.choice[data-id]').forEach(b => b.classList.add(b.dataset.id === id ? 'picked' : 'dim')); vibrate(16);
    setTimeout(() => { picking = false; choose(id, auto); }, 440);
  }
  const svgPlay = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m8 5 12 7-12 7z"/></svg>';
  function renderAct() {
    const a = $('act'); a.innerHTML = ''; app.classList.toggle('gating', main.mode === 'gate'); gateT = 0; a.classList.toggle('many', main.mode === 'gate' && (K[main.node] || []).length >= 4);
    if (main.mode === 'gate') {
      const n = N[main.node], q = document.createElement('div'); q.className = 'q'; q.innerHTML = '<small>抉择</small>' + n.ask.q + (set.countdown ? '<div class="cd"><i id="cdBar"></i></div>' : ''); a.append(q);
      K[main.node].forEach((id, i) => {
        const b = document.createElement('button'); b.className = 'choice'; b.dataset.id = id;
        b.innerHTML = '<span class="tx"><b>' + N[id].edge + '</b><small>' + N[id].hint + '</small></span>' + (disc(id) ? '<span class="seen">已走过</span>' : '') + '<span class="ltr">' + 'ABCDEFGH'[i] + '</span>';
        b.onclick = () => pick(id); a.append(b);
      });
      a.hidden = false;
    } else if (main.mode === 'ended') {
      const n = N[main.node], e = document.createElement('div'); e.className = 'endcard';
      let segs = ''; S.endings.forEach(id => { segs += '<i class="' + (mem.ends.includes(id) ? 'on' : '') + '"></i>'; });
      e.innerHTML = '<span class="tag">' + n.tag + '</span><h2>' + n.title + '</h2><div class="prog">' + segs + '</div><p>结局 ' + mem.ends.length + ' / ' + NEND + '</p>'; a.append(e);
      const add = (cls, html, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.innerHTML = html; b.onclick = fn; a.append(b); };
      add('prime', svgPlay + '回到上一个抉择', () => { const g = prevGate(main.node); goto(g, N[g].dur, true); });
      add('', '从头再看', () => goto('open', 0, true));
      add('', '回到主页', () => askLeave());
      a.hidden = false;
    } else a.hidden = true;
  }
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
    const n = N[main.node], sub = S.chap(main.node) + ' · ' + n.title;
    if ($('epiSub').textContent !== sub) $('epiSub').textContent = sub;
    const key = who + '|' + text + '|' + hide; if (key === subKey) return; subKey = key;
    const el = $('subs'); $('who').textContent = who; $('say').textContent = text;
    el.classList.toggle('nar', !who); el.classList.toggle('hide', hide || !text);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }

  /* ---------- 底部进度线：常态是一根贴底的发丝线；手指碰到后平滑“长”成完整交互轴 ----------
   * ra：0 = 静息（发丝线），1 = 激活（完整轴）。所有几何量在两态之间连续插值，不做突然显隐。
   * 防剧透：只画“已看过”的部分，尾巴渐隐，看不出后续规模。 */
  let ra = 0;
  const mix = (a, b, t) => a + (b - a) * t, smooth = t => t * t * (3 - 2 * t);
  function railGeom(k) {
    k = k == null ? smooth(ra) : k;
    const R = route(), x0 = mix(0, 18, k), bw = W - 2 * x0, gap = mix(1.5, 4, k); let sum = 0;
    const lens = R.map(id => { const l = Math.max(.05, id === main.node ? Math.max(mem.prog[id] || 0, main.t) : (mem.prog[id] || 0)); sum += l; return l; });
    const pps = (bw * .92 - gap * (R.length - 1)) / Math.max(sum, 30); let x = x0;
    const segs = R.map((id, i) => { const w = lens[i] * pps, s = { id, x0: x, x1: x + w, len: lens[i] }; x += w + gap; return s; });
    return { R, segs, pps, gap, bx0: x0, bx1: x0 + bw, end: x - gap };
  }
  function xOf(geo, id, t) { const s = geo.segs.find(q => q.id === id); return s ? s.x0 + clamp(t, 0, s.len) * geo.pps : geo.bx0; }
  const railActive = () => !!(sc && sc.from === 'rail' && sc.moved);
  function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, Math.max(0, w), h, r); c.fill(); }
  function drawRail() {
    const c = rctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, RAIL);
    const k = smooth(ra); if (k < .001 && main.t === 0 && !main.playing) { }
    const geo = railGeom(), act = railActive(), mc = geo.R.indexOf(main.node);
    const y = mix(RAIL - 2.5, RAIL - 16, k), th = mix(2, act ? 5.5 : 3.6, k), r2 = th / 2;
    if (k > .01) {
      const sh = c.createLinearGradient(0, 0, 0, RAIL); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,' + (.42 * k) + ')'); c.fillStyle = sh; c.fillRect(0, 0, W, RAIL);
    }
    /* 尾巴：极短 3 粒渐隐微点，仅提示未完，不让人误以为右侧还有可拖进度 */
    const lastId = geo.R[geo.R.length - 1], endedDone = lastId && N[lastId].end && full(lastId);
    if (!endedDone && geo.bx1 > geo.end + 4) {
      const tw = Math.min(22, geo.bx1 - geo.end - geo.gap);
      const tg = c.createLinearGradient(geo.end, 0, geo.end + 22, 0);
      tg.addColorStop(0, 'rgba(255,255,255,' + (.14 * (1 - k)) + ')'); tg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = tg; rrect(c, geo.end + geo.gap, y - r2, tw, th, r2);
      if (k > .02) for (let d = 0; d < 3; d++) {
        const x = geo.end + 7 + d * 5.5; if (x > geo.bx1 - 2) break;
        c.fillStyle = 'rgba(255,255,255,' + ((.28 - d * .09) * k) + ')';
        c.beginPath(); c.arc(x, y, 1.3, 0, 7); c.fill();
      }
    }
    /* 已看过的段 + 已播放部分：静息为白色细线，激活后过渡为红色 */
    const playCol = isPaused ? '255,255,255' : Math.round(mix(255, 229, k)) + ',' + Math.round(mix(255, 9, k)) + ',' + Math.round(mix(255, 20, k));
    const playA = mix(.62, 1, k);
    geo.segs.forEach((s, i) => {
      c.fillStyle = 'rgba(255,255,255,' + mix(.2, .38, k) + ')'; rrect(c, s.x0, y - r2, s.x1 - s.x0, th, r2);
      const f = i < mc ? 1 : i === mc ? clamp(main.t / s.len, 0, 1) : 0;
      if (f > 0) { c.fillStyle = 'rgba(' + playCol + ',' + playA + ')'; rrect(c, s.x0, y - r2, (s.x1 - s.x0) * f, th, r2); }
    });
    /* 抉择菱形：只在激活态出现 */
    if (k > .02) geo.segs.forEach((s, i) => {
      const id = s.id, past = i < geo.segs.length - 1 && K[id] && K[id].length > 1 && full(id), gate = main.node === id && main.mode === 'gate';
      if (!past && !gate) return;
      const x = s.x1 + geo.gap / 2, r = (gate ? 4.6 + 1.2 * Math.sin(amb * 6) : 3.4) * k;
      c.fillStyle = 'rgba(255,255,255,' + ((gate ? 1 : .85) * k) + ')'; c.beginPath(); c.moveTo(x, y - r - 1); c.lineTo(x + r + 1, y); c.lineTo(x, y + r + 1); c.lineTo(x - r - 1, y); c.closePath(); c.fill();
      if (gate) { c.strokeStyle = 'rgba(255,255,255,' + (.4 * k) + ')'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r + 6, 0, 7); c.stroke(); }
    });
    /* 播放头：轻盈圆点，不画粗重暂停竖条 */
    const px = xOf(geo, main.node, main.t);
    if (k > .03) {
      const pr = (act ? 6.8 : 5.4) * mix(.25, 1, k);
      c.globalAlpha = k;
      if (isPaused) {
        c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.arc(px, y, pr + 4.2, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(px, y, pr, 0, 7); c.fill();
      } else {
        c.fillStyle = 'rgba(229,9,20,.28)'; c.beginPath(); c.arc(px, y, pr + 4.6, 0, 7); c.fill();
        c.fillStyle = RED; c.beginPath(); c.arc(px, y, pr, 0, 7); c.fill();
        if (act) { c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.arc(px, y, pr, 0, 7); c.stroke(); }
      }
      c.globalAlpha = 1;
    }
    if (act && peek.open) {
      const gx = xOf(geo, peek.node, peek.t), col = peek.cancel ? 'rgba(255,255,255,.4)' : '#fff';
      c.fillStyle = col; c.globalAlpha = .28; c.beginPath(); c.arc(gx, y, 16, 0, 7); c.fill(); c.globalAlpha = 1; c.fillStyle = col; c.beginPath(); c.arc(gx, y, 8, 0, 7); c.fill();
      if (peek.cancel) { c.strokeStyle = '#000'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(gx - 3, y - 3); c.lineTo(gx + 3, y + 3); c.moveTo(gx + 3, y - 3); c.lineTo(gx - 3, y + 3); c.stroke(); }
    }
  }

  /* ---------- 剧情树：我走的这条线永远是笔直的主线；走过的岔路收成书签；没走过的不出现任何痕迹 ---------- */
  let flingV = 0, lay = { R: [], clusters: [] }, sx = 0, userPan = false, followKey = '', snapNext = false, scrollTo = null, hits = [];
  let curBoxes = [], totalW = 0, selNode = null, selT = 0, opDim = 0, animW = {}, animH = {}, lastPanelTs = 0;
  const shelf = { gate: null, prev: null, t: 0 };
  const activeGate = () => shelf.gate || (shelf.t > .01 ? shelf.prev : null);
  const activeOp = () => (peek.open && peek.src === 'panel') ? peek.node : selNode;
  const ease = t => t * t * (3 - 2 * t);
  const panelBase = () => (lay.clusters.length ? 146 : 96);
  const trayH = n => TP * 2 + n * TR + (n - 1) * TG;
  function setPH(h) { if (h === PH) return; PH = h; app.style.setProperty('--panelH', PH + 'px'); fit(panelC, W, PH); }
  function mergeIdx(alt, R, gi) {
    const q = [alt], seen = { [alt]: 1 }; let n = 0;
    while (q.length && n++ < 60) { const x = q.shift(); for (const k of (K[x] || [])) { if (!disc(k) || seen[k]) continue; seen[k] = 1; const j = R.indexOf(k); if (j > gi) return j; q.push(k); } }
    return -1;
  }
  function syncBoxes(dt) {
    const R = lay.R, opId = activeOp(), kL = dt ? Math.min(1, dt * 15) : 1;
    let cx = PADX;
    curBoxes = R.map((id, i) => {
      const tw = id === opId ? NW_OP : id === main.node ? NW_CUR : NW;
      const th = id === opId ? NH_OP : id === main.node ? NH_CUR : NH;
      animW[id] = animW[id] == null ? tw : animW[id] + (tw - animW[id]) * kL;
      animH[id] = animH[id] == null ? th : animH[id] + (th - animH[id]) * kL;
      if (Math.abs(tw - animW[id]) < .2) animW[id] = tw;
      if (Math.abs(th - animH[id]) < .2) animH[id] = th;
      const w = animW[id], h = animH[id], b = { id, i, x: cx, y: MY - h / 2, w, h };
      cx += w + NG;
      return b;
    });
    totalW = (curBoxes.length ? curBoxes[curBoxes.length - 1].x + curBoxes[curBoxes.length - 1].w : PADX) + PADX;
    lay.clusters.forEach(cl => { const b = curBoxes[cl.gi]; if (b) cl.bx = b.x + b.w + NG / 2; });
  }
  function targetCenterSx(targetId) {
    let cx = PADX, tx = 0, tw0 = NW_OP;
    lay.R.forEach(id => {
      const w = id === targetId ? NW_OP : id === main.node ? NW_CUR : NW;
      if (id === targetId) { tx = cx; tw0 = w; }
      cx += w + NG;
    });
    const maxW = Math.max(0, cx - NG + PADX - W);
    return clamp(tx + tw0 / 2 - W / 2, 0, maxW);
  }
  function relayout() {
    layDirty = false; const R = route(), clusters = [];
    R.forEach((id, i) => {
      const kids = K[id]; if (!kids || kids.length < 2) return;
      const alts = kids.filter(k => k !== R[i + 1] && disc(k) && !R.includes(k)); if (!alts.length) return;
      clusters.push({ gate: id, gi: i, bx: 0, alts, merge: alts.map(a => mergeIdx(a, R, i)) });
    });
    lay = { R, clusters };
    if (shelf.gate && !clusters.some(c => c.gate === shelf.gate)) shelf.gate = null;
    if (selNode && !R.includes(selNode)) selNode = null;
    syncBoxes(0);
    setPH(panelBase());
  }
  const boxOf = id => curBoxes.find(b => b.id === id);
  const scrollMax = () => Math.max(0, totalW - W);
  function fitTxt(c, t, w) { if (c.measureText(t).width <= w) return t; while (t.length > 1 && c.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; }
  const stripCache = {};
  function filmFrame(id, slot) {
    const dur = N[id].dur, prog = Math.max(.1, mem.prog[id] || 0);
    const rawT = dur * (slot === 0 ? .16 : slot === 1 ? .5 : .84);
    const t = Math.min(rawT, prog, dur - .01);
    const key = id + ':' + slot + ':' + (full(id) ? 'F' : Math.floor(t * 2));
    if (!stripCache[key]) {
      const cv = document.createElement('canvas'); cv.width = 72; cv.height = 128;
      Scenes.render(cv.getContext('2d'), 72, 128, N[id], t, t);
      stripCache[key] = cv;
    }
    return stripCache[key];
  }
  const chBadgeTxt = id => String(N[id].ch).padStart(2, '0');
  function drawChBadge(c, rx, ty, txt, active, small) {
    const bh = small ? 12 : 14, bw = small ? 17 : 20, bx = rx - bw, by = ty, r = small ? 4 : 4.5;
    c.save();
    c.fillStyle = active ? 'rgba(229,9,20,.88)' : 'rgba(10,10,14,.64)';
    c.beginPath(); c.roundRect(bx, by, bw, bh, r); c.fill();
    c.strokeStyle = active ? 'rgba(255,255,255,.32)' : 'rgba(255,255,255,.16)';
    c.lineWidth = .8; c.stroke();
    c.fillStyle = active ? '#fff' : 'rgba(255,255,255,.82)';
    c.font = '700 ' + (small ? '8.5px ' : '9.2px ') + FONT;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(txt, bx + bw / 2, by + bh / 2 + .4);
    c.restore();
  }
  function nodeCard(c, id, vx, b, st) {
    const n = N[id], lb = id === 'open' ? n.title : n.label, y = b.y, w = b.w, h = b.h, rad = 12;
    c.save();
    c.globalAlpha = st.alpha;
    c.save();
    c.shadowColor = st.isOp ? 'rgba(0,0,0,.84)' : st.isMain ? 'rgba(229,9,20,.42)' : 'rgba(0,0,0,.58)';
    c.shadowBlur = st.isOp ? 24 : st.isMain ? 18 : 12; c.shadowOffsetY = st.isOp ? 6 : 4;
    c.fillStyle = '#0b0b0e'; c.beginPath(); c.roundRect(vx, y, w, h, rad); c.fill();
    c.restore();
    if (st.isOp) {
      c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 5.5;
      c.beginPath(); c.roundRect(vx, y, w, h, rad); c.stroke();
    }
    c.save(); c.beginPath(); c.roundRect(vx, y, w, h, rad); c.clip();
    const tiles = w >= 150 ? 3 : w >= 106 ? 2 : 1, tw = w / tiles;
    for (let k = 0; k < tiles; k++) {
      const slot = tiles === 1 ? 1 : tiles === 2 ? (k ? 2 : 0) : k, im = filmFrame(id, slot);
      const srcH = Math.min(128, 72 * h / tw), srcY = (128 - srcH) * .36;
      c.drawImage(im, 0, srcY, 72, srcH, vx + k * tw, y, tw + .5, h);
      if (k > 0) { c.fillStyle = 'rgba(0,0,0,.34)'; c.fillRect(vx + k * tw - .5, y, 1, h); }
    }
    const seen = clamp((mem.prog[id] || 0) / n.dur, 0, 1);
    if (seen < .995) { c.fillStyle = 'rgba(6,6,10,.52)'; c.fillRect(vx + w * seen, y, w * (1 - seen), h); }
    if (st.after) { c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(vx, y, w, h); }
    const g = c.createLinearGradient(0, y + h * .28, 0, y + h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.86)'); c.fillStyle = g; c.fillRect(vx, y, w, h);
    c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(vx, y, w, 1);
    c.fillStyle = 'rgba(255,255,255,.34)'; c.fillRect(vx, y + h - 2.6, w * seen, 2.6);
    if (st.pl > 0) { c.fillStyle = RED; c.fillRect(vx, y + h - 2.6, w * st.pl, 2.6); }
    c.restore();
    drawChBadge(c, vx + w - 4.5, y + 4.5, chBadgeTxt(id), st.isMain || st.isOp, false);
    if (n.end && mem.ends.includes(id)) { c.fillStyle = '#f5c542'; c.font = '10.5px ' + FONT; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText('★', vx + 7, y + 14.5); }
    c.fillStyle = st.after ? 'rgba(255,255,255,.76)' : '#fff'; c.font = (st.isMain || st.isOp ? '700 11.5px ' : '600 10.5px ') + FONT; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillText(fitTxt(c, lb, w - 16), vx + 8, y + h - 9);
    c.lineWidth = st.isOp ? 2.2 : st.isMain ? 1.9 : 1;
    c.strokeStyle = st.isOp ? '#fff' : st.isMain ? '#ff2a36' : 'rgba(255,255,255,.17)';
    c.beginPath(); c.roundRect(vx, y, w, h, rad); c.stroke();
    c.restore();
  }
  function trayRow(c, id, x, y, w, h, A, isPk, back) {
    const n = N[id], tw = 66; c.save(); c.globalAlpha = A;
    c.fillStyle = isPk ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.035)';
    c.beginPath(); c.roundRect(x - 2, y - 1, w + 4, h + 2, 13); c.fill();
    c.save(); c.beginPath(); c.roundRect(x, y, tw, h, 10); c.clip();
    c.drawImage(thumb(id), 0, 160 * .28, 90, 90 * h / tw, x, y, tw, h);
    const g = c.createLinearGradient(0, y + h * .48, 0, y + h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.74)'); c.fillStyle = g; c.fillRect(x, y, tw, h);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(x, y + h - 2.5, tw * clamp((mem.prog[id] || 0) / n.dur, 0, 1), 2.5);
    c.restore();
    drawChBadge(c, x + tw - 3.5, y + 3.5, chBadgeTxt(id), false, true);
    c.lineWidth = 1; c.strokeStyle = isPk ? '#fff' : 'rgba(255,255,255,.18)'; c.beginPath(); c.roundRect(x, y, tw, h, 10); c.stroke();
    const tx = x + tw + 12, star = n.end && mem.ends.includes(id), right = x + w - 8; let tail = 14;
    c.textBaseline = 'middle'; c.textAlign = 'right';
    c.fillStyle = 'rgba(255,255,255,.32)'; c.font = '600 15px ' + FONT; c.fillText('›', right, y + h / 2 - .5);
    if (star) { c.fillStyle = '#f5c542'; c.font = '11.5px ' + FONT; c.fillText('\u2605', right - tail, y + h / 2); tail += 18; }
    if (back) { c.font = '500 10.5px ' + FONT; const t = fitTxt(c, '\u21a9 ' + back, 86); c.fillStyle = 'rgba(255,255,255,.46)'; c.fillText(t, right - tail, y + h / 2); tail += c.measureText(t).width + 10; }
    c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '600 13.5px ' + FONT; c.fillText(fitTxt(c, n.edge || n.label, w - tw - 20 - tail), tx, y + h / 2 + .5);
    c.restore();
  }
  function forkGlyph(c, x, y, col, k) {
    c.save(); c.translate(x, y); c.scale(k, k); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.7; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, 7); c.lineTo(0, 1); c.moveTo(0, 1); c.quadraticCurveTo(0, -3, -5.5, -5); c.moveTo(0, 1); c.quadraticCurveTo(0, -3, 5.5, -5); c.stroke();
    [[0, 7.6], [-5.6, -5.6], [5.6, -5.6]].forEach(p => { c.beginPath(); c.arc(p[0], p[1], 1.9, 0, 7); c.fill(); }); c.restore();
  }
  function drawNeedle(c, x, y, h, isOp, grabbing) {
    c.save();
    if (isOp) {
      c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 6;
      c.strokeStyle = '#fff'; c.lineWidth = grabbing ? 2.6 : 2.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y - 5.5); c.lineTo(x, y + h + 5.5); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x - 4.2, y - 8.5, 8.4, 5, 2.2); c.fill();
      c.beginPath(); c.arc(x, y + h + 5.5, 2.2, 0, 7); c.fill();
    } else {
      c.shadowColor = 'rgba(229,9,20,.6)'; c.shadowBlur = 8;
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y - 2.5); c.lineTo(x, y + h + 2.5); c.stroke();
      c.fillStyle = RED; c.strokeStyle = '#fff'; c.lineWidth = 1.4;
      c.beginPath(); c.roundRect(x - 3.6, y - 5.5, 7.2, 4.6, 2); c.fill(); c.stroke();
    }
    c.restore();
  }
  function drawPanel() {
    if (layDirty) relayout();
    const nowP = performance.now(), dtP = Math.min(.06, lastPanelTs ? (nowP - lastPanelTs) / 1000 : .016); lastPanelTs = nowP;
    syncBoxes(dtP);
    const opId = activeOp(); opDim += ((opId ? 1 : 0) - opDim) * Math.min(1, dtP * 14); if (Math.abs((opId ? 1 : 0) - opDim) < .005) opDim = opId ? 1 : 0;
    { const g0 = activeGate(), c0 = g0 && lay.clusters.find(q => q.gate === g0), b0 = panelBase(); setPH(c0 ? Math.round(b0 + (RY + RH / 2 + 16 + 10 + trayH(c0.alts.length) + 14 - b0) * ease(shelf.t)) : b0); }
    const c = pctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, PH);
    const R = lay.R, n = R.length, mx = scrollMax(), et = ease(shelf.t);
    const fid = opId || main.node, fk = fid + (peek.open ? 'p' : opId ? 's' : 'm'), snap = snapNext; snapNext = false;
    if (fk !== followKey) { followKey = fk; if (!opId) userPan = false; }
    const fb = boxOf(fid), mb = boxOf(main.node), mi = R.indexOf(main.node);
    if (!sc && Math.abs(flingV) > .02) { sx -= flingV * 16; flingV *= .94; userPan = true; if (sx <= 0 || sx >= mx) flingV = 0; } else if (sc) flingV = 0;
    if (scrollTo != null) { sx += (scrollTo - sx) * .25; if (Math.abs(scrollTo - sx) < .5) { sx = scrollTo; scrollTo = null; } }
    else if (!userPan && !(sc && sc.from === 'panel' && sc.mode === 'pan') && fb && !shelf.gate) {
      const vx = fb.x - sx;
      if (snap || vx < 14 || vx + fb.w > W - 14) sx += (clamp(fb.x + fb.w / 2 - W / 2, 0, mx) - sx) * (snap ? 1 : .22);
    }
    sx = clamp(sx, 0, mx); hits = [];
    if (!n || !curBoxes.length) return;
    /* 笔直的主线：当前单元格拉长放大，操作态周围压暗聚焦 */
    const bFirst = curBoxes[0], bLast = curBoxes[n - 1], f = clamp(main.t / N[main.node].dur, 0, 1);
    const xa = bFirst.x - sx + 4, xb = bLast.x + bLast.w - sx - 4;
    const px = mb ? mb.x - sx + 7 + (mb.w - 14) * f : xa;
    c.save(); c.globalAlpha = 1 - .45 * opDim;
    c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(xa, MY); c.lineTo(xb, MY); c.stroke();
    c.save(); c.shadowColor = 'rgba(229,9,20,.75)'; c.shadowBlur = 9; c.strokeStyle = RED; c.lineWidth = 2.8; c.beginPath(); c.moveTo(xa, MY); c.lineTo(Math.max(xa, px), MY); c.stroke(); c.restore();
    curBoxes.forEach((b, i) => {
      const id = b.id; if (!(K[id] && K[id].length > 1)) return;
      if (!(i < n - 1 || (main.node === id && main.mode === 'gate'))) return;
      const x = b.x + b.w + NG / 2 - sx, r = 4.2; if (x < -10 || x > W + 10) return;
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, MY - r - 1); c.lineTo(x + r + 1, MY); c.lineTo(x, MY + r + 1); c.lineTo(x - r - 1, MY); c.closePath(); c.fill();
    });
    c.restore();
    const drawOrder = curBoxes.slice().sort((a, b) => (a.id === opId ? 2 : a.id === main.node ? 1 : 0) - (b.id === opId ? 2 : b.id === main.node ? 1 : 0));
    drawOrder.forEach(b => {
      const id = b.id, i = b.i, vx = b.x - sx; if (vx > W + 14 || vx + b.w < -14) return;
      const isMain = id === main.node, isOp = id === opId, past = mi >= 0 && i < mi;
      nodeCard(c, id, vx, b, { isMain, isOp, alpha: isOp ? 1 : (1 - .54 * opDim), after: mi >= 0 && i > mi && !isOp, pl: past ? 1 : isMain ? f : 0 });
    });
    curBoxes.forEach(b => {
      const vx = b.x - sx, isOp = b.id === opId, pad = isOp ? 10 : 0;
      if (vx > W + 14 || vx + b.w < -14) return;
      hits.push({ type: 'node', id: b.id, i: b.i, x: vx - pad, cx: b.x, y: b.y - 4, w: b.w + pad * 2, h: b.h + 8, bw: b.w });
    });
    /* 其它走过的分支：收成一个圆形按钮（不显示数量）；点开后在下方竖向弹出一个托盘，和横向时间轴完全正交。会汇回主线的分支，在行尾标注“回到 · 节点名”。 */
    const ag = activeGate();
    lay.clusters.forEach(cl => {
      const act = ag === cl.gate, other = !!ag && !act, bx = cl.bx - sx, nA = cl.alts.length, e2 = act ? et : 0, cy = RY + RH / 2, CR = 16, vis = other ? 1 - et : 1;
      if (bx < -CR - 6 || bx - CR > W + 20) { if (!(act && bx - CR < W + 20)) return; }
      c.save(); c.globalAlpha = vis;
      c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(bx, MY + 5); c.lineTo(bx, cy - CR); c.stroke();
      if (e2 > .02) {
        const tx = 12, tw = W - 24, ty = cy + CR + 10, th = trayH(nA), ci = clamp(bx, tx + 26, tx + tw - 26);
        c.save(); c.globalAlpha = vis * Math.min(1, e2 * 1.6);
        c.fillStyle = 'rgba(255,255,255,.07)'; c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1;
        c.beginPath(); c.roundRect(tx, ty, tw, th, 18); c.moveTo(ci - 7, ty + .5); c.lineTo(ci, ty - 7); c.lineTo(ci + 7, ty + .5); c.fill(); c.stroke(); c.restore();
        for (let i = 0; i < nA; i++) {
          const a = clamp(e2 * 1.8 - i * .16, 0, 1); if (a <= 0) continue;
          const ry = ty + TP + i * (TR + TG) + (1 - ease(a)) * -10;
          trayRow(c, cl.alts[i], tx + TP, ry, tw - TP * 2, TR, a, peek.open && peek.node === cl.alts[i], cl.merge[i] >= 0 ? N[R[cl.merge[i]]].label : '');
          if (e2 > .55) hits.push({ type: 'alt', id: cl.alts[i], gate: cl.gate, x: tx + TP, cx: tx + TP + sx, y: ry, w: tw - TP * 2, h: TR });
        }
      }
      const pul = act ? 0 : .5 + .5 * Math.sin(amb * 2.4);
      c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 10; c.fillStyle = act ? '#fff' : 'rgba(34,34,38,.96)'; c.beginPath(); c.arc(bx, cy, CR, 0, 7); c.fill(); c.restore();
      c.lineWidth = 1.4; c.strokeStyle = act ? '#fff' : 'rgba(255,255,255,' + (.42 + .2 * pul) + ')'; c.beginPath(); c.arc(bx, cy, CR, 0, 7); c.stroke();
      if (!act) { c.strokeStyle = 'rgba(255,255,255,' + (.12 * (1 - pul)) + ')'; c.lineWidth = 1; c.beginPath(); c.arc(bx, cy, CR + 3 + pul * 4, 0, 7); c.stroke(); }
      c.globalAlpha = vis * (1 - e2); forkGlyph(c, bx, cy + .5, '#fff', 1);
      c.globalAlpha = vis * e2; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(bx - 4.5, cy - 4.5); c.lineTo(bx + 4.5, cy + 4.5); c.moveTo(bx + 4.5, cy - 4.5); c.lineTo(bx - 4.5, cy + 4.5); c.stroke();
      c.restore();
      if (!other || et < .5) hits.push({ type: 'cluster', gate: cl.gate, x: bx - CR - 6, y: cy - CR - 6, w: CR * 2 + 12, h: CR * 2 + 12 });
    });
    /* 剪映竖向时间指针：默认指示“我在这里”，操作态贯穿选中单元格 */
    const needleTarget = opId || main.node, nb = boxOf(needleTarget);
    if (nb) {
      const nt = (peek.open && peek.src === 'panel' && peek.node === needleTarget) ? peek.t : (opId ? selT : main.t);
      const nf = clamp(nt / N[needleTarget].dur, 0, 1), nx = nb.x - sx + 7 + (nb.w - 14) * nf;
      drawNeedle(c, nx, nb.y, nb.h, !!opId, !!(sc && sc.mode === 'scrub'));
      hits.push({ type: 'head', id: needleTarget, x: nx - 22, y: nb.y - 12, w: 44, h: nb.h + 24 });
    }
    if (mx > 4) { if (mx - sx > 4) { const gr = c.createLinearGradient(W - 34, 0, W, 0); gr.addColorStop(0, 'rgba(10,10,14,0)'); gr.addColorStop(1, 'rgba(10,10,14,.92)'); c.fillStyle = gr; c.fillRect(W - 34, 0, 34, PH); } if (sx > 4) { const gl = c.createLinearGradient(0, 0, 34, 0); gl.addColorStop(0, 'rgba(10,10,14,.92)'); gl.addColorStop(1, 'rgba(10,10,14,0)'); c.fillStyle = gl; c.fillRect(0, 0, 34, PH); } }
  }
  function hitAt(x, y) { for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (x >= h.x - 3 && x <= h.x + h.w + 3 && y >= h.y - 3 && y <= h.y + h.h + 3) return h; } return null; }
  function openPanel() { selNode = null; opDim = 0; animW = {}; animH = {}; lastPanelTs = 0; relayout(); if (!panelOpen) { followKey = ''; snapNext = true; } panelOpen = true; panelEl.style.transition = ''; panelEl.style.transform = ''; app.classList.add('paneled'); panelIdle = performance.now() + 9000; }
  function closePanel() { if (peek.open) closePeek(); panelOpen = false; selNode = null; opDim = 0; shelf.gate = null; shelf.t = 0; scrollTo = null; panelEl.style.transition = ''; panelEl.style.transform = ''; app.classList.remove('paneled'); }

  /* ---------- 预览卡：只在拖动时出现；松手直接跳转；向上拉出去 = 取消 ---------- */
  function sizePeek() {
    const h = clamp(H * .3, 160, 290), w = Math.round(h * 9 / 16);
    peek.cardH = Math.round(h); peek.cardW = w; $('pkSay').style.fontSize = clamp(w / 13, 10, 12.5) + 'px';
    const card = $('pkCard'); card.style.width = w + 'px'; card.style.height = peek.cardH + 'px'; fit(pkC, w, peek.cardH);
  }
  function setPeek(id, t) {
    if (!disc(id)) return; let n = N[id];
    if (t >= n.dur - 1e-3 && K[id] && K[id].length === 1 && disc(K[id][0])) { id = K[id][0]; t = 0; n = N[id]; }
    peek.node = id; peek.t = clamp(t, 0, Math.min(n.dur, mem.prog[id]));
  }
  function openPeek(id, t, src, via) {
    peek.via = via || null;
    if (!peek.open) { peek.open = true; peek.cancel = false; peek.pull = 0; peek.src = src; app.classList.add('peeking'); $('peek').hidden = false; $('peek').style.setProperty('--pull', 0); $('peek').classList.remove('cancel'); sizePeek(); peek.cx = W / 2; moveCard(); }
    setPeek(id, t); syncPeekUI();
  }
  function closePeek() { peek.open = false; peek.cancel = false; sc = null; app.classList.remove('peeking'); $('peek').hidden = true; }
  function moveCard() { const lim = W / 2 - peek.cardW / 2 - 12, dx = clamp(peek.cx - W / 2, -lim, lim); $('pkCard').style.transform = 'translateX(' + dx + 'px)'; }
  function syncPeekUI() {
    const n = N[peek.node];
    $('pkTitle').textContent = n.title; $('pkTag').textContent = n.end && mem.ends.includes(n.id) ? n.tag : '';
    $('peek').classList.toggle('cancel', peek.cancel);
  }
  function setPull(v) {
    peek.pull = v; $('peek').style.setProperty('--pull', v.toFixed(3));
    const cancel = peek.cancel ? v > .78 : v >= 1;
    if (cancel !== peek.cancel) { peek.cancel = cancel; vibrate(cancel ? 12 : 6); syncPeekUI(); }
  }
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
    const id = peek.node, t = peek.t, via = peek.via, fromPanel = peek.src === 'panel';
    selNode = null; closePeek(); goto(id, t, true, via);
    if (fromPanel && panelOpen) {
      shelf.gate = null; userPan = false;
      panelIdle = performance.now() + 1150;
    } else if (panelOpen) closePanel();
    vibrate(14);
  }

  /* ---------- 拖动：松手即跳转；向上拉出去 = 取消 ---------- */
  const rel = e => { const r = app.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - (r.bottom - panelEl.offsetHeight), ay: e.clientY - r.top }; };
  function scrubRail(e) {
    const geo = railGeom(), x = e.clientX - app.getBoundingClientRect().left; let seg = geo.segs.find(s => x < s.x1 + geo.gap / 2) || geo.segs[geo.segs.length - 1];
    let t = clamp((x - seg.x0) / geo.pps, 0, seg.len); if (t < .25) t = 0;
    const was = peek.node; setPeek(seg.id, t); peek.cx = x; moveCard(); if (was !== peek.node) vibrate(6);
    setPull(clamp((sc.sy - e.clientY - 14) / 96, 0, 1));
  }
  function scrubPanel(e) {
    const p = rel(e), cx = p.x + sx; if (!curBoxes.length) return;
    if (sc && sc.hit && sc.hit.type === 'alt') {
      let f = clamp((p.x - sc.hit.x - 6) / (sc.hit.w - 12), 0, 1); if (f < .06) f = 0; else if (f > .94) f = 1;
      setPeek(sc.hit.id, f * (N[sc.hit.id].dur - 2e-3)); peek.cx = p.x; moveCard(); panelIdle = performance.now() + 12000; setPull(clamp((sc.startY - p.y - 36) / 80, 0, 1)); return;
    }
    let b = sc && sc.lockId && boxOf(sc.lockId);
    if (b) {
      if (cx < b.x - 28 && b.i > 0) { b = curBoxes[b.i - 1]; sc.lockId = selNode = b.id; vibrate(8); }
      else if (cx > b.x + b.w + 28 && b.i < curBoxes.length - 1) { b = curBoxes[b.i + 1]; sc.lockId = selNode = b.id; vibrate(8); }
    } else {
      b = curBoxes.find(q => cx < q.x + q.w + NG / 2) || curBoxes[curBoxes.length - 1];
      if (sc) sc.lockId = selNode = b.id;
    }
    let f = clamp((cx - b.x - 7) / Math.max(20, b.w - 14), 0, 1); if (f < .04) f = 0; else if (f > .96) f = 1;
    const was = peek.node; setPeek(b.id, f * (N[b.id].dur - 2e-3)); selT = peek.t; peek.cx = p.x; moveCard();
    if (was !== peek.node) vibrate(6);
    panelIdle = performance.now() + 12000;
    setPull(clamp((sc.startY - p.y - 22) / 70, 0, 1));
  }
  function endScrub() {
    if (!peek.open) { sc = null; return; }
    const cancel = peek.cancel; sc = null;
    if (cancel) { selNode = null; closePeek(); panelIdle = performance.now() + 7000; return; }
    commit();
  }
  const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (x) { } };
  /* 底部进度线：只拖动 = 传统进度条（不展开剧情树）；先点一下 = 展开剧情树 */
  railEl.onpointerdown = e => { railUntil = performance.now() + 2600; if (held()) return; cap(railEl, e); sc = { from: 'rail', sx: e.clientX, sy: e.clientY, moved: false }; };
  railEl.onpointermove = e => {
    if (!sc || sc.from !== 'rail') return;
    if (!sc.moved && Math.abs(e.clientX - sc.sx) > 6) { sc.moved = true; openPeek(main.node, main.t, 'rail'); }
    if (sc.moved) scrubRail(e);
  };
  railEl.onpointerup = e => {
    railUntil = performance.now() + 1150; if (!sc || sc.from !== 'rail') return;
    if (sc.moved) { endScrub(); return; }
    const still = Math.abs(e.clientY - sc.sy) < 12 && Math.abs(e.clientX - sc.sx) < 8; sc = null;
    if (still) { panelOpen ? closePanel() : openPanel(); }
  };
  railEl.onpointercancel = () => { if (sc && sc.moved) closePeek(); sc = null; };
  /* 剧情树：点任意节点 = 立即跳入播放，轴停留约 1.1s 后渐收方便反悔修正；抓指针或按住节点拖动 = 高亮聚焦精调预览，松手同样缓收 */
  panelC.onpointerdown = e => {
    cap(panelC, e); const p = rel(e), hit = hitAt(p.x, p.y);
    if (!panelOpen) openPanel();
    sc = { from: 'panel', sx: e.clientX, sy: e.clientY, px: e.clientX, pt: performance.now(), v: 0, mode: '', hit, startY: p.y, last: e, lockId: null, lpTimer: 0 };
    flingV = 0;
    if (hit && hit.type === 'head') {
      const tid = hit.id, t0 = main.t;
      selNode = tid; selT = t0; sc.mode = 'scrub'; sc.lockId = tid;
      openPeek(tid, t0, 'panel'); vibrate(10);
    } else if (hit && hit.type === 'node') {
      sc.lpTimer = setTimeout(() => {
        if (sc && sc.from === 'panel' && !sc.mode) {
          const b = boxOf(hit.id); if (!b) return;
          const f0 = hit.id === main.node ? clamp(main.t / N[hit.id].dur, 0, 1) : clamp((p.x + sx - b.x - 7) / Math.max(20, b.w - 14), 0, 1);
          const t0 = Math.min(f0 * (N[hit.id].dur - 2e-3), mem.prog[hit.id] || 0);
          selNode = hit.id; selT = t0; sc.mode = 'scrub'; sc.lockId = hit.id;
          openPeek(hit.id, t0, 'panel'); vibrate(10);
        }
      }, 180);
    }
    panelIdle = performance.now() + 9000;
  };
  panelC.onpointermove = e => {
    if (!sc || sc.from !== 'panel') return; sc.last = e;
    if (!sc.mode && Math.hypot(e.clientX - sc.sx, e.clientY - sc.sy) > 7) {
      clearTimeout(sc.lpTimer);
      const dx0 = e.clientX - sc.sx, dy0 = e.clientY - sc.sy;
      if (dy0 > 10 && Math.abs(dy0) > Math.abs(dx0) * 1.25) { sc.mode = 'dismiss'; panelEl.style.transition = 'none'; }
      else sc.mode = 'pan';
    }
    if (sc.mode === 'scrub') scrubPanel(e);
    else if (sc.mode === 'dismiss') { panelEl.style.transform = 'translateY(' + Math.max(0, e.clientY - sc.sy) + 'px)'; panelIdle = performance.now() + 9000; }
    else if (sc.mode === 'pan') { const now = performance.now(), dx = e.clientX - sc.px; sc.v = sc.v * .6 + .4 * dx / Math.max(8, now - sc.pt); sc.pt = now; sx = clamp(sx - dx, 0, scrollMax()); userPan = true; scrollTo = null; panelIdle = performance.now() + 8000; }
    sc.px = e.clientX;
  };
  panelC.onpointerup = e => {
    if (!sc || sc.from !== 'panel') return; const s = sc; clearTimeout(s.lpTimer);
    if (s.mode === 'scrub') { if (s.hit && s.hit.type === 'head' && Math.hypot(e.clientX - s.sx, e.clientY - s.sy) < 8) { selNode = null; sc = null; closePeek(); panelIdle = performance.now() + 5000; return; } endScrub(); return; }
    sc = null;
    if (s.mode === 'dismiss') { panelEl.style.transition = ''; panelEl.style.transform = ''; if (e.clientY - s.sy > 42) { closePanel(); vibrate(6); } return; }
    if (s.mode === 'pan') { if (performance.now() - s.pt < 80) flingV = clamp(s.v, -3, 3); return; }
    const h = s.hit;
    if (!h) { if (shelf.gate) shelf.gate = null; return; }
    if (h.type === 'head') return;
    if (h.type === 'node') {
      const p = rel(e), b = boxOf(h.id) || { x: h.cx, w: h.bw || NW }, nn = N[h.id];
      let targetT = 0;
      if (h.id === main.node) {
        let f = clamp((p.x + sx - b.x - 7) / Math.max(20, b.w - 14), 0, 1); if (f < .1) f = 0;
        targetT = Math.min(f * nn.dur, mem.prog[h.id] || 0);
      }
      selNode = null; shelf.gate = null; userPan = false;
      goto(h.id, targetT, true);
      panelIdle = performance.now() + 1150;
      vibrate(12);
    } else if (h.type === 'cluster') {
      shelf.gate = shelf.gate === h.gate ? null : h.gate; vibrate(8);
      if (shelf.gate) { selNode = null; userPan = true; scrollTo = null; panelIdle = performance.now() + 12000; }
    } else if (h.type === 'alt') {
      selNode = null; shelf.gate = null; userPan = false;
      goto(h.id, 0, true, h.gate);
      panelIdle = performance.now() + 1150;
      vibrate(12);
    }
  };
  panelC.onpointercancel = () => { if (sc) clearTimeout(sc.lpTimer); if (sc && sc.mode === 'scrub') closePeek(); selNode = null; panelEl.style.transition = ''; panelEl.style.transform = ''; sc = null; };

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
    if (!locked && main.mode === 'watch') g.timer = setTimeout(() => {
      if (g && !g.moved) {
        if (panelOpen) closePanel();
        if (!main.playing) main.playing = true;
        g.lp = true; temp = true; vibrate(10);
        sfx.className = g.right ? 'r' : 'l';
        lz.classList.add('show'); app.classList.add('lping');
        showHud('▶▶  ' + set.fastRate + '×');
      }
    }, 260);
  };
  touch.onpointermove = e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (g.lp) {
      const r = app.getBoundingClientRect(), was = g.armed;
      g.armed = dy > 36 && ((e.clientY - r.top) > H * .68 || dy > 86);
      if (g.armed && !was) vibrate(14);
      lz.classList.toggle('armed', g.armed); $('hud').classList.toggle('armed', g.armed); return;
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
    if (dy > 60 && Math.abs(dx) < 60 && panelOpen) closePanel();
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
    chainOf(main.node).forEach(id => {
      const n = N[id], h = document.createElement('div'); h.className = 'g'; h.textContent = S.chap(id) + ' · ' + n.title; lg.append(h);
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
  $('btnLog').onclick = () => Sh.openSheet('sheetLog'); $('btnMenu').onclick = () => Sh.openSheet('sheetMenu');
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
      const p = rel(sc.last);
      if (p.x < 46) sx -= (46 - p.x) * .3; else if (p.x > W - 46) sx += (p.x - (W - 46)) * .3;
      sx = clamp(sx, 0, scrollMax()); scrubPanel(sc.last);
    }
    const stg = shelf.gate ? 1 : 0; if (shelf.gate) shelf.prev = shelf.gate;
    shelf.t += (stg - shelf.t) * Math.min(1, dt * 13); if (Math.abs(stg - shelf.t) < .005) { shelf.t = stg; if (!stg) shelf.prev = null; }
    isPaused = main.mode === 'watch' && !main.playing && !held() && !panelOpen;
    drawMain(); drawRail(); if (panelOpen) drawPanel(); drawPeek(); updateSubs();
    if (panelOpen && !peek.open && !sc && ts > panelIdle) closePanel();
    if (ts - lastSave > 2500) { lastSave = ts; remember(); save(); }
    const vis = main.mode !== 'watch' || !main.playing || ts < chromeUntil || panelOpen || locked;
    app.classList.toggle('hidechrome', !vis);
    app.classList.toggle('echoing', ts < echoUntil);
    const want = (isPaused || ts < railUntil || panelOpen || peek.open || railActive() || main.mode === 'gate') ? 1 : 0;
    ra += (want - ra) * Math.min(1, dt * (want ? 14 : 5));
    if (Math.abs(want - ra) < .004) ra = want;
    app.classList.toggle('paused', isPaused);
    app.classList.toggle('fast', (locked || temp) && main.mode === 'watch');
    if (locked && !$('hud').hidden) { const ht = '▶▶  ' + set.fastRate + '×  已锁定'; if ($('hud').textContent !== ht) $('hud').textContent = ht; }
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
  resize(); Sh.applySet();
  window.__dbg = { main, peek, mem, goto, openPeek, openPanel, disc, lay: () => { if (layDirty) relayout(); return lay; }, setPeek, set, railGeom, route, hits: () => hits, shelf: () => shelf, chainOf, selNode: () => selNode, boxes: () => curBoxes };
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

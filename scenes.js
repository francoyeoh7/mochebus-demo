/* 程序化电影画面：Scenes.render(ctx, w, h, node, t, amb)
 * 每个节点由若干“镜头”组成，镜头按台词序号切换，画面事件（cues）绑定到台词。
 * 全部使用相对坐标，主画面、试看小窗、缩略图共用同一套。 */
(function () {
  'use strict';
  const TAU = Math.PI * 2, clamp = (n, a, b) => Math.max(a, Math.min(b, n)), lerp = (a, b, t) => a + (b - a) * t;
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const FONT = '"PingFang SC","Microsoft YaHei","Helvetica Neue",system-ui,sans-serif';
  const lg = (c, x0, y0, x1, y1, st) => { const g = c.createLinearGradient(x0, y0, x1, y1); st.forEach(a => g.addColorStop(a[0], a[1])); return g; };
  const rg = (c, x, y, r0, r1, st) => { const g = c.createRadialGradient(x, y, r0, x, y, r1); st.forEach(a => g.addColorStop(a[0], a[1])); return g; };
  const ease = t => t * t * (3 - 2 * t);

  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
    };
  }
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

  /* ---------- 通用素材 ---------- */
  function glow(c, x, y, r, rgb, a) {
    c.save(); c.globalCompositeOperation = 'lighter';
    c.fillStyle = rg(c, x, y, 0, r, [[0, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]); c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
  }
  function fogLayer(c, w, h, amb, y0, y1, a, rgb, n) {
    for (let i = 0; i < n; i++) {
      const x = (((rnd(i) + amb * .008 * (1 + rnd(i + 3))) % 1.5) - .25) * w, y = lerp(y0, y1, rnd(i + 4)) * h, r = w * (.32 + .3 * rnd(i + 8));
      c.fillStyle = rg(c, x, y, 0, r, [[0, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]); c.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  function dust(c, w, h, amb, n, rgb, a, vy, x0, x1) {
    c.fillStyle = `rgba(${rgb},${a})`;
    for (let i = 0; i < n; i++) {
      const x = lerp(x0 || 0, x1 || 1, ((rnd(i) + Math.sin(amb * .4 + i) * .02) % 1)) * w, y = (((rnd(i + 30) + amb * vy * (.5 + rnd(i + 2))) % 1)) * h;
      c.beginPath(); c.arc(x, y, .6 + rnd(i + 9) * 1.4, 0, TAU); c.fill();
    }
  }
  function rain(c, w, h, amb, n, a) {
    c.strokeStyle = `rgba(200,220,230,${a})`; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i < n; i++) { const x = (((rnd(i) * 1.3 + amb * .25) % 1.3) - .15) * w, y = ((rnd(i + 50) + amb * (1.2 + rnd(i) * .6)) % 1) * h; c.moveTo(x, y); c.lineTo(x - h * .012, y + h * .04); }
    c.stroke();
  }

  /* 人物：单位身高 1，脚底为原点；rim 轮廓光用偏移叠绘实现 */
  function body(c, o, fill, head) {
    c.fillStyle = fill; c.strokeStyle = fill; c.lineCap = 'round'; c.lineJoin = 'round'; let hy;
    if (!o.sit) {
      c.beginPath(); c.moveTo(-.095, -.5); c.lineTo(-.006, -.5); c.lineTo(-.02, 0); c.lineTo(-.088, 0); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(.095, -.5); c.lineTo(.006, -.5); c.lineTo(.02, 0); c.lineTo(.088, 0); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(-.05, -.86); c.bezierCurveTo(-.145, -.85, -.165, -.8, -.165, -.7);
      if (o.coat) { c.lineTo(-.21, -.18); c.quadraticCurveTo(0, -.1, .21, -.18); c.lineTo(.165, -.7); } else { c.lineTo(-.145, -.48); c.lineTo(.145, -.48); c.lineTo(.165, -.7); }
      c.bezierCurveTo(.165, -.8, .145, -.85, .05, -.86); c.closePath(); c.fill();
      c.lineWidth = .052; c.beginPath(); c.moveTo(-.155, -.78); c.lineTo(-.185, -.5); c.moveTo(.155, -.78); c.lineTo(.185 + (o.armX || 0), -.5 + (o.armY || 0)); c.stroke();
      hy = -.935;
    } else {
      c.beginPath(); c.moveTo(-.05, -.66); c.bezierCurveTo(-.15, -.65, -.17, -.6, -.17, -.52); c.lineTo(-.15, -.3); c.lineTo(.15, -.3); c.lineTo(.17, -.52); c.bezierCurveTo(.17, -.6, .15, -.65, .05, -.66); c.closePath(); c.fill();
      rr(c, -.13, -.33, .32, .085, .04); c.fill(); rr(c, .12, -.29, .075, .29, .035); c.fill();
      c.lineWidth = .05; c.beginPath(); c.moveTo(-.16, -.6); c.lineTo(-.17, -.38); c.moveTo(.16, -.6); c.lineTo(.12, -.4); c.stroke();
      hy = -.745;
    }
    c.beginPath(); c.rect(-.024, hy + .035, .048, .065); c.fill();
    if (o.hair) { c.beginPath(); c.ellipse(0, hy + .012, .066, .082, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-.066, hy + .01); c.lineTo(-.07, hy + .115); c.quadraticCurveTo(0, hy + .09, .07, hy + .115); c.lineTo(.066, hy + .01); c.closePath(); c.fill(); }
    c.fillStyle = head || fill; c.beginPath(); c.ellipse(0, hy + .015, .049, .06, 0, 0, TAU); c.fill();
    return hy;
  }
  function figure(c, x, base, h, o) {
    o = o || {}; c.save(); c.translate(x, base); c.scale(h, h);
    if (o.rim) { c.save(); c.translate(o.rimDx == null ? .011 : o.rimDx, 0); c.globalAlpha = o.rimA == null ? .9 : o.rimA; body(c, o, o.rim, o.rim); c.restore(); }
    const hy = body(c, o, o.fill || '#05080b', o.head);
    if (o.face) { c.fillStyle = '#12161a'; c.beginPath(); c.arc(-.02, hy + .02, .0065, 0, TAU); c.arc(.02, hy + .02, .0065, 0, TAU); c.fill(); }
    c.restore(); return { x, y: base + hy * h };
  }
  const CHAR = {
    lin: { hair: 1 }, lu: { coat: 1 }, zhou: { coat: 1 }
  };
  const drawChar = (c, w, base, h, ch, rim, extra) => figure(c, ch.x * w, base, ch.h * h, Object.assign({ hair: CHAR[ch.k] && CHAR[ch.k].hair, coat: ch.coat, sit: ch.sit, rim }, extra || {}));

  function card(c, w, y, sub, title, rgb, a) {
    const u = w / 390, bw = w * .88, bh = 72 * u, x = (w - bw) / 2;
    c.save(); c.globalAlpha = a; c.fillStyle = 'rgba(24,26,30,.94)'; rr(c, x, y, bw, bh, 18 * u); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.1)'; c.lineWidth = Math.max(1, u); c.stroke();
    c.fillStyle = `rgb(${rgb})`; rr(c, x + 14 * u, y + 17 * u, 38 * u, 38 * u, 10 * u); c.fill();
    c.fillStyle = 'rgba(0,0,0,.55)'; rr(c, x + 22 * u, y + 25 * u, 22 * u, 15 * u, 4 * u); c.fill();
    c.textBaseline = 'alphabetic'; c.fillStyle = 'rgba(255,255,255,.55)'; c.font = `${11.5 * u}px ${FONT}`; c.fillText(sub, x + 64 * u, y + 29 * u);
    c.fillStyle = '#fff'; c.font = `700 ${16 * u}px ${FONT}`; c.fillText(title, x + 64 * u, y + 53 * u); c.restore();
  }

  /* ---------- 场景：车厢 ---------- */
  function interior(c, w, h, s, light, speed, outKind, dawnAmt) {
    const amb = s.amb;
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, '#0a1319'], [.55, '#14242c'], [1, '#070d11']]); c.fillRect(0, 0, w, h);
    const wy = h * .2, wh = h * .27;
    if (outKind === 'dawn') { c.fillStyle = lg(c, 0, wy, 0, wy + wh, [[0, '#04070b'], [1, '#04070b']]); c.fillRect(0, wy, w, wh); c.globalAlpha = dawnAmt; c.fillStyle = lg(c, 0, wy, 0, wy + wh, [[0, '#3b557d'], [.6, '#e5a979'], [1, '#ffe2b0']]); c.fillRect(0, wy, w, wh); c.globalAlpha = 1; }
    else { c.fillStyle = outKind === 'station' ? '#0a1216' : '#03060a'; c.fillRect(0, wy, w, wh); }
    if (speed > 0) for (let i = 0; i < 16; i++) {
      const sp = (.35 + rnd(i + 9) * .7) * speed, x = (((rnd(i + 3) - amb * sp * .9) % 1) + 1) % 1;
      c.fillStyle = outKind === 'dawn' ? `rgba(255,240,210,${.18 + .3 * rnd(i + 5)})` : `rgba(255,${200 + (rnd(i) * 40 | 0)},140,${.25 + .5 * rnd(i + 5)})`;
      c.fillRect(x * w * 1.2 - w * .1, wy + wh * (.12 + .75 * rnd(i + 21)), w * (.04 + .12 * sp), 1.5 + rnd(i + 7) * 2);
    }
    c.fillStyle = '#0c161b'; for (const k of [.18, .5, .82]) c.fillRect(w * k - 3, wy, 6, wh);
    c.fillStyle = 'rgba(160,200,200,.2)'; c.fillRect(0, wy, w, 1.5); c.fillRect(0, wy + wh - 1.5, w, 1.5);
    c.fillStyle = lg(c, 0, h * .62, 0, h * .72, [[0, '#22343b'], [1, '#13212a']]); c.fillRect(0, h * .62, w, h * .1);
    c.fillStyle = lg(c, 0, h * .72, 0, h, [[0, '#0e1a20'], [1, '#05090c']]); c.fillRect(0, h * .72, w, h * .28);
    c.fillStyle = 'rgba(140,170,175,.09)'; for (let i = 0; i < 6; i++) c.fillRect(0, h * (.76 + i * .04), w, 1);
    c.strokeStyle = '#7f9299'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, h * .13); c.lineTo(w, h * .13); c.stroke();
    c.lineWidth = 1.5; for (const k of [.2, .5, .8]) { const sw = Math.sin(amb * 2.2 + k * 9) * 2 * speed; c.beginPath(); c.moveTo(w * k, h * .13); c.lineTo(w * k + sw, h * .17); c.stroke(); c.beginPath(); c.ellipse(w * k + sw, h * .185, w * .018, h * .014, 0, 0, TAU); c.stroke(); }
    c.fillStyle = lg(c, 0, 0, 0, h * .45, [[0, `rgba(190,235,230,${.3 * light})`], [1, 'rgba(190,235,230,0)']]); c.fillRect(0, 0, w, h * .45);
    c.fillStyle = `rgba(230,250,245,${.85 * light})`; c.fillRect(w * .12, 0, w * .76, h * .008);
  }
  const scene = {};
  scene.train = (c, w, h, s) => {
    const o = s.o, v = s.v, amb = s.amb, speed = v('speed', 0);
    let light = v('light', 1); if (o.flick) { light *= .88 + .12 * Math.sin(amb * 37) * Math.sin(amb * 11.3); if (rnd(Math.floor(amb * 9)) > .93) light *= .3; }
    const out = s.cue('out'); if (out >= 0) light = Math.max(.02, 1 - out * 4) * .9;
    else if (s.has('turn') && s.cue('turn') > 3 && o.k === 'train' && rnd(Math.floor(amb * 7)) > .95) light += .3;
    interior(c, w, h, s, light, speed, o.out || 'dark', v('dawnAmt', 1));
    const door = s.cue('door'); if (door >= 0) {
      const open = clamp(door / 1.2, 0, 1), cx = w * .78, gap = w * .11 * open;
      c.fillStyle = '#0a1217'; c.fillRect(cx - w * .13, h * .15, w * .26, h * .56);
      c.fillStyle = lg(c, 0, h * .15, 0, h * .7, [[0, '#d5e8e0'], [1, '#6f8c86']]); c.fillRect(cx - gap, h * .17, gap * 2, h * .52);
      c.fillStyle = '#d9c85a'; c.fillRect(cx - gap * .8, h * .17, gap * 1.6, h * .028);
      if (open > .6) { figure(c, cx + gap * .1, h * .69, h * .26, { coat: 1, rim: 'rgba(210,240,230,.55)' }); c.strokeStyle = '#0a1214'; c.lineWidth = h * .01; c.lineCap = 'round'; const a = -1.2 + Math.sin(amb * 6) * .5, sx = cx + gap * .1 + h * .03, sy = h * .69 - h * .2; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a) * h * .07, sy + Math.sin(a) * h * .07); c.stroke(); glow(c, cx, h * .45, w * .3, '200,240,225', .2); }
    }
    const turn = s.has('turn') ? clamp(s.cue('turn') / 2.4, 0, 1) : 0, faces = s.cue('faces') >= 0;
    (o.pass || []).forEach(k => {
      const d = k < .5 ? 1 : -1;
      figure(c, w * k, h * .7, h * .32, { sit: 1, head: turn > .02 ? `rgba(214,219,212,${.14 + .7 * turn})` : null, face: faces && turn > .5, rim: 'rgba(120,200,210,.25)', rimDx: d * .008 });
    });
    if (s.has('turn') && out < 0) { c.fillStyle = `rgba(0,0,0,${.45 * clamp(1 - light, 0, 1)})`; c.fillRect(0, 0, w, h); }
    if (o.lin) {
      const lh = (o.lin.h || .36) * h, lx = o.lin.x * w, ring = s.cue('ring') >= 0 || o.ring, miss = s.cue('miss') >= 0;
      const hd = figure(c, lx, o.lin.pose === 'stand' ? h * .93 : h * .7, lh, { sit: o.lin.pose !== 'stand', hair: 1, rim: (out >= 0 || light < .3) ? 'rgba(130,190,255,.5)' : 'rgba(120,210,210,.5)' });
      if (o.phone || ring) {
        const rgb = ring ? '170,150,255' : '120,200,255', gy = o.lin.pose === 'stand' ? h * .93 - lh * .5 : h * .7 - lh * .42;
        glow(c, lx + lh * .1, gy, h * (ring ? .3 : .18), rgb, (ring ? .72 : .5) + .1 * Math.sin(amb * 4));
        if (ring) { for (let i = 0; i < 3; i++) { const p = (amb * .8 + i / 3) % 1; c.strokeStyle = `rgba(185,156,245,${(1 - p) * .55})`; c.lineWidth = 2; c.beginPath(); c.arc(lx + lh * .1, gy, h * .03 + p * h * .2, 0, TAU); c.stroke(); } }
      }
    }
    const ring2 = s.cue('ring'); if (ring2 >= 0) card(c, w, h * .15, '来电中…', '林夏（我的号码）', '170,150,255', clamp(ring2 * 3, 0, 1));
    if (o.tint === 'red') { c.fillStyle = `rgba(210,30,40,${.1 + .05 * Math.sin(amb * 9)})`; c.fillRect(0, 0, w, h); }
  };

  /* ---------- 场景：手机特写 ---------- */
  scene.phone = (c, w, h, s) => {
    const o = s.o, amb = s.amb, rgb = o.rgb || '185,156,245';
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, '#05070b'], [1, '#0a0d16']]); c.fillRect(0, 0, w, h);
    glow(c, w / 2, h * .46, h * .45, rgb, .25 + .06 * Math.sin(amb * 3));
    const pw = w * .5, ph = pw * 2.05;
    c.save(); c.translate(w / 2, h * .46); c.rotate(-.05 + Math.sin(amb * .8) * .006);
    c.fillStyle = '#0c0f15'; rr(c, -pw / 2 - 4, -ph / 2 - 4, pw + 8, ph + 8, pw * .13); c.fill();
    c.fillStyle = lg(c, 0, -ph / 2, 0, ph / 2, [[0, '#141a2c'], [1, '#090b14']]); rr(c, -pw / 2, -ph / 2, pw, ph, pw * .11); c.fill();
    c.fillStyle = `rgba(${rgb},.16)`; rr(c, -pw / 2, -ph / 2, pw, ph, pw * .11); c.fill();
    c.fillStyle = '#05070a'; rr(c, -pw * .16, -ph / 2 + pw * .04, pw * .32, pw * .08, pw * .04); c.fill();
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillStyle = 'rgba(255,255,255,.55)'; c.font = `${pw * .075}px ${FONT}`; c.fillText(o.sub || '来电中', 0, -ph * .27);
    c.fillStyle = '#fff'; c.font = `700 ${pw * .105}px ${FONT}`; c.fillText(o.name || '未知号码', 0, -ph * .19);
    for (let i = 0; i < 3; i++) { const p = (amb * .7 + i / 3) % 1; c.strokeStyle = `rgba(${rgb},${(1 - p) * .5})`; c.lineWidth = 2; c.beginPath(); c.arc(0, -ph * .02, pw * .1 + p * pw * .45, 0, TAU); c.stroke(); }
    if (o.wave) { c.fillStyle = `rgba(${rgb},.95)`; for (let i = -9; i <= 9; i++) { const a = (.25 + .75 * Math.abs(Math.sin(amb * 5 + i * .7) * Math.sin(amb * 2.3 + i))) * pw * .17; rr(c, i * pw * .042 - pw * .012, -ph * .02 - a, pw * .024, a * 2, pw * .012); c.fill(); } }
    c.fillStyle = '#e5484d'; c.beginPath(); c.arc(-pw * .2, ph * .36, pw * .085, 0, TAU); c.fill();
    c.fillStyle = '#3ecf8e'; c.beginPath(); c.arc(pw * .2, ph * .36, pw * (.085 + .006 * Math.sin(amb * 7)), 0, TAU); c.fill();
    c.restore();
    figure(c, w * .5, h * 1.12, h * .68, { hair: 1, rim: `rgba(${rgb},.35)`, fill: '#020304' });
    dust(c, w, h, amb, 24, '200,210,255', .35, .02);
  };

  /* ---------- 场景：站台 ---------- */
  scene.platform = (c, w, h, s) => {
    const o = s.o, v = s.v, amb = s.amb, dawn = v('dawn', 0), fog = v('fog', .6), vx = w * .5, vy = h * .42;
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, '#0a1514'], [.42, dawn > 0 ? '#34403a' : '#1c312d'], [1, '#080f0e']]); c.fillRect(0, 0, w, h);
    c.fillStyle = lg(c, 0, vy, 0, h, [[0, '#2b3f39'], [1, '#0b1311']]); c.beginPath(); c.moveTo(vx - w * .04, vy); c.lineTo(vx + w * .04, vy); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(217,200,90,.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(vx + w * .02, vy); c.lineTo(w * .86, h); c.stroke();
    for (let i = 6; i >= 0; i--) {
      const k = 1 / (1 + i * .9), cw = w * .06 * k, ch = h * .55 * k;
      for (const sd of [-1, 1]) {
        const x = vx + sd * w * .43 * k; c.fillStyle = '#16261f'; c.fillRect(x - cw / 2, vy - ch * .6, cw, ch);
        c.fillStyle = 'rgba(160,210,190,.12)'; c.fillRect(x - cw / 2, vy - ch * .6, cw * .2, ch);
        const f = .5 + .5 * Math.sin(amb * (3 + i) + i * 2) * (rnd(Math.floor(amb * 6) + i) > .85 ? .3 : 1);
        glow(c, x, vy - ch * .6, w * .12 * k, '200,240,210', .28 * f * (i > 4 ? .5 : 1));
      }
    }
    if (dawn > 0) glow(c, vx, vy, w * .9, '255,205,150', .55 * dawn);
    if (o.sign) {
      c.fillStyle = '#10211b'; c.fillRect(w * .3, h * .07, w * .4, h * .06); c.strokeStyle = '#d9c85a'; c.lineWidth = 1.5; c.strokeRect(w * .3, h * .07, w * .4, h * .06);
      c.fillStyle = '#e6d96a'; c.font = `700 ${h * .028}px ${FONT}`; c.textAlign = 'center'; c.fillText(o.sign, w * .5, h * .113); c.textAlign = 'left';
    }
    const tr = o.train;
    if (tr) {
      const tc = s.has('train') ? s.cue('train') : s.t; let tx = 0, vis = true;
      if (tr.mode === 'leave') { if (tc < 0) vis = true; else tx = -w * 1.1 * ease(clamp((tc - (s.has('train') ? .5 : 1.5)) / 3, 0, 1)); if (tx < -w * 1.05) vis = false; }
      else if (tr.mode === 'arrive') { if (tc < 0) vis = false; else tx = -w * 1.1 * (1 - ease(clamp(tc / 2.6, 0, 1))); }
      if (vis) {
        c.fillStyle = '#16232a'; c.fillRect(tx - w * .1, h * .22, w * .64, h * .5);
        c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(tx - w * .1, h * .22, w * .64, h * .02);
        for (let i = 0; i < 4; i++) {
          const wx = tx + w * (.02 + i * .14); c.fillStyle = 'rgba(255,226,160,.62)'; c.fillRect(wx, h * .3, w * .1, h * .13);
          if (tr.selves && (tr.mode === 'leave' || tc >= 1.6)) { c.fillStyle = '#05080b'; c.beginPath(); c.arc(wx + w * .05, h * .355, w * .017, 0, TAU); c.fill(); c.beginPath(); c.ellipse(wx + w * .05, h * .43, w * .042, h * .03, 0, Math.PI, TAU); c.fill(); }
        }
      }
    }
    (o.chars || []).forEach(ch => {
      const base = ch.sit ? h * .84 : (ch.k === 'lin' ? h * .83 : h * .81);
      drawChar(c, w, base, h, ch, dawn > .3 ? 'rgba(255,200,140,.7)' : (ch.k === 'lin' ? 'rgba(240,180,120,.5)' : 'rgba(160,210,200,.4)'));
      if (ch.k === 'lin' && !ch.sit) glow(c, ch.x * w + w * .04, base - ch.h * h * .5, h * .12, '255,190,120', .22);
    });
    fogLayer(c, w, h, amb, .5, .92, .1 * fog + .03, '190,225,210', 5);
  };

  /* ---------- 场景：循环楼梯 ---------- */
  scene.stairs = (c, w, h, s) => {
    const amb = s.amb, red = s.v('red', .3), cx = w * .5, cy = h * .46, fr = (amb * 1.5) % 1;
    c.fillStyle = '#040807'; c.fillRect(0, 0, w, h);
    for (let k = 10; k >= 0; k--) {
      const z = k - fr, sc = Math.pow(.68, z), a = clamp(1 - z / 9, 0, 1) * .9; if (sc <= 0) continue;
      const fw = w * sc, fh = h * .78 * sc;
      c.strokeStyle = `rgba(${lerp(110, 210, red) | 0},${lerp(200, 90, red) | 0},${lerp(170, 90, red) | 0},${a})`; c.lineWidth = Math.max(1, 3 * sc); c.strokeRect(cx - fw / 2, cy - fh / 2, fw, fh);
      c.fillStyle = `rgba(10,30,24,${a * .32})`; c.fillRect(cx - fw / 2, cy - fh / 2, fw, fh);
      c.fillStyle = `rgba(255,255,255,${a * .05})`; c.fillRect(cx - fw / 2, cy + fh * .2, fw, 2 * sc);
      if ((k + Math.floor(amb * 1.5)) % 2 === 0) { c.fillStyle = `rgba(230,217,106,${a})`; c.font = `700 ${Math.max(6, h * .03 * sc)}px ${FONT}`; c.textAlign = 'center'; c.fillText('无名站', cx, cy - fh / 2 + h * .045 * sc); c.textAlign = 'left'; }
    }
    c.fillStyle = `rgba(200,30,30,${.04 + red * .1 + (rnd(Math.floor(amb * 10)) > .85 ? .08 : 0)})`; c.fillRect(0, 0, w, h);
    const bob = Math.sin(amb * 14) * h * .006;
    figure(c, w * .5, h * .94 + bob, h * .32, { hair: 1, rim: 'rgba(255,200,170,.45)', fill: '#000' });
    glow(c, w * .5, h * .78, h * .2, '255,160,120', .12);
  };

  /* ---------- 场景：隧道 ---------- */
  scene.tunnel = (c, w, h, s) => {
    const o = s.o, v = s.v, amb = s.amb, vx = w * .5, vy = h * .44, light = v('light', .5), flood = v('flood', 0), speed = v('speed', .25);
    const wd = w * .05, top = vy - h * .08, bot = vy + h * .05;
    c.fillStyle = '#04070a'; c.fillRect(0, 0, w, h);
    c.fillStyle = lg(c, 0, 0, vx, 0, [[0, '#0a1218'], [1, '#05090d']]); c.beginPath(); c.moveTo(0, 0); c.lineTo(vx - wd, top); c.lineTo(vx - wd, bot); c.lineTo(0, h); c.closePath(); c.fill();
    c.fillStyle = lg(c, w, 0, vx, 0, [[0, '#0a1218'], [1, '#05090d']]); c.beginPath(); c.moveTo(w, 0); c.lineTo(vx + wd, top); c.lineTo(vx + wd, bot); c.lineTo(w, h); c.closePath(); c.fill();
    c.fillStyle = '#070d12'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(vx + wd, top); c.lineTo(vx - wd, top); c.closePath(); c.fill();
    c.fillStyle = lg(c, 0, bot, 0, h, [[0, '#1d2a30'], [1, '#06090c']]); c.beginPath(); c.moveTo(0, h); c.lineTo(w, h); c.lineTo(vx + wd, bot); c.lineTo(vx - wd, bot); c.closePath(); c.fill();
    glow(c, vx, vy, w * (.5 + light * .5), '255,226,170', .3 + light * .5);
    c.fillStyle = `rgba(255,244,214,${.55 + light * .45})`; c.fillRect(vx - wd * .9, top + h * .02, wd * 1.8, bot - top - h * .02);
    for (let k = 0; k < 14; k++) {
      const z = ((k + amb * speed) % 14) / 14, y = bot + (h - bot) * Math.pow(z, 2.2), hw = lerp(wd, w * .5, Math.pow(z, 1.6));
      c.fillStyle = `rgba(150,170,175,${.08 + z * .22})`; c.fillRect(vx - hw, y, hw * 2, lerp(1, 6, z));
    }
    c.strokeStyle = 'rgba(160,180,186,.55)'; c.lineWidth = 2;
    for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(vx + sd * wd * .4, bot); c.lineTo(vx + sd * w * .32, h); c.stroke(); }
    for (let k = 0; k < 6; k++) for (const sd of [-1, 1]) { const z = ((k + amb * speed * .8) % 6) / 6, f = Math.pow(z, 1.8); glow(c, vx + sd * lerp(wd, w * .46, f), lerp(top, h * .12, f), lerp(w * .02, w * .16, f), '255,210,150', .15 + .25 * f); }
    if (o.train === 'recede') {
      const r = 1 - clamp(s.p * 1.15, 0, 1) * .93, tw = w * .32 * r, th = h * .22 * r, ty = bot - th * .15;
      c.fillStyle = '#0a1015'; c.fillRect(vx - tw / 2, ty - th, tw, th); c.fillStyle = 'rgba(255,214,150,.55)';
      for (let i = 0; i < 4; i++) c.fillRect(vx - tw / 2 + tw * (.06 + i * .24), ty - th * .78, tw * .18, th * .3);
      glow(c, vx - tw * .35, ty - th * .12, w * .06 * r + 4, '255,40,40', .9); glow(c, vx + tw * .35, ty - th * .12, w * .06 * r + 4, '255,40,40', .9);
    } else if (o.train === 'stopped') {
      const X = vx - w * .1, T0 = [0, h * .1], T1 = [X, vy - h * .03], B0 = [0, h * .88], B1 = [X, vy + h * .07];
      c.fillStyle = '#0a1117'; c.beginPath(); c.moveTo(...T0); c.lineTo(...T1); c.lineTo(...B1); c.lineTo(...B0); c.closePath(); c.fill();
      for (let i = 0; i < 4; i++) {
        const a = .06 + i * .22, b = a + .14, P = (e, q) => [lerp(e[0][0], e[1][0], q), lerp(e[0][1], e[1][1], q)];
        const ta = P([T0, T1], a), tb = P([T0, T1], b), ba = P([B0, B1], a), bb = P([B0, B1], b), vt = .3, vb = .62, L = (p, q, f) => [lerp(p[0], q[0], f), lerp(p[1], q[1], f)];
        const q0 = L(ta, ba, vt), q1 = L(tb, bb, vt), q2 = L(tb, bb, vb), q3 = L(ta, ba, vb);
        c.fillStyle = `rgba(255,220,160,${.35 + .3 * flood})`; c.beginPath(); c.moveTo(...q0); c.lineTo(...q1); c.lineTo(...q2); c.lineTo(...q3); c.closePath(); c.fill();
      }
    }
    if (s.has('lu') || o.lu) {
      const lc = s.has('lu') ? s.cue('lu') : s.t;
      if (lc >= 0) { const lu = o.lu, g = clamp(lc / 1.4, 0, 1), sz = lu.h * h * lerp(.55, 1, g); c.save(); c.globalAlpha = g; figure(c, lu.x * w, bot + sz * .5, sz, { coat: 1, rim: 'rgba(255,235,190,.9)', fill: '#020304' }); c.restore(); }
    }
    if (o.rain) rain(c, w, h, amb, 60, .28);
    if (flood > 0) { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = rg(c, vx, vy, 0, w * 1.3 * flood, [[0, `rgba(255,238,205,${.95 * flood})`], [.6, `rgba(255,210,150,${.5 * flood})`], [1, 'rgba(255,200,140,0)']]); c.fillRect(0, 0, w, h); c.restore(); }
    if (o.lin) { const lh = o.lin.h * h; figure(c, o.lin.x * w, h * .96, lh, { hair: 1, rim: `rgba(255,225,180,${.35 + light * .5})`, fill: '#020304' }); }
  };

  /* ---------- 场景：房间（值班室 / 广播室） ---------- */
  scene.office = (c, w, h, s) => {
    const o = s.o, amb = s.amb, mood = o.mood || 'cool';
    const M = { cool: { wall: ['#13242b', '#0a1318'], rgb: '120,200,255', rim: 'rgba(130,200,255,.5)' }, warm: { wall: ['#2d1f13', '#0e0a07'], rgb: '255,186,120', rim: 'rgba(255,190,130,.55)' }, dawn: { wall: ['#4a3b2c', '#17120e'], rgb: '255,214,160', rim: 'rgba(255,220,170,.7)' } }[mood];
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, M.wall[0]], [1, M.wall[1]]]); c.fillRect(0, 0, w, h);
    const wx = w * .6, wy = h * .13, ww = w * .3, wh = h * .3;
    c.fillStyle = mood === 'dawn' ? lg(c, 0, wy, 0, wy + wh, [[0, '#7f9fc4'], [1, '#ffd9a0']]) : '#04080b'; c.fillRect(wx, wy, ww, wh);
    c.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 9; i++) c.fillRect(wx, wy + i * wh / 9, ww, wh / 18);
    c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 2; c.strokeRect(wx, wy, ww, wh);
    if (mood === 'dawn') { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(255,215,160,.12)'; c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + ww, wy); c.lineTo(w * .1, h * .9); c.lineTo(-w * .2, h * .9); c.closePath(); c.fill(); c.restore(); }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, h * .76, w, h * .24);
    const lx = w * .35; c.strokeStyle = '#1d1a16'; c.lineWidth = 2; c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, h * .1); c.stroke();
    c.fillStyle = '#1c1915'; c.beginPath(); c.moveTo(lx - w * .05, h * .13); c.lineTo(lx + w * .05, h * .13); c.lineTo(lx + w * .028, h * .1); c.lineTo(lx - w * .028, h * .1); c.closePath(); c.fill();
    if (mood !== 'dawn') { c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = lg(c, 0, h * .13, 0, h * .8, [[0, `rgba(${M.rgb},.22)`], [1, `rgba(${M.rgb},0)`]]); c.beginPath(); c.moveTo(lx - w * .045, h * .13); c.lineTo(lx + w * .045, h * .13); c.lineTo(lx + w * .36, h * .8); c.lineTo(lx - w * .36, h * .8); c.closePath(); c.fill(); c.restore(); glow(c, lx, h * .135, w * .18, M.rgb, .45 + .05 * Math.sin(amb * 20)); }
    const chars = o.chars || [];
    chars.filter(ch => ch.sit).forEach(ch => drawChar(c, w, h * .83, h, ch, M.rim));
    const dy = h * .8; c.fillStyle = '#0d0b09'; c.fillRect(0, dy, w, h * .2); c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(0, dy, w, 2);
    if (o.desk === 'monitor') {
      c.fillStyle = '#111'; rr(c, w * .38, dy - h * .12, w * .24, h * .105, 6); c.fill();
      c.fillStyle = `rgba(${M.rgb},${.55 + .1 * Math.sin(amb * 9)})`; rr(c, w * .39, dy - h * .112, w * .22, h * .088, 4); c.fill();
      c.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < 9; i++) c.fillRect(w * .39, dy - h * .112 + i * h * .01, w * .22, 2);
      c.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 5; i++) c.fillRect(w * .4, dy - h * .1 + i * h * .014, w * (.06 + rnd(i + Math.floor(amb * 2)) * .12), 3);
      glow(c, w * .5, dy - h * .07, w * .35, M.rgb, .2);
    } else if (o.desk === 'radio') {
      c.fillStyle = '#18140f'; rr(c, w * .34, dy - h * .1, w * .38, h * .09, 6); c.fill();
      c.fillStyle = '#c7a35a'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(w * (.38 + i * .055), dy - h * .035, w * .014, 0, TAU); c.fill(); }
      c.fillStyle = '#2b2418'; c.fillRect(w * .4, dy - h * .092, w * .26, h * .028);
      for (let i = 0; i < 12; i++) { const a = .3 + .7 * Math.abs(Math.sin(amb * 4 + i * .8)); c.fillStyle = i > 8 ? `rgba(230,70,60,${a})` : `rgba(255,190,90,${a})`; c.fillRect(w * (.405 + i * .02), dy - h * .09, w * .012, h * .024 * a); }
      c.strokeStyle = '#2a2520'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * .62, dy); c.lineTo(w * .62, dy - h * .15); c.lineTo(w * .56, dy - h * .17); c.stroke();
      glow(c, w * .5, dy - h * .06, w * .3, '255,180,90', .25);
    } else if (o.desk === 'book') {
      c.fillStyle = '#c9bea4'; c.beginPath(); c.moveTo(w * .36, dy - h * .01); c.lineTo(w * .5, dy - h * .035); c.lineTo(w * .64, dy - h * .01); c.lineTo(w * .62, dy + h * .02); c.lineTo(w * .38, dy + h * .02); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(60,50,40,.5)'; c.lineWidth = 1; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(w * .39, dy - h * .005 + i * h * .005); c.lineTo(w * .48, dy - h * .022 + i * h * .005); c.moveTo(w * .52, dy - h * .022 + i * h * .005); c.lineTo(w * .61, dy - h * .005 + i * h * .005); c.stroke(); }
      glow(c, w * .5, dy - h * .02, w * .25, M.rgb, .3);
    }
    chars.filter(ch => !ch.sit).forEach(ch => {
      const base = h * .91, sh = ch.shadow ? clamp(s.cue('shadow') / 2, 0, 1) : 0;
      if (sh > 0) { c.fillStyle = `rgba(0,0,0,${.6 * sh})`; c.beginPath(); c.ellipse(ch.x * w + w * .09, base + h * .005, w * .16, h * .014, 0, 0, TAU); c.fill(); }
      drawChar(c, w, base, h, ch, M.rim);
    });
    dust(c, w, h, amb, 30, mood === 'dawn' ? '255,230,190' : M.rgb, .35, .015, .1, .8);
    if (o.ash) { c.fillStyle = 'rgba(220,215,205,.7)'; for (let i = 0; i < 26; i++) { const x = (rnd(i) * .4 + .3 + Math.sin(amb * .8 + i) * .03) * w, y = ((rnd(i + 11) + amb * .06 * (.5 + rnd(i))) % 1) * h * .9; c.fillRect(x, y, 2 + rnd(i + 3) * 2, 1.5); } }
  };

  /* ---------- 场景：日志特写 ---------- */
  scene.book = (c, w, h, s) => {
    const amb = s.amb, hl = s.cue('hl');
    c.fillStyle = lg(c, 0, 0, 0, h, [[0, '#0b0907'], [1, '#050403']]); c.fillRect(0, 0, w, h);
    glow(c, w * .5, h * .4, h * .55, '255,190,120', .26);
    c.save(); c.translate(w / 2, h * .47); c.rotate(-.035);
    const pw = w * .84, ph = h * .64;
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(-pw / 2 + 8, -ph / 2 + 12, pw, ph);
    c.fillStyle = lg(c, -pw / 2, 0, pw / 2, 0, [[0, '#cfc3a6'], [.5, '#e6dcc2'], [1, '#c9bd9f']]); c.fillRect(-pw / 2, -ph / 2, pw, ph);
    c.fillStyle = 'rgba(70,50,30,.1)'; c.fillRect(-pw / 2, -ph / 2, pw, 3);
    const rows = 16, rh = ph / (rows + 1), x0 = -pw / 2 + pw * .06;
    c.strokeStyle = 'rgba(70,60,50,.35)'; c.lineWidth = 1;
    for (let i = 0; i < rows; i++) {
      const y = -ph / 2 + rh * (i + 1.2); c.beginPath(); c.moveTo(x0, y + rh * .3); c.lineTo(pw / 2 - pw * .06, y + rh * .3); c.stroke();
      c.fillStyle = 'rgba(40,34,28,.65)'; c.fillRect(x0, y - rh * .12, pw * .12, rh * .2);
      if (i < rows - 1) { c.fillRect(x0 + pw * .2, y - rh * .12, pw * (.1 + rnd(i + 5) * .06), rh * .2); c.fillStyle = 'rgba(110,40,30,.7)'; c.fillRect(pw / 2 - pw * .27, y - rh * .18, pw * .13, rh * .3); }
    }
    const ly = -ph / 2 + rh * (rows + .2), on = hl >= 0, a = on ? clamp(hl / 1.2, 0, 1) : 0;
    c.fillStyle = `rgba(200,30,30,${.14 * a})`; c.fillRect(x0 - 6, ly - rh * .5, pw * .88, rh * .95);
    c.fillStyle = 'rgba(40,34,28,.65)'; c.fillRect(x0, ly - rh * .12, pw * .12, rh * .2);
    if (on) { c.fillStyle = `rgba(120,20,20,${a})`; c.font = `700 ${rh * .8}px ${FONT}`; c.textBaseline = 'alphabetic'; c.fillText('林夏', x0 + pw * .2, ly + rh * .2); }
    c.strokeStyle = on ? `rgba(200,30,30,${.5 + .4 * Math.sin(amb * 6) ** 2})` : 'rgba(110,40,30,.5)'; c.lineWidth = 2; c.strokeRect(pw / 2 - pw * .28, ly - rh * .42, pw * .15, rh * .8);
    c.restore();
    dust(c, w, h, amb, 28, '255,220,170', .4, .02);
  };

  /* ---------- 场景：驾驶室 ---------- */
  scene.cab = (c, w, h, s) => {
    const br = s.cue('brake'), dw = s.cue('dawn'), amb = s.amb;
    const sp = br >= 0 ? Math.max(0, 1 - br * 1.4) * 2.2 : 2.2, fl = dw >= 0 ? clamp(dw / 3, 0, 1) : 0, shake = br >= 0 && br < .6 ? (1 - br / .6) * h * .006 : 0;
    c.save(); c.translate((rnd(Math.floor(amb * 40)) - .5) * shake * 3, (rnd(Math.floor(amb * 40) + 7) - .5) * shake * 3);
    const t2 = { has: () => false, cue: () => -1, amb: s.amb, t: s.t, p: s.p, o: { rain: 0 }, v: n => ({ speed: sp, light: .35 + .3 * fl, flood: fl })[n] };
    scene.tunnel(c, w, h, t2);
    c.fillStyle = '#05080a'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w * .07, 0); c.lineTo(w * .16, h * .62); c.lineTo(0, h * .66); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(w, 0); c.lineTo(w * .93, 0); c.lineTo(w * .84, h * .62); c.lineTo(w, h * .66); c.closePath(); c.fill();
    c.fillStyle = lg(c, 0, h * .66, 0, h, [[0, '#0b1014'], [1, '#020304']]); c.beginPath(); c.moveTo(0, h * .66); c.lineTo(w * .16, h * .62); c.lineTo(w * .84, h * .62); c.lineTo(w, h * .66); c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(w * .16, h * .62, w * .68, 2);
    const dots = [['#ff5050', .24], ['#4cdc8a', .3], ['#ffd25a', .36], ['#ff5050', .64], ['#4cdc8a', .7]];
    dots.forEach(d => { c.fillStyle = d[0]; c.globalAlpha = br >= 0 && br < 1 && d[0] === '#ff5050' ? .5 + .5 * Math.sin(amb * 30) ** 2 : .85; c.beginPath(); c.arc(w * d[1], h * .7, w * .012, 0, TAU); c.fill(); c.globalAlpha = 1; });
    for (const gx of [.42, .58]) { c.strokeStyle = '#8a98a0'; c.lineWidth = 2; c.beginPath(); c.arc(w * gx, h * .73, w * .055, 0, TAU); c.stroke(); const a = -2.2 + (sp / 2.2) * 2 + (gx > .5 ? .3 : 0); c.beginPath(); c.moveTo(w * gx, h * .73); c.lineTo(w * gx + Math.cos(a) * w * .045, h * .73 + Math.sin(a) * w * .045); c.stroke(); }
    const pull = br >= 0 ? clamp(br / .35, 0, 1) : 0, kx = w * .76, ky = h * (.8 + .06 * pull);
    c.strokeStyle = '#202830'; c.lineWidth = w * .02; c.lineCap = 'round'; c.beginPath(); c.moveTo(kx, h * .93); c.lineTo(kx, ky); c.stroke(); c.fillStyle = '#d33'; c.beginPath(); c.arc(kx, ky, w * .03, 0, TAU); c.fill();
    c.strokeStyle = '#020304'; c.lineWidth = w * .07; c.beginPath(); c.moveTo(w * .98, h * 1.02); c.lineTo(kx + w * .02, ky + h * .01); c.stroke();
    if (br >= 0 && br < .5) { c.fillStyle = `rgba(255,50,50,${.35 * (1 - br / .5)})`; c.fillRect(0, 0, w, h); }
    c.restore();
  };

  /* ---------- 场景：黎明 ---------- */
  scene.dawn = (c, w, h, s) => {
    const o = s.o, amb = s.amb, hz = h * .6, sx = w * .5;
    c.fillStyle = lg(c, 0, 0, 0, hz, [[0, '#1e3053'], [.55, '#8f7f88'], [1, '#f2b985']]); c.fillRect(0, 0, w, hz + 2);
    glow(c, sx, hz, h * .6, '255,200,140', .75);
    c.fillStyle = 'rgba(255,240,210,.95)'; c.beginPath(); c.arc(sx, hz - h * .015, h * .035, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,230,200,.14)';
    for (let i = 0; i < 4; i++) { const x = (((rnd(i) + amb * .004) % 1.3) - .15) * w, y = h * (.2 + rnd(i + 4) * .22); c.beginPath(); c.ellipse(x, y, w * .2, h * .018, 0, 0, TAU); c.fill(); }
    c.fillStyle = '#0b0f14'; for (let i = 0; i < 20; i++) { const x = i * w / 20, bh = h * (.03 + rnd(i + 2) * .09); c.fillRect(x, hz - bh, w / 20 + 1, bh + 2); }
    c.fillStyle = lg(c, 0, hz, 0, h, [[0, '#4a3a30'], [.25, '#241c18'], [1, '#080605']]); c.fillRect(0, hz, w, h - hz);
    c.fillStyle = 'rgba(255,214,120,.55)'; c.fillRect(0, h * .74, w, h * .008);
    glow(c, sx, hz + h * .08, w * .6, '255,200,140', .2);
    if (o.sign) {
      c.fillStyle = '#10181c'; c.fillRect(w * .2, h * .1, w * .6, h * .1); c.strokeStyle = 'rgba(255,225,170,.9)'; c.lineWidth = 2; c.strokeRect(w * .2, h * .1, w * .6, h * .1);
      c.fillStyle = '#ffe9c0'; c.font = `700 ${h * .05}px ${FONT}`; c.textAlign = 'center'; c.fillText(o.sign, w * .5, h * .168); c.textAlign = 'left';
      c.fillStyle = 'rgba(255,225,170,.7)'; c.font = `${h * .014}px ${FONT}`; c.fillText('', 0, 0);
    }
    const rim = 'rgba(255,214,160,.85)';
    if (o.lin) {
      if (o.lin.pose === 'bench') {
        c.fillStyle = '#0b0907'; c.fillRect(w * .22, h * .83, w * .56, h * .018); c.fillRect(w * .26, h * .84, w * .018, h * .08); c.fillRect(w * .72, h * .84, w * .018, h * .08);
        figure(c, w * .5, h * .83, h * .34, { sit: 1, hair: 1, rim, fill: '#050403', armY: .05 });
      } else figure(c, o.lin.x * w, h * .92, (o.lin.h || .46) * h, { hair: 1, rim, fill: '#050403' });
    }
    if (o.lu) figure(c, o.lu.x * w, h * .92, o.lu.h * h, { coat: 1, rim, fill: '#050403' });
    dust(c, w, h, amb, 30, '255,230,190', .5, .02);
  };

  /* ---------- 渲染入口 ---------- */
  function mk(node, t, amb, w, h) {
    const L = node.lines; let li = 0; for (let i = 0; i < L.length; i++) if (L[i].at <= t + 1e-6) li = i;
    const shots = node.scenes; let si = 0; for (let i = 0; i < shots.length; i++) if ((shots[i].from || 0) <= li) si = i;
    const start = L[shots[si].from || 0].at, end = si + 1 < shots.length ? L[shots[si + 1].from].at : node.dur, cues = node.cues || {};
    const s = { amb, t: t - start, p: clamp((t - start) / Math.max(.01, end - start), 0, 1), o: shots[si], si, shots: shots.length, end: end - t, li };
    s.has = n => n in cues; s.cue = n => (n in cues && li >= cues[n]) ? t - L[cues[n]].at : -1;
    s.v = (n, d) => { const val = s.o[n]; if (val === undefined) return d; if (Array.isArray(val)) return lerp(val[0], val[1], clamp(s.p / (val[2] || 1), 0, 1)); return val; };
    return s;
  }

  function render(c, w, h, node, t, amb) {
    const s = mk(node, t, amb, w, h);
    c.save(); c.clearRect(0, 0, w, h);
    const k = 1 + .055 * s.p; c.save(); c.translate(w / 2, h * .56); c.scale(k, k); c.translate(-w / 2, -h * .56);
    scene[s.o.k](c, w, h, s); c.restore();
    let dip = 0; if (s.si > 0 && s.t < .55) dip = 1 - s.t / .55; if (s.si < s.shots - 1 && s.end < .3) dip = Math.max(dip, 1 - s.end / .3);
    if (dip > 0) { c.fillStyle = `rgba(0,0,0,${dip})`; c.fillRect(0, 0, w, h); }
    const L = node.lines[s.li];
    if (L.who === '短信') { const a = clamp((t - L.at) * 3, 0, 1); card(c, w, h * .14 - (1 - a) * 10, '信息 · 未知号码 · 刚刚', L.text, '143,211,200', a); }
    c.fillStyle = rg(c, w / 2, h * .5, h * .26, h * .78, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.55)']]); c.fillRect(0, 0, w, h);
    c.fillStyle = lg(c, 0, h * .55, 0, h, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.6)']]); c.fillRect(0, h * .55, w, h * .45);
    c.fillStyle = lg(c, 0, 0, 0, h * .16, [[0, 'rgba(0,0,0,.45)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, 0, w, h * .16);
    c.restore();
  }

  window.Scenes = { render };
})();

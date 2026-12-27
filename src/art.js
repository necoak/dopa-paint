// 絵を描く部分。画面の紙・額縁・保存する画像が、すべて同じ関数を通る。
(function () {
  'use strict';
  var E = Dopa.engine, C = E.CONFIG, W = C.paper.w, H = C.paper.h;
  var FONT = '"Hiragino Maru Gothic ProN","Hiragino Maru Gothic Pro","BIZ UDPGothic","Yu Gothic UI","Meiryo",system-ui,sans-serif';

  // 紙のざらつき。クレヨンが紙の目に引っかかった感じを、白い粒を重ねて出す
  var grain;
  function grainTile() {
    if (grain) return grain;
    grain = document.createElement('canvas');
    grain.width = grain.height = 256;
    var g = grain.getContext('2d'), r = E.rng(7), i;
    for (i = 0; i < 5200; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.08 + r() * 0.3).toFixed(2) + ')';
      g.fillRect(r() * 256, r() * 256, 1 + r() * 2.2, 1 + r() * 1.4);
    }
    return grain;
  }

  function path(ctx, p, upto) {
    var n = Math.min(p.length, upto || p.length), i;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (i = 2; i + 3 < n; i += 2) ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    if (i + 1 < n) ctx.lineTo(p[i], p[i + 1]);
  }
  // upto：点の数（x,y で2つ）。途中まで描くとき
  function stroke(ctx, s, upto) {
    var n = Math.min(s.p.length, upto || s.p.length);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = ctx.fillStyle = s.c;
    if (n < 4) {
      ctx.beginPath();
      ctx.arc(s.p[0], s.p[1], s.w / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    path(ctx, s.p, n);
    if (s.t === 'fill') {
      if (upto && upto < s.p.length) { ctx.save(); ctx.globalAlpha *= 0.35; ctx.fill(); ctx.restore(); }
      else { ctx.closePath(); ctx.fill(); }
    }
    ctx.lineWidth = s.w;
    ctx.stroke();
  }
  // --- 見本。保存する画像には入れない ---
  function shape(s) {
    var q;
    if (s[0] === 'p' || s[0] === 'l') return new Path2D(s[1]);
    q = new Path2D(); q.ellipse(s[1], s[2], s[3], s[0] === 'e' ? s[4] : s[3], 0, 0, Math.PI * 2);
    return q;
  }
  // 見本を紙の大きさの1枚にする。lines なら、色のない線だけの絵
  function sampleSheet(names, lines) {
    var c = document.createElement('canvas'), g;
    c.width = W; c.height = H; g = c.getContext('2d');
    g.lineCap = g.lineJoin = 'round';
    names.forEach(function (name, i) {
      var k = names.length > 1 ? 4.7 : 8.6, x = names.length > 1 ? 20 + i * 490 : 70, y = names.length > 1 ? 330 : 84;
      g.setTransform(k, 0, 0, k, x, y);
      g.lineWidth = names.length > 1 ? 2.2 : 1.6;
      var ops = Dopa.samples[name], v = ops.view;
      if (v) { g.translate(50, 60); g.scale(v[2], v[2]); g.translate(-v[0], -v[1]); g.lineWidth /= v[2]; }
      ops.forEach(function (s) {
        var t = s[0], q = shape(s);
        if (lines && t === 'b') return;
        g.strokeStyle = '#23212b';
        if (lines && t !== 'd' && !(t === 'e' && s[5] === '#23212b')) g.globalCompositeOperation = 'destination-out';
        g.fillStyle = t === 'e' ? s[5] : t === 'p' ? s[2] : t === 'd' ? '#23212b' : s[4];
        if (t !== 'l') g.fill(q);
        g.globalCompositeOperation = 'source-over';
        if (t !== 'd' && t !== 'b') g.stroke(q);
      });
    });
    return c;
  }
  // 見本の線までの近さを答える関数を作る。粗いマス（1マス10）で線をひろげていく
  function probeFor(lineSheet, colorSheet) {
    var w = W / 10, h = H / 10, c = document.createElement('canvas'), g, a, b, dist = new Float32Array(w * h), inside = new Uint8Array(w * h), i, x, y;
    c.width = w; c.height = h; g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(lineSheet, 0, 0, w, h); a = g.getImageData(0, 0, w, h).data;
    g.clearRect(0, 0, w, h); g.drawImage(colorSheet, 0, 0, w, h); b = g.getImageData(0, 0, w, h).data;
    for (i = 0; i < w * h; i++) { dist[i] = a[i * 4 + 3] > 40 ? 0 : 1e6; inside[i] = b[i * 4 + 3] > 128 ? 1 : 0; }
    function relax(x, y, dx, dy, d) {
      var X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < w && Y < h) dist[y * w + x] = Math.min(dist[y * w + x], dist[Y * w + X] + d);
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { relax(x, y, -1, 0, 10); relax(x, y, 0, -1, 10); relax(x, y, -1, -1, 14); relax(x, y, 1, -1, 14); }
    for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) { relax(x, y, 1, 0, 10); relax(x, y, 0, 1, 10); relax(x, y, 1, 1, 14); relax(x, y, -1, 1, 14); }
    return function (px, py) {
      var X = Math.max(0, Math.min(w - 1, Math.floor(px / 10))), Y = Math.max(0, Math.min(h - 1, Math.floor(py / 10)));
      return { dist: dist[Y * w + X], inside: !!inside[Y * w + X] };
    };
  }
  // 観客。見本の動物の顔だけを変える
  function spectator(name, mood) {
    var c = document.createElement('canvas'), g = c.getContext('2d'), ops = Dopa.samples[name], fur = '#fff', smile = mood !== 'oh';
    c.width = 200; c.height = 190; g.scale(2, 2); g.translate(0, 1);
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = 2.2;
    ops = ops.map(function (s) {
      if (s[0] === 'e' && s[1] === 50 && s[2] === 48) fur = s[5];
      if (smile && s[0] === 'd' && s[2] === 45) return ['l', 'M' + (s[1] - 6) + ' 47Q' + s[1] + ' 39 ' + (s[1] + 6) + ' 47'];
      return s;
    });
    ops = [['e', 50, 92, 23, 22, fur]].concat(ops);   // 見本は顔だけなので、体を足す
    if (mood === 'funny') ops = ops.concat([['p', 'M39 58H61Q59 74 50 74Q41 74 39 58Z', '#e23b32']]);
    if (mood === 'oh') ops = ops.concat([['e', 50, 65, 5, 6, '#e23b32']]);
    if (mood === 'good') ops = ops.concat([['e', 41, 86, 8, 8, fur], ['e', 59, 86, 8, 8, fur]]);
    ops.forEach(function (s) {
      var t = s[0], q = shape(s);
      g.fillStyle = t === 'e' ? s[5] : t === 'p' ? s[2] : t === 'd' ? '#23212b' : s[4]; g.strokeStyle = '#23212b';
      if (t !== 'l') g.fill(q);
      if (t !== 'd' && t !== 'b') g.stroke(q);
    });
    return c;
  }
  // 紙と絵。ctx は紙の座標（1000×1200）に合わせてあること。under は絵の下にうっすら敷く見本
  function paper(ctx, strokes, partial, under) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    ctx.fillStyle = '#fffefa'; ctx.fillRect(0, 0, W, H);
    if (under) { ctx.globalAlpha = Dopa.engine.CONFIG.guide.fill; ctx.drawImage(under, 0, 0); ctx.globalAlpha = 1; }
    strokes.forEach(function (s) { stroke(ctx, s); });
    if (partial) stroke(ctx, partial.s, partial.upto);
    ctx.restore();
  }
  function texture(ctx) {
    ctx.fillStyle = ctx.createPattern(grainTile(), 'repeat');
    ctx.fillRect(0, 0, W, H);
  }

  function fitText(ctx, text, max, size, weight) {
    do { ctx.font = weight + ' ' + size + 'px ' + FONT; } while (ctx.measureText(text).width > max && (size -= 2) > 16);
  }
  // 名前と、名前の1字目のはんこ
  function signatures(ctx, work, cx, y, max, ink) {
    var size = 40, items, total, x;
    do {
      ctx.font = '600 ' + size + 'px ' + FONT;
      items = work.names.map(function (n) { return ctx.measureText(n).width; });
      total = items.reduce(function (a, b) { return a + b; }, 0) + work.names.length * size * 1.5 + (work.names.length - 1) * size * 0.7;
    } while (total > max && (size -= 2) > 14);
    x = cx - total / 2;
    ctx.textBaseline = 'middle';
    work.names.forEach(function (n, i) {
      var b = size * 1.2;
      ctx.fillStyle = C.marks[i];
      ctx.beginPath(); ctx.arc(x + b / 2, y, b / 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.font = '800 ' + Math.round(size * 0.72) + 'px ' + FONT;
      ctx.fillText(Array.from(n)[0], x + b / 2, y + size * 0.03);
      ctx.fillStyle = ink; ctx.textAlign = 'left';
      ctx.font = '600 ' + size + 'px ' + FONT;
      ctx.fillText(n, x + size * 1.5, y);
      x += items[i] + size * 2.2;
    });
  }

  var FRAME = { w: 1360, h: 1860, x: 180, y: 190, moulding: 78, mat: 46 };
  function band(ctx, x, y, w, h, t, light, dark) {
    // 額の4辺。斜めに継いで、上と左を明るくする
    var o = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], i = [[x + t, y + t], [x + w - t, y + t], [x + w - t, y + h - t], [x + t, y + h - t]];
    [light, dark, dark, light].forEach(function (col, k) {
      var n = (k + 1) % 4;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(o[k][0], o[k][1]); ctx.lineTo(o[n][0], o[n][1]); ctx.lineTo(i[n][0], i[n][1]); ctx.lineTo(i[k][0], i[k][1]); ctx.closePath(); ctx.fill();
    });
  }
  function wall(ctx, w, h) {
    ctx.fillStyle = '#6d1638'; ctx.fillRect(0, 0, w, h);
    var g = ctx.createRadialGradient(w / 2, h * 0.3, 60, w / 2, h * 0.42, h * 0.72);
    g.addColorStop(0, '#c5446f'); g.addColorStop(0.5, '#8d1f4a'); g.addColorStop(1, '#420a20');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  // 額に入れた絵。transparent なら壁を塗らない（画面の壁に掛けるとき）
  function framed(ctx, work, o) {
    var F = FRAME, m = F.moulding, t = F.mat, x = F.x, y = F.y, fx = x - t - m, fy = y - t - m, fw = W + (t + m) * 2, fh = H + (t + m) * 2;
    o = o || {};
    if (!o.transparent) wall(ctx, F.w, F.h);
    ctx.save();
    ctx.shadowColor = 'rgba(20,0,10,.55)'; ctx.shadowBlur = 50 * (o.scale || 1); ctx.shadowOffsetY = 26 * (o.scale || 1);
    ctx.fillStyle = '#9a6a1c'; ctx.fillRect(fx, fy, fw, fh);
    ctx.restore();
    band(ctx, fx, fy, fw, fh, 26, '#f3cf73', '#a8721d');
    band(ctx, fx + 26, fy + 26, fw - 52, fh - 52, 34, '#c8922f', '#e9bd58');
    band(ctx, fx + 60, fy + 60, fw - 120, fh - 120, m - 60, '#7d5010', '#f6da8c');
    ctx.fillStyle = '#f4ecdc'; ctx.fillRect(x - t, y - t, W + t * 2, H + t * 2);
    ctx.fillStyle = 'rgba(70,40,10,.28)'; ctx.fillRect(x - 5, y - 5, W + 10, H + 10);
    ctx.save(); ctx.translate(x, y);
    paper(ctx, o.strokes || work.strokes, o.partial); texture(ctx);
    ctx.restore();
    if (o.noPlate) return;
    // 題名の札
    var py = fy + fh + 44, pw = 1000, px = (F.w - pw) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(20,0,10,.45)'; ctx.shadowBlur = 20 * (o.scale || 1); ctx.shadowOffsetY = 8 * (o.scale || 1);
    ctx.fillStyle = '#fbf5e6'; ctx.fillRect(px, py, pw, 216);
    ctx.restore();
    caption(ctx, work, F.w / 2, py, pw - 70);
  }
  function caption(ctx, work, cx, py, max) {
    ctx.fillStyle = '#2d1420'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitText(ctx, work.title, max, 62, '800');
    ctx.fillText(work.title, cx, py + 66);
    signatures(ctx, work, cx, py + 138, max, '#2d1420');
    ctx.fillStyle = '#80606c'; ctx.textAlign = 'center';
    ctx.font = '500 24px ' + FONT;
    ctx.fillText(dateText(work.at) + '　1画ずつ、' + work.strokes.length + '画で完成　ドパ絵', cx, py + 188);
  }
  function dateText(at) { var d = new Date(at); return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(); }

  // 保存する画像
  function image(work, withFrame) {
    var c = document.createElement('canvas'), ctx;
    if (withFrame) {
      c.width = FRAME.w; c.height = FRAME.h; ctx = c.getContext('2d');
      framed(ctx, work);
    } else {
      c.width = W * 1.2; c.height = H * 1.2; ctx = c.getContext('2d');
      ctx.scale(1.2, 1.2);
      paper(ctx, work.strokes); texture(ctx);
    }
    return c;
  }

  // タイトルに飾る見本の絵（3人で描いたねこ）
  function sample() {
    var s = [], n = 0;
    function add(t, c, w, p) { s.push({ t: t, c: c, w: w, p: p.map(Math.round), n: n++ % 3 }); }
    function oval(cx, cy, rx, ry, a, b, wob) {
      var p = [], i, k = 44, q;
      for (i = 0; i <= k; i++) { q = a + (b - a) * i / k; p.push(cx + Math.cos(q) * rx * (1 + wob * Math.sin(q * 3 + 1)), cy + Math.sin(q) * ry * (1 + wob * Math.cos(q * 2))); }
      return p;
    }
    var T = Math.PI * 2;
    add('fill', '#46bdea', 14, [-300, -300, 1300, -300, 1300, 780, 700, 800, 380, 770, -300, 800]);
    add('fill', '#8fcb3a', 14, [-300, 800, 240, 762, 520, 790, 800, 760, 1300, 790, 1300, 1500, -300, 1500]);
    add('fill', '#ffcf1f', 14, oval(850, 165, 100, 100, 0, T, 0.03));
    add('fill', '#f58a1f', 14, oval(480, 890, 215, 240, 0, T, 0.03));
    add('line', '#f58a1f', 80, [670, 1010, 770, 1010, 840, 950, 850, 850, 800, 770, 850, 690]);
    add('fill', '#f58a1f', 14, [265, 520, 235, 300, 300, 330, 420, 420]);
    add('fill', '#f58a1f', 14, [560, 420, 690, 320, 745, 300, 715, 530]);
    add('fill', '#f58a1f', 14, oval(490, 560, 270, 220, 0.4, T + 0.4, 0.025));
    add('fill', '#ffffff', 14, oval(490, 650, 130, 88, 0, T, 0.03));
    add('line', '#23212b', 14, oval(385, 520, 42, 46, Math.PI * 1.02, T * 0.99, 0.02));
    add('line', '#23212b', 14, oval(600, 516, 42, 46, Math.PI * 1.02, T * 0.99, 0.02));
    add('fill', '#ff86b0', 14, [462, 598, 520, 596, 492, 630]);
    add('line', '#23212b', 14, [400, 660, 424, 690, 458, 688, 490, 640, 520, 688, 556, 692, 584, 660]);
    add('line', '#23212b', 14, [330, 620, 240, 600, 170, 604]);
    add('line', '#23212b', 14, [660, 618, 750, 596, 822, 598]);
    add('fill', '#e23b32', 14, [350, 372, 400, 340, 560, 330, 640, 366, 500, 130]);
    add('fill', '#ffcf1f', 14, oval(500, 128, 40, 40, 0, T, 0.05));
    add('line', '#2a5bd7', 34, [300, 760, 400, 800, 500, 808, 600, 796, 690, 752]);
    return { v: 1, id: 'sample', at: 0, title: 'おたんじょうびの ねこ', theme: { level: 'normal', text: 'おたんじょうびの「ねこ」' }, names: ['あか', 'あお', 'きいろ'], strokes: s };
  }

  Dopa.art = { probeFor: probeFor, spectator: spectator, sampleSheet: sampleSheet, stroke: stroke, paper: paper, texture: texture, framed: framed, image: image, sample: sample, FRAME: FRAME, dateText: dateText };
})();

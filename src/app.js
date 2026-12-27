(function () {
  'use strict';
  var E = Dopa.engine, A = Dopa.art, S = Dopa.sound, C = E.CONFIG;
  var $ = function (id) { return document.getElementById(id); };
  var app = $('app'), play = document.querySelector('.play');
  var KEY = { works: 'dopapaint.v1.works', prefs: 'dopapaint.v1.prefs', game: 'dopapaint.v1.game' };

  // --- 保存。使えなくても遊べる ---
  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function store(key, value) {
    try {
      if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) { return false; }
  }
  function loadWorks() { var w = load(KEY.works, []); return Array.isArray(w) ? w.filter(E.validWork) : []; }

  var works = loadWorks();
  var prefs = (function () {
    var p = load(KEY.prefs, {}) || {}, ids = E.LEVELS.map(function (l) { return l.id; });
    return {
      count: p.count >= C.players.min && p.count <= C.players.max ? Math.floor(p.count) : C.players.initial,
      names: Array.isArray(p.names) ? p.names.slice(0, C.players.max).map(function (n) { return E.cut(n, C.nameMax); }) : [],
      level: ids.indexOf(p.level) >= 0 ? p.level : 'easy',
      turns: C.strokes.choices.indexOf(p.turns) >= 0 ? p.turns : C.strokes.initial,   // 前の版の per・each は読まない（初めの値がお題に合わなかった）
      mihon: E.MIHON.some(function (m) { return m.value === p.mihon; }) ? p.mihon : 'soft',
      own: E.cut(p.own, C.themeMax), sound: p.sound !== false, frame: p.frame !== false,
      recent: Array.isArray(p.recent) ? p.recent.slice(-C.recentThemes) : []
    };
  })();
  function savePrefs() { store(KEY.prefs, prefs); }

  // --- 画面の切り替え ---
  function go(name) {
    app.dataset.screen = name;
    document.querySelectorAll('.screen').forEach(function (s) { s.hidden = s.dataset.name !== name; });
    window.scrollTo(0, 0);
    stopReplay(); stopFinale(); hideReact();
    if (name === 'title') showTitle();
    if (name === 'setup') showSetup();
    if (name === 'gallery') showGallery();
  }
  function options(box, list, value, onPick) {
    box.textContent = '';
    list.forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = o.label;
      b.setAttribute('aria-pressed', String(o.value === value));
      b.addEventListener('click', function () { options(box, list, o.value, onPick); onPick(o.value); });
      box.appendChild(b);
    });
  }
  function ask(text, yes, no, fn) {
    $('ask-text').textContent = text; $('ask-yes').textContent = yes; $('ask-no').textContent = no;
    $('ask-yes').onclick = function () { $('ask').close(); fn(); };
    $('ask-no').onclick = function () { $('ask').close(); };
    $('ask').showModal();
  }

  // --- 額縁の表示 ---
  function fitCanvas(canvas, box, cssW, cssH) {
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    return canvas.width;
  }
  function drawFramed(canvas, work, extra) {
    var F = A.FRAME, box = canvas.parentNode, noPlate = extra && extra.noPlate, top = 40, h = noPlate ? F.h - 330 : F.h - 60, w = F.w - 60;
    var k = Math.min(box.clientWidth / w, box.clientHeight / h);
    if (!(k > 0)) return;
    var px = fitCanvas(canvas, box, w * k, h * k), ctx = canvas.getContext('2d'), s = px / w;
    ctx.setTransform(s, 0, 0, s, -30 * s, -top * s);
    A.framed(ctx, work, Object.assign({ transparent: true, scale: s }, extra));
  }

  // --- タイトル ---
  var LOGO = [
    ['M40 12V90', 11], ['M40 42L72 60', 11], ['M64 15L70 27', 9], ['M80 10L86 22', 9],
    ['M140 30Q136 62 114 84', 11], ['M158 28Q168 60 188 84', 11], ['M180 10A9 9 0 1 1 179.9 10', 6],
    ['M228 8L214 26L229 34', 7], ['M239 21L213 49L242 47', 7], ['M236 38L245 54', 7], ['M228 51V93', 7], ['M218 62L212 80', 7], ['M238 62L244 76', 7],
    ['M272 8Q264 28 249 39', 7], ['M272 8Q282 28 297 39', 7], ['M262 44H283', 7], ['M253 59H293', 7], ['M270 60L257 85L287 82', 7], ['M280 71L292 91', 7]
  ];
  function drawLogo() {
    var svg = $('logo');
    if (svg.firstChild) return;
    svg.innerHTML = LOGO.map(function (l, i) {
      var c = ['#ffcf1f', '#ff86b0', '#7fd6f7', '#b5e36a', '#ffffff', '#ffa94a'][i % 6];
      return '<path pathLength="1" d="' + l[0] + '" stroke="' + c + '" stroke-width="' + l[1] + '" style="animation-delay:' + (i * 0.11).toFixed(2) + 's"/>';
    }).join('');
  }
  function showTitle() {
    drawLogo();
    var saved = load(KEY.game, null);
    $('resume').hidden = !(E.validGame(saved) && saved.strokes.length);
    $('to-setup').classList.toggle('main', $('resume').hidden);
    $('count').textContent = works.length ? works.length + 'まい' : '';
    drawFramed($('title-art'), works[0] || A.sample(), { noPlate: true });
  }

  // --- じゅんび ---
  function showSetup() {
    var counts = [];
    for (var i = C.players.min; i <= C.players.max; i++) counts.push({ label: i + 'にん', value: i });
    options($('opt-count'), counts, prefs.count, function (v) { prefs.count = v; savePrefs(); showNames(); });
    options($('opt-per'), C.strokes.choices.map(function (n) { return { label: n ? n + 'かい' : 'おまかせ', value: n }; }), prefs.turns, function (v) { prefs.turns = v; savePrefs(); showHint(); });
    options($('opt-level'), E.LEVELS.map(function (l) { return { label: l.label, value: l.id }; }), prefs.level, function (v) {
      prefs.level = v; savePrefs(); $('own').hidden = v !== 'own';
      if (v === 'own') $('own').focus();
    });
    options($('opt-mihon'), E.MIHON, prefs.mihon, function (v) { prefs.mihon = v; savePrefs(); showHint(); });
    showHint();
    $('own').hidden = prefs.level !== 'own';
    $('own').value = prefs.own;
    showNames();
  }
  function showHint() {
    $('mihon-hint').textContent = { soft: 'かみに うっすら でるよ。なぞっても いいよ。', peek: 'ボタンを おすと すこしだけ でるよ。', off: 'なにも みないで かくよ。' }[prefs.mihon];
    $('per-hint').textContent = prefs.turns ? 'たりなかったら、あとで ふやせるよ。' : 'おだいに あわせて きまるよ。';
  }
  function showNames() {
    var box = $('names');
    box.textContent = '';
    for (var i = 0; i < prefs.count; i++) (function (i) {
      var l = document.createElement('label'), dot = document.createElement('i'), input = document.createElement('input');
      dot.style.background = C.marks[i];
      input.type = 'text'; input.maxLength = C.nameMax; input.autocomplete = 'off';
      input.placeholder = C.defaultNames[i]; input.value = prefs.names[i] || '';
      input.setAttribute('aria-label', (i + 1) + '人めの名前');
      input.addEventListener('input', function () {
        while (prefs.names.length <= i) prefs.names.push('');
        prefs.names[i] = E.cut(input.value, C.nameMax); savePrefs();
      });
      l.appendChild(dot); l.appendChild(input); box.appendChild(l);
    })(i);
  }

  // --- みほん ---
  var guide = null, peekTimer = 0;
  function makeGuide() {
    var names = E.samplesFor(game.theme, Dopa.samples);
    hidePeek();
    guide = names.length && prefs.mihon !== 'off' ? { color: A.sampleSheet(names, false), line: A.sampleSheet(names, true) } : null;
    if (guide) guide.probe = A.probeFor(guide.line, guide.color);
    $('look').hidden = !guide;
  }
  function soft() { return guide && prefs.mihon === 'soft' && play.dataset.phase === 'draw'; }
  function showPeek() {
    if (!guide || live) return;
    var c = $('peek'), g;
    if (c.classList.contains('on')) { hidePeek(); return; }
    c.width = C.paper.w; c.height = C.paper.h; g = c.getContext('2d');
    g.fillStyle = '#fffefa'; g.fillRect(0, 0, c.width, c.height); g.drawImage(guide.color, 0, 0);
    $('flash').classList.remove('on');
    c.classList.add('on');
    clearTimeout(peekTimer); peekTimer = setTimeout(hidePeek, C.peekMs);
  }
  function hidePeek() { clearTimeout(peekTimer); $('peek').classList.remove('on'); }

  // --- 観客の反応 ---
  var CROWD = ['ねこ', 'くま', 'うさぎ', 'いぬ', 'さる'], faces = {}, laughed = {}, cheers = 0, quiet = 0;
  function fillCrowd(box, mood, n) {
    var list = faces[mood] = faces[mood] || CROWD.map(function (name) { return A.spectator(name, mood); });
    box.textContent = '';
    for (var i = 0; i < n; i++) {
      var c = document.createElement('canvas'), f = list[(i + cheers) % list.length];
      c.width = f.width; c.height = f.height; c.getContext('2d').drawImage(f, 0, 0);
      box.appendChild(c);
    }
  }
  // ふだんは「つぎは」の札に一言だけ。観客は、たまに（と、最後の1画に）顔を出す。戻り値は札に出す一言
  function react(s) {
    var kind = E.judge(s, soft() ? guide.probe : null), box = $('react'), words;
    // 同じ人が続けて笑われないようにする
    if (kind === 'funny' && laughed[s.n]) kind = 'oh';
    laughed[s.n] = kind === 'funny';
    cheers++;
    words = E.CHEERS[kind];
    quiet++;
    if (!E.isDone(game) && (kind === 'oh' || quiet < Math.max(C.crowdEvery, game.names.length))) {
      S.react(kind, false);
      return { kind: kind, text: words[cheers % words.length] };
    }
    quiet = 0;
    $('react-say').textContent = words[cheers % words.length];
    fillCrowd($('crowd'), kind, 4);
    box.className = 'react ' + kind; void box.offsetWidth; box.classList.add('on');
    S.react(kind, true);
    return null;
  }
  function hideReact() { $('react').className = 'react'; }

  // --- あそぶ ---
  var game = null, starter = 0, tool = [], live = null, locked = 0;
  var paper = $('paper'), base = document.createElement('canvas'), scale = 1;

  function newTheme() {
    if (prefs.level === 'own') return { level: 'own', text: prefs.own };
    var t = E.drawTheme(prefs.level, Math.random, prefs.recent);
    prefs.recent = prefs.recent.concat([t.text]).slice(-C.recentThemes); savePrefs();
    return t;
  }
  function deal() {
    var theme = newTheme();
    game = E.createGame({ names: E.cleanNames(prefs.names, prefs.count), per: E.perFor(theme, prefs.count, prefs.turns, Dopa.samples), theme: theme, first: starter });
  }
  function start() {
    deal();
    tool = game.names.map(function (n, i) { return { c: C.marks[i] === '#e23b32' ? 1 : [1, 7, 3, 5, 8, 9][i], w: 1, fill: false }; });
    laughed = {}; quiet = 0;
    openPlay('reveal');
    S.theme();
  }
  function openPlay(phase) {
    go('play');
    makeGuide();
    setPhase(phase);
    layoutPaper();
  }
  function setPhase(p) {
    play.dataset.phase = p;
    $('play-theme').textContent = p === 'reveal' ? 'おだいは…' : game.theme.text;
    showTheme();
    $('reveal-kind').textContent = E.levelLabel(game.theme.level) + '　' + 'ひとり ' + game.per + 'かい';
    $('reroll').hidden = game.theme.level === 'own';
    $('speak').hidden = !voice();
    showTurn();
  }
  // 「」の中を次の行に大きく出す
  function showTheme() {
    var m = game.theme.text.match(/^(.*)「(.+)」$/), box = $('reveal-theme'), b;
    box.textContent = m ? m[1] : game.theme.text;
    if (m) { b = document.createElement('b'); b.textContent = m[2]; box.appendChild(b); }
  }
  function showTurn() {
    var done = E.isDone(game), i = done ? E.turnOf(game, game.strokes.length - 1) : E.current(game);
    $('turn-mark').textContent = Array.from(game.names[i])[0];
    $('turn-mark').style.background = C.marks[i];
    $('turn-mark').hidden = done;
    $('turn-name').style.textAlign = done ? 'center' : '';
    $('turn-name').textContent = done ? 'みんなで かんせい！' : game.names[i];
    $('turn-left').textContent = done ? '' : 'の ばん・あと ' + (game.total - game.strokes.length);
    $('undo').disabled = !game.canUndo;
    $('end').disabled = !game.strokes.length;
    $('undo-last').hidden = !!game.ended; $('reopen').hidden = !E.canReopen(game);
    $('reopen').textContent = E.isFull(game) ? 'もっと かく' : 'つづきを かく';
    $('ink').style.transform = 'none';
    if (!done) showTools();
  }
  function me() { return tool[E.current(game)]; }
  function showTools() {
    var t = me();
    Array.prototype.forEach.call($('colors').children, function (b, i) { b.setAttribute('aria-pressed', String(i === t.c)); });
    Array.prototype.forEach.call($('sizes').children, function (b, i) { b.setAttribute('aria-pressed', String(t.fill ? i === C.sizes.length : i === t.w)); });
  }
  function buildTools() {
    var names = ['くろ', 'あか', 'オレンジ', 'きいろ', 'きみどり', 'みどり', 'みずいろ', 'あお', 'むらさき', 'ピンク', 'ちゃいろ', 'うすだいだい', 'はいいろ', 'しろ'];
    C.colors.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.style.setProperty('--c', c); b.setAttribute('aria-label', names[i]);
      b.addEventListener('click', function () { me().c = i; showTools(); });
      $('colors').appendChild(b);
    });
    C.sizes.forEach(function (w, i) {
      var b = document.createElement('button'), d = document.createElement('i');
      b.type = 'button'; b.setAttribute('aria-label', ['ほそい', 'ふつう', 'ふとい'][i]);
      d.style.width = d.style.height = [7, 15, 28][i] + 'px';
      b.appendChild(d);
      b.addEventListener('click', function () { me().w = i; me().fill = false; showTools(); });
      $('sizes').appendChild(b);
    });
    var f = document.createElement('button');
    f.type = 'button'; f.className = 'fill'; f.textContent = 'ぬる'; f.setAttribute('aria-label', 'かこんだ中をぬる');
    f.addEventListener('click', function () { me().fill = true; showTools(); });
    $('sizes').appendChild(f);
  }

  function layoutPaper() {
    var box = $('easel'), k = Math.min((box.clientWidth - 16) / C.paper.w, (box.clientHeight - 16) / C.paper.h);
    if (!(k > 0)) return;
    fitCanvas(paper, box, C.paper.w * k, C.paper.h * k);
    scale = paper.width / C.paper.w;
    base.width = paper.width; base.height = paper.height;
    drawBase();
  }
  function drawBase() {
    var b = base.getContext('2d');
    b.setTransform(scale, 0, 0, scale, 0, 0);
    A.paper(b, game.strokes, null, soft() ? guide.color : null);
    drawPaper();
  }
  function drawPaper() {
    var p = paper.getContext('2d');
    p.setTransform(1, 0, 0, 1, 0, 0);
    p.drawImage(base, 0, 0);
    p.setTransform(scale, 0, 0, scale, 0, 0);
    // かいているあいだの「ぬる」は、うすく見せる
    if (live) A.stroke(p, live.s, live.s.t === 'fill' ? live.s.p.length - 1 : 0);
    A.texture(p);
    if (soft()) { p.globalAlpha = C.guide.line; p.drawImage(guide.line, 0, 0); p.globalAlpha = 1; }
  }
  function at(e) {
    var r = paper.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * C.paper.w, (e.clientY - r.top) / r.height * C.paper.h];
  }
  function down(e) {
    if (e.button > 0) return;
    e.preventDefault();
    // 2本めの指や、手のひらは無視する。渡す途中のうっかりも、少しのあいだ受けつけない
    if (play.dataset.phase !== 'draw' || live || E.isDone(game) || Date.now() < locked) return;
    var t = me(), xy = at(e);
    live = { id: e.pointerId, left: C.ink, s: { t: t.fill ? 'fill' : 'line', c: C.colors[t.c], w: t.fill ? C.sizes[0] : C.sizes[t.w], p: [] } };
    E.extend(live.s.p, xy[0], xy[1], C.ink);
    try { paper.setPointerCapture(e.pointerId); } catch (x) { /* 使えない端末では何もしない */ }
    $('undo').disabled = true;
    $('flash').classList.remove('on');
    hidePeek(); hideReact();
    S.drawStart();
    drawPaper();
  }
  function move(e) {
    if (!live || e.pointerId !== live.id) return;
    var list = e.getCoalescedEvents ? e.getCoalescedEvents() : [], before = live.left;
    if (!list.length) list = [e];
    list.forEach(function (x) {
      var xy = at(x);
      if (live.left > 0) live.left = E.extend(live.s.p, xy[0], xy[1], live.left).left;
    });
    S.drawMove(before - live.left);
    $('ink').style.transform = 'scaleX(' + (live.left / C.ink) + ')';
    if (live.left <= 0) { S.empty(); commit(); } else drawPaper();
  }
  function up(e) { if (live && e.pointerId === live.id) commit(); }
  function cancel(e) {
    // 通知や電話で途切れたときは、描かなかったことにする
    if (!live || e.pointerId !== live.id) return;
    live = null; S.drawEnd(); showTurn(); drawPaper();
  }
  function commit() {
    game = E.addStroke(game, live.s);
    live = null;
    S.drawEnd();
    var say = react(game.strokes[game.strokes.length - 1]);
    store(KEY.game, game);
    if (E.isDone(game)) { setPhase('finish'); drawBase(); return; }
    drawBase();
    showTurn();
    announce(say);
  }
  function announce(say) {
    var i = E.current(game), f = $('flash'), s = document.createElement('span'), b = document.createElement('b');
    locked = Date.now() + 450;
    f.textContent = '';
    if (say) { var em = document.createElement('em'); em.className = say.kind; em.textContent = say.text; f.appendChild(em); }
    s.textContent = game.strokes.length ? 'つぎは' : 'さいしょは'; b.textContent = game.names[i]; s.appendChild(b); s.style.setProperty('--c', C.marks[i]);
    f.appendChild(s);
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
    if (!game.strokes.length) S.turn(i);
  }
  function undo() {
    if (live) return;
    hideReact();
    game = E.undo(game);
    store(KEY.game, game);
    if (play.dataset.phase === 'finish') setPhase('draw'); else showTurn();
    drawBase();
  }

  // 途中で「かんせい」。まちがえて押しても、つづきに戻れるので確認は出さない
  function finishNow() {
    if (live || !game.strokes.length) return;
    hidePeek(); hideReact(); $('flash').classList.remove('on');
    game = E.finishEarly(game);
    store(KEY.game, game);
    setPhase('finish'); drawBase();
  }
  function reopen() {
    game = E.reopen(game);
    store(KEY.game, game);
    setPhase('draw'); drawBase(); announce();
  }

  // お題の読み上げ。端末の中の声だけを使う（通信する声は使わない）
  function voice() {
    try {
      return speechSynthesis.getVoices().filter(function (v) { return v.localService && /^ja/i.test(v.lang); })[0] || null;
    } catch (e) { return null; }
  }
  function speak() {
    var v = voice(); if (!v) return;
    var u = new SpeechSynthesisUtterance(game.theme.text.replace(/[「」]/g, ' '));
    u.voice = v; u.lang = v.lang; u.rate = 0.9;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }

  // --- できあがった絵 ---
  var work = null, fresh = false, blob = null, timer = 0, saveNote = '';
  function hang() {
    var w = E.toWork(game, Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), Date.now());
    store(KEY.game, null);
    works = loadWorks();
    var kept = works.length < C.worksMax && store(KEY.works, [w].concat(works));
    if (kept) works = [w].concat(works);
    saveNote = kept ? 'びじゅつかんに かざりました' : 'びじゅつかんに はいりませんでした。しゃしんに ほぞんしてね';
    starter = (starter + 1) % game.names.length;
    finale(w);
  }
  // --- はっぴょうかい：幕 → 描いた順に見せる → じゃーん → 賞 ---
  var shown = null, steps = [], flying = 0;
  function later(ms, fn) { steps.push(setTimeout(fn, ms)); }
  function calm() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function finale(w) {
    var f = $('finale');
    f.dataset.step = 'closed';
    go('finale');
    shown = w;
    $('finale-title').textContent = '';
    $('awards').textContent = '';
    $('finale-next').textContent = 'とばす';
    showAwards(w);
    drawFinale({ strokes: [] });
    if (calm()) { joy(); return; }
    S.drum(1.3);
    later(1400, function () { f.dataset.step = 'play'; $('finale-title').textContent = w.title; });
    later(2300, function () { playback(w, 8000, $('finale-who'), drawFinale, function () { later(500, joy); }); });
  }
  function drawFinale(part) { drawFramed($('finale-art'), shown, Object.assign({ noPlate: true }, part || {})); }
  function showAwards(w) {
    var many = w.names.length > 3;
    $('awards').classList.toggle('many', many);
    E.awards(w).forEach(function (text, i) {
      var li = document.createElement('li'), mark = document.createElement('i'), body = document.createElement('span'), who = document.createElement('small');
      mark.textContent = Array.from(w.names[i])[0]; mark.style.background = C.marks[i];
      who.textContent = w.names[i];
      body.appendChild(who); body.appendChild(document.createTextNode(text));
      li.appendChild(mark); li.appendChild(body); $('awards').appendChild(li);
    });
  }
  function joy() {
    stopFinale(); stopReplay();
    $('finale').dataset.step = 'joy';
    $('finale-title').textContent = 'じゃーん！';
    $('finale-next').textContent = 'つぎへ';
    drawFinale();
    drawHanamaru();
    fillCrowd($('finale-crowd'), 'good', 5);
    S.finale();
    if (!calm()) confetti();
    Array.prototype.forEach.call($('awards').children, function (li, i) {
      if (calm()) li.classList.add('on'); else later(1700 + i * 550, function () { li.classList.add('on'); S.award(i); });
    });
  }
  function drawHanamaru() {
    var spiral = '', petals = '', i, a, r;
    for (i = 0; i <= 70; i++) { a = i / 70 * Math.PI * 5; r = 3 + i * 0.47; spiral += (i ? 'L' : 'M') + (60 + Math.cos(a) * r).toFixed(1) + ' ' + (60 + Math.sin(a) * r).toFixed(1); }
    for (i = 0; i <= 8; i++) { a = i / 8 * Math.PI * 2; petals += (i ? 'A14 14 0 0 1 ' : 'M') + (60 + Math.cos(a) * 42).toFixed(1) + ' ' + (60 + Math.sin(a) * 42).toFixed(1); }
    $('hanamaru').innerHTML = '<path pathLength="1" d="' + spiral + '"/><path pathLength="1" d="' + petals + '"/>';
  }
  function confetti() {
    var c = $('confetti'), g = c.getContext('2d'), w = c.width = c.clientWidth, h = c.height = c.clientHeight, t0 = performance.now(), last = t0, bits = [], i;
    for (i = 0; i < 130; i++) bits.push({ x: Math.random() * w, y: -Math.random() * h * 0.9 - 10, v: 130 + Math.random() * 170, a: Math.random() * 6, s: 6 + Math.random() * 7, c: C.colors[1 + i % 10] });
    (function step() {
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), alive = false;
      last = now; g.clearRect(0, 0, w, h);
      bits.forEach(function (b) {
        b.y += b.v * dt; b.a += dt * 5;
        if (b.y > h + 20) return;
        alive = true;
        g.save(); g.translate(b.x + Math.sin(b.a) * 14, b.y); g.rotate(b.a); g.scale(1, Math.cos(b.a * 1.7)); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * 0.66); g.restore();
      });
      flying = alive ? requestAnimationFrame(step) : 0;
    })();
  }
  function stopFinale() {
    steps.forEach(clearTimeout); steps = [];
    cancelAnimationFrame(flying); flying = 0;
    $('confetti').getContext('2d').clearRect(0, 0, $('confetti').width, $('confetti').height);
  }

  function openWork(w, isFresh) {
    work = w; fresh = isFresh;
    go('work');
    $('work-title').value = w.title;
    $('note').textContent = isFresh ? saveNote : A.dateText(w.at) + '　' + w.names.join('・');
    $('again').hidden = !isFresh;
    $('again').parentNode.style.gridTemplateColumns = isFresh ? '' : '1fr';
    $('remove').hidden = !works.some(function (x) { return x.id === w.id; });
    $('work-back').textContent = isFresh ? 'おわる' : 'もどる';
    $('work-art').setAttribute('aria-label', w.title + '。' + w.names.join('、') + 'の絵');
    showFrameOption();
    showWork();
    makeBlob();
  }
  function showWork(partial) {
    drawFramed($('work-art'), work, partial || {});
  }
  function showFrameOption() {
    options($('opt-frame'), [{ label: 'がくつき', value: true }, { label: 'えだけ', value: false }], prefs.frame, function (v) { prefs.frame = v; savePrefs(); makeBlob(); });
  }
  // 共有の画面は押した瞬間に呼ばないと開かないので、画像は先に作っておく
  function makeBlob() {
    var mine = work, frame = prefs.frame;
    blob = null;
    A.image(work, frame).toBlob(function (b) { if (mine === work && frame === prefs.frame) blob = b; }, 'image/png');
  }
  function fileName() { var d = new Date(work.at); return 'dopa-e-' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + work.id + '.png'; }
  function saveImage() {
    if (!blob) { $('note').textContent = 'えを じゅんびちゅう。もういちど おしてね'; return; }
    var file = null;
    try { file = new File([blob], fileName(), { type: 'image/png' }); } catch (e) { /* 古い端末 */ }
    // スマホは共有の画面から「画像を保存」で写真に入る。パソコンはそのままダウンロード
    if (file && matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).then(function () { $('note').textContent = 'できました'; }, function (e) { if (e.name !== 'AbortError') download(); });
    } else download();
  }
  function download() {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    $('note').textContent = 'ほぞんしました';
  }
  function rename() {
    var t = E.cut($('work-title').value, C.titleMax);
    if (!t || t === work.title) return;
    work = Object.assign({}, work, { title: t });
    var next = works.map(function (w) { return w.id === work.id ? work : w; });
    if (store(KEY.works, next)) works = next;
    stopReplay(); showWork(); makeBlob();
  }
  // かいた順に見せる
  function playback(w, limit, who, draw, done) {
    stopReplay();
    var lens = w.strokes.map(function (s) { return 260 + Math.min(900, s.p.length * 9); });
    var sum = lens.reduce(function (a, b) { return a + b; }, 0), rate = Math.min(1, limit / sum), t0 = performance.now();
    (function step() {
      var t = (performance.now() - t0) / rate, i = 0;
      while (i < lens.length && t >= lens[i]) t -= lens[i++];
      if (i >= lens.length) { stopReplay(); draw(); if (done) done(); return; }
      var s = w.strokes[i], n = Math.max(2, Math.floor(Math.min(1, t / (lens[i] - 180)) * s.p.length / 2) * 2);
      draw({ strokes: w.strokes.slice(0, i), partial: { s: s, upto: n } });
      who.textContent = w.names[s.n]; who.style.setProperty('--c', C.marks[s.n]); who.classList.add('on');
      timer = requestAnimationFrame(step);
    })();
  }
  function replay() { playback(work, 14000, $('who'), showWork); }
  function stopReplay() { cancelAnimationFrame(timer); timer = 0; $('who').classList.remove('on'); $('finale-who').classList.remove('on'); }

  // --- びじゅつかん ---
  function showGallery() {
    works = loadWorks();
    var wall = $('wall');
    wall.textContent = '';
    $('gallery-lead').textContent = works.length ? 'おすと おおきく みられます。' : 'まだ えが ありません。みんなで かくと、ここに かざられます。';
    works.forEach(function (w) {
      var li = document.createElement('li'), b = document.createElement('button'), c = document.createElement('canvas');
      b.type = 'button'; b.setAttribute('aria-label', w.title + '（' + A.dateText(w.at) + '）');
      c.width = 420; c.height = Math.round(420 * (A.FRAME.h - 60) / (A.FRAME.w - 60));
      var ctx = c.getContext('2d'), s = 420 / (A.FRAME.w - 60);
      ctx.setTransform(s, 0, 0, s, -30 * s, -40 * s);
      A.framed(ctx, w, { transparent: true, scale: s });
      b.appendChild(c); b.addEventListener('click', function () { openWork(w, false); });
      li.appendChild(b); wall.appendChild(li);
    });
  }
  function remove() {
    ask('この えを けしますか？ もとには もどせません。', 'けす', 'けさない', function () {
      var next = loadWorks().filter(function (w) { return w.id !== work.id; });
      if (!store(KEY.works, next)) { $('note').textContent = 'けせませんでした'; return; }
      works = next;
      go(fresh || !works.length ? 'title' : 'gallery');
    });
  }

  // --- つなぐ ---
  function on(id, fn) { $(id).addEventListener('click', fn); }
  document.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.go); }); });
  on('to-setup', function () { go('setup'); });
  on('to-gallery', function () { go('gallery'); });
  on('resume', function () {
    var g = load(KEY.game, null);
    if (!E.validGame(g)) { go('title'); return; }
    game = g; starter = g.first;
    tool = game.names.map(function (n, i) { return { c: [1, 7, 3, 5, 8, 9][i], w: 1, fill: false }; });
    openPlay(E.isDone(g) ? 'finish' : 'draw');
  });
  on('start', function () { starter = 0; start(); });
  $('own').addEventListener('input', function () { prefs.own = E.cut($('own').value, C.themeMax); savePrefs(); });
  on('take', function () { setPhase('draw'); drawBase(); announce(); });
  on('look', showPeek);
  on('reroll', function () { deal(); makeGuide(); setPhase('reveal'); S.theme(); });
  on('speak', speak);
  on('undo', undo);
  on('undo-last', undo);
  on('end', finishNow);
  on('reopen', reopen);
  on('hang', hang);
  on('finale-next', function () { if ($('finale').dataset.step === 'joy') openWork(shown, true); else joy(); });
  on('quit', function () {
    if (!game.strokes.length) { go('setup'); return; }
    ask('とちゅうで やめますか？ あとで つづきから かけます。', 'やめる', 'つづける', function () { go('title'); });
  });
  on('save', saveImage);
  on('replay', replay);
  on('again', start);
  on('work-back', function () { go(fresh ? 'title' : 'gallery'); });
  on('remove', remove);
  $('work-title').addEventListener('change', rename);
  $('work-title').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); });

  paper.addEventListener('pointerdown', down);
  paper.addEventListener('pointermove', move);
  paper.addEventListener('pointerup', up);
  paper.addEventListener('pointercancel', cancel);
  play.addEventListener('touchmove', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  play.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  function showSound() { S.set(prefs.sound); $('sound').setAttribute('aria-pressed', String(prefs.sound)); }
  on('sound', function () { prefs.sound = !prefs.sound; savePrefs(); showSound(); if (prefs.sound) S.turn(0); });
  window.addEventListener('resize', function () {
    var s = app.dataset.screen;
    if (s === 'play' && !live) layoutPaper();
    if (s === 'title') showTitle();
    if (s === 'work' && !timer) showWork();
    if (s === 'finale' && !timer) drawFinale($('finale').dataset.step === 'joy' ? null : { strokes: [] });
  });
  // シリーズの入口へのリンクは、公開先で開いたときだけ（G-10）
  $('series').hidden = !/\.pages\.dev$/.test(location.hostname);
  buildTools();
  showSound();
  go('title');
})();

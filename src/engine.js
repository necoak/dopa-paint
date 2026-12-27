// 遊びの規則。画面に依存しない純粋な関数だけ。数値は CONFIG に集める。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.Dopa = root.Dopa || {}).engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CONFIG = {
    version: '0.3.2',
    paper: { w: 1000, h: 1200 },      // 絵の座標。保存も画像もこの座標で持つ
    players: { min: 2, max: 6, initial: 3 },
    // 描く回数。0 は「おまかせ」で、お題の見本の形の数から決める（perFor）。max は「もっと かく」で増やせる上限
    strokes: { choices: [0, 3, 5, 8], initial: 0, max: 30 },
    // 全員ぶんの画数 = 形の数 × each + spare（「ぼうしをかぶった」などが付けば + extra）。least は少なすぎないように、free は見本のないお題
    need: { each: 1.5, spare: 4, extra: 3, least: 10, free: 18 },
    guide: { fill: 0.08, line: 0.13 },   // うっすら出す見本の濃さ
    crowdEvery: 4,                    // 観客が顔を出すのは、早くても4画に1回
    ink: 2600,                        // 1画で引ける長さ（紙の幅が1000）
    peekMs: 3000,                     // 「みほん」を押して見える時間
    judge: { near: 48, good: 0.62, funny: 0.34, dot: 60 },   // 1画の見どころ。near は見本の線からの近さ
    minStep: 4,                       // これより近い点は間引く
    nameMax: 8,
    themeMax: 24,
    titleMax: 20,
    worksMax: 200,
    recentThemes: 12,
    sizes: [14, 34, 80],
    colors: ['#23212b', '#e23b32', '#f58a1f', '#ffcf1f', '#8fcb3a', '#2c9a50', '#46bdea',
      '#2a5bd7', '#8a4fd0', '#ff86b0', '#8a5a33', '#ffd3ac', '#9aa0a8', '#ffffff'],
    marks: ['#e23b32', '#2a8fd6', '#e8a200', '#2c9a50', '#8a4fd0', '#e8609a'],
    defaultNames: ['あか', 'あお', 'きいろ', 'みどり', 'むらさき', 'ももいろ']
  };

  var LEVELS = [
    { id: 'any', label: 'おまかせ' },
    { id: 'easy', label: 'かんたん' },
    { id: 'normal', label: 'ふつう' },
    { id: 'hard', label: 'むずかしい' },
    { id: 'wild', label: 'むちゃぶり' },
    { id: 'own', label: 'じぶんで' }
  ];

  // 見本の出し方
  var MIHON = [{ value: 'soft', label: 'うっすら' }, { value: 'peek', label: 'ちらっと' }, { value: 'off', label: 'なし' }];

  // お題は子どもが自分で読めるように、ひらがなとカタカナだけで書く（tests で検査）
  // どの名前にも、samples.js に見本の絵がある
  // かんたん：2〜6この形で描けるもの
  var EASY = ['りんご', 'みかん', 'バナナ', 'さくらんぼ', 'おにぎり', 'おだんご', 'めだまやき', 'ドーナツ', 'プリン', 'キャンディ', 'アイスキャンディ', 'ソフトクリーム',
    'にんじん', 'きのこ', 'おひさま', 'おつきさま', 'ほし', 'ハート', 'にじ', 'チューリップ', 'おおきなき', 'おうち', 'かさ', 'ぼうし', 'めがね', 'ふうせん', 'ヨット',
    'おばけ', 'さかな', 'ゆきだるま'];
  // ふつう：どうぶつと人は顔だけでよい
  var ANIMAL = ['ねこ', 'いぬ', 'うさぎ', 'くま', 'パンダ', 'ぶた', 'かえる', 'ぞう', 'ライオン', 'さる', 'ペンギン', 'たこ', 'ひよこ'];
  var NORMAL = ANIMAL.concat(['かめ', 'へび', 'かたつむり', 'てんとうむし', 'くじら', 'いちご', 'すいか', 'かがみもち', 'だるま', 'おはな', 'ケーキ', 'くるま', 'ふね', 'ロケット',
    'ロボット', 'サンタ', 'おに', 'にんじゃ', 'うちゅうじん', 'おひめさま', 'まじょ']);
  // むずかしい：形の多いものか、「ぼうしをかぶった ねこ」のように、1つか2つ描き足すもの
  var HARD = ['きりん', 'ちょうちょ', 'でんしゃ', 'ひこうき', 'ハンバーガー', 'おしろ', 'かいじゅう', 'きょうりゅう'];
  var WITH = ['ぼうしをかぶった', 'サングラスの', 'めがねの', 'リボンの', 'おうかんの', 'おひげの', 'マスクの', 'わらう', 'おこった', 'ないている', 'ねむっている', 'びっくりした', 'したをだした'];
  // むちゃぶり：かんたんなものを、へんてこにする
  var ODD = ['てあしのはえた', 'はねのはえた', 'しっぽのある', 'つののある', 'めがみっつの', 'おひげの', 'おうかんの', 'サングラスの', 'わらう', 'おこった', 'ないている', 'ねむっている'];
  var ODD_BASE = EASY.slice(0, EASY.indexOf('おばけ')).filter(function (x) { return x !== 'めがね' && x !== 'にじ'; });

  // シード付きの乱数（同じシードなら同じお題）
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(list, rand) { return list[Math.min(list.length - 1, Math.floor(rand() * list.length))]; }

  // who は見本に出す絵の名前
  function rollTheme(level, rand) {
    var a, how;
    if (level === 'hard') {
      if (rand() < 0.3) { a = pick(HARD, rand); return { text: a, who: [a] }; }
      a = pick(ANIMAL, rand); how = pick(WITH, rand);
    } else if (level === 'wild') { a = pick(ODD_BASE, rand); how = pick(ODD, rand); }
    else { a = pick(level === 'easy' ? EASY : NORMAL, rand); return { text: a, who: [a] }; }
    return { text: how + '「' + a + '」', who: [a] };
  }
  // 最近出たお題を避けて引く
  function drawTheme(level, rand, recent) {
    var lv = level === 'any' ? pick(['easy', 'easy', 'normal', 'normal', 'hard', 'wild'], rand) : level;
    var t = rollTheme(lv, rand);
    // 種類の少ない「かんたん」でも引けるように、避けるのは最近の分だけ
    for (var i = 0; i < 80 && recent && recent.indexOf(t.text) >= 0; i++) t = rollTheme(lv, rand);
    return { level: lv, text: t.text, who: t.who };
  }
  // 見本に出す絵の名前。前の版の保存と、じぶんで書いたお題は、名前がちょうど同じときだけ
  function samplesFor(theme, known) {
    var who = Array.isArray(theme.who) && theme.who.length ? theme.who : [theme.text];
    return who.slice(0, 2).filter(function (n) { return typeof n === 'string' && Object.prototype.hasOwnProperty.call(known, n); });
  }
  // 見本の形の数。目や口も1つ。ほっぺの色は数えない
  function partsOf(ops) {
    return ops.reduce(function (n, s) { return n + (s[0] === 'b' ? 0 : s[0] === 'l' ? s[1].split('M').length - 1 : 1); }, 0);
  }
  // ひとり何回描くか。choice が 0（おまかせ）なら、お題に足りるだけの回数にする
  function perFor(theme, players, choice, known) {
    if (choice) return choice;
    var N = CONFIG.need, who = samplesFor(theme, known), total = N.free;
    if (who.length) total = who.reduce(function (n, x) { return n + partsOf(known[x]); }, 0) * N.each + N.spare + (/「/.test(theme.text) ? N.extra : 0);
    return Math.max(2, Math.ceil(Math.max(N.least, total) / players));
  }
  function levelLabel(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i].label;
    return '';
  }

  function cut(s, max) { return Array.from(String(s == null ? '' : s).replace(/\s+/g, ' ').trim()).slice(0, max).join(''); }
  function cleanNames(names, count) {
    var out = [];
    for (var i = 0; i < count; i++) out.push(cut(names[i], CONFIG.nameMax) || CONFIG.defaultNames[i]);
    return out;
  }

  function createGame(o) {
    var names = cleanNames(o.names || [], o.names.length);
    return {
      v: 1, names: names, per: o.per, total: names.length * o.per,
      first: ((o.first || 0) % names.length + names.length) % names.length,
      theme: { level: o.theme.level, text: cut(o.theme.text, CONFIG.themeMax) || 'じゆう', who: o.theme.who || [] },
      strokes: [], canUndo: false
    };
  }
  function turnOf(g, n) { return (g.first + n) % g.names.length; }
  function current(g) { return turnOf(g, g.strokes.length); }
  function isDone(g) { return !!g.ended || g.strokes.length >= g.total; }
  // 途中で「かんせい」にする。reopen でつづきに戻せる。最後まで描いたあとの reopen は、もう1まわり足す
  function finishEarly(g) { return isDone(g) || !g.strokes.length ? g : Object.assign({}, g, { ended: true }); }
  function isFull(g) { return g.strokes.length >= g.total; }
  function canReopen(g) { return !isFull(g) || g.per < CONFIG.strokes.max; }
  function reopen(g) {
    if (!canReopen(g)) return g;
    return Object.assign({}, g, { ended: false }, isFull(g) ? { per: g.per + 1, total: g.total + g.names.length } : {});
  }
  function addStroke(g, s) {
    if (isDone(g)) return g;
    var stroke = { t: s.t, c: s.c, w: s.w, p: s.p, n: current(g) };
    return Object.assign({}, g, { strokes: g.strokes.concat([stroke]), canUndo: true });
  }
  // やり直せるのは、いま描いた1画だけ
  function undo(g) {
    if (!g.canUndo || !g.strokes.length) return g;
    return Object.assign({}, g, { strokes: g.strokes.slice(0, -1), canUndo: false });
  }

  // 1画に点を足す。インクが切れたらそこで止める。戻り値 { left, added }
  function extend(points, x, y, left) {
    var n = points.length;
    if (!n) { points.push(Math.round(x), Math.round(y)); return { left: left, added: true }; }
    var dx = x - points[n - 2], dy = y - points[n - 1], d = Math.sqrt(dx * dx + dy * dy);
    if (d < CONFIG.minStep) return { left: left, added: false };
    var k = d > left ? left / d : 1;
    points.push(Math.round(points[n - 2] + dx * k), Math.round(points[n - 1] + dy * k));
    return { left: d >= left ? 0 : left - d, added: true };
  }

  // --- 1画ごとの反応 ---
  var CHEERS = {
    good: ['パチパチ！', 'じょうず！', 'いいね！', 'すごい！', 'うまい！'],
    funny: ['ワハハ！', 'なんだこりゃ！', 'あはは！', 'おもしろい！'],
    oh: ['おおー！', 'ほうほう', 'おっ？', 'なるほど〜']
  };
  function lengthOf(p) {
    for (var i = 2, n = 0; i < p.length; i += 2) n += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    return n || 0;
  }
  // 線を同じ間かくの点に直す（ゆっくり描いたところに点がかたよるため）
  function resample(p, step) {
    var out = [[p[0], p[1]]], rest = step, x = p[0], y = p[1];
    for (var i = 2; i < p.length; i += 2) {
      var d = Math.hypot(p[i] - x, p[i + 1] - y);
      while (d >= rest && d > 0) {
        x += (p[i] - x) * rest / d; y += (p[i + 1] - y) * rest / d;
        out.push([x, y]); d -= rest; rest = step;
      }
      rest -= d; x = p[i]; y = p[i + 1];
    }
    return out;
  }
  // どれだけ曲がったか（1で1回転）
  function turns(pts) {
    for (var i = 2, n = 0; i < pts.length; i++) {
      var a = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) - Math.atan2(pts[i - 1][1] - pts[i - 2][1], pts[i - 1][0] - pts[i - 2][0]);
      n += Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    }
    return n / (Math.PI * 2);
  }
  // good（拍手）・funny（笑い）・oh（おおー）。
  // probe(x, y) は見本との近さ { dist, inside }。見本を紙に出していないときは渡さず、線の形だけで決める
  function judge(s, probe) {
    var J = CONFIG.judge, len = lengthOf(s.p), pts = resample(s.p, 30), hit;
    if (probe) {
      hit = pts.filter(function (q) { var r = probe(q[0], q[1]); return r.dist <= J.near + s.w / 4 || (s.t === 'fill' && r.inside); }).length / pts.length;
      if (len < J.dot) return hit >= 0.5 ? 'good' : 'oh';
      return hit >= J.good ? 'good' : hit < J.funny ? 'funny' : 'oh';
    }
    if (len < J.dot) return 'oh';
    var chord = Math.hypot(s.p[0] - s.p[s.p.length - 2], s.p[1] - s.p[s.p.length - 1]), t = turns(pts);
    if (t > 2.2) return 'funny';                                 // ぐるぐる・ぐちゃぐちゃ
    if (chord < len * 0.12 && len > 200 && t < 1.7) return 'good';  // きれいに閉じた
    if (chord > len * 0.95 && len > 250) return 'good';          // まっすぐ
    return ['good', 'oh', 'good', 'funny', 'oh'][Math.round(len + s.p[0]) % 5];
  }

  // --- 終わりの賞。全員に1つずつ、ちがう賞を渡す ---
  var AWARDS = [
    ['のびのび ロングせん しょう', function (s) { return lengthOf(s.p); }],
    ['ぬりぬり めいじん しょう', function (s) { return s.t === 'fill' ? 1 : 0; }],
    ['てんてん めいじん しょう', function (s) { return lengthOf(s.p) < CONFIG.judge.dot ? 1 : 0; }],
    ['どっしり ふとせん しょう', function (s) { return s.t === 'line' && s.w > 50 ? 1 : 0; }],
    ['ほそせん たくみ しょう', function (s) { return s.t === 'line' && s.w < 20 ? 1 : 0; }],
    ['くるくる まわる しょう', function (s) { return Math.max(0, turns(resample(s.p, 30)) - 0.6); }]
  ];
  var NICE = ['ナイス アイデア しょう', 'にっこり えがお しょう', 'チームワーク しょう', 'ひらめき しょう', 'きらきら しょう', 'ドキドキ しょう'];
  function awards(w) {
    var rows = [], n = w.names.length, out = [], used = {}, i;
    AWARDS.concat([['カラフル しょう', null]]).forEach(function (a, k) {
      var v = w.names.map(function (_, i) {
        var mine = w.strokes.filter(function (s) { return s.n === i; });
        if (!a[1]) return Math.max(0, mine.reduce(function (set, s) { if (set.indexOf(s.c) < 0) set.push(s.c); return set; }, []).length - 1);
        return mine.reduce(function (sum, s) { return sum + a[1](s); }, 0);
      });
      var total = v.reduce(function (x, y) { return x + y; }, 0);
      if (total > 0) v.forEach(function (x, i) { if (x > 0) rows.push({ k: k, i: i, share: x / total, text: a[0] }); });
    });
    rows.sort(function (a, b) { return b.share - a.share || a.k - b.k || a.i - b.i; });
    rows.forEach(function (r) { if (!out[r.i] && !used[r.k]) { out[r.i] = r.text; used[r.k] = true; } });
    for (i = 0; i < n; i++) if (!out[i]) out[i] = NICE[(i + w.strokes.length) % NICE.length];
    return out;
  }

  function toWork(g, id, at) {
    return { v: 1, id: id, at: at, title: cut(g.theme.text.replace(/[「」]/g, ''), CONFIG.titleMax), theme: g.theme, names: g.names, strokes: g.strokes };
  }

  // 保存から読んだものは信用しない
  function validStroke(s, players) {
    return !!s && (s.t === 'line' || s.t === 'fill') && /^#[0-9a-f]{6}$/.test(s.c) && s.w > 0 && s.w <= 200 &&
      s.n >= 0 && s.n < players && Array.isArray(s.p) && s.p.length >= 2 && s.p.length % 2 === 0 && s.p.every(Number.isFinite);
  }
  function validNames(n) {
    return Array.isArray(n) && n.length >= 1 && n.length <= CONFIG.players.max && n.every(function (x) { return typeof x === 'string'; });
  }
  function validWork(w) {
    return !!w && w.v === 1 && typeof w.id === 'string' && Number.isFinite(w.at) && typeof w.title === 'string' && !!w.theme &&
      typeof w.theme.text === 'string' && validNames(w.names) && Array.isArray(w.strokes) && w.strokes.length > 0 &&
      w.strokes.every(function (s) { return validStroke(s, w.names.length); });
  }
  function validGame(g) {
    return !!g && g.v === 1 && validNames(g.names) && g.names.length >= CONFIG.players.min && Number.isInteger(g.per) && g.per >= 1 && g.per <= CONFIG.strokes.max &&
      g.total === g.names.length * g.per && Number.isInteger(g.first) && g.first >= 0 && g.first < g.names.length &&
      !!g.theme && typeof g.theme.text === 'string' && Array.isArray(g.strokes) && g.strokes.length <= g.total &&
      g.strokes.every(function (s) { return validStroke(s, g.names.length); });
  }

  return {
    CONFIG: CONFIG, LEVELS: LEVELS, MIHON: MIHON, SUBJECTS: EASY.concat(NORMAL, HARD), samplesFor: samplesFor, CHEERS: CHEERS, judge: judge, awards: awards, rng: rng, drawTheme: drawTheme, levelLabel: levelLabel, cut: cut, cleanNames: cleanNames,
    createGame: createGame, turnOf: turnOf, current: current, isDone: isDone, finishEarly: finishEarly, isFull: isFull, canReopen: canReopen, reopen: reopen, perFor: perFor, addStroke: addStroke, undo: undo, extend: extend,
    toWork: toWork, validWork: validWork, validGame: validGame
  };
});

// 遊びの規則。画面に依存しない純粋な関数だけ。数値は CONFIG に集める。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.Dopa = root.Dopa || {}).engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CONFIG = {
    version: '0.1',
    paper: { w: 1000, h: 1200 },      // 絵の座標。保存も画像もこの座標で持つ
    players: { min: 2, max: 6, initial: 3 },
    strokes: { choices: [3, 5, 8], initial: 5 },
    ink: 2600,                        // 1画で引ける長さ（紙の幅が1000）
    minStep: 4,                       // これより近い点は間引く
    nameMax: 8,
    themeMax: 24,
    titleMax: 20,
    worksMax: 200,
    recentThemes: 30,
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

  // お題は子どもが自分で読めるように、ひらがなとカタカナだけで書く（tests で検査）
  var WHO = ['ねこ', 'いぬ', 'うさぎ', 'ぞう', 'きりん', 'ペンギン', 'たこ', 'かめ', 'かえる', 'ぶた', 'ひよこ', 'くま',
    'パンダ', 'へび', 'かたつむり', 'さる', 'ライオン', 'かば', 'ハリネズミ', 'ふくろう', 'サメ', 'ゆきだるま', 'おばけ', 'ロボット',
    'おひめさま', 'かいじゅう', 'きょうりゅう', 'まじょ', 'にんじゃ', 'うちゅうじん', 'サンタ', 'おに'];
  var THING = ['りんご', 'バナナ', 'いちご', 'すいか', 'おにぎり', 'ケーキ', 'ソフトクリーム', 'ハンバーガー', 'めだまやき', 'おうち', 'くるま',
    'でんしゃ', 'ひこうき', 'ふね', 'ロケット', 'かさ', 'ぼうし', 'めがね', 'にじ', 'ひまわり', 'おしろ', 'さかな', 'ちょうちょ', 'きのこ'];
  var HOW = ['ねぼうした', 'おこった', 'うたう', 'おどる', 'そらをとぶ', 'おおなきする', 'まいごの', 'くいしんぼうの', 'はずかしがりの',
    'おうさまになった', 'かぜをひいた', 'おふろにはいる', 'サングラスの', 'ムキムキの', 'うちゅうへいった', 'こたつからでない', 'おなかがすいた',
    'かみをきりすぎた', 'さかだちする', 'すごくちいさい', 'アイドルになった', 'くつをなくした', 'つりをする', 'あまやどりする', 'とくいがおの', 'ラーメンをたべる'];
  var EVENT = ['けっこんしき', 'うでずもう', 'おにごっこ', 'ピクニック', 'バンド', 'おおげんか', 'なかなおり', 'かくれんぼ', 'カラオケ', 'きねんしゃしん',
    'つなひき', 'かいすいよく', 'おかしのいえ', 'おしょうがつ', 'はやぐいたいけつ', 'ににんさんきゃく', 'おとまりかい', 'ゆきがっせん'];
  var WILD = ['げつようびのあさ', 'なつやすみさいごのひ', 'くしゃみのまえ', 'すごいいいわけ', 'おならのおと', 'おなかのなか', 'きのうみたゆめ', 'ひゃくねんごのまち',
    'かぜのにおい', 'あしがしびれた', 'からいものをたべた', 'じゃんけんでまけた', 'わすれもの', 'さいこうのおやつ', 'ねむいきもち',
    'おとしだまのゆくえ', 'しずかなおと', 'れいぞうこのうらがわ', 'ともだちのひみつ', 'じかんがとまった', 'まだいないどうぶつ', 'うみのそこのがっこう',
    'かみなりのしょうたい', 'くものうえのおみせ', 'くつしたのくに', 'だれもしらないたべもの'];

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

  function rollTheme(level, rand) {
    if (level === 'easy') return pick(WHO.concat(THING), rand);
    if (level === 'normal') return pick(HOW, rand) + '「' + pick(WHO, rand) + '」';
    if (level === 'hard') {
      var a = pick(WHO, rand), b = pick(WHO.filter(function (x) { return x !== a; }), rand);
      return a + 'と' + b + 'の「' + pick(EVENT, rand) + '」';
    }
    return pick(WILD, rand);
  }
  // 最近出たお題を避けて引く
  function drawTheme(level, rand, recent) {
    var lv = level === 'any' ? pick(['easy', 'normal', 'normal', 'hard', 'wild'], rand) : level;
    var text = rollTheme(lv, rand);
    for (var i = 0; i < 40 && recent && recent.indexOf(text) >= 0; i++) text = rollTheme(lv, rand);
    return { level: lv, text: text };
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
      theme: { level: o.theme.level, text: cut(o.theme.text, CONFIG.themeMax) || 'じゆう' },
      strokes: [], canUndo: false
    };
  }
  function turnOf(g, n) { return (g.first + n) % g.names.length; }
  function current(g) { return turnOf(g, g.strokes.length); }
  function isDone(g) { return g.strokes.length >= g.total; }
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
    return !!g && g.v === 1 && validNames(g.names) && g.names.length >= CONFIG.players.min && CONFIG.strokes.choices.indexOf(g.per) >= 0 &&
      g.total === g.names.length * g.per && Number.isInteger(g.first) && g.first >= 0 && g.first < g.names.length &&
      !!g.theme && typeof g.theme.text === 'string' && Array.isArray(g.strokes) && g.strokes.length <= g.total &&
      g.strokes.every(function (s) { return validStroke(s, g.names.length); });
  }

  return {
    CONFIG: CONFIG, LEVELS: LEVELS, rng: rng, drawTheme: drawTheme, levelLabel: levelLabel, cut: cut, cleanNames: cleanNames,
    createGame: createGame, turnOf: turnOf, current: current, isDone: isDone, addStroke: addStroke, undo: undo, extend: extend,
    toWork: toWork, validWork: validWork, validGame: validGame
  };
});

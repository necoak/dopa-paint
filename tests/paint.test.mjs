import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { render } from '../tools/build.mjs';

const E = createRequire(import.meta.url)('../src/engine.js');
const S = createRequire(import.meta.url)('../src/samples.js');
const C = E.CONFIG;
const line = { t: 'line', c: '#e23b32', w: 14, p: [0, 0, 10, 10] };
const game = (o = {}) => E.createGame({ names: ['あ', 'い', 'う'], per: 3, theme: { level: 'easy', text: 'ねこ' }, first: 0, ...o });

test('1画ごとに次の人へ回り、全員が同じ回数を描いて終わる', () => {
  let g = game({ first: 2 });
  const order = [];
  while (!E.isDone(g)) { order.push(E.current(g)); g = E.addStroke(g, line); }
  assert.deepEqual(order, [2, 0, 1, 2, 0, 1, 2, 0, 1]);
  assert.deepEqual(g.strokes.map((s) => s.n), order);
  assert.equal(E.addStroke(g, line), g, '終わったあとは増えない');
});

test('やりなおしは、いま描いた1画だけ', () => {
  let g = E.addStroke(E.addStroke(game(), line), line);
  g = E.undo(g);
  assert.equal(g.strokes.length, 1);
  assert.equal(E.current(g), 1);
  assert.equal(E.undo(g), g);
});

test('インクは決まった長さで切れ、近すぎる点は足さない', () => {
  const p = [];
  let left = E.extend(p, 0, 0, 100).left;
  assert.equal(E.extend(p, 1, 1, left).added, false);
  left = E.extend(p, 60, 0, left).left;
  assert.equal(left, 40);
  left = E.extend(p, 200, 0, left).left;
  assert.equal(left, 0);
  assert.deepEqual(p, [0, 0, 60, 0, 100, 0]);
});

test('お題：同じシードなら同じ。長さに収まり、子どもが読める字だけ', () => {
  for (const level of ['any', 'easy', 'normal', 'hard', 'wild']) {
    const a = E.rng(5), b = E.rng(5);
    for (let i = 0; i < 3000; i++) {
      const t = E.drawTheme(level, a, []);
      assert.deepEqual(t, E.drawTheme(level, b, []));
      assert.ok([...t.text].length <= C.themeMax, t.text);
      assert.match(t.text, /^[ぁ-んァ-ヶー「」]+$/, t.text);
    }
  }
});

test('見本：絵になるお題には必ず見本があり、使わない見本はない', () => {
  for (const n of E.SUBJECTS) assert.ok(S[n], n);
  for (const n of Object.keys(S)) assert.ok(E.SUBJECTS.includes(n), n);
  const r = E.rng(3);
  for (const [level, count] of [['easy', 1], ['normal', 1], ['hard', 1], ['wild', 1]]) {
    for (let i = 0; i < 300; i++) assert.equal(E.samplesFor(E.drawTheme(level, r, []), S).length, count);
  }
  // 前の版の描きかけは、2ひきのお題のことがある
  assert.deepEqual(E.samplesFor({ level: 'wild', text: 'ねことくまの「カラオケ」', who: ['ねこ', 'くま'] }, S), ['ねこ', 'くま']);
  assert.deepEqual(E.samplesFor({ level: 'own', text: 'ねこ' }, S), ['ねこ']);
  assert.deepEqual(E.samplesFor({ level: 'own', text: 'おにごっこ' }, S), []);
  assert.deepEqual(E.samplesFor({ level: 'easy', text: 'x', who: ['constructor', 3] }, S), []);
});

test('途中で完成にできて、つづきにも戻れる', () => {
  let g = game();
  assert.equal(E.finishEarly(g), g, '1画もないときは終われない');
  g = E.addStroke(E.addStroke(g, line), line);
  const end = E.finishEarly(g);
  assert.ok(E.isDone(end) && E.validGame(JSON.parse(JSON.stringify(end))));
  assert.equal(E.addStroke(end, line).strokes.length, 2, '終わったあとは足せない');
  assert.ok(E.validWork(E.toWork(end, 'x', 1)));
  assert.equal(E.awards(E.toWork(end, 'x', 1)).filter(Boolean).length, 3, '描いていない人にも賞');
  const again = E.reopen(end);
  assert.ok(!E.isDone(again));
  assert.equal(E.current(again), 2, '順番はそのまま');
});

test('最後まで描いたあとも、もう1まわりずつ足せる', () => {
  let g = game();
  while (!E.isDone(g)) g = E.addStroke(g, line);
  const more = E.reopen(g);
  assert.equal(more.total, g.total + 3);
  assert.equal(E.current(more), 0);
  assert.ok(!E.isDone(more) && E.validGame(JSON.parse(JSON.stringify(more))));
  const early = E.reopen(E.finishEarly(E.addStroke(more, line)));
  assert.equal(early.total, more.total, '途中で終えたあとの「つづき」では増えない');
  for (g = more; ; g = E.reopen(g)) {
    while (!E.isDone(g)) g = E.addStroke(g, line);
    if (!E.canReopen(g)) break;
  }
  assert.equal(g.per, C.strokes.max);
  assert.equal(E.reopen(g), g);
  assert.ok(E.validGame(g));
});

test('描く回数：「おまかせ」は、お題の見本の形が全部描けるだけある', () => {
  const r = E.rng(4), parts = (n) => S[n].filter((s) => s[0] !== 'b').length;
  for (const level of ['easy', 'normal', 'hard', 'wild']) for (let i = 0; i < 400; i++) {
    const t = E.drawTheme(level, r, []);
    for (let n = C.players.min; n <= C.players.max; n++) {
      const per = E.perFor(t, n, 0, S);
      assert.ok(per * n >= parts(t.who[0]) + C.need.spare, t.text);
      assert.ok(per >= 2 && per <= 12, `${t.text} ${n}人 ${per}回`);
    }
  }
  assert.ok(E.perFor({ text: 'ねこ' }, 3, 0, S) > E.perFor({ text: 'りんご' }, 3, 0, S));
  assert.equal(E.perFor({ text: 'ねこ' }, 3, 5, S), 5, '自分で選んだ回数はそのまま');
  assert.equal(E.perFor({ text: 'なんでも' }, 3, 0, S) * 3, C.need.free);
});

test('反応：見本に沿えば拍手、外れれば笑い、点は笑わない', () => {
  // 見本は y=500 の横線
  const probe = (x, y) => ({ dist: Math.abs(y - 500), inside: false });
  const s = (p, o = {}) => ({ ...line, p, ...o });
  assert.equal(E.judge(s([100, 510, 500, 490, 900, 505]), probe), 'good');
  assert.equal(E.judge(s([100, 900, 900, 1000]), probe), 'funny');
  assert.equal(E.judge(s([100, 500, 500, 500, 900, 900]), probe), 'oh');
  assert.equal(E.judge(s([100, 900]), probe), 'oh');
  assert.equal(E.judge(s([100, 100, 800, 100]), null), 'good', 'まっすぐ');
  const ring = (n) => Array.from({ length: 24 * n + 1 }, (_, i) => [500 + 150 * Math.cos(i / 24 * 2 * Math.PI), 500 + 150 * Math.sin(i / 24 * 2 * Math.PI)]).flat();
  assert.equal(E.judge(s(ring(1)), null), 'good', 'まる');
  assert.equal(E.judge(s(ring(3)), null), 'funny', 'ぐるぐる');
  for (const k of ['good', 'funny', 'oh']) for (const w of E.CHEERS[k]) assert.match(w, /^[ぁ-んァ-ヶー！？〜]+$/);
});

test('賞：全員に1つずつ、重ならない', () => {
  const r = E.rng(9);
  for (let k = 0; k < 200; k++) {
    const n = 2 + k % 5, names = Array.from({ length: n }, (_, i) => 'な' + i);
    const strokes = Array.from({ length: n * 3 }, (_, i) => ({ t: r() < 0.3 ? 'fill' : 'line', c: C.colors[Math.floor(r() * 5)], w: C.sizes[Math.floor(r() * 3)], n: i % n, p: Array.from({ length: 2 + 2 * Math.floor(r() * 8) }, () => Math.round(r() * 1000)) }));
    const a = E.awards({ names, strokes });
    assert.equal(a.length, n);
    assert.equal(new Set(a).size, n, a.join('、'));
    for (const t of a) assert.match(t, /^[ぁ-んァ-ヶー ]+$/);
  }
});

test('お題：最近出たものは続けて出ない', () => {
  const r = E.rng(1), recent = [];
  for (let i = 0; i < 300; i++) {
    const t = E.drawTheme('easy', r, recent.slice(-C.recentThemes)).text;
    assert.ok(!recent.slice(-C.recentThemes).includes(t));
    recent.push(t);
  }
});

test('名前：空ならおまかせの名前、長ければ切る', () => {
  assert.deepEqual(E.cleanNames(['  ', 'あいうえおかきくけこ'], 3), ['あか', 'あいうえおかきく', 'きいろ']);
});

test('保存したものを読み直せて、壊れたものは受けつけない', () => {
  let g = game();
  g = E.addStroke(g, line);
  assert.ok(E.validGame(JSON.parse(JSON.stringify(g))));
  assert.ok(!E.validGame({ ...g, first: 9 }));
  // 前の版の描きかけ（ひとり8回）も読める
  assert.ok(E.validGame({ ...g, per: 8, total: g.names.length * 8 }));
  while (!E.isDone(g)) g = E.addStroke(g, line);
  const w = JSON.parse(JSON.stringify(E.toWork(g, 'x', 1)));
  assert.ok(E.validWork(w));
  for (const bad of [null, {}, { ...w, names: [] }, { ...w, strokes: [{ ...line, n: 7 }] }, { ...w, strokes: [{ ...line, n: 0, c: 'url(x)' }] }, { ...w, strokes: [{ ...line, n: 0, p: [1, null] }] }]) assert.ok(!E.validWork(bad));
});

test('dist はソースから作り直したものと同じで、外部への参照がなく、版の目印がある', () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.equal(html, render(), 'node tools/build.mjs を回してからコミットする');
  assert.match(html, /^<!DOCTYPE html>/);
  assert.doesNotMatch(html, /https?:\/\/|\b(src|href)\s*=\s*["']\/\/|@import|\burl\(|\bfetch\(|XMLHttpRequest|WebSocket/i);
  assert.ok(html.includes(`<meta name="dopa-version" content="${C.version}">`));
});

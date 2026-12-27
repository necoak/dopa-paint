// 音は全部その場で合成する（外部のファイルなし）。最初に触るまでは鳴らない。
(function () {
  'use strict';
  var ctx = null, scratch = null, on = true;
  function ready() {
    if (!on) return null;
    try {
      if (!ctx) {
        var A = window.AudioContext || window.webkitAudioContext;
        if (!A) return null;
        ctx = new A();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (e) { return null; }
  }
  function tone(f, at, len, vol, type) {
    var a = ready(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
    o.type = type || 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + len + 0.02);
  }
  // クレヨンのこすれる音。動かした速さで大きさが変わる
  function drawStart() {
    var a = ready(); if (!a) return;
    drawEnd();
    var len = a.sampleRate, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0), i;
    for (i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf; src.loop = true; f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.8; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(a.destination); src.start();
    scratch = { src: src, g: g };
  }
  function drawMove(dist) {
    if (!scratch || !ctx) return;
    var g = scratch.g.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(Math.min(0.09, 0.012 + dist / 900), t, 0.02); g.setTargetAtTime(0, t + 0.07, 0.04);
  }
  function drawEnd() {
    if (!scratch) return;
    try { scratch.src.stop(); } catch (e) { /* もう止まっている */ }
    scratch = null;
  }
  var noiseBuf = null;
  function noise(a) {
    if (noiseBuf && noiseBuf.sampleRate === a.sampleRate) return noiseBuf;
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
    for (var d = noiseBuf.getChannelData(0), i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function burst(a, t, len, freq, q, vol) {
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = noise(a); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(t, Math.random() * 0.8); s.stop(t + len + 0.02);
  }
  // 拍手：手をたたく短い音を、少しずつずらして重ねる
  function clap(a, sec, people) {
    for (var p = 0; p < people; p++) {
      for (var t = Math.random() * 0.12, gap = 0.12 + Math.random() * 0.06; t < sec; t += gap * (0.85 + Math.random() * 0.3)) {
        burst(a, a.currentTime + t, 0.05, 1000 + Math.random() * 900, 1.4, 1.1 * (t > sec * 0.7 ? (sec - t) / (sec * 0.3) + 0.05 : 1));
      }
    }
  }
  // 声：のこぎり波を「あ」や「お」の口の形（2つの山）に通す
  function voice(a, at, len, from, to, mouth, vol) {
    var t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(from, t); o.frequency.linearRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.03, len / 4)); g.gain.setTargetAtTime(0, t + len * 0.55, len * 0.16);
    mouth.forEach(function (hz, i) {
      var f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 5;
      var k = a.createGain(); k.gain.value = i ? 0.6 : 1;
      o.connect(f); f.connect(k); k.connect(g);
    });
    g.connect(a.destination); o.start(t); o.stop(t + len + 0.1);
  }
  function laugh(a, times) {
    [[210, 0], [290, 0.05], [360, 0.1]].forEach(function (p) {
      for (var i = 0; i < times; i++) {
        var at = p[1] + i * 0.16, f = p[0] * (1.12 - i * 0.06);
        burst(a, a.currentTime + at, 0.05, 1600, 0.7, 0.05);
        voice(a, at + 0.02, 0.12, f * 1.08, f * 0.92, [850, 1350], 0.3);
      }
    });
  }
  function ooh(a) { [175, 220, 277, 330].forEach(function (f, i) { voice(a, i * 0.02, 0.75, f * 0.92, f * 1.1, [430, 820], 0.22); }); }

  Dopa.sound = {
    // 1画ごとの反応。big は観客が顔を出したとき。ふだんは短く
    react: function (kind, big) {
      var a = ready(); if (!a) return;
      if (kind === 'good') clap(a, big ? 0.9 : 0.4, big ? 5 : 3);
      else if (kind === 'funny') laugh(a, big ? 5 : 2);
      else if (big) ooh(a);
      else tone(660, 0, 0.12, 0.08);
    },
    drum: function (sec) {
      var a = ready(); if (!a) return;
      for (var t = 0; t < sec; t += 0.045) burst(a, a.currentTime + t, 0.07, 210, 0.9, 0.45 + 0.75 * t / sec);
      burst(a, a.currentTime + sec, 0.9, 5200, 0.5, 0.3);
    },
    // じゃーん、と会場の拍手
    finale: function () {
      var a = ready(); if (!a) return;
      [262, 330, 392, 523, 659].forEach(function (f) { tone(f, 0, 1.4, 0.08, 'sawtooth'); });
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.5 + i * 0.12, 0.5, 0.12); });
      clap(a, 3.6, 8);
    },
    award: function (i) { tone(659 + i * 60, 0, 0.14, 0.1); tone(988 + i * 60, 0.08, 0.3, 0.1); },
    set: function (v) { on = v; if (!v) drawEnd(); },
    drawStart: drawStart, drawMove: drawMove, drawEnd: drawEnd,
    turn: function (i) { var f = [523, 587, 659, 698, 784, 880][i % 6]; tone(f, 0, 0.16, 0.13); tone(f * 1.5, 0.08, 0.24, 0.1); },
    empty: function () { tone(220, 0, 0.16, 0.12, 'square'); },
    theme: function () { [392, 523, 659].forEach(function (f, i) { tone(f, i * 0.09, 0.3, 0.12); }); }
  };
})();

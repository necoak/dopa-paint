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
  Dopa.sound = {
    set: function (v) { on = v; if (!v) drawEnd(); },
    drawStart: drawStart, drawMove: drawMove, drawEnd: drawEnd,
    turn: function (i) { var f = [523, 587, 659, 698, 784, 880][i % 6]; tone(f, 0, 0.16, 0.13); tone(f * 1.5, 0.08, 0.24, 0.1); },
    empty: function () { tone(220, 0, 0.16, 0.12, 'square'); },
    theme: function () { [392, 523, 659].forEach(function (f, i) { tone(f, i * 0.09, 0.3, 0.12); }); },
    done: function () { [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) { tone(f, i * 0.13, 0.42, 0.14); }); }
  };
})();

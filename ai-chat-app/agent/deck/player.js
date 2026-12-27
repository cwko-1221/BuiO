// Runs inside a finished web presentation: moving about, the pen, and what pupils and teachers can
// touch on a slide. It is given nothing from outside and asks for nothing.
(function () {
  'use strict';
  var W = 1920, H = 1080, T = window.DECK, stage = document.getElementById('stage'), slides = [].slice.call(stage.querySelectorAll('.slide')), at = 0, scale = 1;
  var $ = function (id) { return document.getElementById(id); }, all = function (node, what) { return [].slice.call(node.querySelectorAll(what)); };
  function size() { scale = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = 'translate(' + (innerWidth - W * scale) / 2 + 'px,' + (innerHeight - H * scale) / 2 + 'px) scale(' + scale + ')'; }
  addEventListener('resize', size); size();
  // A frame may have no size yet when this runs, and not every browser says when it gets one.
  if (window.ResizeObserver) new ResizeObserver(size).observe(document.documentElement);
  ['load', 'pageshow', 'focus'].forEach(function (name) { addEventListener(name, size); }); document.addEventListener('visibilitychange', size);

  // ---------------------------------------------------------------- moving about
  var arrival, leaving;
  function go(n, back) {
    n = Math.max(0, Math.min(slides.length - 1, n));
    clearTimeout(arrival); clearTimeout(leaving);
    slides.forEach(function (slide, i) { slide.classList.toggle('near', i === at || i === n); });
    slides[at].classList.remove('on', 'there'); void slides[n].offsetWidth;
    at = n; slides[at].classList.add('on');
    leaving = setTimeout(function () { slides.forEach(function (slide, i) { if (i !== at) slide.classList.remove('near'); }); }, 450);
    arrival = setTimeout(function () { slides[at].classList.add('there'); }, 2200);
    if (back) all(slides[at], '.steps li').forEach(function (item) { item.classList.add('shown'); });
    else { var first = slides[at].querySelector('.steps li'); if (first) first.classList.add('shown'); }
    $('count').textContent = (at + 1) + ' / ' + slides.length; $('line').style.width = (at + 1) / slides.length * 100 + '%';
    wipe(); count(slides[at]);
    if (window.onslide) window.onslide(at);
  }
  function next() { var hidden = slides[at].querySelector('.steps li:not(.shown)'); if (hidden) hidden.classList.add('shown'); else if (at < slides.length - 1) go(at + 1); }
  function back() { if (at) go(at - 1, true); }
  $('next').onclick = next; $('back').onclick = back;
  addEventListener('keydown', function (event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.tagName === 'TEXTAREA') return;
    var key = event.key, on = document.activeElement, press = on && on.tagName === 'BUTTON';
    if (key === 'ArrowRight' || key === 'PageDown' || key === 'ArrowDown' || (key === ' ' && !press)) next();
    else if (key === 'ArrowLeft' || key === 'PageUp' || key === 'ArrowUp') back();
    else if (key === 'Home') go(0); else if (key === 'End') go(slides.length - 1);
    else if (key === 'f' || key === 'F') full(); else if (key === 'p' || key === 'P') pen(); else if (key === 'o' || key === 'O') overview();
    else if (key === 'Escape' && !$('all').hidden) overview(); else return;
    event.preventDefault();
  });
  var from = null;
  stage.addEventListener('pointerdown', function (event) { from = event.target.closest('button,textarea,#ink') ? null : [event.clientX, event.clientY]; });
  addEventListener('pointerup', function (event) { if (!from) return; var x = event.clientX - from[0], y = event.clientY - from[1]; from = null; if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 1.6) { if (x < 0) next(); else back(); } });
  function full() { var node = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else if (node.requestFullscreen) node.requestFullscreen().catch(function () {}); }
  if (!document.fullscreenEnabled) $('full').hidden = true; else $('full').onclick = full;
  function overview() {
    var list = $('all');
    list.hidden = !list.hidden;
    if (list.hidden) return;
    list.innerHTML = '';
    slides.forEach(function (slide, i) { var button = document.createElement('button'), small = document.createElement('small'); small.textContent = i + 1; button.append(small, slide.getAttribute('aria-label')); if (i === at) button.setAttribute('aria-current', 'true'); button.onclick = function () { list.hidden = true; go(i); }; list.append(button); });
    list.querySelector('[aria-current]').focus();
  }
  $('grid').onclick = overview;
  var rest; function wake() { document.body.classList.remove('idle'); clearTimeout(rest); rest = setTimeout(function () { document.body.classList.add('idle'); }, 3500); }
  ['pointermove', 'pointerdown', 'keydown'].forEach(function (name) { addEventListener(name, wake, { passive: true }); }); wake();

  // ---------------------------------------------------------------- the pen
  var ink = $('ink'), draw = null, last = null;
  function pen() { var on = document.body.classList.toggle('pen'); $('pen').setAttribute('aria-pressed', String(on)); }
  function wipe() { if (draw) draw.clearRect(0, 0, W, H); }
  function place(event) { var box = stage.getBoundingClientRect(); return [(event.clientX - box.left) / scale, (event.clientY - box.top) / scale]; }
  ink.addEventListener('pointerdown', function (event) { if (!draw) { ink.width = W; ink.height = H; draw = ink.getContext('2d'); draw.lineCap = draw.lineJoin = 'round'; draw.lineWidth = 9; draw.strokeStyle = '#e8392f'; } ink.setPointerCapture(event.pointerId); last = place(event); });
  ink.addEventListener('pointermove', function (event) { if (!last) return; var to = place(event); draw.beginPath(); draw.moveTo(last[0], last[1]); draw.lineTo(to[0], to[1]); draw.stroke(); last = to; });
  ['pointerup', 'pointercancel'].forEach(function (name) { ink.addEventListener(name, function () { last = null; }); });
  $('pen').onclick = pen; ink.addEventListener('dblclick', wipe);

  // ---------------------------------------------------------------- praise, sounds, numbers that run up
  var quiet = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function cheer(slide) {
    if (quiet) return;
    var box = document.createElement('div'), looks = getComputedStyle(slide); box.className = 'confetti';
    for (var i = 0; i < 90; i++) { var bit = document.createElement('i'); bit.style.cssText = 'left:' + Math.random() * 100 + '%;background:' + looks.getPropertyValue('--c' + (i % 5 + 1)) + ';--x:' + (Math.random() * 400 - 200) + 'px;--r:' + Math.random() * 1400 + 'deg;--s:' + (1.6 + Math.random() * 1.6) + 's;animation-delay:' + Math.random() * 0.4 + 's'; box.append(bit); }
    slide.append(box); setTimeout(function () { box.remove(); }, 3800);
  }
  var sound = null;
  function wakeSound() { try { sound = sound || new (window.AudioContext || window.webkitAudioContext)(); if (sound.state === 'suspended') sound.resume(); } catch (error) { sound = null; } }
  function ring() { if (!sound) return; [0, 0.35, 0.7].forEach(function (later) { var tone = sound.createOscillator(), loud = sound.createGain(), when = sound.currentTime + later; tone.frequency.value = 880; loud.gain.setValueAtTime(0.25, when); loud.gain.exponentialRampToValueAtTime(0.001, when + 0.3); tone.connect(loud).connect(sound.destination); tone.start(when); tone.stop(when + 0.32); }); }
  function count(slide) {
    all(slide, '[data-count]').forEach(function (node) {
      var text = node.dataset.count, found = /\d[\d,]*(?:\.\d+)?/.exec(text);
      if (!found || quiet || node.dataset.ran) return;
      node.dataset.ran = '1';
      var to = Number(found[0].replace(/,/g, '')), places = (found[0].split('.')[1] || '').length, commas = /,/.test(found[0]), start = performance.now();
      (function tick(now) { var part = Math.min(1, Math.max(0, now - start) / 1100), value = (to * (1 - Math.pow(1 - part, 3))).toFixed(places); node.textContent = part === 1 ? text : text.slice(0, found.index) + (commas ? Number(value).toLocaleString('en') : value) + text.slice(found.index + found[0].length); if (part < 1) requestAnimationFrame(tick); }(start));
    });
  }

  // ---------------------------------------------------------------- what can be touched
  function shake(node) { node.classList.remove('no-go'); void node.offsetWidth; node.classList.add('no-go'); }
  var play = {
    cards: function (slide) { all(slide, '.flip').forEach(function (card) { card.onclick = function () { slide.classList.add('started'); card.setAttribute('aria-pressed', String(card.classList.toggle('open'))); }; }); },
    quiz: function (slide) {
      var right = Number(slide.dataset.answer);
      all(slide, '.option').forEach(function (option, i) { option.onclick = function () { if (slide.classList.contains('done')) return; slide.classList.add('started'); if (i === right) { option.classList.add('right'); slide.classList.add('done'); cheer(slide); } else option.classList.add('wrong'); }; });
    },
    fill: function (slide) { var gaps = all(slide, '.gap'); gaps.forEach(function (gap) { gap.onclick = function () { slide.classList.add('started'); gap.classList.add('open'); if (gaps.every(function (item) { return item.classList.contains('open'); })) cheer(slide); }; }); },
    match: function (slide) {
      var held = null, chips = all(slide, '.chip'), left = chips.length / 2;
      chips.forEach(function (chip) { chip.onclick = function () {
        if (chip.classList.contains('set')) return;
        slide.classList.add('started');
        if (!held || held === chip || held.dataset.side === chip.dataset.side) { if (held) held.classList.remove('held'); held = held === chip ? null : chip; if (held) held.classList.add('held'); return; }
        held.classList.remove('held');
        if (held.dataset.pair === chip.dataset.pair) { [held, chip].forEach(function (item) { item.classList.add('set'); }); if (!--left) cheer(slide); } else { shake(held); shake(chip); }
        held = null;
      }; });
    },
    order: function (slide) {
      var chips = all(slide, '.chip'), slots = all(slide, '.slots li'), done = 0;
      chips.forEach(function (chip) { chip.onclick = function () { slide.classList.add('started'); if (Number(chip.dataset.n) !== done) { shake(chip); return; } var slot = slots[done++]; slot.lastElementChild.innerHTML = chip.innerHTML; slot.classList.add('set'); chip.style.visibility = 'hidden'; if (done === slots.length) { cheer(slide); slide.classList.add('done'); } }; });
    },
    sort: function (slide) {
      var chips = all(slide, '.chip'), groups = all(slide, '.group'), held = null, left = chips.length;
      function put(chip, group) {
        slide.classList.add('started');
        if (chip.dataset.g !== group.dataset.g) { shake(chip); return; }
        chip.classList.add('set'); chip.classList.remove('held'); chip.style.cssText = group.getAttribute('style'); group.lastElementChild.append(chip); held = null;
        if (!--left) cheer(slide);
      }
      function under(event) { return groups.filter(function (group) { var box = group.getBoundingClientRect(); return event.clientX > box.left && event.clientX < box.right && event.clientY > box.top && event.clientY < box.bottom; })[0]; }
      chips.forEach(function (chip) {
        var start = null, moved = false;
        chip.onpointerdown = function (event) { if (chip.classList.contains('set')) return; start = [event.clientX, event.clientY]; moved = false; chip.setPointerCapture(event.pointerId); };
        chip.onpointermove = function (event) { if (!start) return; var x = event.clientX - start[0], y = event.clientY - start[1]; if (!moved && Math.abs(x) + Math.abs(y) < 9) return; moved = true; chip.classList.add('drag'); chip.style.transform = 'translate(' + x / scale + 'px,' + y / scale + 'px) scale(1.06)'; var over = under(event); groups.forEach(function (group) { group.classList.toggle('near', group === over); }); };
        chip.onpointerup = chip.onpointercancel = function (event) { if (!start) return; start = null; chip.classList.remove('drag'); chip.style.transform = ''; groups.forEach(function (group) { group.classList.remove('near'); }); if (moved && event.type === 'pointerup') { var over = under(event); if (over) put(chip, over); } };
        chip.onclick = function (event) { event.stopPropagation(); if (moved || chip.classList.contains('set')) return; if (held) held.classList.remove('held'); held = held === chip ? null : chip; if (held) held.classList.add('held'); };
      });
      groups.forEach(function (group) { group.onclick = function () { if (held) put(held, group); }; });
    },
    timer: function (slide) {
      var whole = Number(slide.dataset.seconds), left = whole, until = 0, run = null, shown = slide.querySelector('.dial b'), dial = slide.querySelector('.dial'), start = slide.querySelector('[data-act=start]');
      function show() { shown.textContent = Math.floor(left / 60) + ':' + ('0' + Math.floor(left % 60)).slice(-2); dial.style.setProperty('--left', left / whole); start.textContent = run ? T.pause : T.start; }
      function stop() { clearInterval(run); run = null; }
      start.onclick = function () { wakeSound(); slide.classList.remove('up'); if (run) { stop(); show(); return; } if (left <= 0) left = whole; until = Date.now() + left * 1000; run = setInterval(function () { left = Math.max(0, Math.ceil((until - Date.now()) / 1000)); if (!left) { stop(); slide.classList.add('up'); ring(); } show(); }, 200); show(); };
      slide.querySelector('[data-act=more]').onclick = function () { left += 60; whole = Math.max(whole, left); until += 60000; show(); };
      slide.querySelector('[data-act=again]').onclick = function () { stop(); whole = left = Number(slide.dataset.seconds); slide.classList.remove('up'); show(); };
      show();
    },
    wheel: function (slide) {
      var disc = slide.querySelector('.disc svg'), names = JSON.parse(slide.dataset.items), pick = slide.querySelector('.pick'), turn = 0, busy = false;
      slide.querySelector('[data-act=spin]').onclick = function () { if (busy) return; busy = true; var n = Math.floor(Math.random() * names.length), each = 360 / names.length, to = 360 - (n + 0.5) * each; turn += 1800 + ((to - turn % 360) + 360) % 360; disc.style.transform = 'rotate(' + turn + 'deg)'; pick.textContent = '…'; setTimeout(function () { busy = false; pick.textContent = names[n]; cheer(slide); }, quiet ? 50 : 4300); };
    }
  };
  slides.forEach(function (slide) {
    var kind = slide.dataset.kind, main = slide.querySelector('main'), again = slide.querySelector('.redo');
    if (!play[kind]) return;
    if (again) { var fresh = null; again.onclick = function () { main.innerHTML = fresh; slide.classList.remove('started', 'done'); play[kind](slide); }; setTimeout(function () { fresh = main.innerHTML; }, 0); }
    play[kind](slide);
  });
  (document.fonts && document.fonts.ready || Promise.resolve()).then(function () { stage.classList.add('fitting'); slides.forEach(fit); stage.classList.remove('fitting'); document.documentElement.dataset.ready = '1'; });
  // For the platform's editor (edit.js), which is not in the file a teacher downloads.
  window.PLAYER = { slides: slides, go: go, at: function () { return at; }, scale: function () { return scale; } };
  go(Number((/^#(\d+)$/.exec(location.hash) || [])[1] || 1) - 1);
}());

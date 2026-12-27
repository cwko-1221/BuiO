// Lets a teacher change the words where they stand. The platform adds this to the page it plays; the
// downloaded file is without it. Nothing is kept here: every change is told to the page around the frame.
(function () {
  'use strict';
  var P = window.PLAYER, on = false, deck = [], box = null, done = null;
  function tell(message) { parent.postMessage(message, '*'); }
  function read(slide, at) { var value = at.split('.').reduce(function (now, key) { return now === undefined || now === null ? undefined : now[key]; }, deck[slide]); return Array.isArray(value) ? value.join('\n') : value === undefined || value === null ? '' : String(value); }
  function write(slide, at, value) { var keys = at.split('.'), last = keys.pop(), node = keys.reduce(function (now, key) { return now[key]; }, deck[slide]); node[last] = Array.isArray(node[last]) ? value.split('\n') : value; }
  function plain(at, value) { return at === 'minutes' ? Math.floor(value) + ':' + ('0' + Math.round(value % 1 * 60)).slice(-2) : at === 'items' ? '？' : value.replace(/\*\*(.+?)\*\*/g, '$1'); }
  /** Bullet numbers stand in the same box as the words of a point. */
  function show(node, text) { if (node.matches('.points li')) node.lastElementChild.textContent = text; else node.textContent = text; }
  function open(node) {
    var slide = P.at(), at = node.dataset.e, old = read(slide, at), place = node.getBoundingClientRect(), many = at === 'items', looks = getComputedStyle(node);
    if (at === 'explain' && !old) old = '';
    box = document.createElement('textarea'); box.id = 'type'; box.value = old; box.maxLength = many ? 1200 : 300;
    box.style.fontSize = Math.max(16, Math.min(44, parseFloat(looks.fontSize) * P.scale())) + 'px';
    var wide = Math.min(innerWidth - 16, Math.max(180, place.width + 24)), high = Math.min(innerHeight - 16, Math.max(many ? 260 : 52, place.height + 20));
    box.style.width = wide + 'px'; box.style.height = high + 'px'; box.style.left = Math.max(8, Math.min(innerWidth - wide - 8, place.left - 12)) + 'px'; box.style.top = Math.max(8, Math.min(innerHeight - high - 8, place.top - 10)) + 'px';
    done = function (keep) {
      var mine = box, value = mine.value.replace(/\r/g, '').split('\n').map(function (line) { return line.trim(); }).join(many ? '\n' : ' ').trim();
      done = null; box = null; mine.remove();
      if (!keep || value === old) return;
      if (at === 'minutes' && !(Number(value) > 0 && Number(value) <= 60)) return;
      write(slide, at, value); node.classList.add('changed'); show(node, plain(at, value)); fit(P.slides[slide]);
      tell({ deck: 'change', slide: slide, at: at, value: value });
    };
    box.onblur = function () { if (done) done(true); };
    box.onkeydown = function (event) { event.stopPropagation(); if (event.isComposing) return; if (event.key === 'Escape') { event.preventDefault(); done(false); } else if (event.key === 'Enter' && !many) { event.preventDefault(); done(true); } };
    document.body.append(box); box.focus(); box.select();
  }
  function answer(slide, option) {
    var options = [].slice.call(slide.querySelectorAll('.option')), n = options.indexOf(option);
    if (option.classList.contains('answer')) return;
    options.forEach(function (item) { item.classList.toggle('answer', item === option); });
    tell({ deck: 'change', slide: P.at(), at: 'answer', value: String(n) });
  }
  document.addEventListener('click', function (event) {
    if (!on || event.target.closest('#bar,#all,#type')) return;
    event.preventDefault(); event.stopPropagation();
    if (done) done(true);
    var option = event.target.closest('.option'), node = event.target.closest('[data-e]');
    if (option && event.target.closest('.no')) answer(P.slides[P.at()], option);
    else if (option) open(option.querySelector('[data-e]'));
    else if (node) open(node);
  }, true);
  // The games stand still while their words are changed.
  ['pointerdown', 'pointermove', 'pointerup'].forEach(function (name) { document.addEventListener(name, function (event) { if (on && !event.target.closest('#bar,#all,#type')) event.stopPropagation(); }, true); });
  function edit(slides) {
    on = true; deck = slides; document.body.classList.remove('pen'); document.body.classList.add('editing');
    P.slides.forEach(function (slide) { var right = slide.querySelectorAll('.option')[Number(slide.dataset.answer)]; if (right) right.classList.add('answer'); var items = slide.querySelector('.pick'); if (items) items.textContent = '？'; });
    [].slice.call(document.querySelectorAll('[data-count]')).forEach(function (node) { node.dataset.ran = '1'; node.textContent = node.dataset.count; });
  }
  addEventListener('message', function (event) {
    var said = event.data;
    if (event.source !== parent || !said) return;
    if (said.deck === 'go') { document.body.classList.add('still'); P.go(Number(said.n) || 0); setTimeout(function () { document.body.classList.remove('still'); }, 60); } else if (said.deck === 'edit' && Array.isArray(said.slides)) edit(said.slides); else if (said.deck === 'finish') { if (done) done(true); tell({ deck: 'finished' }); }
  });
  // Pages made before the player watched its own size.
  if (window.ResizeObserver) new ResizeObserver(function () { dispatchEvent(new Event('resize')); }).observe(document.documentElement);
  function here(n) { if (done) done(true); tell({ deck: 'at', n: n, kind: P.slides[n].dataset.kind }); }
  window.onslide = here;
  document.fonts.ready.then(function () { tell({ deck: 'ready' }); here(P.at()); });
}());

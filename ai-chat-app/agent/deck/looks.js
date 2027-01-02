// The page of looks inside the platform: draws each to size and says which one was pressed.
(function () {
  'use strict';
  var tiles = [].slice.call(document.querySelectorAll('.tile')), looks = [].slice.call(document.querySelectorAll('.look'));
  function size() { tiles.forEach(function (tile) { tile.firstElementChild.style.transform = 'scale(' + tile.clientWidth / 1920 + ')'; }); }
  addEventListener('resize', size); size();
  looks.forEach(function (look) { look.onclick = function () { looks.forEach(function (item) { item.setAttribute('aria-pressed', String(item === look)); }); parent.postMessage({ deck: 'style', style: look.dataset.style }, '*'); }; });
  addEventListener('message', function (event) { if (event.source !== parent || !event.data || event.data.deck !== 'names') return; looks.forEach(function (look) { look.lastElementChild.textContent = String(event.data.names[look.dataset.style] || ''); }); });
  document.fonts.ready.then(function () { tiles.forEach(function (tile) { fit(tile.firstElementChild); }); document.documentElement.dataset.ready = '1'; parent.postMessage({ deck: 'ready' }, '*'); });
}());

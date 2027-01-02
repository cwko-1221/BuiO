// Makes the words of one slide smaller until everything on it fits.
function fit(slide) {
  var main = slide.querySelector('main'), head = slide.querySelector('h1,h2'), t = 1, k = 1;
  slide.style.removeProperty('--t'); slide.style.removeProperty('--k'); delete slide.dataset.over;
  if (head) while (t > 0.45 && (head.scrollWidth > head.clientWidth + 2 || head.offsetHeight > (slide.matches('.big') ? 480 : 200))) slide.style.setProperty('--t', t -= 0.05);
  function over() {
    if (main.scrollHeight > main.clientHeight + 2 || main.scrollWidth > main.clientWidth + 2) return true;
    var bad = [].slice.call(main.querySelectorAll('.flip>span,.option,.chip,.group,.steps li,.two>div,.numbers>div,.fill,.sheet,.points li')).filter(function (box) { return box.scrollHeight > box.clientHeight + 3 || box.scrollWidth > box.clientWidth + 3; })[0];
    return bad ? bad.className || bad.tagName : false;
  }
  while (k > 0.42 && over()) slide.style.setProperty('--k', k -= 0.04);
  slide.dataset.fit = k.toFixed(2);
  var out = over();
  if (out) slide.dataset.over = out === true ? 'main' : out;
}

import * as THREE from 'three';

// Browser text stays crisp at any render resolution and camera angle.
// Pointer events pass through to the original 3D interaction surfaces.
export class ScreenLabels {
  constructor(renderer) {
    this.renderer = renderer;
    this.point = new THREE.Vector3();
    this.projected = new THREE.Vector3();
    this.entries = [];
    this.boards = []; // lit panels in the scene that carry a reading
    this.layer = document.createElement('div');
    this.layer.className = 'science-apparatus-label-layer';
    this.layer.setAttribute('aria-label', window.BuiI18n?.pick?.('器材名稱', 'Apparatus labels') || '器材名稱');
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('aria-hidden', 'true');
    this.layer.append(this.svg);
    document.body.append(this.layer);
    // The page's panels are measured again when one opens or closes, and a few times a second while they glide.
    this.observer = new MutationObserver(() => { this.panels = null; });
    const page = document.querySelector('#labScreen');
    if (page) this.observer.observe(page, { subtree: true, attributes: true, attributeFilter: ['hidden', 'class'], childList: true });
    // Names are measured again once their typeface has arrived.
    document.fonts?.ready.then(() => { for (const entry of this.entries) entry.size = null; this.key = ''; });
  }

  setEntries(entries) {
    this.clear();
    this.renderer.experimentRoot?.traverse((object) => {
      if (!object.isSprite || !object.userData.setText) return;
      object.renderOrder = 60; // a light beam or steam in front of it does not cross the figures
      this.boards.push({ object, scale: object.scale.clone() });
    });
    this.boards.sort((a, b) => b.scale.x - a.scale.x);
    this.entries = entries.map(({ entity, point, fixed, overlay }) => {
      const anchor = point.clone();
      const host = fixed ? this.renderer.experimentRoot : entity.object;
      host.worldToLocal(anchor);
      // Where the thing stands now, for a name that goes with it when it is picked up.
      const start = entity.object.getWorldPosition(new THREE.Vector3());
      const box = new THREE.Box3().setFromObject(entity.object);
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(start));
      const node = document.createElement('div');
      node.className = 'science-apparatus-label' + (overlay ? ' science-apparatus-label--card' : '');
      node.dataset.entity = entity.id;
      node.textContent = entity.label;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      line.hidden = Boolean(overlay);
      this.svg.append(line);
      this.layer.append(node);
      let named = false; // carries its own reading with its name on it
      entity.object.traverse((part) => { named ||= part.isSprite && Boolean(part.userData.setText); });
      return { entity, host, anchor, node, line, overlay, fixed, start, corners, named };
    });
    this.update();
  }

  /** A reading keeps clear of the page's own panels and of the other readings. */
  #placeBoards(width, height, obstacles, overlap) {
    const camera = this.renderer.camera;
    const placed = [];
    for (const { object, scale } of this.boards) {
      let shown = true;
      for (let node = object; node; node = node.parent) shown &&= node.visible;
      if (!shown) continue;
      object.getWorldPosition(this.point);
      const depth = -this.projected.copy(this.point).applyMatrix4(camera.matrixWorldInverse).z;
      if (depth <= 0) continue;
      const unit = camera.projectionMatrix.elements[5] * height / 2 / depth;
      this.projected.copy(this.point).project(camera);
      const x = (this.projected.x * .5 + .5) * width;
      const y = (-this.projected.y * .5 + .5) * height;
      // The letters come out at 14 pixels, however long the words are.
      const largest = THREE.MathUtils.clamp(14 / (object.userData.letters * scale.y * unit), 1, 3);
      let w, h, at, best;
      // As large as reads well; smaller only where that finds no room.
      for (let size = largest; ; size -= .1) {
        w = scale.x * unit * size;
        h = scale.y * unit * size;
        at = (dx, dy) => ({ left: x + dx - w / 2, right: x + dx + w / 2, top: y + dy - h / 2, bottom: y + dy + h / 2 });
        const free = (box) => box.left >= 6 && box.right <= width - 6 && box.top >= 6 && box.bottom <= height - 6
          && !obstacles.some((other) => overlap(box, other)) && !placed.some((other) => overlap(box, other));
        best = { dx: 0, dy: 0, far: Infinity };
        if (free(at(0, 0))) best.far = 0;
        else {
          // The nearest free place always touches something: the edge of a panel, of another reading or of the screen.
          const around = [...obstacles, ...placed];
          const across = [0, 6 + w / 2 - x, width - 6 - w / 2 - x, ...around.flatMap((other) => [other.left - 6.5 - w / 2 - x, other.right + 6.5 + w / 2 - x])];
          const down = [0, 6 + h / 2 - y, height - 6 - h / 2 - y, ...around.flatMap((other) => [other.top - 5.5 - h / 2 - y, other.bottom + 5.5 + h / 2 - y])];
          for (const dy of down) for (const dx of across) {
            const far = Math.hypot(dx, dy * 1.2);
            if (far < best.far && free(at(dx, dy))) best = { dx, dy, far };
          }
        }
        if (best.far < Infinity || size - .1 < Math.min(.8, largest)) { object.scale.set(scale.x * size, scale.y * size, 1); break; }
      }
      object.center.set(.5 - best.dx / w, .5 + best.dy / h);
      placed.push({ ...at(best.dx, best.dy), letters: Math.round(h * object.userData.letters * 10) / 10, text: object.userData.text.split('|#')[0] });
    }
    return placed;
  }

  /** The part of the screen a thing takes up. */
  #outline({ entity, corners }, width, height) {
    const at = entity.object.getWorldPosition(new THREE.Vector3()), box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const corner of corners) {
      this.projected.copy(corner).add(at).project(this.renderer.camera);
      const x = (this.projected.x * .5 + .5) * width, y = (-this.projected.y * .5 + .5) * height;
      box.left = Math.min(box.left, x); box.right = Math.max(box.right, x); box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y);
    }
    return box;
  }

  /** The page's own panels, which nothing may cover. */
  #readPanels() {
    const now = performance.now();
    if (this.panels && now - this.panels.at < 150) return this.panels;
    const { width, height } = this.renderer.canvas.getBoundingClientRect();
    if (this.panels?.width !== width || this.panels?.height !== height) for (const entry of this.entries) entry.size = null;
    this.panels = {
      at: now, width, height,
      top: (document.querySelector('#topbar')?.getBoundingClientRect().bottom || 0) + 8,
      asking: Boolean(document.querySelector('.record-panel:not([hidden])')),
      obstacles: this.#interface(width, height),
    };
    return this.panels;
  }

  /** Everything of the page itself that can be seen over the bench: no list to keep up to date. */
  #interface(width, height) {
    const found = [];
    const look = (node) => {
      if (node === this.layer || node === this.renderer.canvas || node.id === 'interactionLabel' || !(node instanceof Element) || node.matches('script, style, template')) return;
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < .05) return;
      const rect = node.getBoundingClientRect();
      const clear = (colour) => colour === 'transparent' || /[,/] ?0\)$/.test(colour);
      const drawn = style.backgroundImage !== 'none' || !clear(style.backgroundColor) || parseFloat(style.borderTopWidth) > 0 && !clear(style.borderTopColor)
        || node.matches('button, a, input, select, img, svg') || [...node.childNodes].some((child) => child.nodeType === 3 && child.data.trim());
      // Something as large as the screen is a backdrop, not a panel; what lies on it counts.
      if (drawn && rect.width && rect.height && rect.width * rect.height < width * height * .7) { found.push(rect); return; }
      for (const child of node.children) look(child);
    };
    for (const node of document.body.children) look(node);
    return found;
  }

  panelsChanged() { this.panels = null; this.update(); }

  /** What the lit panels say now. */
  readings() {
    return this.boards.filter(({ object }) => { for (let node = object; node; node = node.parent) if (!node.visible) return false; return true; }).map(({ object }) => object.userData.text);
  }

  partsOf(objects) {
    const page = this.#readPanels();
    return objects.map((object) => new THREE.Box3().setFromObject(object)).filter((box) => !box.isEmpty()).map((box) => this.#onScreen(box, page));
  }

  /** The part of the screen a box in the world takes up. */
  #onScreen({ min, max }, { width, height }) {
    const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (let i = 0; i < 8; i += 1) {
      this.projected.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).project(this.renderer.camera);
      const x = (this.projected.x * .5 + .5) * width, y = (-this.projected.y * .5 + .5) * height;
      box.left = Math.min(box.left, x); box.right = Math.max(box.right, x); box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y);
    }
    return box;
  }

  /** Everything the places depend on. While it stays the same there is nothing to work out again. */
  #state({ width, height, top, asking, obstacles }) {
    const { camera, currentStep } = this.renderer;
    const parts = [width, height, top, asking, currentStep?.action?.subject, currentStep?.action?.target];
    const add = (numbers) => { for (const number of numbers) parts.push(Math.round(number * 1000)); };
    add(camera.matrixWorld.elements);
    add(camera.projectionMatrix.elements);
    for (const rect of obstacles) add([rect.left, rect.top, rect.right, rect.bottom]);
    for (const { object } of this.boards) {
      let shown = true;
      for (let node = object; node; node = node.parent) shown &&= node.visible;
      parts.push(shown, object.userData.text);
      add([object.userData.letters, ...object.matrixWorld.elements.slice(12, 15)]);
    }
    // A name hangs on its thing, which may turn or lean as well as move.
    for (const { entity, host } of this.entries) { add(host.matrixWorld.elements); add(entity.object.matrixWorld.elements.slice(12, 15)); }
    return parts.join();
  }

  update() {
    const renderer = this.renderer;
    this.layer.hidden = renderer.mode !== 'lab' || !document.querySelector('#stageScreen')?.hidden
      || Boolean(document.querySelector('dialog[open]'));
    if (this.layer.hidden) return;
    const page = this.#readPanels();
    // Nothing may cover what a pupil is told to watch.
    this.watched = renderer.watched().map((space) => this.#onScreen(space, page));
    const panels = { ...page, obstacles: [...page.obstacles, ...this.watched] };
    const key = this.#state(panels);
    if (key === this.key) return;
    this.key = key;
    const { width, height, top, obstacles } = panels;
    const occupied = [];
    const action = renderer.currentStep?.action;
    const overlap = (a, b) => a.left < b.right + 6 && a.right + 6 > b.left && a.top < b.bottom + 5 && a.bottom + 5 > b.top;
    const boards = this.placed = this.#placeBoards(width, height, [...obstacles, ...this.entries.filter(entry => entry.overlay).map(entry => this.#outline(entry, width, height))], overlap);
    // On a phone there is no room for every name beside a question about a reading.
    const small = width <= 640 || height <= 480;
    const asking = small && panels.asking;
    // The names this step needs are placed first.
    const outlines = small ? this.entries.filter(entry => !entry.overlay && !entry.entity.options.targetOnly).map(entry => ({ entry, box: this.#outline(entry, width, height) })) : [];
    const first = small ? (entry) => Number(action?.subject === entry.entity.id || action?.target === entry.entity.id) : () => 0;
    for (const entry of [...this.entries].sort((a, b) => first(b) - first(a))) {
      this.point.copy(entry.anchor);
      entry.host.localToWorld(this.point);
      let moved = false;
      if (entry.fixed) {
        const shift = entry.entity.object.getWorldPosition(this.projected).sub(entry.start);
        moved = shift.length() > .5;
        this.point.add(shift);
      }
      this.projected.copy(this.point).project(renderer.camera);
      const visible = this.projected.z > -1 && this.projected.z < 1 && !(asking && entry.entity.options.targetOnly) && !(moved && entry.named);
      entry.node.hidden = !visible;
      entry.line.style.display = visible && !entry.overlay ? '' : 'none';
      if (!visible) continue;
      const targetX = (this.projected.x * .5 + .5) * width;
      const targetY = (-this.projected.y * .5 + .5) * height;
      if (!entry.size?.[0]) entry.size = [entry.node.offsetWidth, entry.node.offsetHeight];
      const [w, h] = entry.size;
      let best;
      const under = (a, b) => a.left + 5 < b.right && a.right - 5 > b.left && a.top + 5 < b.bottom && a.bottom - 5 > b.top; // its letters, not its margin
      // On a phone a name moves up on its card when a panel covers the lower half.
      const offsets = entry.overlay ? small ? [[0, -h / 2], [0, -h / 2 - 9]] : [[0, -h / 2]] : [
        [0, 10], [0, -h - 12], [0, 48], [0, -h - 50], [0, 86], [0, -h - 88],
        [-w / 2 - 14, 10], [w / 2 + 14, 10], [0, 124], [0, -h - 126],
        [-w / 2 - 14, -h - 12], [w / 2 + 14, -h - 12], [-w - 24, 10], [w + 24, 10], [-w - 24, -h - 50], [w + 24, -h - 50],
        [-w / 2 - 14, 48], [w / 2 + 14, 48], [-w - 24, 48], [w + 24, 48], [-w / 2 - 14, -h - 50], [w / 2 + 14, -h - 50], [0, -h - 164],
      ];
      for (const [dx, dy] of offsets) {
        const x = THREE.MathUtils.clamp(targetX + dx, w / 2 + 10, Math.max(w / 2 + 10, width - w / 2 - 10));
        const y = THREE.MathUtils.clamp(targetY + dy, top, Math.max(top, height - h - 12));
        const box = { left: x - w / 2, right: x + w / 2, top: y, bottom: y + h };
        const score = Math.abs(dx) + Math.abs(dy) + outlines.reduce((sum, other) => sum + (overlap(box, other.box) ? other.entry === entry ? 40 : 160 : 0), 0) + occupied.filter(other => overlap(box, other)).length * 3000
          + (entry.overlay ? 0 : boards.filter(other => overlap(box, other)).length * 6000)
          + obstacles.filter(other => (entry.overlay ? under : overlap)(box, other)).length * 2000;
        if (!best || score < best.score) best = { x, y, box, score };
      }
      // A card put on the body goes under the page's own panels, and its name with it.
      // No name ever lies on a panel, such as the answers to a question.
      const active = action?.subject === entry.entity.id || action?.target === entry.entity.id;
      // Nor does a name stand on another thing, when the reading beside its own thing says it already.
      const crowded = small && !entry.overlay && !active && (occupied.some(other => overlap(best.box, other))
        || entry.named && outlines.some(other => other.entry !== entry && other.entry.named && overlap(best.box, other.box)));
      if (crowded || entry.overlay && obstacles.some(other => under(best.box, other)) || !entry.overlay && (boards.some(other => overlap(best.box, other)) || obstacles.some(other => overlap(best.box, other)))) {
        entry.node.hidden = true;
        entry.line.style.display = 'none';
        continue;
      }
      occupied.push(best.box);
      entry.node.style.transform = `translate(${Math.round(best.x)}px,${Math.round(best.y)}px) translateX(-50%)`;
      entry.node.classList.toggle('is-active', active);
      entry.line.setAttribute('d', `M ${targetX.toFixed(1)} ${targetY.toFixed(1)} L ${best.x.toFixed(1)} ${(best.y + h / 2).toFixed(1)}`);
    }
  }

  getStats() {
    return { count: this.entries.length, visible: !this.layer.hidden, type: 'html', ids: this.entries.map(entry => entry.entity.id), boards: this.layer.hidden ? [] : this.placed || [] };
  }

  clear() {
    for (const entry of this.entries) { entry.node.remove(); entry.line.remove(); }
    this.entries = [];
    this.boards = [];
    this.key = '';
    this.panels = null;
    this.layer.hidden = true;
  }

  dispose() { this.observer.disconnect(); this.clear(); this.layer.remove(); }
}

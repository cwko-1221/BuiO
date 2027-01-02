import test from 'node:test';
import assert from 'node:assert/strict';
import { fitBoard, readSurface, surfaceOfStrokes } from './boardSurface.js';
import { renderShapeLayer } from './drawing.js';

/** Records where a shape lands, in the pixels of the surface it is drawn on. */
function recorder() {
    let sx = 1, sy = 1; const stack = [], out = [];
    return { out, save() { stack.push([sx, sy]); }, restore() { [sx, sy] = stack.pop(); }, setTransform() {}, clearRect() {}, beginPath() {}, closePath() {}, stroke() {},
        scale(x, y) { sx *= x; sy *= y; }, rect(x, y, w, h) { out.push([x * sx, y * sy, w * sx, h * sy]); }, arc(x, y, r) { out.push([(x - r) * sx, (y - r) * sy, 2 * r * sx, 2 * r * sy]); } };
}
const near = (a, b, words) => assert.ok(Math.abs(a - b) < .01, `${words}: ${a} and ${b}`);

test('a square and a circle keep their shape from any pupil screen to any teacher view', () => {
    for (const [pw, ph] of [[390, 626], [320, 400], [844, 290], [1024, 700], [768, 950], [800, 600]]) for (const [vw, vh] of [[160, 200], [390, 640], [900, 560], [240, 180]]) for (const shape of ['square', 'circle']) {
        const item = { id: 'a', shape, startX: .2, startY: .3, endX: .5, endY: .35, color: '#000', size: 2 }, surface = { width: pw, height: ph };
        const pupil = recorder(), store = recorder();
        renderShapeLayer(pupil, { width: pw, height: ph }, [item], pw, ph);
        renderShapeLayer(store, { width: 800, height: 600 }, [item], 800, 600, surface);
        const box = fitBoard(surface, vw, vh), scale = box.width / pw, [x, y, w, h] = store.out[0].map((n, i) => i % 2 ? n / 600 * box.height : n / 800 * box.width);
        near(w, h, `${shape} ${pw}x${ph} in ${vw}x${vh}`);
        pupil.out[0].forEach((n, i) => near([x, y, w, h][i], n * scale, 'same place and size'));
    }
});

test('drawings saved before boards had a size still open', () => {
    const teacher = { surfaceWidth: 800, surfaceHeight: 600 }, pupil = { surfaceWidth: 390, surfaceHeight: 626 };
    assert.deepEqual(surfaceOfStrokes([pupil, teacher]), { width: 390, height: 626 });
    assert.equal(surfaceOfStrokes([teacher, {}]), null);
    assert.equal(surfaceOfStrokes(undefined), null);
    assert.deepEqual(fitBoard(null, 300, 200), { x: 0, y: 0, width: 300, height: 200 });
    const old = recorder(); renderShapeLayer(old, { width: 800, height: 600 }, [{ shape: 'square', startX: 0, startY: 0, endX: .1, endY: .1, color: '#000' }], 800, 600);
    assert.deepEqual(old.out[0], [0, 0, 80, 80]);
});

test('sizes that make no sense are left out', () => {
    for (const value of [null, {}, { width: 0, height: 5 }, { width: 1e9, height: 5 }, { width: 5000, height: 10 }, { width: '3', height: 4 }]) assert.equal(readSurface(value), null);
});

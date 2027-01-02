// A board has the proportions of the pupil's screen, and every coordinate is a part (0-1) of its
// width and height. The teacher's tiles and the large view keep those proportions, so that a square
// is a square and a circle a circle on both sides, whatever the two screens look like.
const usable = n => Number.isFinite(n) && n > 0 && n <= 10000;

/** { width, height } of the pupil's board, or null when nothing useful was sent. */
export function readSurface(value) {
    const width = value?.width ?? value?.surfaceWidth, height = value?.height ?? value?.surfaceHeight;
    return usable(width) && usable(height) && width / height <= 10 && height / width <= 10 ? { width, height } : null;
}

/** Drawings saved earlier have no size of their own: a pupil's stroke tells it. The teacher's strokes are 800x600. */
export function surfaceOfStrokes(strokes) {
    for (let i = (strokes?.length || 0) - 1; i >= 0; i--) {
        const surface = readSurface(strokes[i]);
        if (surface && !(surface.width === 800 && surface.height === 600)) return surface;
    }
    return null;
}

/** Where a board of this shape stands in a view of width x height: whole, in the middle. Without a shape it fills the view. */
export function fitBoard(surface, width, height) {
    if (!surface) return { x: 0, y: 0, width, height };
    const scale = Math.min(width / surface.width, height / surface.height);
    const w = surface.width * scale, h = surface.height * scale;
    // A view that differs by a hair is filled, without a thin line at its edge.
    if (width - w < 2 && height - h < 2) return { x: 0, y: 0, width, height };
    return { x: (width - w) / 2, y: (height - h) / 2, width: w, height: h };
}

// What a page asks of the phone, as one message to the app. prepare.mjs puts this into runtime.js.
// The page sets <html data-app-play="landscape"> while a play screen needs a phone on its side,
// "any" for the whole screen without turning, and removes it in the lobby, results and menus.
// <html data-app-dark> is a dark page with bars; its value may be the page's own colour.
// <html data-app-stay> (any value) switches off the swipe from the left edge that goes back, and nothing else.
function buioPresentation({ play, dark, bar, awake, stay } = {}) {
  const colour = value => /^#[0-9a-f]{6}$/i.test(String(value ?? '').trim()) ? String(value).trim().toLowerCase() : '';
  const landscape = play === 'landscape', immersive = landscape || play === 'any', isDark = dark !== null && dark !== undefined;
  return {
    landscape, immersive,
    lightStatus: isDark,
    background: colour(dark) || (isDark || immersive ? '#101820' : colour(bar) || '#fffdf8'),
    awake: immersive || Boolean(awake),
    swipeBack: !immersive && (stay === null || stay === undefined)
  };
}

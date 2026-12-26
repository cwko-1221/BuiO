// The frame that a game written by the AI runs in. It has no address of its own, so the game
// cannot read the page or the sign-in, and it may not fetch, send or go anywhere.
const RULES = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'";
// Runs before the game: says when it breaks, and stands in for what such a frame lacks.
const FIRST = `(function(){
  function tell(text){ parent.postMessage({ buioGame: String(text || '').slice(0, 300) }, '*'); }
  addEventListener('error', function(event){ if (event.message) tell(event.message + (event.lineno ? ' (line ' + event.lineno + ')' : '')); });
  addEventListener('unhandledrejection', function(event){ tell(event.reason && event.reason.message || event.reason); });
  ['localStorage', 'sessionStorage'].forEach(function(name){
    try { window[name].length; } catch (error) {
      var kept = {};
      Object.defineProperty(window, name, { value: { getItem: function(key){ return key in kept ? kept[key] : null; }, setItem: function(key, value){ kept[key] = String(value); }, removeItem: function(key){ delete kept[key]; }, clear: function(){ kept = {}; } } });
    }
  });
  window.alert = function(text){
    var note = document.createElement('div');
    note.textContent = text; note.setAttribute('role', 'status');
    note.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:99999;max-width:86vw;padding:14px 22px;border-radius:14px;background:#33291f;color:#fff;font:600 20px/1.5 sans-serif;white-space:pre-wrap';
    document.body.appendChild(note); setTimeout(function(){ note.remove(); }, 2600);
  };
  window.confirm = function(){ return true; };
}());`;

const plain = value => { const node = document.createElement('textarea'); node.innerHTML = value; return node.value.trim(); };
/** The name a game gives itself, or ''. */
export const titleOf = code => plain(/<title[^>]*>([^<]*)/i.exec(code)?.[1] || '');

/** Starts a game afresh inside `floor`. `wrong(problem)` is told when it breaks. */
export function runGame(floor, code, title, wrong) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts allow-forms');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.title = title;
  frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RULES}"><script>${FIRST}</script>${code.replace(/^\s*<!doctype[^>]*>/i, '')}`;
  // Going to an address is refused, and leaves the frame empty.
  let loads = 0;
  frame.addEventListener('load', () => { if (++loads > 1) wrong('It tried to open another page. Links, form submission and location changes are not allowed.'); });
  const hear = event => {
    if (!frame.isConnected) { removeEventListener('message', hear); return; }
    if (event.source !== frame.contentWindow || typeof event.data?.buioGame !== 'string') return;
    const problem = event.data.buioGame.slice(0, 300);
    // Safari does not say what went wrong inside such a frame.
    wrong(problem && !/^Script error/i.test(problem) ? problem : 'The browser gave no details. Check the whole script for undefined names, missing elements and code that runs before the page is ready.');
  };
  floor.textContent = ''; floor.append(frame);
  addEventListener('message', hear);
}

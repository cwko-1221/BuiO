// The part of pi-web-access that asks Exa: its free search, which needs no account, or the
// school's own key when one is set. build.mjs packs it without the rest of that package, which
// reads browser sign-ins, starts programs and speaks to some forty other services.
export { searchWithExa, callExaMcp, extractWithExa, hasExaApiKey } from './node_modules/pi-web-access/exa.ts';

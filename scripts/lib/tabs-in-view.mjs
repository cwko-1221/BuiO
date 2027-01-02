/**
 * Pages are listed in the phone (test-pet-room-actions-live and test-pet-navigation-live check that way in).
 * Tests about what lies behind a page use this to keep the list in view as a plain bar at every size.
 */
export function tabsInView(browser) {
  const make = browser.newContext.bind(browser);
  browser.newContext = async options => {
    const context = await make(options);
    await context.addInitScript(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('.pet-nav:not([data-open]) { display: flex !important; flex-wrap: wrap; justify-content: center; } .pet-nav:not([data-open]) button { min-width: 88px; min-height: 44px; } .pet-nav:not([data-open]) .icon { width: 24px; height: 24px; font-size: 18px; border-radius: 8px; } .pet-shell:is([data-screen="coin-pusher"], [data-screen="life"]) > .pet-nav:not([data-open]), .pet-shell[data-screen="coast"]:has([data-coast="menu"][aria-expanded="false"]) > .pet-nav { display: none !important; } .pet-shell[data-screen="life-room"] > .pet-topbar { display: flex !important; }');
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
    return context;
  };
  return browser;
}

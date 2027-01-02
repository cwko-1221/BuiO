// The hub's language switch (shared/i18n.js) decides; Chinese when it has not loaded.
export const say = (zh, en) => window.BuiI18n?.pick ? window.BuiI18n.pick(zh, en) : zh;

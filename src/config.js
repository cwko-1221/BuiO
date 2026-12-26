// =============================================
// 本地路徑（所有 App 整合在同一個伺服器）
// =============================================
// Students land on the hub (with the daily-random gate) instead of jumping
// straight into the quiz. Teachers still go to the dashboard.
export const MATH_QUIZ_URL = '/math';
export const MATH_DASHBOARD_URL = '/dashboard.html';
export const WHITEBOARD_BASE = '/whiteboard';

// =============================================
// 模組定義
// =============================================
// Modules an administrator has closed on the Admin page. The server marks them on
// <html> and repeats them with the open classes, so cards come and go without a reload.
let closed = new Set(
  (typeof document !== 'undefined' ? document.documentElement.dataset.hiddenModules || '' : '')
    .split(/\s+/).filter(Boolean),
);
export const isModuleHidden = id => closed.has(id);
/** Take the server's list; true when it differs from the one on screen. */
export function setHiddenModules(ids) {
  if (!Array.isArray(ids)) return false;
  const next = new Set(ids);
  const changed = next.size !== closed.size || ids.some(id => !closed.has(id));
  closed = next;
  return changed;
}

export const ALL_MODULES = [
  {
    id: 'buzzer',
    name: 'buzzer_class',
    shortName: 'Buzz',
    description: 'module_buzzer_desc',
    accent: 'mint',
    icon: 'clock',
    status: 'module_buzzer_status',
    roleAccess: ['teacher']
  },
  {
    id: 'online-homework',
    name: 'module_online_homework_name',
    shortName: 'Online HW',
    description: 'module_online_homework_desc',
    accent: 'coral',
    icon: 'book',
    url: '/online-homework',
    status: 'module_homework_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'ai-chat',
    name: 'module_ai_chat_name',
    shortName: 'AI Chat',
    description: 'module_ai_chat_desc',
    accent: 'violet',
    icon: 'book',
    url: '/ai-chat',
    status: 'module_homework_status',
    studentDescription: 'module_ai_chat_student_desc',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'class-games',
    name: 'module_class_games_name',
    shortName: 'Class Games',
    description: 'module_class_games_desc',
    accent: 'mint',
    icon: 'game',
    url: '/class-games',
    status: 'module_homework_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'homework',
    name: 'module_homework_name',
    shortName: 'Homework',
    description: 'module_homework_desc',
    accent: 'mint',
    icon: 'report',
    status: 'module_homework_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'math',
    name: 'module_math_name',
    shortName: 'Math',
    description: 'module_math_desc',
    accent: 'mint',
    icon: 'math',
    status: 'module_math_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'multiplication-checklist',
    name: 'module_multiplication_name',
    shortName: 'Tables Check',
    description: 'module_multiplication_desc',
    accent: 'amber',
    icon: 'math',
    metric: 'module_multiplication_metric',
    status: 'module_multiplication_status',
    roleAccess: ['teacher']
  },
  {
    id: 'science-lab',
    name: 'module_science_name',
    shortName: 'Science 3D',
    description: 'module_science_desc',
    accent: 'sky',
    icon: 'flask',
    url: '/science-lab',
    metric: 'module_science_metric',
    status: 'module_science_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'science-inquiry',
    name: 'module_inquiry_name',
    shortName: 'Science Inquiry',
    description: 'module_inquiry_desc',
    accent: 'mint',
    icon: 'flask',
    url: '/science-inquiry',
    metric: 'module_inquiry_metric',
    status: 'module_inquiry_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'pet',
    name: 'module_pet_name',
    shortName: 'Pet Paradise',
    description: 'module_pet_desc',
    accent: 'coral',
    icon: 'paw',
    url: '/pet',
    metric: 'module_pet_metric',
    status: 'module_pet_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'pokemon-rpg',
    name: 'module_pokerpg_name',
    shortName: 'Pokémon 2.5D RPG',
    description: 'module_pokerpg_desc',
    accent: 'violet',
    icon: 'pokeball',
    url: '/pokemon-rpg',
    metric: 'module_pokerpg_metric',
    status: 'module_pokerpg_status',
    roleAccess: ['teacher']
  },
  {
    id: 'whiteboard',
    name: 'module_wb_name',
    shortName: 'Board',
    description: 'module_wb_desc',
    accent: 'coral',
    icon: 'board',
    metric: 'module_wb_metric',
    status: 'module_wb_status',
    roleAccess: ['teacher']
  },
  {
    id: 'report',
    name: 'module_report_name',
    shortName: 'Report',
    description: 'module_report_desc',
    accent: 'sky',
    icon: 'report',
    status: 'module_report_status',
    roleAccess: ['teacher']
  },
  {
    id: 'chinese',
    name: 'module_chinese_name',
    shortName: 'Chinese',
    description: 'module_chinese_desc',
    accent: 'sky',
    icon: 'book',
    url: '/chinese',
    metric: 'module_chinese_metric',
    status: 'module_chinese_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'game',
    name: 'module_game_name',
    shortName: 'Quiz Games',
    description: 'module_game_desc',
    accent: 'violet',
    icon: 'game',
    url: '/games',
    metric: 'module_game_metric',
    status: 'module_game_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'english',
    name: 'module_english_name',
    shortName: 'English',
    description: 'module_english_desc',
    accent: 'amber',
    icon: 'book',
    url: '/english',
    metric: 'module_english_metric',
    status: 'module_english_status',
    roleAccess: ['student', 'teacher']
  },
  {
    id: 'phonics',
    name: 'module_phonics_name',
    shortName: 'Phonics',
    description: 'module_phonics_desc',
    accent: 'coral',
    icon: 'train',
    url: '/phonics',
    metric: 'module_phonics_metric',
    status: 'module_phonics_status',
    roleAccess: ['student', 'teacher']
  },
];

export const visibleModules = () => ALL_MODULES.filter(module => !isModuleHidden(module.id));

// =============================================
// SVG 圖示
// =============================================
export const iconSvg = {
  home: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 9-7.5L21 11"/><path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5"/><path d="M10 20.5V15a2 2 0 0 1 4 0v5.5"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>`,
  paw: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 12.5c-2.7 1.5-4.2 3.7-3.5 5.8.8 2.3 3.6 2.5 7 1.1 3.4 1.4 6.2 1.2 7-1.1.7-2.1-.8-4.3-3.5-5.8-2.1-1.2-4.9-1.2-7 0Z"/><ellipse cx="6.5" cy="8" rx="2" ry="2.8"/><ellipse cx="11" cy="5.5" rx="2" ry="2.8"/><ellipse cx="17.5" cy="8" rx="2" ry="2.8"/></svg>`,
  pokeball: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h6.2M14.8 12H21"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  flask: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v5l-6 10a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3L14 8V3"/><path d="M7 16h10M9 13h6"/></svg>`,
  math: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10M7 12h10M7 17h6"/><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/></svg>`,
  board: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H4z"/><path d="M8 21h8M12 16v5"/><path d="m8 12 3-3 2 2 3-4"/></svg>`,
  book: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M8 4v13a3 3 0 0 0 3 3"/></svg>`,
  report: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 9.8 8.8 4 11l5.8 2.2L12 19l2.2-5.8L20 11l-5.8-2.2z"/><path d="M19 3v4M21 5h-4"/></svg>`,
  game: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h4M8 9v4"/><path d="M15.5 11.5h.01M17.5 9.5h.01"/><path d="M17.32 5H6.68a4 4 0 0 0-3.98 3.6L2 14.5A2.5 2.5 0 0 0 4.5 17c.9 0 1.74-.4 2.3-1.1L8.5 14h7l1.7 1.9c.56.7 1.4 1.1 2.3 1.1a2.5 2.5 0 0 0 2.5-2.5l-.7-5.9A4 4 0 0 0 17.32 5Z"/></svg>`,
  train: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16V7a3 3 0 0 1 3-3h5a3 3 0 0 1 3 3v9"/><path d="M3 16h17l-2 4H6zM16 10h3a2 2 0 0 1 2 2v4M8 8h5M8 12h5"/><circle cx="8" cy="20" r="1.5"/><circle cx="16" cy="20" r="1.5"/></svg>`,
  tower: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21h14M7 21V10h10v11M9 10V6h6v4M8 6V3M12 6V3M16 6V3"/><path d="M10 14h4M10 18h4"/></svg>`,
  user: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>`,
  door: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"/><path d="M10 12h11m-4-4 4 4-4 4"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 1 1 4.2 17l.1-.1A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.6-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7A2 2 0 1 1 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 1 1 19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1a2 2 0 0 1 0 4H21a1.7 1.7 0 0 0-1.6 1Z"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
  check: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`,
  loader: `<svg viewBox="0 0 24 24" aria-hidden="true" class="spin"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></svg>`,
  board2: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`
};

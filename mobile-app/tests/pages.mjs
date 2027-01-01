// Every page of the app for each role, for survey.mjs (pictures) and layout.mjs (rules).
import fs from 'node:fs/promises';

const modules = [{ id: 'home', path: '/', roles: ['student', 'teacher'] }, ...JSON.parse(await fs.readFile(new URL('../modules.json', import.meta.url)))];
const press = (selector, n = 0) => `document.querySelectorAll(${JSON.stringify(selector)})[${n}]?.click()`, T = ['teacher'], P = ['student'], both = ['student', 'teacher'];
const extra = [
  ...['students', 'modules', 'settings', 'admin'].map((view, i) => ({ id: 'home-' + (i + 2) + view, path: '/', roles: T, step: `document.querySelector('${view === 'admin' ? '#adminBtn' : `[data-app-view="${view}"], [data-view="${view}"]`}')?.click()` })),
  { id: 'home-3modules', path: '/', roles: P, step: press('[data-view="modules"]') }, { id: 'home-4settings', path: '/', roles: P, step: press('[data-view="settings"]') },
  { id: 'math-dashboard', path: '/dashboard.html', roles: both }, { id: 'math-quiz', path: '/quiz.html', roles: P }, { id: 'math-topics', path: '/teacher-topics.html', roles: T }, { id: 'math-tags', path: '/tag-picker.html', roles: T },
  ...[0, 1, 2, 3, 4, 5].map(i => ({ id: 'homework-tab' + (i + 1), path: '/homework', roles: T, step: press('.nav button', i) })),
  ...[0, 1, 2, 3, 4, 5].map(i => ({ id: 'report-tab' + (i + 1), path: '/report.html', roles: T, step: press('#sidebar .nav-item', i) })),
  // The third tool is the coin game, which the app leaves out.
  ...[1, 2, 4].map(i => ({ id: 'pet-tool' + (i + 1), path: '/pet', roles: T, step: press('.teacher-tool-tabs button', i) })),
  { id: 'ai-chat-pupils', path: '/ai-chat/pupils', roles: T }, { id: 'ai-chat-rules', path: '/admin/ai-rules', roles: T },
  { id: 'online-homework-new', path: '/online-homework', roles: T, step: "[...document.querySelectorAll('button,a')].find(b => b.textContent.includes('新增功課'))?.click()" },
  { id: 'multiplication-records', path: '/multiplication-checklist', roles: T, step: "[...document.querySelectorAll('button')].find(b => b.textContent.includes('記分記錄'))?.click()" },
  { id: 'science-lab-progress', path: '/science-lab/teacher', roles: T }, { id: 'phonics-teacher', path: '/phonics/teacher', roles: T },
  { id: 'sheet', path: '/homework', roles: T, step: "(s => { const r = s.getBoundingClientRect(); s.parentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: r.left + 9, clientY: r.top + 9 })); })([...document.querySelectorAll('select')].at(-1))" },
];
export const pages = [...modules, ...extra].flatMap(m => m.roles.map(role => ({ ...m, role })));

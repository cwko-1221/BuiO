import { t } from '../i18n.js';
import { state } from '../store.js';
import { visibleModules } from '../config.js';

// Drawn by scripts/platform-art/render.mjs. Raise ART when the pictures change: they are kept for 30 days.
export const ART = '20261226-3';
export const artUrl = name => `/shared/art/${name}.webp?v=${ART}`;

export function renderModulesPage() {
  return `
    <section class="section-head">
      <div>
        <h2>${t('all_modules_title')}</h2>
        <p>${t('all_modules_desc')}</p>
      </div>
    </section>
    <div class="module-grid">
      ${visibleModules().map(renderModuleCard).join('')}
    </div>
  `;
}

export function renderModuleCard(module) {
  const user = state.currentUser;
  if (!module.roleAccess.includes(user.role)) return '';
  if (module.id === 'homework' && user.role === 'student' && !state.homeworkAccess) return '';
  if (module.id === 'ai-chat' && user.role === 'student' && !state.aiChat?.open) return '';
  return `
    <button type="button" class="module-card" data-open-module="${module.id}" ${module.disabled ? 'disabled' : ''}>
      <span class="module-art"><img src="${artUrl(module.art || module.id)}" width="800" height="500" alt="" decoding="async"></span>
      <span class="module-copy">
        <strong>${t(module.name)}</strong>
        <span>${t(user.role === 'student' && module.studentDescription || module.description)}</span>
      </span>
    </button>
  `;
}

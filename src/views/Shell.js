import { t, currentLanguage } from '../i18n.js';
import { state } from '../store.js';
import { renderIcon } from './Login.js';
import { renderDashboard } from './Dashboard.js';
import { renderModulesPage } from './Modules.js';

function greetingKey(hour = new Date().getHours()) {
  return hour < 12 ? 'greeting' : hour < 18 ? 'greeting_afternoon' : 'greeting_evening';
}

/** Name and date. The home page sets it inside its picture; the other pages carry it on top. */
export function renderGreeting() {
  const user = state.currentUser;
  const date = new Date().toLocaleDateString(currentLanguage(), { weekday: 'long', month: 'long', day: 'numeric' });
  return `
        <p class="hero-date">${user.role !== 'teacher' && user.className ? user.className + ' · ' : ''}${date}</p>
        <h1>${t(greetingKey(), { name: user.name })}</h1>`;
}

export function renderShell(optionalView) {
  const user = state.currentUser;
  return `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand-lockup compact">
          <img src="/math-app/images/logo.png" class="brand-mark" alt="${t('school_logo_alt')}" />
          <div>
            <div class="school-name">${t('school_name')}</div>
            <div class="platform-name">${t('platform_name')}</div>
          </div>
        </div>
        <nav class="side-nav" aria-label="${t('nav_main_label')}">
          <button class="${state.activeView === 'dashboard' ? 'active' : ''}" data-view="dashboard">${renderIcon('home')} ${t('nav_home')}</button>
          ${user.role === 'teacher' ? `<button class="${state.activeView === 'students' ? 'active' : ''}" data-view="students">${renderIcon('user')} ${t('nav_students')}</button>` : ''}
          <button class="${state.activeView === 'modules' ? 'active' : ''}" data-view="modules">${renderIcon('grid')} ${t('nav_modules')}</button>
          <button class="${state.activeView === 'settings' ? 'active' : ''}" data-view="settings">${renderIcon('settings')} ${t('nav_settings')}</button>
          ${user.role === 'teacher' ? `<button id="adminBtn" class="${state.activeView === 'admin' ? 'active' : ''}">${renderIcon('lock')} ${t('nav_admin')}</button>` : ''}
        </nav>
        <div class="sidebar-footer">
          <span class="account-chip">${renderIcon('user')} ${user.id}</span>
          <button id="logoutBtn">${renderIcon('logout')} ${t('logout')}</button>
        </div>
      </aside>
      <main class="main-panel">
        ${state.activeView === 'dashboard' ? renderDashboard() : ''}
        ${state.activeView === 'modules' ? renderModulesPage() : ''}
        ${optionalView}
      </main>
    </div>
  `;
}

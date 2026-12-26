import { t } from '../i18n.js';
import { iconSvg } from '../config.js';

import { artUrl } from './Modules.js';

export function renderIcon(name) {
  return iconSvg[name] || iconSvg.spark;
}

export function renderLogin() {
  return `
    <main class="login-shell">
      <section class="login-visual" style="--hero:url('${artUrl('school-login')}');--hero-tall:url('${artUrl('school-tall')}')" aria-label="${t('login_visual_label')}">
        <!-- 校徽品牌 -->
        <div class="brand-lockup">
          <img src="/math-app/images/logo.png" class="brand-mark" alt="${t('school_logo_alt')}" />
          <div>
            <div class="school-name">${t('school_name')}</div>
            <div class="platform-name">${t('platform_name')}</div>
          </div>
        </div>

        <!-- 主要內容 -->
        <div class="lv-center-content">
          <h1>${t('login_headline')}</h1>
          <p class="lv-subtitle">${t('login_tagline')}</p>
        </div>
      </section>

      <section class="login-panel" aria-label="${t('login_panel_label')}">
        <div class="panel-topline"></div>
        <h2>${t('login_title')}</h2>
        <p>${t('login_subtitle')}</p>
        <form id="loginForm" class="login-form">
          <div class="login-error" role="alert" hidden>${renderIcon('lock')}<span></span></div>
          <label>
            ${t('login_id_label')}
            <input id="userIdInput" placeholder="" autocomplete="username" required />
          </label>
          <label>
            ${t('login_pwd_label')}
            <input id="passwordInput" type="password" placeholder="" autocomplete="current-password" required />
          </label>
          <button class="primary-action" type="submit">
            ${renderIcon('door')} ${t('login_btn')}
          </button>
        </form>
      </section>
    </main>
  `;
}

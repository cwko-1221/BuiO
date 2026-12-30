import { t, readSettings } from '../i18n.js';
import { state } from '../store.js';
import { renderIcon } from './Login.js';

export function renderSettingsPage() {
  const settings = readSettings();
  return `
    <section class="section-head">
      <div>
        <h2>${t('settings_title')}</h2>
      </div>
    </section>
    <div class="settings-layout">
      <form id="settingsForm" class="settings-form">
        <label>
          ${t('ui_language')}
          <select name="language">
            <option value="zh-HK" ${(!state.currentUser?.language && !settings.language || (state.currentUser?.language || settings.language) === 'zh-HK') ? 'selected' : ''}>${t('lang_zh')}</option>
            <option value="en-US" ${(state.currentUser?.language || settings.language) === 'en-US' ? 'selected' : ''}>${t('lang_en')}</option>
          </select>
        </label>
        <button class="primary-action" type="submit">
          ${renderIcon('check')} ${t('save_settings')}
        </button>
      </form>
      <buio-sound></buio-sound>
    </div>
  `;
}

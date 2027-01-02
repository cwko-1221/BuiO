import { t, currentLanguage } from '../i18n.js';
import { state, updateState } from '../store.js';
import { isModuleHidden, visibleModules } from '../config.js';
import { renderIcon } from './Login.js';
import { artUrl, renderModuleCard } from './Modules.js';
import { renderGreeting } from './Shell.js';
import { getActiveSessions } from '../services.js'; // We need to export this from main.js or services.js

export function renderDashboard() {
  return state.currentUser.role === 'teacher' ? renderTeacherDashboard() : renderStudentDashboard();
}

function renderStudentDashboard() {
  const sessions = getActiveSessions(); // Fix: Export from services.js or store.js
  const mathStatusHtml = state.mathSsoStatus === 'ok'
    ? `<div class="sso-status ok">${renderIcon('check')} ${t('math_sso_ok')}</div>`
    : '';

  const live = sessions.length > 0;
  const classes = isModuleHidden('whiteboard') && isModuleHidden('buzzer') ? '' : `
    <section class="section-head">
      <div>
        <h2>${t('board_class')}</h2>
        ${live ? `<p>${t('board_class_desc')}</p>` : ''}
      </div>
    </section>
    ${renderStudentSessionPanel(sessions)}`;

  return `
    <section class="hero-board" style="--hero:url('${artUrl('school-wide')}');--hero-tall:url('${artUrl('school-tall')}')">
      <div class="hero-copy">
        ${renderGreeting()}
        ${isModuleHidden('math') ? '' : `<p>${t('student_advice_desc')}</p>`}
        <div class="action-row">
          ${isModuleHidden('math') ? '' : `<button class="primary-action" id="openMathBtn">${renderIcon('math')} ${t('start_math')}</button>`}
          ${renderPetVisit()}
          <buio-music track="school"></buio-music>
        </div>
      </div>
    </section>

    <div class="today-notes">
      ${renderHomeworkReward()}
      ${renderOnlineHomework()}
      ${renderHomeworkReminder()}
      ${mathStatusHtml}
    </div>

    ${live ? classes : ''}
    <section class="section-head">
      <div>
        <h2>${t('my_modules')}</h2>
      </div>
    </section>
    <div class="module-grid">
      ${visibleModules().map(renderModuleCard).join('')}
    </div>
    ${live ? '' : classes}
  `;
}

// The pet pages leave the active pet's name and picture on the device; nothing is asked of the server for it.
function renderPetVisit() {
  if (isModuleHidden('pet')) return '';
  let pet = null;
  try { pet = JSON.parse(localStorage.getItem('buio-pet-face:' + state.currentUser.id)); } catch { /* private browsing */ }
  if (!pet || typeof pet.name !== 'string' || !/^\/pet\/assets\/[\w./-]+$/.test(pet.src || '')) return '';
  return `<a class="pet-visit" href="/pet"><img src="${pet.src}" width="44" height="44" alt=""><span>${t('visit_my_pet', { name: escapeReminder(pet.name) })}</span></a>`;
}

function renderHomeworkReward() {
  const reward = state.homeworkReward;
  if (!reward || state.homeworkPendingError || isModuleHidden('homework')) return '';
  const { streak, coins, baseCoins, date } = reward;
  return `<section class="homework-reward" aria-labelledby="homeworkRewardTitle">
    <div class="homework-reward-copy">
      <h3 id="homeworkRewardTitle">${t('homework_streak_title', { days: streak })}</h3>
      <div class="homework-reward-amount">
        <span class="homework-reward-coin" aria-hidden="true">✦</span>
        <strong>${t(date ? 'homework_streak_coins' : 'homework_streak_start', { coins: date ? coins : baseCoins })}</strong>
      </div>
      <div class="homework-reward-footer">
        <span>${t('homework_streak_midnight')}</span>
        ${isModuleHidden('pet') ? '' : `<a href="/pet/">${t('homework_streak_pet')} <span aria-hidden="true">→</span></a>`}
      </div>
    </div>
    <div class="homework-reward-art" aria-hidden="true"><span>✧</span><span>✦</span><img src="/homework/art/reward-rabbit.webp" width="640" height="640" alt=""></div>
  </section>`;
}

// Pupils' AI chats that may be a call for help, until a teacher has seen to them.
function renderAiWaiting() {
  const count = state.aiChat?.waiting || 0;
  if (!count || isModuleHidden('ai-chat')) return '';
  return `<div class="today-notes"><section class="homework-reminder pending ai-waiting" role="status">
    <strong>${t('ai_chat_waiting', { count })}</strong>
    <a class="primary-action" href="/ai-chat/pupils">${t('ai_chat_waiting_open')}</a>
  </section></div>`;
}

function renderOnlineHomework() {
  const rows = state.onlineHomework || [];
  if (!rows.length || isModuleHidden('online-homework')) return '';
  const items = [...rows].sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9')).slice(0, 4);
  return `<section class="homework-reminder pending">
    <strong>${t('online_homework_todo', { count: rows.length })}</strong>
    <ul>${items.map(row => `<li>${escapeReminder(row.title)}${row.dueDate ? ` · ${row.overdue ? t('online_homework_overdue') : t('online_homework_due', { date: escapeReminder(row.dueDate) })}` : ''}</li>`).join('')}</ul>
    <a class="primary-action" href="/online-homework">${t('online_homework_open')}</a>
  </section>`;
}

function renderHomeworkReminder() {
  if (isModuleHidden('homework')) return '';
  if (!state.homeworkPendingLoaded || state.homeworkPendingError) {
    return `<div class="homework-reminder" role="status">${t(state.homeworkPendingError ? 'homework_unavailable' : 'homework_loading')}</div>`;
  }
  const pending = uniqueHomeworkReminders(state.homeworkPending || []);
  const history = uniqueHomeworkReminders(state.homeworkHistory || []);
  const term = state.homeworkTerm;
  const clearText = t(term ? 'homework_term_clear' : 'homework_clear', { term });
  const allRecords = uniqueHomeworkReminders([...pending, ...history])
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  if (!allRecords.length) {
    return `<div class="homework-reminder clear">${renderIcon('check')} ${clearText}</div>`;
  }
  return `<div class="homework-reminders">
    <section class="homework-reminder ${pending.length ? 'pending' : 'clear'}">
      ${pending.length
        ? `<strong>${t(term ? 'homework_term_pending' : 'homework_pending', { term, count: pending.length })}</strong>${renderHomeworkReminderList(pending, 'homework_pending_more')}`
        : `${renderIcon('check')} ${clearText}`}
    </section>
    <section class="homework-reminder history">
      <div class="homework-reminder-head">
        <strong>${t(term ? 'homework_term_total' : 'homework_total_records', { term, count: allRecords.length })}</strong>
        <button type="button" class="homework-total-records-toggle" data-homework-total-toggle aria-expanded="false" aria-controls="homeworkTotalRecordsPanel">
          <span data-homework-total-expand>${t('homework_expand')}</span>
          <span data-homework-total-collapse hidden>${t('homework_collapse')}</span>
        </button>
      </div>
      <div id="homeworkTotalRecordsPanel" class="homework-total-records-panel" hidden>${renderHomeworkReminderItems(allRecords)}</div>
    </section>
  </div>`;
}

function renderHomeworkReminderItems(items) {
  return `<ul>${items.map(item => `<li>${escapeReminder(item.date)} · ${escapeReminder(item.subjectName || item.subject)} · ${escapeReminder(item.homework)}</li>`).join('')}</ul>`;
}

function uniqueHomeworkReminders(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = homeworkReminderKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function homeworkReminderKey(item) {
  return [item.date, item.subject || item.subjectName, item.homework]
    .map(value => String(value ?? '').trim().toLocaleLowerCase())
    .join('|');
}

function renderHomeworkReminderList(items, moreKey) {
  const visible = items.slice(0, 5);
  const remaining = items.slice(5);
  return `${renderHomeworkReminderItems(visible)}${remaining.length ? `<details class="homework-reminder-more"><summary>${t(moreKey, { count: remaining.length })}</summary>${renderHomeworkReminderItems(remaining)}</details>` : ''}`;
}

function escapeReminder(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function renderStudentSessionPanel(sessions) {
  if (sessions.length === 0) {
    return `
      <div class="session-empty">
        ${renderIcon('clock')}
        <p>${t('no_teacher_live')}<br><span>${t('teacher_board_desc')}</span></p>
      </div>
    `;
  }
  return `
    <div class="session-list">
      ${sessions.map(s => `
        <div class="session-card">
          <div class="session-info">
            <div class="session-teacher">${renderIcon('user')} ${escapeReminder(s.teacherName)}</div>
            <div class="session-meta">${s.type === 'buzzer' ? `${t('buzzer_class')} · ` : ''}${escapeReminder(t('session_meta', { room: s.roomCode, time: formatTime(s.startTime) }))}</div>
          </div>
          <button class="primary-action session-join-btn" data-session-id="${s.teacherId}">
            ${renderIcon('board')} ${t('join_class')}
          </button>
        </div>
      `).join('')}
    </div>
  `;
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString(currentLanguage(), { hour: '2-digit', minute: '2-digit' });
}

function renderTeacherDashboard() {
  const user = state.currentUser;
  const sessions = getActiveSessions();
  const mySession = sessions.find(s => s.type !== 'buzzer' && s.teacherName === user.name);
  const buzzerSession = sessions.find(s => s.type === 'buzzer');

  return `
    <section class="hero-board teacher" style="--hero:url('${artUrl('school-wide')}');--hero-tall:url('${artUrl('school-tall')}')">
      <div class="hero-copy">
        ${renderGreeting()}
        <p>${t('teacher_welcome_desc')} ${t('teacher_student_count', { count: state.studentsList.filter(s => s.role !== 'teacher').length })}</p>
        <div class="action-row">
          ${isModuleHidden('buzzer') ? '' : `<button class="primary-action" id="openBuzzerBtn">${renderIcon('clock')} ${t(buzzerSession ? 'rejoin_buzzer' : 'open_buzzer')}</button>`}
          ${isModuleHidden('whiteboard') ? '' : mySession
            ? `<button class="danger-action" id="endSessionBtn">${renderIcon('door')} ${t('end_board')}</button>
               <button class="secondary-action" id="rejoinBoardBtn">${renderIcon('board')} ${t('rejoin_board')}</button>`
            : `<button class="primary-action" id="openBoardBtn">${renderIcon('board')} ${t('open_board')}</button>`
          }
        </div>
        ${mySession ? `
          <div class="active-session-badge">
            ${renderIcon('check')} ${t('class_live')} · ${t('room')}${mySession.roomCode} · ${formatTime(mySession.startTime)} ${t('open_class')}
          </div>
        ` : ''}
      </div>
    </section>

    ${renderAiWaiting()}
    <section class="section-head">
      <div>
        <h2>${t('module_management')}</h2>
      </div>
    </section>
    <div class="module-grid">
      ${visibleModules().filter(m => m.roleAccess.includes('teacher')).map(renderModuleCard).join('')}
    </div>
  `;
}

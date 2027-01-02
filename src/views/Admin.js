import { t } from '../i18n.js';
import { state, updateState } from '../store.js';
import { renderIcon } from './Login.js';
import { fetchStudentsList, fetchSubjectTeacherSettings } from '../services.js';
import { ALL_MODULES, isModuleHidden } from '../config.js';
import { artUrl } from './Modules.js';

const escapeHtml = value => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#039;');

function renderHomeworkTermSettings() {
  const settings = state.homeworkTermSettings;
  const terms = ['T1', 'T2', 'T3'];
  return `<section class="glass-card homework-term-settings" aria-labelledby="homeworkTermHeading">
    <h3 id="homeworkTermHeading">${t('homework_term_settings')}</h3>
    ${settings ? `<p>${t('homework_term_settings_year', { year: escapeHtml(settings.academicYear) })}</p>
      <form id="homeworkTermForm" class="homework-term-form">
        <div class="homework-term-options">
          <label>${t('homework_term_active')}<select name="activeTerm">${terms.map(term => `<option ${settings.activeTerm === term ? 'selected' : ''}>${term}</option>`).join('')}</select></label>
          <label>${t('homework_term_base_coins')}<input name="baseCoins" type="number" min="1" max="${escapeHtml(settings.maxBaseCoins)}" step="1" value="${escapeHtml(settings.baseCoins)}" required></label>
        </div>
        <div class="homework-term-calendar">
          ${terms.map(term => `<fieldset><legend>${term}</legend>
            <label>${t('homework_term_first_day')}<input name="${term}From" type="date" value="${escapeHtml(settings.terms[term]?.dateFrom)}" required></label>
            <label>${t('homework_term_last_day')}<input name="${term}To" type="date" value="${escapeHtml(settings.terms[term]?.dateTo)}" required></label>
          </fieldset>`).join('')}
        </div>
        <p>${t('homework_term_reward_rule')}</p>
        <div class="homework-term-actions">
          <span role="status" class="${state.homeworkTermSettingsError ? 'homework-term-error' : ''}">${escapeHtml(state.homeworkTermSettingsMessage)}</span>
          <button class="primary-action" ${state.homeworkTermSaving ? 'disabled' : ''}>${t('homework_term_save')}</button>
        </div>
      </form>` : state.homeworkTermSettingsError
      ? `<p class="homework-term-error" role="status">${t('homework_term_load_error')}</p><button class="secondary-action" id="reloadHomeworkTermSettings">${t('homework_term_retry')}</button>`
      : `<p role="status">${t('homework_loading')}</p>`}
  </section>`;
}

function renderModuleAccess() {
  return `<section class="glass-card module-access" aria-labelledby="moduleAccessHeading">
    <h3 id="moduleAccessHeading">${t('module_access_title')}</h3>
    <p>${t('module_access_desc')}</p>
    <div class="module-access-list">
      ${ALL_MODULES.map(module => {
        const open = !isModuleHidden(module.id);
        return `<label class="module-access-row">
          <img src="${artUrl(module.art || module.id)}" width="800" height="500" alt="" loading="lazy" decoding="async">
          <span class="module-access-name"><strong>${t(module.name)}</strong><small role="status">${t(open ? 'module_access_open' : 'module_access_closed')}</small></span>
          <input type="checkbox" role="switch" data-module-access="${module.id}" ${open ? 'checked' : ''}>
        </label>`;
      }).join('')}
    </div>
  </section>`;
}

async function fetchStudentsListWrapper(redraw) {
  updateState({ studentsLoaded: true });
  const success = await fetchStudentsList();
  if (success) {
    redraw();
  }
}

function fetchSubjectTeacherSettingsWrapper(redraw) {
  if (state.subjectTeachersLoading) return;
  updateState({ subjectTeachersLoading: true, subjectTeacherError: '' });
  fetchSubjectTeacherSettings().finally(redraw);
}

// The A/B group codes are database values, so the option keeps the stored
// code and only its label follows the reader's language.
function groupLabel(code) {
  if (!code) return t('group_unset');
  return code === 'A組' ? t('group_a') : code === 'B組' ? t('group_b') : code;
}

export function renderStudentManagement(redraw) {
  if (!state.studentsLoaded) {
    fetchStudentsListWrapper(redraw);
  }
  
  const selectedYear = state.studentManagementYear || state.currentAcademicYear;
  const isCurrentYear = selectedYear === state.currentAcademicYear;

  return `
    <section class="section-head" style="margin-top:2rem; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <h2>${t('student_mgmt_title')}</h2>
        <p>${t('student_mgmt_desc')} · ${t('current_year_label')}<strong>${state.currentAcademicYear}</strong></p>
      </div>
      <label style="display:grid; gap:6px; color:var(--muted); font-weight:700;">
        ${t('view_year')}
        <select id="studentAcademicYear" style="min-width:150px; padding:10px 12px; border:1px solid var(--line); border-radius:8px; background:var(--surface);">
          ${state.academicYears.map(year => `<option value="${year}" ${year === selectedYear ? 'selected' : ''}>${year}${year === state.currentAcademicYear ? t('year_current_suffix') : ''}</option>`).join('')}
        </select>
      </label>
    </section>

    ${!isCurrentYear ? `<div class="glass-card" style="margin-bottom:1.25rem; padding:1rem 1.25rem; color:var(--muted);">${t('viewing_history', { year: selectedYear })}</div>` : ''}

    ${isCurrentYear ? `
    <div class="glass-card" style="margin-bottom:2rem; padding:1.5rem;">
      <h3>${t('add_student_title')}</h3>
      <form id="addStudentForm" class="login-form" style="max-width: 400px; margin-top:1rem;">
        <label>${t('login_id_label')}<input id="newStudentId" required placeholder="" autocomplete="off"></label>
        <label>${t('form_name_label')}<input id="newStudentName" required placeholder="" autocomplete="off"></label>
        <div class="student-fields-grid">
          <label style="margin-bottom:0">${t('form_class_label')}<input id="newStudentClass" list="classOptions" placeholder="" autocomplete="off"></label>
          <label style="margin-bottom:0">${t('form_classno_label')}<input id="newStudentClassNo" type="number" min="1" max="99" inputmode="numeric" placeholder="" autocomplete="off"></label>
          <label style="margin-bottom:0">${t('form_chi_group')}<input id="newStudentChi" list="groupOptions" placeholder="" autocomplete="off"></label>
          <label style="margin-bottom:0">${t('form_eng_group')}<input id="newStudentEng" list="groupOptions" placeholder="" autocomplete="off"></label>
          <label style="margin-bottom:0">${t('form_math_group')}<input id="newStudentMath" list="groupOptions" placeholder="" autocomplete="off"></label>
        </div>
        <datalist id="classOptions">
          <option value="P1">
          <option value="P2">
          <option value="P3">
          <option value="P4">
          <option value="P5">
          <option value="P6">
        </datalist>
        <datalist id="groupOptions">
          <option value="A組" label="${t('group_a')}">
          <option value="B組" label="${t('group_b')}">
        </datalist>
        <label>${t('form_pwd_label')}<input id="newStudentPw" required value="123456" autocomplete="off"></label>
        <button type="submit" class="primary-action" id="addStudentBtn">${renderIcon('plus')} ${t('form_add_btn')}</button>
        <div id="addStudentError" style="color:var(--coral); margin-top:0.5rem; display:none;"></div>
      </form>
    </div>

    <div class="glass-card batch-import-card">
      <div class="batch-import-head">
        <div>
          <h3>${t('batch_title')}</h3>
          <p>${t('batch_desc')}</p>
        </div>
        <button type="button" id="downloadStudentTemplateBtn" class="secondary-action">${t('batch_template_btn')}</button>
      </div>
      <div class="batch-import-controls">
        <label class="file-picker">
          <span>${t('batch_pick_file')}</span>
          <input type="file" id="studentExcelInput" accept=".xlsx,.csv" />
        </label>
        <button type="button" id="importStudentsBtn" class="primary-action" disabled>
          ${renderIcon('plus')} ${t('batch_import_btn')}
        </button>
      </div>
      <div id="batchImportMessage" class="batch-import-message" hidden></div>
      <div id="batchImportPreview" class="batch-import-preview" hidden></div>
    </div>
    ` : ''}

    <section class="work-panel">
      <h2>${t('students_list_title')}</h2>
      <div class="student-table">
        ${state.studentsList.filter(s => s.role !== 'teacher').map(s => `
          <div class="student-row management-student-row">
            <div>
              <div style="display:flex; align-items:baseline; gap:8px;">
                <strong style="font-size:1.05em;">${escapeHtml(s.name)}</strong>
                <span style="color:var(--text-muted); font-size:0.9em;">${escapeHtml(s.id)}</span>
              </div>
              <div style="margin-top:6px;">
                <span style="background:var(--violet); color:white; padding:3px 8px; border-radius:12px; font-size:0.8em; display:inline-block;">${t('role_student')}</span>
              </div>
            </div>
            <div class="student-edit-fields">
              <label style="margin:0; display:flex; align-items:center; gap:6px; color:var(--muted);">
                ${t('form_class_label')}
                <select class="inline-edit" data-id="${escapeHtml(s.id)}" data-field="className" ${isCurrentYear ? '' : 'disabled'} style="padding:6px; border:1px solid var(--line); border-radius:6px; min-width:80px; background:var(--surface);">
                  ${['', 'P1','P2','P3','P4','P5','P6','Graduated'].map(o => `<option value="${o}" ${s.className === o ? 'selected' : ''}>${o || t('group_unset')}</option>`).join('')}
                </select>
              </label>
              <label style="margin:0; display:flex; align-items:center; gap:6px; color:var(--muted);">
                ${t('form_classno_label')}
                <input class="inline-edit class-number-input" data-id="${escapeHtml(s.id)}" data-field="classNo" type="number" min="1" max="99" inputmode="numeric" value="${escapeHtml(s.classNo || '')}" placeholder="--" ${isCurrentYear ? '' : 'disabled'}>
              </label>
              <label style="margin:0; display:flex; align-items:center; gap:6px; color:var(--muted);">
                ${t('col_chi')}
                <select class="inline-edit" data-id="${escapeHtml(s.id)}" data-field="chineseGroup" ${isCurrentYear ? '' : 'disabled'} style="padding:6px; border:1px solid var(--line); border-radius:6px; min-width:80px; background:var(--surface);">
                  ${['', 'A組','B組'].map(o => `<option value="${o}" ${s.chineseGroup === o ? 'selected' : ''}>${groupLabel(o)}</option>`).join('')}
                </select>
              </label>
              <label style="margin:0; display:flex; align-items:center; gap:6px; color:var(--muted);">
                ${t('col_eng')}
                <select class="inline-edit" data-id="${escapeHtml(s.id)}" data-field="englishGroup" ${isCurrentYear ? '' : 'disabled'} style="padding:6px; border:1px solid var(--line); border-radius:6px; min-width:80px; background:var(--surface);">
                  ${['', 'A組','B組'].map(o => `<option value="${o}" ${s.englishGroup === o ? 'selected' : ''}>${groupLabel(o)}</option>`).join('')}
                </select>
              </label>
              <label style="margin:0; display:flex; align-items:center; gap:6px; color:var(--muted);">
                ${t('col_math')}
                <select class="inline-edit" data-id="${escapeHtml(s.id)}" data-field="mathGroup" ${isCurrentYear ? '' : 'disabled'} style="padding:6px; border:1px solid var(--line); border-radius:6px; min-width:80px; background:var(--surface);">
                  ${['', 'A組','B組'].map(o => `<option value="${o}" ${s.mathGroup === o ? 'selected' : ''}>${groupLabel(o)}</option>`).join('')}
                </select>
              </label>
            </div>
            <div class="student-account-actions">${isCurrentYear ? `
              <button type="button" class="secondary-action student-password-toggle" aria-expanded="false">${t('student_password_btn')}</button>
              <button type="button" class="danger-action delete-student-btn" data-id="${escapeHtml(s.id)}">${t('delete_btn')}</button>
            ` : ''}</div>
            ${isCurrentYear ? `
            <form class="login-form student-password-form" data-id="${escapeHtml(s.id)}" hidden>
              <label>${t('student_new_password')}<input name="password" type="password" minlength="6" maxlength="72" autocomplete="new-password" required></label>
              <label>${t('student_confirm_password')}<input name="confirmPassword" type="password" minlength="6" maxlength="72" autocomplete="new-password" required></label>
              <div class="student-account-actions">
                <button type="submit" class="primary-action">${t('student_password_save')}</button>
                <button type="button" class="secondary-action student-password-cancel">${t('student_password_cancel')}</button>
              </div>
            </form>
            <div class="student-password-message" role="status" aria-live="polite" hidden></div>
            ` : ''}
          </div>
        `).join('') || `<div style="padding:1rem; color:var(--text-muted)">${t('no_students')}</div>`}
      </div>
    </section>
  `;
}

export function renderAdminPage(redraw) {
  if (!state.adminUnlocked) {
    return `
      <section class="section-head" style="margin-top:2rem;">
        <div><h2>${t('admin_title')}</h2><p>${t('admin_locked_desc')}</p></div>
      </section>
      <div class="glass-card" style="max-width:460px; padding:1.75rem;">
        <form id="adminUnlockForm" class="login-form">
          <label>${t('admin_pwd_label')}<input id="adminPassword" type="password" inputmode="numeric" maxlength="6" required autocomplete="current-password"></label>
          <button type="submit" id="adminUnlockBtn" class="primary-action">${t('admin_unlock_btn')}</button>
          <div id="adminUnlockError" style="color:var(--coral); margin-top:0.5rem; display:none;"></div>
        </form>
      </div>`;
  }

  if (!state.studentsLoaded) {
    fetchStudentsListWrapper(redraw);
  }
  if (!state.subjectTeachersLoaded && !state.subjectTeachersLoading) {
    fetchSubjectTeacherSettingsWrapper(redraw);
  }

  const selectedSubjectTeacherYear = state.subjectTeacherYear || state.currentAcademicYear;
  const selectedSubjectTeacherClass = state.subjectTeacherClass || 'P1';
  const assignmentBySubject = new Map((state.subjectTeachers || []).map(row => [row.subject, row.teacherId]));
  const subjectTeacherYears = state.academicYears.length ? state.academicYears : [selectedSubjectTeacherYear];
  const subjectTeacherRows = state.subjectTeachersLoaded
    ? (state.subjectTeacherSubjects || []).map(subject => `
        <div class="subject-teacher-row">
          <div>
            <strong>${escapeHtml(subject.name)}</strong>
            <small>${escapeHtml(subject.id)}</small>
          </div>
          <div class="subject-teacher-controls">
            <select class="subject-teacher-select" data-subject="${escapeHtml(subject.id)}">
              <option value="">${t('subject_teacher_unset')}</option>
              ${(state.subjectTeacherTeachers || []).map(teacher => `<option value="${escapeHtml(teacher.id)}" ${assignmentBySubject.get(subject.id) === teacher.id ? 'selected' : ''}>${escapeHtml(teacher.name)} (${escapeHtml(teacher.id)})</option>`).join('')}
            </select>
            <button type="button" class="secondary-action subject-teacher-save-one" data-subject="${escapeHtml(subject.id)}">${t('subject_teacher_save_one')}</button>
          </div>
        </div>`).join('')
    : `<div class="subject-teacher-loading">${t('subject_teacher_loading')}</div>`;

  return `
    <section class="section-head" style="margin-top:2rem; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <h2>${t('admin_title')}</h2>
        <p>${t('admin_desc')}</p>
        <a href="/admin/retention">離校日期及到期預覽 · Retention</a>
      </div>
    </section>

    <div class="glass-card" style="margin-bottom:2rem; padding:1.5rem; display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap;">
      <div>
        <h3 style="margin:0 0 0.35rem;">${t('year_rollover_title')}</h3>
        <p style="margin:0; color:var(--muted);">${t('year_rollover_desc', { year: state.currentAcademicYear })}</p>
      </div>
      <button id="upgradeStudentsBtn" class="primary-action" style="background:var(--violet); color:white;">${renderIcon('spark')} ${t('year_rollover_btn')}</button>
    </div>

    ${renderModuleAccess()}

    <section class="glass-card ai-rules-link" aria-labelledby="aiRulesHeading">
      <div><h3 id="aiRulesHeading">${t('ai_rules_title')}</h3><p>${t('ai_rules_desc')}</p></div>
      <button type="button" id="aiRulesBtn" class="primary-action">${t('ai_rules_btn')}</button>
    </section>

    ${renderHomeworkTermSettings()}
    
    <div class="glass-card" style="margin-bottom:2rem; padding:1.5rem;">
      <h3>${t('add_teacher_title')}</h3>
      <form id="addTeacherForm" class="login-form" style="max-width: 400px; margin-top:1rem;">
        <label>${t('login_id_label')}<input id="newTeacherId" required placeholder="" autocomplete="off"></label>
        <label>${t('form_name_label')}<input id="newTeacherName" required placeholder="" autocomplete="off"></label>
        <label>${t('form_pwd_label')}<input id="newTeacherPw" required value="123456" autocomplete="off"></label>
        <button type="submit" class="primary-action" id="addTeacherBtn">${renderIcon('plus')} ${t('form_add_btn')}</button>
        <div id="addTeacherError" style="color:var(--coral); margin-top:0.5rem; display:none;"></div>
      </form>
    </div>

    <section class="glass-card subject-teacher-settings" style="margin-bottom:2rem; padding:1.5rem;">
      <div class="subject-teacher-head">
        <div>
          <h3>${t('subject_teacher_title')}</h3>
          <p>${t('subject_teacher_desc')}</p>
        </div>
        <div class="subject-teacher-filters">
          <label>${t('subject_teacher_year')}
            <select id="subjectTeacherYear">
              ${subjectTeacherYears.map(year => `<option value="${escapeHtml(year)}" ${year === selectedSubjectTeacherYear ? 'selected' : ''}>${escapeHtml(year)}</option>`).join('')}
            </select>
          </label>
          <label>${t('subject_teacher_class')}
            <select id="subjectTeacherClass">
              ${['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].map(className => `<option value="${className}" ${className === selectedSubjectTeacherClass ? 'selected' : ''}>${className}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>
      <div class="subject-teacher-list">${subjectTeacherRows || `<div class="subject-teacher-loading">${t('subject_teacher_unset')}</div>`}</div>
      ${state.subjectTeacherError ? `<div class="subject-teacher-error">${escapeHtml(state.subjectTeacherError)}</div>` : ''}
      <div class="subject-teacher-actions"><button type="button" class="primary-action" id="saveSubjectTeachers" ${state.subjectTeachersLoaded ? '' : 'disabled'}>${t('subject_teacher_save')}</button></div>
    </section>

    <section class="work-panel">
      <h2>${t('students_list_title')}</h2>
      <div class="student-table">
        ${state.studentsList.filter(s => s.role === 'teacher').map(s => `
          <div class="student-row teacher-account-row">
            <div>
              <div style="display:flex; align-items:baseline; gap:8px;">
                <strong style="font-size:1.05em;">${escapeHtml(s.name)}</strong>
                <span style="color:var(--text-muted); font-size:0.9em;">${escapeHtml(s.id)}</span>
              </div>
              <div style="margin-top:6px;">
                <span style="background:var(--teal); color:white; padding:3px 8px; border-radius:12px; font-size:0.8em; display:inline-block;">${t('role_teacher')}</span>
              </div>
            </div>
            <div class="teacher-account-actions">
              <button type="button" class="secondary-action teacher-password-toggle" aria-expanded="false">${t('teacher_password_btn')}</button>
              <button class="danger-action delete-student-btn" data-id="${escapeHtml(s.id)}">${t('delete_btn')}</button>
            </div>
            <form class="login-form teacher-password-form" data-id="${escapeHtml(s.id)}" hidden>
              <label>${t('teacher_new_password')}<input name="password" type="password" minlength="6" maxlength="72" autocomplete="new-password" required></label>
              <label>${t('teacher_confirm_password')}<input name="confirmPassword" type="password" minlength="6" maxlength="72" autocomplete="new-password" required></label>
              <div class="teacher-account-actions">
                <button type="submit" class="primary-action">${t('teacher_password_save')}</button>
                <button type="button" class="secondary-action teacher-password-cancel">${t('teacher_password_cancel')}</button>
              </div>
            </form>
            <div class="teacher-password-message" role="status" aria-live="polite" hidden></div>
          </div>
        `).join('') || `<div style="padding:1rem; color:var(--text-muted)">${t('no_teachers')}</div>`}
      </div>
    </section>
  `;
}

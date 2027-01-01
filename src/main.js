
// ExcelJS is ~926KB and only teachers importing or exporting a spreadsheet ever need it, yet
// it was loaded eagerly on the portal for every student on every visit. Fetch it on demand.
let excelJsPromise = null;
function loadExcelJs() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  if (!excelJsPromise) {
    excelJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/vendor/exceljs.min.js';
      script.onload = () => resolve(window.ExcelJS);
      script.onerror = () => { excelJsPromise = null; reject(new Error(t('excel_load_failed'))); };
      document.head.appendChild(script);
    });
  }
  return window.BuiLoading.run(excelJsPromise);
}
import { MATH_QUIZ_URL, MATH_DASHBOARD_URL, WHITEBOARD_BASE, iconSvg } from './config.js';
import { state, updateState } from './store.js';
import { t, I18N, currentLanguage } from './i18n.js';
import { checkSession, clearSession, fetchActiveSessions, getActiveSessions, endTeacherSession, fetchStudentsList, fetchSubjectTeacherSettings, followToReviewSite, loginApi, resetLoginRecovery, fetchHomeworkInfo, requestHomeworkTermSettings, saveModuleAccess } from './services.js';
import { renderShell } from './views/Shell.js';
import { renderLogin, renderIcon } from './views/Login.js';

let pendingBatchStudents = [];

const STUDENT_COLUMN_ALIASES = {
  studentId: ['學號', '學生編號', '帳號', 'studentid', 'student id', 'id'],
  name: ['姓名', '學生姓名', 'name', 'student name'],
  password: ['密碼', '預設密碼', 'password'],
  className: ['班級', '班別', 'class', 'classname', 'class name'],
  classNo: ['班號', '座號', 'classno', 'class no', 'class number'],
  chineseGroup: ['中文分組', '中文組別', 'chinesegroup', 'chinese group'],
  englishGroup: ['英文分組', '英文組別', 'englishgroup', 'english group'],
  mathGroup: ['數學分組', '數學組別', 'mathgroup', 'math group'],
};

function normalizeHeader(value) {
  return String(value ?? '').replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[_-]+/g, ' ');
}

function getStudentField(header) {
  const normalized = normalizeHeader(header);
  return Object.entries(STUDENT_COLUMN_ALIASES)
    .find(([, aliases]) => aliases.some(alias => normalizeHeader(alias) === normalized))?.[0];
}

function rowsToStudents(rows) {
  if (!rows.length) throw new Error(t('file_no_data'));

  const headers = rows[0].map(getStudentField);
  if (!headers.includes('studentId') || !headers.includes('name')) {
    throw new Error(t('file_missing_columns'));
  }

  return rows.slice(1)
    .map((row, index) => {
      const student = { rowNumber: index + 2 };
      headers.forEach((field, columnIndex) => {
        if (field) student[field] = String(row[columnIndex] ?? '').trim();
      });
      student.studentId = String(student.studentId || '').trim().toUpperCase();
      student.password = String(student.password || '').trim();
      student.passwordProvided = Boolean(student.password);
      return student;
    })
    .filter(student => [
      student.studentId,
      student.name,
      student.className,
      student.classNo,
      student.chineseGroup,
      student.englishGroup,
      student.mathGroup
    ].some(value => String(value || '').trim()));
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      index++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(cell);
      cell = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index++;
      row.push(cell);
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}

async function parseStudentFile(file) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'csv') {
    return rowsToStudents(parseCsv(await file.text()));
  }
  if (extension !== 'xlsx') {
    throw new Error(t('file_unsupported'));
  }
  await loadExcelJs();

  const workbook = new window.ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new Error(t('excel_no_sheet'));

  const rows = [];
  worksheet.eachRow({ includeEmpty: false }, row => {
    const values = [];
    for (let column = 1; column <= row.cellCount; column++) {
      const value = row.getCell(column).value;
      values.push(value && typeof value === 'object' && 'text' in value ? value.text : value ?? '');
    }
    rows.push(values);
  });
  return rowsToStudents(rows);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function showBatchMessage(message, isError = false) {
  const element = document.getElementById('batchImportMessage');
  if (!element) return;
  element.hidden = false;
  element.classList.toggle('error', isError);
  element.textContent = message;
}

function renderBatchPreview(students) {
  const preview = document.getElementById('batchImportPreview');
  const importButton = document.getElementById('importStudentsBtn');
  if (!preview || !importButton) return;

  preview.hidden = students.length === 0;
  importButton.disabled = students.length === 0;
  if (!students.length) {
    preview.innerHTML = '';
    return;
  }

  preview.innerHTML = `
    <table>
      <thead>
        <tr><th>${t('preview_col_row')}</th><th>${t('login_id_label')}</th><th>${t('form_name_label')}</th><th>${t('form_class_label')}</th><th>${t('form_classno_label')}</th><th>${t('col_chi')}</th><th>${t('col_eng')}</th><th>${t('col_math')}</th></tr>
      </thead>
      <tbody>
        ${students.slice(0, 50).map(student => `
          <tr>
            <td>${student.rowNumber}</td>
            <td>${escapeHtml(student.studentId)}</td>
            <td>${escapeHtml(student.name)}</td>
            <td>${escapeHtml(student.className)}</td>
            <td>${escapeHtml(student.classNo)}</td>
            <td>${escapeHtml(student.chineseGroup)}</td>
            <td>${escapeHtml(student.englishGroup)}</td>
            <td>${escapeHtml(student.mathGroup)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

async function downloadStudentTemplate() {
  await loadExcelJs();
  const workbook = new window.ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(t('template_sheet_name'));
  const english = currentLanguage() === 'en-US';
  worksheet.addRow(english
    ? ['studentId', 'name', 'password', 'class', 'classNo', 'chineseGroup', 'englishGroup', 'mathGroup']
    : ['學號', '姓名', '密碼', '班級', '班號', '中文分組', '英文分組', '數學分組']);
  worksheet.addRow(['S007', english ? 'Chan Siu Man' : '陳小文', '123456', 'P4', '7', 'A組', 'B組', 'A組']);
  worksheet.getRow(1).font = { bold: true };
  worksheet.columns = [
    { width: 14 }, { width: 16 }, { width: 14 }, { width: 10 },
    { width: 10 }, { width: 14 }, { width: 14 }, { width: 14 }
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = t('template_file_name');
  link.click();
  URL.revokeObjectURL(url);
}

function renderSessionViews() {
  if (state.loggedIn && ['dashboard', 'modules'].includes(state.activeView)) render();
}

function saveTeacherSession(teacher) {
  fetchActiveSessions(renderSessionViews);
}

// Poll active whiteboard sessions only on views that show them, and only when tab visible.
setInterval(() => {
  if (!state.loggedIn) return;
  if (document.visibilityState !== 'visible') return;
  if (state.activeView !== 'dashboard' && state.activeView !== 'modules') return;
  fetchActiveSessions(renderSessionViews);
}, 3000);

// When the portal tab regains focus (e.g. after opening the whiteboard in a
// new tab), fetch immediately so the teacher's "開啟白板課堂" button flips to
// "結束白板課堂" without waiting for the next 3s tick.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (!state.loggedIn) return;
  if (state.activeView !== 'dashboard' && state.activeView !== 'modules') return;
  fetchActiveSessions(renderSessionViews);
});

// =============================================
// 開啟模組（深度整合版）
// =============================================
// Checks the connection before leaving (shared/loading.js). Starting a board
// is the exception: its audience choice is stored for this hostname only.
const leaveFor = url => { if (window.BuiNetwork?.goTo) window.BuiNetwork.goTo(url); else window.location.href = url; };

async function openModule(moduleId, mode) {
  if (moduleId !== 'phonics') window.BuiSound?.play('tap');
  const user = state.currentUser;
  const role = mode || user.role;

  if (moduleId === 'math') {
    updateState({ mathSsoStatus: 'ok' });
    render();
    if (role === 'teacher') {
      leaveFor(MATH_DASHBOARD_URL);
    } else {
      leaveFor(MATH_QUIZ_URL);
    }
    setTimeout(() => { updateState({ mathSsoStatus: '' }); render(); }, 2000);

  } else if (moduleId === 'multiplication-checklist') {
    leaveFor('/multiplication-checklist');

  } else if (moduleId === 'online-homework') {
    leaveFor('/online-homework');
  } else if (moduleId === 'ai-chat') {
    leaveFor('/ai-chat');
  } else if (moduleId === 'class-games') {
    leaveFor('/class-games');
  } else if (moduleId === 'homework') {
    leaveFor('/homework');

  } else if (moduleId === 'report') {
    // 考評報告模組（老師專用）
    leaveFor('/report.html');

  } else if (moduleId === 'chinese') {
    leaveFor('/chinese');

  } else if (moduleId === 'english') {
    leaveFor('/english');

  } else if (moduleId === 'phonics') {
    leaveFor('/phonics');

  } else if (moduleId === 'science-lab') {
    leaveFor('/science-lab');

  } else if (moduleId === 'science-inquiry') {
    leaveFor('/science-inquiry');

  } else if (moduleId === 'pet') {
    leaveFor('/pet');

  } else if (moduleId === 'pokemon-rpg') {
    leaveFor('/pokemon-rpg');

  } else if (moduleId === 'buzzer') {
    leaveFor('/buzzer');

  } else if (moduleId === 'game') {
    leaveFor('/games');

  } else if (moduleId === 'whiteboard') {
    if (role === 'teacher') {
      const url = `${WHITEBOARD_BASE}/class-teacher?room=${encodeURIComponent(user.name)}`;
      const existing = getActiveSessions().find(session => session.type !== 'buzzer' && session.teacherName === user.name);
      if (existing) leaveFor(url);
      else void import('../shared/classroom-audience-dialog.mjs').then(async ({ openAudienceDialog }) => {
        const audienceRules = await openAudienceDialog({
          title: currentLanguage() === 'en-US' ? 'Whiteboard classroom visibility' : '白板課堂可見範圍',
          confirmLabel: currentLanguage() === 'en-US' ? 'Start class' : '開始課堂', language: currentLanguage(),
        });
        if (audienceRules === null) return;
        sessionStorage.setItem(`whiteboard-audience:${user.name}`, JSON.stringify(audienceRules));
        window.location.href = url;
      }).catch(error => alert(error.message));
    } else {
      const sessions = getActiveSessions().filter(s => s.type !== 'buzzer');
      if (sessions.length === 0) {
        alert(t('no_live_class_alert'));
      } else {
        const s = sessions[0];
        const url = `${WHITEBOARD_BASE}/class-student?room=${encodeURIComponent(s.roomCode)}&name=${encodeURIComponent(user.name)}`;
        leaveFor(url);
      }
    }
  }
}

function joinTeacherSession(session) {
  if (session.type === 'buzzer') {
    leaveFor(`/buzzer?session=${encodeURIComponent(session.id)}`);
    return;
  }
  const user = state.currentUser;
  const url = `${WHITEBOARD_BASE}/class-student?room=${encodeURIComponent(session.roomCode)}&name=${encodeURIComponent(user.name)}`;
  leaveFor(url);
}

// =============================================
// 綁定事件
// =============================================
function bindEvents() {
  const loginForm = document.getElementById('loginForm');
  loginForm?.addEventListener('input', resetLoginRecovery);
  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    if (button.disabled) return;
    const idInput = loginForm.querySelector('#userIdInput');
    const passwordInput = loginForm.querySelector('#passwordInput');
    const feedback = loginForm.querySelector('.login-error');
    const message = feedback.querySelector('span');

    feedback.hidden = true;
    message.textContent = '';
    button.disabled = true;
    idInput.readOnly = true;
    passwordInput.readOnly = true;
    button.innerHTML = renderIcon('loader') + ' ' + t('login_btn_loading');

    let data;
    let failure = t('login_failed');
    try {
      data = await loginApi(idInput.value.trim().toUpperCase(), passwordInput.value);
      failure = data?.message || failure;
    } catch (error) {
      failure = t(error.name === 'TimeoutError' ? 'login_timeout' : 'login_unavailable');
      if (error.requestId) failure += ' · ' + error.requestId.slice(0, 8);
    }

    if (data?.success && data.student) {
      passwordInput.value = '';
      updateState({
        currentUser: {
          id: data.student.id,
          name: data.student.name,
          role: data.student.role,
          className: data.student.className || '',
          classNo: data.student.classNo || null,
          language: data.student.language || 'zh-HK',
        },
        loggedIn: true,
        adminUnlocked: false
      });
      render();
      window.BuiSound?.play('welcome');
      refreshHomework();
      return;
    }

    if (followToReviewSite(data)) passwordInput.value = '';
    message.textContent = failure;
    feedback.hidden = false;
    idInput.readOnly = false;
    passwordInput.readOnly = false;
    button.disabled = false;
    button.innerHTML = renderIcon('door') + ' ' + t('login_retry');
  });

  // 導航按鈕
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      const returningHome = state.activeView !== 'dashboard' && btn.dataset.view === 'dashboard';
      if (optionalViewState.get(btn.dataset.view)?.failed) optionalViewState.delete(btn.dataset.view);
      updateState({ activeView: btn.dataset.view });
      if (state.activeView === 'students') updateState({ studentsLoaded: false }); // 強制重新讀取
      render();
      if (returningHome && state.currentUser?.role === 'student') refreshHomework();
    });
  });

  document.querySelectorAll('[data-homework-total-toggle]').forEach(button => {
    button.addEventListener('click', () => {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      if (!panel) return;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!expanded));
      panel.hidden = expanded;
      button.querySelector('[data-homework-total-expand]').hidden = !expanded;
      button.querySelector('[data-homework-total-collapse]').hidden = expanded;
    });
  });

  document.getElementById('adminBtn')?.addEventListener('click', async () => {
    const account = state.currentUser;
    if (optionalViewState.get('admin')?.failed) optionalViewState.delete('admin');
    state.activeView = 'admin';
    state.studentsLoaded = false;
    state.subjectTeachersLoaded = false;
    state.subjectTeachersLoading = false;
    state.homeworkTermSettings = null;
    state.homeworkTermSettingsMessage = '';
    state.homeworkTermSettingsError = false;
    render();
    try {
      const response = await fetch('/api/auth/admin-status', { credentials: 'include' });
      const data = await response.json();
      if (state.currentUser !== account || state.activeView !== 'admin') return;
      const wasUnlocked = state.adminUnlocked;
      state.adminUnlocked = Boolean(response.ok && data.unlocked);
      if (state.adminUnlocked) void loadHomeworkTermSettings();
      else if (wasUnlocked) render();
    } catch {
      if (state.currentUser === account && state.activeView === 'admin' && state.adminUnlocked) {
        state.adminUnlocked = false;
        render();
      }
    }
  });

  document.getElementById('adminUnlockForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const button = document.getElementById('adminUnlockBtn');
    const error = document.getElementById('adminUnlockError');
    button.disabled = true;
    error.style.display = 'none';
    try {
      const response = await fetch('/api/auth/unlock-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password: document.getElementById('adminPassword').value }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || t('admin_pwd_wrong'));
      updateState({ adminUnlocked: true, studentsLoaded: false, subjectTeachersLoaded: false, subjectTeachersLoading: false });
      void loadHomeworkTermSettings();
    } catch (unlockError) {
      error.textContent = unlockError.message || t('admin_unlock_failed');
      error.style.display = 'block';
      button.disabled = false;
    }
  });

  document.getElementById('aiRulesBtn')?.addEventListener('click', () => leaveFor('/admin/ai-rules'));
  document.querySelectorAll('[data-module-access]').forEach(input => input.addEventListener('change', async () => {
    const account = state.currentUser, id = input.dataset.moduleAccess;
    const row = input.closest('.module-access-row'), note = row.querySelector('[role="status"]');
    input.disabled = true;
    row.classList.remove('failed');
    try {
      await saveModuleAccess(id, !input.checked);
      if (state.currentUser !== account) return;
      note.textContent = t(input.checked ? 'module_access_open' : 'module_access_closed');
      if (input.checked && ['homework', 'online-homework'].includes(id)) refreshHomework();
    } catch (error) {
      if (state.currentUser !== account) return;
      input.checked = !input.checked;
      row.classList.add('failed');
      note.textContent = error.message || t('module_access_error');
    } finally {
      input.disabled = false;
      // The page was drawn again while this was saving: show the saved state.
      if (!input.isConnected && state.currentUser === account && state.activeView === 'admin') render();
    }
  }));

  document.getElementById('reloadHomeworkTermSettings')?.addEventListener('click', loadHomeworkTermSettings);
  const termForm = document.getElementById('homeworkTermForm');
  const readTermForm = () => {
    const values = new FormData(termForm);
    return {
      ...state.homeworkTermSettings,
      activeTerm: values.get('activeTerm'),
      baseCoins: values.get('baseCoins'),
      terms: Object.fromEntries(['T1', 'T2', 'T3'].map(term => [term, {
        dateFrom: values.get(`${term}From`), dateTo: values.get(`${term}To`),
      }])),
    };
  };
  termForm?.addEventListener('input', () => { state.homeworkTermSettings = readTermForm(); });
  termForm?.addEventListener('submit', async event => {
    event.preventDefault();
    if (state.homeworkTermSaving) return;
    const account = state.currentUser;
    const { academicYear, activeTerm, terms, baseCoins } = readTermForm();
    state.homeworkTermSaving = true;
    termForm.querySelector('button').disabled = true;
    try {
      const saved = await requestHomeworkTermSettings({ academicYear, activeTerm, terms, baseCoins: Number(baseCoins) });
      if (state.currentUser !== account) return;
      updateState({ homeworkTermSettings: saved, homeworkTermSettingsError: false, homeworkTermSettingsMessage: t('homework_term_saved') });
    } catch (error) {
      if (state.currentUser !== account) return;
      updateState({ homeworkTermSettingsError: true, homeworkTermSettingsMessage: error.message || t('homework_term_save_error') });
    } finally {
      if (state.currentUser === account) {
        state.homeworkTermSaving = false;
        if (state.activeView === 'admin') render();
      }
    }
  });

  document.getElementById('subjectTeacherYear')?.addEventListener('change', event => {
    updateState({ subjectTeacherYear: event.target.value, subjectTeachersLoaded: false, subjectTeachersLoading: false });
    render();
  });

  document.getElementById('subjectTeacherClass')?.addEventListener('change', event => {
    updateState({ subjectTeacherClass: event.target.value, subjectTeachersLoaded: false, subjectTeachersLoading: false });
    render();
  });

  document.querySelectorAll('.subject-teacher-save-one').forEach(button => {
    button.addEventListener('click', async event => {
      const saveButton = event.currentTarget;
      const select = [...document.querySelectorAll('.subject-teacher-select')]
        .find(item => item.dataset.subject === saveButton.dataset.subject);
      if (!select) return;

      const academicYear = state.subjectTeacherYear || state.currentAcademicYear;
      const className = state.subjectTeacherClass || 'P1';
      saveButton.disabled = true;
      saveButton.textContent = t('subject_teacher_saving');
      try {
        const response = await fetch('/api/homework/subject-teachers', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            academicYear,
            className,
            subject: saveButton.dataset.subject,
            teacherId: select.value,
          }),
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || t('subject_teacher_save_failed'));
        await fetchSubjectTeacherSettings(academicYear, className);
        alert(t('subject_teacher_saved'));
        render();
      } catch (error) {
        alert(error.message || t('subject_teacher_save_failed'));
        saveButton.disabled = false;
        saveButton.textContent = t('subject_teacher_save_one');
      }
    });
  });

  document.getElementById('saveSubjectTeachers')?.addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const response = await fetch('/api/homework/subject-teachers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          academicYear: state.subjectTeacherYear || state.currentAcademicYear,
          className: state.subjectTeacherClass || 'P1',
          assignments: [...document.querySelectorAll('.subject-teacher-select')].map(select => ({
            subject: select.dataset.subject,
            teacherId: select.value,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || t('subject_teacher_save_failed'));
      await fetchSubjectTeacherSettings(state.subjectTeacherYear, state.subjectTeacherClass);
      alert(t('subject_teacher_saved'));
      render();
    } catch (error) {
      alert(error.message || t('subject_teacher_save_failed'));
      button.disabled = false;
    }
  });

  document.getElementById('studentAcademicYear')?.addEventListener('change', event => {
    updateState({ studentManagementYear: event.target.value, studentsLoaded: false });
    render();
  });

  // 學生升級
  document.getElementById('upgradeStudentsBtn')?.addEventListener('click', async () => {
    if (!confirm(t('confirm_upgrade'))) return;
    
    const btn = document.getElementById('upgradeStudentsBtn');
    btn.disabled = true;
    const originalText = btn.innerHTML;
    btn.innerHTML = `${renderIcon('loader')} ${t('upgrading')}`;
    
    try {
      const res = await fetch('/api/auth/upgrade-students', { 
        method: 'POST',
        credentials: 'include'
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        updateState({
          currentAcademicYear: data.currentAcademicYear,
          studentManagementYear: data.currentAcademicYear,
          studentsLoaded: false,
          subjectTeacherYear: data.currentAcademicYear,
          subjectTeachersLoaded: false,
          subjectTeachersLoading: false,
          homeworkTermSettings: null,
          homeworkTermSettingsMessage: '',
          homeworkTermSettingsError: false,
        });
        void loadHomeworkTermSettings();
        await fetchStudentsList(data.currentAcademicYear);
        render();
      } else {
        alert(t('upgrade_failed') + data.message);
      }
    } catch (err) {
      alert(t('connect_error'));
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalText;
    }
  });

  // 學生管理：新增學生
  document.getElementById('addStudentForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('addStudentBtn');
    const err = document.getElementById('addStudentError');
    btn.disabled = true;
    err.style.display = 'none';

    try {
      const res = await fetch('/api/auth/register-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          studentId: document.getElementById('newStudentId').value.trim(),
          name: document.getElementById('newStudentName').value.trim(),
          password: document.getElementById('newStudentPw').value,
          className: document.getElementById('newStudentClass')?.value.trim() || '',
          classNo: document.getElementById('newStudentClassNo')?.value.trim() || '',
          chineseGroup: document.getElementById('newStudentChi')?.value.trim() || '',
          englishGroup: document.getElementById('newStudentEng')?.value.trim() || '',
          mathGroup: document.getElementById('newStudentMath')?.value.trim() || '',
          role: 'student'
        })
      });
      const data = await res.json();
      if (data.success) {
        alert(t('student_added'));
        await fetchStudentsList();
        render();
      } else {
        err.textContent = data.message || t('add_failed');
        err.style.display = 'block';
        btn.disabled = false;
      }
    } catch (error) {
      err.textContent = t('connect_error');
      err.style.display = 'block';
      btn.disabled = false;
    }
  });

  document.getElementById('downloadStudentTemplateBtn')?.addEventListener('click', downloadStudentTemplate);

  document.getElementById('studentExcelInput')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    pendingBatchStudents = [];
    renderBatchPreview([]);
    if (!file) return;

    showBatchMessage(t('reading_file', { name: file.name }));
    try {
      pendingBatchStudents = await parseStudentFile(file);
      if (!pendingBatchStudents.length) {
        throw new Error(t('file_no_students'));
      }
      renderBatchPreview(pendingBatchStudents);
      showBatchMessage(t('read_ok_preview', { count: pendingBatchStudents.length }));
    } catch (error) {
      showBatchMessage(error.message || t('read_failed'), true);
    }
  });

  document.getElementById('importStudentsBtn')?.addEventListener('click', async () => {
    if (!pendingBatchStudents.length) return;
    const button = document.getElementById('importStudentsBtn');
    button.disabled = true;
    showBatchMessage(t('importing_students', { count: pendingBatchStudents.length }));

    try {
      const response = await fetch('/api/auth/register-students-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ students: pendingBatchStudents })
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || t('import_failed'));
      }

      const skippedSummary = data.skipped?.length
        ? t('import_skipped', {
            count: data.skipped.length,
            rows: data.skipped.slice(0, 3)
              .map(item => t('import_skipped_row', { row: item.rowNumber, reason: item.reason }))
              .join(t('import_skipped_join')),
          })
        : '';
      alert(`${data.message}${skippedSummary}`);
      pendingBatchStudents = [];
      await fetchStudentsList();
      render();
    } catch (error) {
      showBatchMessage(error.message || t('import_failed'), true);
      button.disabled = false;
    }
  });

  // Admin 管理：新增老師
  document.getElementById('addTeacherForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('addTeacherBtn');
    const err = document.getElementById('addTeacherError');
    btn.disabled = true;
    err.style.display = 'none';

    try {
      const res = await fetch('/api/auth/register-student', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          studentId: document.getElementById('newTeacherId').value.trim(),
          name: document.getElementById('newTeacherName').value.trim(),
          password: document.getElementById('newTeacherPw').value,
          role: 'teacher'
        })
      });
      const data = await res.json();
      if (data.success) {
        alert(t('teacher_added'));
        updateState({ subjectTeachersLoaded: false, subjectTeachersLoading: false });
        await fetchStudentsList();
        render();
      } else {
        err.textContent = data.message || t('add_failed');
        err.style.display = 'block';
        btn.disabled = false;
      }
    } catch (error) {
      err.textContent = t('connect_error');
      err.style.display = 'block';
      btn.disabled = false;
    }
  });

  const bindPasswordChangeRows = ({
    rowSelector, formSelector, toggleSelector, cancelSelector, messageSelector, endpoint, idField, messages,
  }) => {
    document.querySelectorAll(rowSelector).forEach(row => {
      const form = row.querySelector(formSelector);
      const toggle = row.querySelector(toggleSelector);
      const cancel = row.querySelector(cancelSelector);
      const message = row.querySelector(messageSelector);
      if (!form || !toggle || !cancel || !message) return;
      const save = form.querySelector('[type="submit"]');
      const close = () => {
        form.reset();
        form.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      };
      toggle.addEventListener('click', () => {
        message.hidden = true;
        if (!form.hidden) return close();
        form.hidden = false;
        toggle.setAttribute('aria-expanded', 'true');
        form.elements.password.focus();
      });
      cancel.addEventListener('click', () => { message.hidden = true; close(); });
      form.addEventListener('submit', async event => {
        event.preventDefault();
        message.hidden = true;
        message.classList.add('is-error');
        if (form.elements.password.value !== form.elements.confirmPassword.value) {
          message.textContent = t(messages.mismatch);
          message.hidden = false;
          form.elements.confirmPassword.focus();
          return;
        }
        save.disabled = cancel.disabled = toggle.disabled = true;
        save.textContent = t(messages.saving);
        try {
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              [idField]: form.dataset.id,
              password: form.elements.password.value,
              confirmPassword: form.elements.confirmPassword.value,
            }),
          });
          const data = await response.json();
          if (!response.ok || !data.success) throw new Error(data.message || t(messages.failed));
          close();
          message.classList.remove('is-error');
          message.textContent = t(messages.saved);
        } catch (error) {
          message.textContent = error.message || t(messages.failed);
        } finally {
          message.hidden = false;
          save.disabled = cancel.disabled = toggle.disabled = false;
          save.textContent = t(messages.save);
          if (form.hidden) toggle.focus();
        }
      });
    });
  };

  bindPasswordChangeRows({
    rowSelector: '.teacher-account-row',
    formSelector: '.teacher-password-form',
    toggleSelector: '.teacher-password-toggle',
    cancelSelector: '.teacher-password-cancel',
    messageSelector: '.teacher-password-message',
    endpoint: '/api/auth/change-teacher-password',
    idField: 'teacherId',
    messages: {
      mismatch: 'teacher_password_mismatch',
      saving: 'teacher_password_saving',
      save: 'teacher_password_save',
      saved: 'teacher_password_saved',
      failed: 'teacher_password_failed',
    },
  });

  bindPasswordChangeRows({
    rowSelector: '.management-student-row',
    formSelector: '.student-password-form',
    toggleSelector: '.student-password-toggle',
    cancelSelector: '.student-password-cancel',
    messageSelector: '.student-password-message',
    endpoint: '/api/auth/change-student-password',
    idField: 'studentId',
    messages: {
      mismatch: 'student_password_mismatch',
      saving: 'student_password_saving',
      save: 'student_password_save',
      saved: 'student_password_saved',
      failed: 'student_password_failed',
    },
  });

  // 學生管理：刪除
  document.querySelectorAll('.delete-student-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const sid = btn.dataset.id;
      if (!confirm(t('confirm_delete_student', { id: sid }))) return;
      
      btn.disabled = true;
      try {
        const res = await fetch(`/api/auth/delete-student/${sid}`, {
          method: 'DELETE',
          credentials: 'include'
        });
        const data = await res.json();
        if (data.success) {
          alert(t('account_deleted'));
          updateState({ subjectTeachersLoaded: false, subjectTeachersLoading: false });
          await fetchStudentsList();
        render();
        } else {
          alert(t('delete_failed') + (data.message || t('unknown_error')));
          btn.disabled = false;
        }
      } catch (err) {
        alert(t('connect_error'));
        btn.disabled = false;
      }
    });
  });
  // 學生資料行內編輯
  document.querySelectorAll('.inline-edit').forEach(select => {
    select.addEventListener('change', async (e) => {
      const studentId = e.target.dataset.id;
      const field = e.target.dataset.field;
      const value = e.target.value;
      const originalValue = e.target.getAttribute('data-original-value') || '';
      
      e.target.disabled = true;
      try {
        const res = await fetch('/api/auth/update-student', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ studentId, field, value })
        });
        const data = await res.json();
        if (data.success) {
          // 更新本地狀態
          const student = state.studentsList.find(s => s.id === studentId);
          if (student) student[field] = value;
          e.target.setAttribute('data-original-value', value);
          if (field === 'className' || field === 'classNo') {
            await fetchStudentsList();
            render();
            return;
          }
        } else {
          alert(t('update_failed') + (data.message || t('unknown_error')));
          e.target.value = originalValue; // 回復原本的值
        }
      } catch (err) {
        alert(t('connect_error'));
        e.target.value = originalValue; // 回復原本的值
      } finally {
        e.target.disabled = false;
      }
    });
    // 儲存原始值以便失敗時回復
    select.setAttribute('data-original-value', select.value);
  });

  // 儲存設定
  document.getElementById('settingsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const settings = {
      language: fd.get('language')
    };
    
    // 儲存到本地
    try { localStorage.setItem('buiSettings', JSON.stringify(settings)); } catch { /* Account preferences still save. */ }

    // 同步語言設定到資料庫
    if (state.loggedIn) {
      try {
        await fetch('/api/auth/language', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ language: settings.language })
        });
        state.currentUser.language = settings.language;
      } catch (err) {
        console.error('Failed to sync language to server', err);
      }
    }

    state.activeView = 'dashboard';
    render();
  });

  // 登出
  document.getElementById('logoutBtn')?.addEventListener('click', () => {
    state.loggedIn = false;
    state.currentUser = null;
    state.activeView = 'dashboard';
    state.mathSsoStatus = '';
    state.homeworkAccess = false;
    state.aiChat = null;
    state.homeworkPending = [];
    state.onlineHomework = [];
    state.homeworkHistory = [];
    state.homeworkTerm = null;
    state.homeworkReward = null;
    state.homeworkTermSettings = null;
    state.homeworkTermSaving = false;
    state.homeworkPendingLoaded = false;
    state.homeworkPendingError = false;
    state.adminUnlocked = false;
    state.studentsLoaded = false;
    clearSession();
    render();
  });

  // 開啟數學
  document.getElementById('openMathBtn')?.addEventListener('click', () => openModule('math'));

  // 老師：開啟白板
  document.getElementById('openBoardBtn')?.addEventListener('click', () => openModule('whiteboard', 'teacher'));
  document.getElementById('openBuzzerBtn')?.addEventListener('click', () => openModule('buzzer', 'teacher'));

  // 老師：重新進入白板
  document.getElementById('rejoinBoardBtn')?.addEventListener('click', () => {
    const user = state.currentUser;
    const url = `${WHITEBOARD_BASE}/class-teacher?room=${encodeURIComponent(user.name)}`;
    leaveFor(url);
  });

  // 老師：結束課堂
  document.getElementById('endSessionBtn')?.addEventListener('click', () => {
    if (confirm(t('confirm_end_board'))) {
      endTeacherSession(state.currentUser.name);
      // 不需手動 render()，因為 endTeacherSession 完成後會 fetchActiveSessions 自動重繪
    }
  });

  // 學生：加入老師課堂
  document.querySelectorAll('[data-session-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sessions = getActiveSessions();
      const session = sessions.find(s => s.teacherId === btn.dataset.sessionId);
      if (session) { window.BuiSound?.play('join'); joinTeacherSession(session); }
    });
  });

  // 模組卡片按鈕
  document.querySelectorAll('[data-open-module]').forEach(btn => {
    btn.addEventListener('click', () => {
      const role = state.currentUser?.role || 'student';
      openModule(btn.dataset.openModule, role);
    });
  });
}

// =============================================
// 主渲染函數
// =============================================
const optionalViews = {
  settings: () => import('./views/Settings.js').then(module => module.renderSettingsPage),
  students: () => import('./views/Admin.js').then(module => module.renderStudentManagement),
  admin: () => import('./views/Admin.js').then(module => module.renderAdminPage),
};
const optionalViewState = new Map();
function renderOptionalView() {
  const key = state.activeView;
  const load = optionalViews[key];
  if (!load || (key !== 'settings' && state.currentUser.role !== 'teacher')) return '';
  let view = optionalViewState.get(key);
  if (!view) {
    view = {};
    optionalViewState.set(key, view);
    const refresh = () => { if (state.loggedIn && state.activeView === key) render(); };
    void load().then(renderer => { view.render = renderer; refresh(); }, () => { view.failed = true; refresh(); });
  }
  if (view.render) return view.render(() => { if (state.loggedIn && state.activeView === key) render(); });
  const english = currentLanguage() === 'en-US';
  const message = view.failed
    ? (english ? 'This section could not load.' : '這個功能暫時未能載入。')
    : (english ? 'Loading…' : '載入中…');
  return '<p role="status">' + message + '</p>';
}

function render() {
  window.BuiSound?.setScene(state.loggedIn && state.activeView === 'dashboard' ? 'school' : '');
  if (state.loggedIn && state.currentUser.role === 'teacher' && state.activeView === 'dashboard' && !state.studentsLoaded) {
    const account = state.currentUser;
    updateState({ studentsLoaded: true });
    void fetchStudentsList().then(loaded => {
      if (loaded && state.currentUser === account && state.activeView === 'dashboard') render();
    });
  }
  document.getElementById('app').innerHTML = state.loggedIn ? renderShell(renderOptionalView()) : renderLogin();
  bindEvents();
}

let termSettingsRequest = 0;
async function loadHomeworkTermSettings() {
  const account = state.currentUser;
  const request = ++termSettingsRequest;
  state.homeworkTermSettingsError = false;
  if (state.activeView === 'admin') render();
  try {
    const settings = await requestHomeworkTermSettings();
    if (state.currentUser === account && request === termSettingsRequest) state.homeworkTermSettings = settings;
  } catch {
    if (state.currentUser === account && request === termSettingsRequest) state.homeworkTermSettingsError = true;
  }
  if (state.currentUser === account && request === termSettingsRequest && state.activeView === 'admin') render();
}

// index.html 已預先顯示 boot splash；等 checkSession 回來才 render，
// 避免已登入的學生先看到閃過的登入頁再切換到首頁。
let homeworkRefreshedAt = 0;
function refreshHomework() {
  if (!state.loggedIn) return;
  homeworkRefreshedAt = Date.now();
  const accountId = state.currentUser.id;
  // Do not replace a settings/admin form opened while these reads were pending.
  fetchHomeworkInfo().finally(() => {
    if (state.loggedIn && state.currentUser?.id === accountId && ['dashboard', 'modules'].includes(state.activeView)) render();
  });
}
window.addEventListener('buio:modules-changed', refreshHomework);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.activeView === 'dashboard' && state.currentUser?.role === 'student'
    && Date.now() - homeworkRefreshedAt > 30000) refreshHomework();
});
const identityReady = document.documentElement.dataset.sessionState === 'anonymous' ? Promise.resolve() : checkSession();
identityReady.finally(() => {
  render();
  window.BuiBoot?.ready();
  window.BuiNetwork?.pageReady?.();
  window.BuiLoading?.ready();
  const url = new URL(location.href);
  if (url.searchParams.has('_reload')) {
    url.searchParams.delete('_reload');
    history.replaceState(history.state, '', url);
  }
  refreshHomework();
});

const { t } = window.BuiI18n;

const $ = selector => document.querySelector(selector);

const state = { classAccents: {}, defaultAccent: 'en-gb' };

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'include',
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.message || t('p.loadFailed')), { status: response.status });
  return data;
}

let toastTimer;
function toast(message) {
  if (window.BuiLoading?.notify(message)) return;
  const node = $('#toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 2200);
}

function updateAccentControls() {
  const className = $('#className').value;
  const disabled = !className;
  $('#classAccent').disabled = disabled;
  $('#saveAccent').disabled = disabled;
  if (disabled) {
    $('#classAccent').value = state.defaultAccent;
    $('#accentHelp').textContent = t('p.pickClassFirst');
    return;
  }
  const accent = state.classAccents[className] || state.defaultAccent;
  $('#classAccent').value = accent;
  $('#accentHelp').textContent = t('p.accentApplied', { className, accent: t(accent === 'en-us' ? 'p.accentUsName' : 'p.accentGbName') });
}

function escapeHtml(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function formatDate(value) {
  if (!value) return t('p.notStarted');
  return new Intl.DateTimeFormat('zh-HK', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function renderTotals(students) {
  const active = students.filter(item => item.attempts > 0).length;
  const mastered = students.reduce((sum, item) => sum + item.masteredWords, 0);
  const stars = students.reduce((sum, item) => sum + item.totalStars, 0);
  $('#teacherTotals').innerHTML = [
    ['people', students.length, t('p.studentCount')], ['train', active, t('p.startedCount')], ['star', stars, t('p.classStars')],
  ].map(([icon, value, label]) => `<div class="summary-card"><span class="summary-icon"><i data-icon="${icon}"></i></span><div><strong>${value}</strong><span>${label}${label === t('p.classStars') ? t('p.masteredSuffix', { count: mastered }) : ''}</span></div></div>`).join('');
}

function renderRows(students) {
  $('#studentRows').innerHTML = students.length ? students.map(student => `<tr>
    <td>${escapeHtml(student.name)} <small>${escapeHtml(student.id)}</small></td>
    <td>${escapeHtml(student.className || '—')} (${student.classNo ?? '—'})</td>
    <td>${student.attempts}</td>
    <td>${student.masteredWords}/${student.totalWords}</td>
    <td><span data-icon="star">${student.totalStars}</span></td>
    <td>${escapeHtml(formatDate(student.lastAttemptAt))}</td>
  </tr>`).join('') : `<tr><td class="empty-row" colspan="6">${escapeHtml(t('p.noStudents'))}</td></tr>`;
}

let summaryRequest = 0;
async function loadSummary({ preserveClass = true } = {}) {
  const request = ++summaryRequest;
  const year = $('#academicYear').value;
  const selectedClass = preserveClass ? $('#className').value : '';
  const query = new URLSearchParams();
  if (year) query.set('academicYear', year);
  if (selectedClass) query.set('className', selectedClass);
  $('#studentRows').innerHTML = `<tr><td colspan="6">${escapeHtml(t('p.loading'))}</td></tr>`;
  // The totals belong to the class shown before this one.
  $('#teacherTotals').replaceChildren();
  try {
    const data = await api(`/api/phonics/teacher/summary?${query}`);
    if (request !== summaryRequest) return; // another class was chosen meanwhile
    state.classAccents = data.classAccents || {};
    state.defaultAccent = data.defaultAccent || 'en-gb';
    if (!$('#academicYear').options.length) {
      $('#academicYear').innerHTML = data.academicYears.map(item => `<option value="${escapeHtml(item)}" ${item === data.academicYear ? 'selected' : ''}>${escapeHtml(item)}</option>`).join('');
    }
    const classSelect = $('#className');
    const keep = selectedClass && data.classes.includes(selectedClass) ? selectedClass : '';
    classSelect.innerHTML = `<option value="">${escapeHtml(t('p.allClasses'))}</option>${data.classes.map(item => `<option value="${escapeHtml(item)}" ${item === keep ? 'selected' : ''}>${escapeHtml(item)}</option>`).join('')}`;
    renderTotals(data.students);
    renderRows(data.students);
    updateAccentControls();
  } catch (error) {
    if (request !== summaryRequest) return;
    if (error.status === 401 || error.status === 403) return location.replace('/');
    $('#studentRows').innerHTML = '<tr><td colspan="6" data-summary-loading></td></tr>';
    window.BuiLoading.recover(error, () => loadSummary({ preserveClass }), $('[data-summary-loading]'));
  }
}

$('#academicYear').addEventListener('change', () => loadSummary({ preserveClass: false }));
$('#className').addEventListener('change', () => { updateAccentControls(); loadSummary(); });
$('#refreshSummary').addEventListener('click', () => loadSummary());
$('#saveAccent').addEventListener('click', async () => {
  const academicYear = $('#academicYear').value;
  const className = $('#className').value;
  const accent = $('#classAccent').value;
  if (!className) return;
  $('#saveAccent').disabled = true;
  try {
    const data = await api('/api/phonics/teacher/accent', {
      method: 'PUT', body: JSON.stringify({ academicYear, className, accent }),
    });
    if ($('#academicYear').value === academicYear) state.classAccents[className] = data.setting.accent;
    updateAccentControls();
    toast(t('p.accentSaved', { className, accent: data.accentLabel }));
  } catch (error) {
    toast(error.message);
    $('#saveAccent').disabled = !$('#className').value;
  }
});
loadSummary({ preserveClass: false });

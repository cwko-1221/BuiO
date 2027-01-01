import { state, updateState } from './store.js';
import { t } from './i18n.js';
import { isModuleHidden, setHiddenModules } from './config.js';
import { requestAuth, resetLoginRecovery } from './login-recovery.js';
export { followToReviewSite, loginApi, resetLoginRecovery } from './login-recovery.js';

let activeSessionsCache = [];
let sessionRequest = null;
let sessionGeneration = 0;
let nextSessionPoll = 0;
let sessionFailures = 0;
const sessionListeners = new Set();
const refreshSessions = () => { nextSessionPoll = 0; };
addEventListener('online', refreshSessions);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshSessions(); });

export function getActiveSessions() {
  return activeSessionsCache;
}

export async function checkSession() {
  try {
    const data = await requestAuth('/api/auth/me', 5000);
    if (data?.success && data.student) {
      updateState({
        currentUser: {
          id: data.student.id,
          name: data.student.name,
          role: data.student.role,
          className: data.student.className || '',
          language: data.student.language || 'zh-HK',
        },
        loggedIn: true
      });
      return true;
    }
  } catch { /* Show the sign-in form if the session cannot be confirmed. */ }
  return false;
}

export async function fetchHomeworkInfo() {
  const generation = sessionGeneration, accountId = state.currentUser?.id;
  if (!state.loggedIn || !accountId) return false;
  const current = () => generation === sessionGeneration && state.loggedIn && state.currentUser?.id === accountId;
  const read = async url => {
    const response = await fetch(url, { credentials: 'include' });
    const data = await response.json();
    if (!response.ok || !data.success) throw Error('Homework information unavailable');
    return data;
  };
  // Neither request depends on the other. Publish each part as it arrives,
  // without delaying the authenticated portal or another account's session.
  const homework = !isModuleHidden('homework');
  const access = !homework ? Promise.resolve(false) : read('/api/homework/meta').then(meta => {
    if (current()) updateState({ homeworkAccess: Boolean(meta.canAccess) });
    return Boolean(meta.canAccess);
  }).catch(() => false);
  const pending = homework && state.currentUser.role === 'student'
    ? read('/api/homework/pending').then(data => {
        if (current()) updateState({
          homeworkPending: data.pending || [], homeworkHistory: data.history || [],
          homeworkTerm: data.term, homeworkReward: data.reward,
          homeworkPendingLoaded: true, homeworkPendingError: false,
        });
      }).catch(() => { if (current()) updateState({ homeworkPendingLoaded: true, homeworkPendingError: true }); })
    : Promise.resolve();
  // A reminder only: the home page is complete without it.
  const online = !isModuleHidden('online-homework') && state.currentUser.role === 'student'
    ? read('/api/online-homework/mine').then(data => {
        if (current()) updateState({ onlineHomework: data.homeworks.filter(row => row.state !== 'submitted') });
      }).catch(() => {})
    : Promise.resolve();
  // Pupils have the AI chat only when their class is open; teachers see who waits for them.
  const ai = isModuleHidden('ai-chat') ? Promise.resolve()
    : read('/api/ai-chat/home').then(({ open, waiting }) => { if (current()) updateState({ aiChat: { open, waiting } }); }).catch(() => {});
  const [canAccess] = await Promise.all([access, pending, online, ai]);
  return canAccess;
}

export async function requestHomeworkTermSettings(settings) {
  const response = await fetch('/api/homework/term-settings', {
    credentials: 'include', cache: 'no-store',
    ...(settings && { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) }),
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.message || t('homework_term_save_error'));
  return data;
}

export async function saveModuleAccess(id, hidden) {
  const response = await fetch('/api/platform/modules/' + encodeURIComponent(id), {
    method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hidden }),
  }).catch(() => { throw new Error(t('module_access_error')); });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) throw new Error(data.message || t('module_access_error'));
  setHiddenModules(data.hiddenModules);
}

export function clearSession() {
  resetLoginRecovery();
  window.BuiReliable?.clear();
  sessionGeneration++;
  sessionRequest = null;
  nextSessionPoll = 0;
  sessionListeners.clear();
  activeSessionsCache = [];
  return fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
}

export async function fetchActiveSessions(onUpdate) {
  if (!state.loggedIn || document.hidden || Date.now() < nextSessionPoll) return;
  if (onUpdate) sessionListeners.add(onUpdate);
  if (sessionRequest) return sessionRequest;
  const generation = sessionGeneration;
  const accountId = state.currentUser?.id;
  sessionRequest = (async () => {
    try {
      const request = window.BuiLoading?.fetch || window.fetch.bind(window);
      const res = await request('/api/classroom/sessions', { credentials: 'include', cache: 'no-store' }, { timeoutMs: 12000 });
      if (!res.ok) throw new Error('Session lookup failed');
      const data = await res.json();
      if (!data.success) throw new Error('Session lookup failed');
      if (generation !== sessionGeneration || state.currentUser?.id !== accountId || !state.loggedIn) return;
      const sessions = ['whiteboard', 'buzzer'].flatMap((type, index) => {
        const rows = index === 0 ? data.whiteboards : data.buzzers;
        return Array.isArray(rows) ? rows.map(row => ({ ...row, type })) : activeSessionsCache.filter(row => row.type === type);
      });
      sessionFailures = data.partial ? sessionFailures + 1 : 0;
      const modulesChanged = setHiddenModules(data.hiddenModules);
      if (modulesChanged) window.dispatchEvent(new Event('buio:modules-changed'));
      const aiChanged = Boolean(data.aiChat) && JSON.stringify(data.aiChat) !== JSON.stringify(state.aiChat);
      if (aiChanged) updateState({ aiChat: data.aiChat });
      if (modulesChanged || aiChanged || JSON.stringify(activeSessionsCache) !== JSON.stringify(sessions)) {
        activeSessionsCache = sessions;
        for (const listener of sessionListeners) listener(sessions);
      }
    } catch { sessionFailures++; }
    finally {
      if (generation === sessionGeneration) {
        nextSessionPoll = Date.now() + Math.min(30000, 10000 * 2 ** Math.min(sessionFailures, 2)) + Math.random() * 1000;
        sessionRequest = null;
        sessionListeners.clear();
      }
    }
  })();
  return sessionRequest;
}

export function endTeacherSession(roomId) {
  nextSessionPoll = 0;
  return fetch('/api/whiteboard/sessions/end', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roomId })
  });
}

export async function fetchStudentsList(academicYear = state.studentManagementYear || '') {
  try {
    const query = academicYear ? `?academicYear=${encodeURIComponent(academicYear)}` : '';
    const res = await fetch(`/api/stats/teacher/all-users${query}`, { credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        updateState({
          studentsList: data.students,
          studentsLoaded: true,
          academicYears: data.academicYears || state.academicYears,
          currentAcademicYear: data.currentAcademicYear || state.currentAcademicYear,
          studentManagementYear: data.academicYear || academicYear || data.currentAcademicYear,
        });
        return true;
      }
    }
  } catch (e) {
    console.error('Fetch users error:', e);
  }
  return false;
}

export async function fetchSubjectTeacherSettings(academicYear = state.subjectTeacherYear || state.currentAcademicYear, className = state.subjectTeacherClass || 'P1') {
  try {
    const query = `?academicYear=${encodeURIComponent(academicYear)}&className=${encodeURIComponent(className)}`;
    const res = await fetch(`/api/homework/subject-teachers${query}`, { credentials: 'include' });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || t('subject_teacher_load_failed'));
    updateState({
      subjectTeachers: data.assignments || [],
      subjectTeacherSubjects: data.subjects || [],
      subjectTeacherTeachers: data.teachers || [],
      subjectTeacherYear: data.academicYear || academicYear,
      subjectTeacherClass: data.className || className,
      subjectTeachersLoaded: true,
      subjectTeachersLoading: false,
      subjectTeacherError: '',
    });
    return true;
  } catch (error) {
    updateState({ subjectTeachersLoaded: true, subjectTeachersLoading: false, subjectTeacherError: error.message || t('subject_teacher_load_failed') });
    return false;
  }
}

export async function addStudentApi(payload) {
  return fetch('/api/stats/teacher/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    credentials: 'include'
  });
}

export async function deleteStudentApi(studentId) {
  return fetch(`/api/stats/teacher/students/${studentId}`, {
    method: 'DELETE',
    credentials: 'include'
  });
}

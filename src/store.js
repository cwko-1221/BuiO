export const state = {
  loggedIn: false,
  currentUser: null,
  activeView: 'dashboard',
  mathSsoStatus: '',
  studentsList: [],
  studentsLoaded: false,
  academicYears: [],
  currentAcademicYear: '2025-26',
  studentManagementYear: '',
  adminUnlocked: false,
  subjectTeacherYear: '',
  subjectTeacherClass: 'P1',
  subjectTeachers: [],
  subjectTeacherSubjects: [],
  subjectTeacherTeachers: [],
  subjectTeachersLoaded: false,
  subjectTeachersLoading: false,
  subjectTeacherError: '',
  homeworkAccess: false,
  aiChat: null, // { open } for a pupil, { waiting } for a teacher
  homeworkPending: [],
  onlineHomework: [],
  homeworkHistory: [],
  homeworkTerm: null,
  homeworkReward: null,
  homeworkTermSettings: null,
  homeworkTermSettingsMessage: '',
  homeworkTermSettingsError: false,
  homeworkPendingLoaded: false,
  homeworkPendingError: false,
};

export function updateState(newState) {
  Object.assign(state, newState);
}

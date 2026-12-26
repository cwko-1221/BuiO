'use strict';
// A make-believe school for the AI assistant: every name and number is invented.
// Seven P3 and five P5 pupils with maths practice, examinations, missing homework and
// times tables. The same call always makes the same school.
const TAGS = ['add_wi18_nc', 'add_wi18_c', 'sub_wi18_nb', 'add_2n_3d_c', 'sub_2n_3d_b', 'sub_2n_3d_nb'];
const PUPILS = [
  ['S1000001', '陳大文 CHAN Tai Man', 'P3', 1, 'A組'], ['S1000002', '黃詠詩 WONG Wing Sze', 'P3', 2, 'A組'], ['S1000003', '王明 WONG Ming', 'P3', 3, 'A組'], ['S1000004', '李家明 LEE Ka Ming', 'P3', 4, 'A組'],
  ['S1000005', '張樂天 CHEUNG Lok Tin', 'P3', 5, 'B組'], ['S1000006', '何子軒 HO Tsz Hin Jacky', 'P3', 6, 'B組'], ['S1000007', 'Maya Rai', 'P3', 7, 'B組'],
  ['S1000011', '周美玲 CHOW Mei Ling', 'P5', 1, 'A組'], ['S1000012', '吳家明 NG Ka Ming', 'P5', 2, 'A組'], ['S1000013', '林志偉 LAM Chi Wai', 'P5', 3, 'A組'], ['S1000014', '鄭曉彤 CHENG Hiu Tung', 'P5', 4, 'B組'], ['S1000015', '陳大文 CHAN Tai Man Peter', 'P5', 5, 'B組'],
];
const LEFT = '馮一帆';     // only in old results
function make({ passwordhash = '', now = Date.now() } = {}) {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const day = ago => new Date(now - ago * 86400000 + 8 * 3600000).toISOString().slice(0, 10);
  const start = Number(new Date(now + 8 * 3600000).toISOString().slice(0, 4)) - (new Date(now + 8 * 3600000).getUTCMonth() < 8 ? 1 : 0), year = `${start}-${String(start + 1).slice(-2)}`;
  const users = [['T1', '陳老師'], ['T2', '李老師']].map(([studentid, name]) => ({ studentid, name, role: 'teacher', classname: '', classno: null, language: 'zh-HK', passwordhash }));
  const studentStats = [], questionLogs = [], multiplicationChecks = [], studentAcademicYears = [];
  for (const [at, [id, name, classname, classno, group]] of PUPILS.entries()) {
    users.push({ studentid: id, name, role: 'student', classname, classno, chinesegroup: group, englishgroup: group, mathgroup: group, language: 'zh-HK', passwordhash });
    studentAcademicYears.push({ academicYear: year, studentId: id, name, className: classname, classNo: classno, chineseGroup: group, englishGroup: group, mathGroup: group });
    for (const [i, tag] of TAGS.entries()) {
      const done = 10 + i * 2, correct = Math.round(done * Math.max(0.2, 0.95 - at % 7 * 0.06 - i * 0.07));
      studentStats.push({ studentid: id, tag, totalattempted: done, totalcorrect: correct, accuracyrate: correct / done * 100 });
      for (let n = 0; n < done; n++) { const a = 200 + Math.floor(random() * 700), b = 100 + Math.floor(random() * 99), ok = n * 7 % done < correct; questionLogs.push({ id: questionLogs.length + 1, studentid: id, tag, question: `${a} - ${b}`, correctanswer: String(a - b), useranswer: String(ok ? a - b : a - b + 10), iscorrect: ok, timespent: 12, timestamp: new Date(now - (n * 5 + i) * 86400000).toISOString() }); }
    }
    if (classname === 'P3') for (const table of [2, 3, 5]) multiplicationChecks.push({ id: multiplicationChecks.length + 1, studentid: id, teacherid: 'T1', tableNumber: table, isSuccess: at % 3 !== 0, createdAt: new Date(now).toISOString() });
  }
  const names = grade => PUPILS.filter(row => row[2] === grade).map(row => row[1].replace(/[^\p{Script=Han}]/gu, '') || row[1]);
  const exam = (from, term, grade, list, drop) => ({ schoolYear: `${from}/${from + 1}`, termCode: term, termLabel: term, grade, gradeNum: Number(grade[1]), className: `${grade[1]}A`,
    subjects: [['中文', 300], ['英文', 300], ['數學', 300], ['常識', 100]].map(([name, maxScore]) => ({ name, maxScore, isGrade: false, subItems: [] })),
    students: list.map((name, i) => ({ classNo: i + 1, name, hasScores: true, scores: Object.fromEntries(['中文', '英文', '數學', '常識'].map((subject, j) => [subject, { total: subject === '常識' ? 90 - i * 6 : 270 - i * 22 - j * 9 - drop, items: {} }])) })),
    classAverage: Object.fromEntries(['中文', '英文', '數學', '常識'].map((subject, j) => [subject, subject === '常識' ? 90 - (list.length - 1) * 3 : 270 - (list.length - 1) * 11 - j * 9 - drop])) });
  const assessmentImports = [{ id: 'import-1', filename: 'exam.xls', uploadedAt: new Date(now).toISOString(), records: [exam(start - 1, 'T1A3', 'P2', [...names('P3'), LEFT], 12), exam(start, 'T1A1', 'P3', names('P3'), 0), exam(start, 'T1A1', 'P5', names('P5'), 20)] }];
  const status = (id, missing, madeUp = false) => ({ studentId: id, status: missing ? 'missing' : 'complete', madeUp });
  const homeworkRecords = [1, 3, 6, 9].map((ago, i) => ({ id: i + 1, academicYear: year, className: 'P3', subject: i % 2 ? 'chinese-a' : 'math-a', date: day(ago) < `${start}-09-01` ? `${start}-09-0${i + 1}` : day(ago),
    homeworks: [{ id: `h${i}`, title: i % 2 ? '寫字簿' : `數學作業 ${i + 1}`, statuses: PUPILS.slice(0, 4).map(([id], n) => status(id, n === 2 || (n === 0 && i < 2), n === 0)) }], createdBy: 'T1' }));
  return { users, studentStats, questionLogs, multiplicationChecks, studentAcademicYears, assessmentImports, homeworkRecords,
    homeworkSubjectTeachers: [{ id: 1, academicYear: year, className: 'P3', subject: 'math-a', teacherId: 'T1' }], platformSettings: { currentAcademicYear: year } };
}
module.exports = { make, PUPILS, LEFT };

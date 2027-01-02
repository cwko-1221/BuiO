const assert = require('node:assert/strict');
const { test } = require('node:test');
const { normalizeRules, matchesRules, describeRules, currentStudentEnrollment } = require('./classroom-audience');
const years = require('../math-app/repositories/academic-years.repo');

const p1a = { className: 'P1', chineseGroup: 'A', englishGroup: 'B', mathGroup: 'C' };
const p2b = { className: 'P2', chineseGroup: 'B', englishGroup: 'B', mathGroup: 'A' };

test('unset scope remains visible to all students, including ungrouped accounts', () => {
  assert.deepEqual(normalizeRules(), []);
  assert.equal(matchesRules(null, []), true);
  assert.equal(describeRules([]), '所有學生');
  assert.deepEqual(normalizeRules([{ classNames: ['P1'] }, {}]), []);
});

test('multiple classes combine with the selected subject groups, not a different subject', () => {
  const rules = normalizeRules([{ classNames: ['P1', 'P2'], groupField: 'chineseGroup', groupNames: ['A'] }]);
  assert.equal(matchesRules(p1a, rules), true);
  assert.equal(matchesRules(p2b, rules), false);
  assert.equal(matchesRules(null, rules), false);
  assert.match(describeRules(rules), /中文 A/);
});

test('alternative ranges allow class/group combinations without widening other classes', () => {
  const rules = normalizeRules([
    { classNames: ['P1'], groupField: 'chineseGroup', groupNames: ['A'] },
    { classNames: ['P2'], groupField: 'englishGroup', groupNames: ['B'] },
  ]);
  assert.equal(matchesRules(p1a, rules), true);
  assert.equal(matchesRules(p2b, rules), true);
  assert.equal(matchesRules({ ...p1a, className: 'P3' }, rules), false);
  assert.equal(matchesRules({ ...p1a, chineseGroup: 'C' }, rules), false);
});

test('class-only and group-only ranges work, and malformed restrictions do not become public', () => {
  assert.equal(matchesRules(p1a, normalizeRules([{ classNames: ['P1'] }])), true);
  assert.equal(matchesRules(p2b, normalizeRules([{ groupField: 'mathGroup', groupNames: ['A'] }])), true);
  assert.throws(() => normalizeRules([{ classNames: 'P1' }]), { status: 400 });
  assert.throws(() => normalizeRules([{ groupField: 'scienceGroup' }]), { status: 400 });
  assert.throws(() => normalizeRules([{ groupNames: ['A'] }]), { status: 400 });
});

test('student audience checks use the exact account ID and current academic year', async t => {
    let currentYear = '2025-26';
    t.mock.method(years, 'getCurrentAcademicYear', async () => currentYear);
    const lookup = t.mock.method(years, 'findEnrollment', async (academicYear, studentId) => {
        if (studentId === 'Teacher1') return { studentId, role: 'teacher' };
        if (studentId === 'Student1') return { academicYear, studentId, role: 'student', className: academicYear === '2025-26' ? 'P1' : 'P2' };
        return null;
    });
    assert.equal((await currentStudentEnrollment('Student1')).className, 'P1');
    currentYear = '2026-27';
    assert.equal((await currentStudentEnrollment('Student1')).className, 'P2');
    assert.equal(await currentStudentEnrollment('student1'), null);
    assert.equal(await currentStudentEnrollment('Teacher1'), null);
    assert.deepEqual(lookup.mock.calls.map(call => call.arguments), [
        ['2025-26', 'Student1'], ['2026-27', 'Student1'], ['2026-27', 'student1'], ['2026-27', 'Teacher1'],
    ]);
});

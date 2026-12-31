const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { DataManager } = require('../report-app/js/dataManager');

// Exercise the actual statistics cards, including the denominator shown below each figure.
function render(view, records, paper = '') {
    const node = {};
    const scope = {
        DataManager, document: { getElementById: () => node },
        subjectLabel: name => name, t: (key, args) => args?.pct ?? args?.count ?? key,
    };
    const src = fs.readFileSync(require.resolve('../report-app/js/' + view), 'utf8');
    const page = vm.runInNewContext(src + '\n' + view[0].toUpperCase() + view.slice(1), scope);
    page._renderStats(records, '數學', paper);
    const fields = kind => Array.from(node.innerHTML.matchAll(new RegExp('class="stat-' + kind + '">([^<]*)<', 'g')), m => m[1]);
    return { values: fields('value'), notes: fields('sub') };
}

function record(maxScore, ...scores) {
    const students = scores.map(total => ({ hasScores: total !== null, scores: { 數學: { total } } }));
    return { grade: 'P4', subjects: [{ name: '數學', maxScore }], student: students[0], students };
}

test('individual subject averages and first-to-last change use each exam’s own maximum', () => {
    const records = [record(50, 40), record(100, 90)];
    const stats = render('studentView', records);
    assert.deepEqual(stats.notes.slice(0, 2), ['85.0', '85.0']);
    assert.equal(stats.values[3], '↑ +10.0%');
    assert.equal(render('studentView', records.reverse()).notes[0], '85.0');
});

test('subject statistics pool valid marks as percentages when full marks differ', () => {
    const records = [record(50, 40, null, 30), record(100, 100)];
    for (const rows of [records, records.slice().reverse()]) {
        const stats = render('subjectView', rows);
        assert.deepEqual(stats.values.slice(0, 3), ['100.0%', '80.0%', '60.0%']);
        assert.equal(parseFloat(stats.values[3]), 16.3);
        assert.equal(stats.notes[3], '3');
        assert.ok(!stats.notes.includes('40.0 / 50'));
    }
});

test('sub-papers use their own scale and a real zero counts', () => {
    const records = [record(100, 0), record(100, 90)];
    for (const [i, row] of records.entries()) {
        row.subjects[0].subItems = [{ name:'卷一', maxScore: [20, 40][i] }];
        row.student.scores.數學.items = { 卷一: [0, 32][i] };
    }
    assert.equal(render('subjectView', records, '卷一').values[1], '40.0%');
    assert.equal(render('studentView', [records[0]]).values[0], '數學');
    assert.equal(render('studentView', [record(100, 100)]).values[1], '數學');
});

test('a common maximum retains raw marks and standard deviation, absence has no mean', () => {
    const same = render('subjectView', [record(50, 30, 40, null)]);
    assert.deepEqual(same.values, ['80.0%', '70.0%', '60.0%', '5.0']);
    assert.equal(same.notes[1], '35.0 / 50');
    assert.equal(render('subjectView', [record(50, null)]).values[1], '---');
    assert.equal(render('studentView', [record(50, null)]).notes[0], '---');
});

test('sub-paper comparison uses the pupil’s own class when a year has two classes', () => {
    const makeClass = (className, marks) => ({
        grade: 'P4', className, schoolYear: '2026', termLabel: 'T1',
        subjects: [{ name: '中文', maxScore: 100, subItems: [{ name: '閱讀', maxScore: 20 }] }],
        students: marks.map(score => ({ scores: { 中文: { items: { 閱讀: score } } } })),
    });
    const a = makeClass('4A', [2]), b = makeClass('4B', [12, 16, null]);
    const scope = {
        DataManager: { ...DataManager, records: [a, b] }, CHART_COLORS: ['#000000'],
        document: { getElementById: () => ({ value: '中文::閱讀' }) },
        subjectLabel: name => name, t: key => key,
        Chart: class { constructor(_, config) { this.data = config.data; } },
    };
    const src = fs.readFileSync(require.resolve('../report-app/js/studentView'), 'utf8');
    const page = vm.runInNewContext(src + '\nStudentView', scope);
    page._renderVsClassChart([{ ...b, student: b.students[0] }], 'Test');
    assert.equal(page.charts.vsClass.data.datasets[1].data[0], 70);
});

test('class cards distinguish zero from absence and omit missing denominators', () => {
    const row = record(50, null, 0, 40);
    row.students[1].name = 'Zero';
    row.students[2].name = 'Forty';
    assert.deepEqual(render('classView', row).values.slice(1,3), ['40.0%', 'Forty']);
    row.students.pop();
    assert.deepEqual(render('classView', row).values.slice(1,3), ['0.0%', 'Zero']);
    row.subjects[0].maxScore = null;
    assert.deepEqual(render('classView', row).values.slice(1,3), ['---', '---']);
});

test('bell curve excludes marks with an unknown maximum from the mixed-scale mean', () => {
    const { BellCurveMath } = require('../report-app/js/bellCurve');
    const records = [record(50, 40), record(100, 90), record(null, 30)];
    for (const row of records) Object.assign(row, { termLabel: 'T1', schoolYear: '2026', className: '4A' });
    const [series] = BellCurveMath.buildSeries(records, { subject: '數學' });
    assert.equal(series.stats.n, 2);
    assert.equal(series.stats.mean, 85);
});

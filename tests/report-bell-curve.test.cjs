'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BellCurveMath } = require('../report-app/js/bellCurve');

test('buildScoreBins counts every score accurately and includes maxScore in the last bin', () => {
    const scores = [0, 5, 19, 20, 75, 80, 82, 85, 90, 99, 100];
    const bins = BellCurveMath.buildScoreBins(scores, 100, 10);
    assert.equal(bins.length, 10);
    assert.equal(bins[0].count, 2); // 0, 5
    assert.equal(bins[1].count, 1); // 19
    assert.equal(bins[2].count, 1); // 20
    assert.equal(bins[7].count, 1); // 75
    assert.equal(bins[8].count, 3); // 80, 82, 85
    assert.equal(bins[9].count, 3); // 90, 99, 100
    assert.equal(bins.reduce((s, b) => s + b.count, 0), scores.length);
});

test('createMonotoneSpline passes through exact bin counts without negative dips or peak overshoot', () => {
    const points = [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 15, y: 2 },
        { x: 25, y: 8 },
        { x: 35, y: 5 },
        { x: 45, y: 0 },
        { x: 55, y: 0 }
    ];
    const spline = BellCurveMath.createMonotoneSpline(points);

    for (const pt of points) {
        assert.ok(Math.abs(spline(pt.x) - pt.y) < 1e-9, `Spline must pass through (${pt.x}, ${pt.y})`);
    }
    for (let x = 0; x <= 55; x += 0.5) {
        const y = spline(x);
        assert.ok(y >= 0, `Spline must stay >= 0 at x=${x}, got ${y}`);
        assert.ok(y <= 8 + 1e-9, `Monotone spline must not overshoot peak 8 at x=${x}, got ${y}`);
    }
});

test('computeIntegerYTicks always returns integer headcount ticks covering peak', () => {
    for (const peak of [1, 3, 7, 12, 27, 64]) {
        const { yMax, step, ticks } = BellCurveMath.computeIntegerYTicks(peak);
        assert.ok(yMax > peak);
        assert.equal(Number.isInteger(step), true);
        assert.ok(step >= 1);
        assert.equal(ticks[0], 0);
        assert.equal(ticks[ticks.length - 1], yMax);
        for (const tk of ticks) assert.equal(Number.isInteger(tk), true);
    }
});

test('buildSeries aggregates classes per grade/year/term/subject and preserves raw maxScore', () => {
    const records = [
        {
            schoolYear: '2025/2026',
            grade: 'P4',
            gradeNum: 4,
            className: '4A',
            termCode: 'T1A1',
            termLabel: 'Term 1',
            subjects: [
                { name: '中文', maxScore: 300, isGrade: false },
                { name: '體育', maxScore: null, isGrade: true }
            ],
            students: [
                { classNo: 1, name: 'A', hasScores: true, scores: { 中文: { total: 240 }, 體育: { total: { grade: 'A', numeric: 93 } } } },
                { classNo: 2, name: 'B', hasScores: true, scores: { 中文: { total: 270 }, 體育: { total: { grade: 'B', numeric: 80 } } } }
            ]
        },
        {
            schoolYear: '2025/2026',
            grade: 'P4',
            gradeNum: 4,
            className: '4B',
            termCode: 'T1A1',
            termLabel: 'Term 1',
            subjects: [
                { name: '中文', maxScore: 300, isGrade: false },
                { name: '體育', maxScore: null, isGrade: true }
            ],
            students: [
                { classNo: 1, name: 'C', hasScores: true, scores: { 中文: { total: 210 }, 體育: { total: null } } }
            ]
        }
    ];

    const chinese = BellCurveMath.buildSeries(records, { subject: '中文', grade: 'P4' });
    assert.equal(chinese.length, 1);
    assert.deepEqual(chinese[0].classes, ['4A', '4B']);
    assert.equal(chinese[0].useRaw, true);
    assert.equal(chinese[0].maxScore, 300);
    assert.equal(chinese[0].stats.n, 3);
    assert.equal(chinese[0].stats.mean, 240);
    assert.equal(chinese[0].stats.median, 240);

    const pe = BellCurveMath.buildSeries(records, { subject: '體育' });
    assert.equal(pe.length, 1);
    assert.equal(pe[0].useRaw, false);
    assert.equal(pe[0].maxScore, 100);
    assert.equal(pe[0].stats.mean, 86.5);
});

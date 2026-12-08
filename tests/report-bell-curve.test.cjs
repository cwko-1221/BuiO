'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { BellCurveMath } = require('../report-app/js/bellCurve');

test('normalPdf peaks at mean and matches 1/(sigma*sqrt(2*pi))', () => {
    const peak = BellCurveMath.normalPdf(75, 75, 10);
    const expected = 1 / (10 * Math.sqrt(2 * Math.PI));
    assert.ok(Math.abs(peak - expected) < 1e-12);

    const left = BellCurveMath.normalPdf(65, 75, 10);
    const right = BellCurveMath.normalPdf(85, 75, 10);
    assert.ok(Math.abs(left - right) < 1e-12);
    assert.ok(left < peak);

    assert.equal(BellCurveMath.normalPdf(75, 75, 0), 0);
});

test('computeStats calculates mean, population stdDev, median, and sigma coverage', () => {
    const stats = BellCurveMath.computeStats([60, 70, 80, 90, 100]);
    assert.equal(stats.n, 5);
    assert.equal(stats.mean, 80);
    assert.equal(stats.median, 80);
    assert.equal(stats.min, 60);
    assert.equal(stats.max, 100);
    assert.ok(Math.abs(stats.stdDev - Math.sqrt(200)) < 1e-10);
    // Scores within 80 ± 14.142 are [70, 80, 90] -> 3 of 5 = 60%
    assert.equal(stats.within1Sigma, 3);
    assert.equal(stats.within1SigmaPct, 60);
    assert.equal(stats.within2Sigma, 5);
});

test('computeStats handles empty and zero-variance arrays safely', () => {
    const empty = BellCurveMath.computeStats([]);
    assert.equal(empty.n, 0);
    assert.equal(empty.stdDev, 0);

    const flat = BellCurveMath.computeStats([82, 82, 82]);
    assert.equal(flat.n, 3);
    assert.equal(flat.mean, 82);
    assert.equal(flat.stdDev, 0);
    assert.equal(flat.within1Sigma, 3);
});

test('buildSeries aggregates multiple classes in the same grade/year/term/subject and scales maxScore', () => {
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
        },
        {
            schoolYear: '2025/2026',
            grade: 'P4',
            gradeNum: 4,
            className: '4A',
            termCode: 'T1A2',
            termLabel: 'Term 2',
            subjects: [
                { name: '中文', maxScore: 300, isGrade: false }
            ],
            students: [
                { classNo: 1, name: 'A', hasScores: true, scores: { 中文: { total: 255 } } },
                { classNo: 2, name: 'B', hasScores: true, scores: { 中文: { total: 285 } } }
            ]
        }
    ];

    const chineseAll = BellCurveMath.buildSeries(records, { subject: '中文', grade: 'P4' });
    assert.equal(chineseAll.length, 2);

    const t1 = chineseAll[0];
    assert.equal(t1.termLabel, 'Term 1');
    assert.deepEqual(t1.classes, ['4A', '4B']);
    assert.equal(t1.consistentMaxScore, 300);
    assert.equal(t1.stats.n, 3);
    // 240/300=80%, 270/300=90%, 210/300=70% -> mean 80%
    assert.ok(Math.abs(t1.stats.mean - 80) < 1e-9);
    assert.ok(Math.abs(t1.rawStats.mean - 240) < 1e-9);

    const pe = BellCurveMath.buildSeries(records, { subject: '體育', termLabel: 'Term 1' });
    assert.equal(pe.length, 1);
    assert.equal(pe[0].stats.n, 2);
    assert.equal(pe[0].stats.mean, 86.5);
});

test('buildHistogram produces probability densities integrating to 1', () => {
    const scores = [52, 58, 65, 72, 74, 78, 81, 88, 92, 95];
    const bins = BellCurveMath.buildHistogram(scores, 0, 100, 10);
    assert.equal(bins.length, 10);
    const totalCount = bins.reduce((acc, b) => acc + b.count, 0);
    assert.equal(totalCount, scores.length);
    const area = bins.reduce((acc, b) => acc + b.density * (b.end - b.start), 0);
    assert.ok(Math.abs(area - 1) < 1e-9);
});

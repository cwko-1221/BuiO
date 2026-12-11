'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DataManager } = require('../report-app/js/dataManager');

test('getAllStudentEntries sorts students numerically by their latest record classNo', () => {
    DataManager.setServerData({
        records: [
            {
                schoolYear: '2024/2025',
                grade: 'P5',
                gradeNum: 5,
                className: '5A',
                termCode: 'T2A3',
                termLabel: 'Term 6',
                subjects: [],
                students: [
                    { classNo: 12, name: '陳大文', scores: {}, hasScores: true },
                    { classNo: 1, name: '王小明', scores: {}, hasScores: true },
                    { classNo: 2, name: '李小華', scores: {}, hasScores: true },
                ],
            },
            {
                schoolYear: '2025/2026',
                grade: 'P6',
                gradeNum: 6,
                className: '6A',
                termCode: 'T1A1',
                termLabel: 'Term 1',
                subjects: [],
                students: [
                    // 陳大文 changed from classNo 12 (P5) to classNo 2 (P6)
                    { classNo: 2, name: '陳大文', scores: {}, hasScores: true },
                    // 王小明 changed to classNo 10 (P6) — must sort after 2, not before
                    { classNo: 10, name: '王小明', scores: {}, hasScores: true },
                    // 李小華 changed to classNo 1 (P6)
                    { classNo: 1, name: '李小華', scores: {}, hasScores: true },
                ],
            },
        ],
    });

    const entries = DataManager.getAllStudentEntries();
    assert.deepEqual(
        entries.map(e => ({ name: e.name, classNo: e.classNo, grade: e.grade })),
        [
            { name: '李小華', classNo: 1, grade: 'P6' },
            { name: '陳大文', classNo: 2, grade: 'P6' },
            { name: '王小明', classNo: 10, grade: 'P6' },
        ]
    );
    assert.deepEqual(DataManager.getAllStudents(), ['李小華', '陳大文', '王小明']);
    assert.deepEqual(
        entries.map(e => DataManager.formatStudentLabel(e)),
        ['01 李小華', '02 陳大文', '10 王小明']
    );
});

test('getAllStudentEntries picks latest term within the same schoolYear and grade regardless of record order', () => {
    DataManager.setServerData({
        records: [
            {
                schoolYear: '2025/2026',
                grade: 'P4',
                gradeNum: 4,
                className: '4A',
                termCode: 'T2A1',
                termLabel: 'Term 4',
                subjects: [],
                students: [
                    { classNo: 3, name: '張小美', scores: {}, hasScores: true },
                    { classNo: 1, name: '林小芬', scores: {}, hasScores: true },
                ],
            },
            {
                schoolYear: '2025/2026',
                grade: 'P4',
                gradeNum: 4,
                className: '4A',
                termCode: 'T1A1',
                termLabel: 'Term 1',
                subjects: [],
                students: [
                    { classNo: 8, name: '張小美', scores: {}, hasScores: true },
                    { classNo: 5, name: '林小芬', scores: {}, hasScores: true },
                ],
            },
        ],
    });

    assert.deepEqual(
        DataManager.getAllStudentEntries().map(e => DataManager.formatStudentLabel(e)),
        ['01 林小芬', '03 張小美']
    );
});

test('getAllStudentEntries breaks ties cleanly and places missing classNo last', () => {
    DataManager.setServerData({
        records: [
            {
                schoolYear: '2023/2024',
                grade: 'P4',
                gradeNum: 4,
                className: '4A',
                termCode: 'T2A3',
                termLabel: 'Term 6',
                subjects: [],
                students: [
                    // Former student who left after P4 with classNo 2
                    { classNo: 2, name: '舊生甲', scores: {}, hasScores: true },
                ],
            },
            {
                schoolYear: '2025/2026',
                grade: 'P6',
                gradeNum: 6,
                className: '6A',
                termCode: 'T1A2',
                termLabel: 'Term 2',
                subjects: [],
                students: [
                    { classNo: 2, name: '現讀生乙', scores: {}, hasScores: true },
                    { classNo: null, name: '無班號生', scores: {}, hasScores: true },
                ],
            },
        ],
    });

    const entries = DataManager.getAllStudentEntries();
    assert.deepEqual(
        entries.map(e => DataManager.formatStudentLabel(e)),
        ['02 現讀生乙', '02 舊生甲', '無班號生']
    );

    DataManager.clearAll();
    assert.deepEqual(DataManager.getAllStudentEntries(), []);
    assert.deepEqual(DataManager.getAllStudents(), []);
});

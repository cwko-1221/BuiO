'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DataManager } = require('../report-app/js/dataManager');

test('getAllStudentEntries groups same-class students together and sorts by classNo within each class', () => {
    DataManager.setServerData({
        records: [
            {
                schoolYear: '2025/2026',
                grade: 'P6',
                gradeNum: 6,
                className: '6A',
                termCode: 'T1A1',
                termLabel: 'Term 1',
                subjects: [],
                students: [
                    { classNo: 10, name: '王小明', scores: {}, hasScores: true },
                    { classNo: 1, name: '李小華', scores: {}, hasScores: true },
                    { classNo: 2, name: '陳大文', scores: {}, hasScores: true },
                ],
            },
            {
                schoolYear: '2025/2026',
                grade: 'P4',
                gradeNum: 4,
                className: '4B',
                termCode: 'T1A1',
                termLabel: 'Term 1',
                subjects: [],
                students: [
                    { classNo: 2, name: '林小芬', scores: {}, hasScores: true },
                    { classNo: 1, name: '張小美', scores: {}, hasScores: true },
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
                    { classNo: 5, name: '黃小強', scores: {}, hasScores: true },
                    { classNo: 1, name: '周小敏', scores: {}, hasScores: true },
                ],
            },
        ],
    });

    const entries = DataManager.getAllStudentEntries();
    assert.deepEqual(
        entries.map(e => DataManager.formatStudentLabel(e)),
        [
            '4A 01 周小敏',
            '4A 05 黃小強',
            '4B 01 張小美',
            '4B 02 林小芬',
            '6A 01 李小華',
            '6A 02 陳大文',
            '6A 10 王小明',
        ]
    );
    assert.deepEqual(
        DataManager.getAllStudents(),
        ['周小敏', '黃小強', '張小美', '林小芬', '李小華', '陳大文', '王小明']
    );

    const groups = DataManager.getGroupedStudentEntries();
    assert.deepEqual(
        groups.map(g => ({ label: g.label, names: g.students.map(s => s.name) })),
        [
            { label: '4A', names: ['周小敏', '黃小強'] },
            { label: '4B', names: ['張小美', '林小芬'] },
            { label: '6A', names: ['李小華', '陳大文', '王小明'] },
        ]
    );
});

test('getAllStudentEntries uses latest record class and classNo across years and terms regardless of order', () => {
    DataManager.setServerData({
        records: [
            {
                schoolYear: '2025/2026',
                grade: 'P6',
                gradeNum: 6,
                className: '6A',
                termCode: 'T2A1',
                termLabel: 'Term 4',
                subjects: [],
                students: [
                    { classNo: 3, name: '張小美', scores: {}, hasScores: true },
                    { classNo: 1, name: '林小芬', scores: {}, hasScores: true },
                ],
            },
            {
                schoolYear: '2024/2025',
                grade: 'P5',
                gradeNum: 5,
                className: '5B',
                termCode: 'T2A3',
                termLabel: 'Term 6',
                subjects: [],
                students: [
                    { classNo: 12, name: '張小美', scores: {}, hasScores: true },
                    { classNo: 8, name: '林小芬', scores: {}, hasScores: true },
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
                    { classNo: 9, name: '張小美', scores: {}, hasScores: true },
                    { classNo: 7, name: '林小芬', scores: {}, hasScores: true },
                ],
            },
        ],
    });

    assert.deepEqual(
        DataManager.getAllStudentEntries().map(e => DataManager.formatStudentLabel(e)),
        ['6A 01 林小芬', '6A 03 張小美']
    );
});

test('getGroupedStudentEntries keeps current and historical classes separate and places missing classNo last in class', () => {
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
                    { classNo: 1, name: '舊生甲', scores: {}, hasScores: true },
                    { classNo: 2, name: '舊生乙', scores: {}, hasScores: true },
                ],
            },
            {
                schoolYear: '2025/2026',
                grade: 'P4',
                gradeNum: 4,
                className: '4A',
                termCode: 'T1A2',
                termLabel: 'Term 2',
                subjects: [],
                students: [
                    { classNo: null, name: '無班號生', scores: {}, hasScores: true },
                    { classNo: 2, name: '現讀生乙', scores: {}, hasScores: true },
                    { classNo: 1, name: '現讀生甲', scores: {}, hasScores: true },
                ],
            },
        ],
    });

    const groups = DataManager.getGroupedStudentEntries();
    assert.deepEqual(
        groups.map(g => ({
            label: g.label,
            labels: g.students.map(s => DataManager.formatStudentLabel(s)),
        })),
        [
            { label: '4A (2025/2026)', labels: ['4A 01 現讀生甲', '4A 02 現讀生乙', '4A 無班號生'] },
            { label: '4A (2023/2024)', labels: ['4A 01 舊生甲', '4A 02 舊生乙'] },
        ]
    );

    DataManager.clearAll();
    assert.deepEqual(DataManager.getAllStudentEntries(), []);
    assert.deepEqual(DataManager.getGroupedStudentEntries(), []);
    assert.deepEqual(DataManager.getAllStudents(), []);
});

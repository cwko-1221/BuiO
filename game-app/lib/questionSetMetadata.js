'use strict';

const QUESTION_SET_GRADES = Object.freeze(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);

const QUESTION_SET_SUBJECTS = Object.freeze([
  'chinese',
  'english',
  'math',
  'general-studies',
  'humanities',
  'science',
  'putonghua',
  'computer',
  'visual-arts',
  'music',
  'pe',
]);

const GRADE_SET = new Set(QUESTION_SET_GRADES);
const SUBJECT_SET = new Set(QUESTION_SET_SUBJECTS);

function parseMetadataField(value, allowed, errorMessage) {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text || text === 'general') return null;
  if (!allowed.has(text)) {
    const err = new Error(errorMessage);
    err.statusCode = 400;
    throw err;
  }
  return text;
}

const parseGrade = value => parseMetadataField(value, GRADE_SET, '年級選項無效。');
const parseSubject = value => parseMetadataField(value, SUBJECT_SET, '科目選項無效。');

module.exports = {
  QUESTION_SET_GRADES,
  QUESTION_SET_SUBJECTS,
  parseGrade,
  parseSubject,
};

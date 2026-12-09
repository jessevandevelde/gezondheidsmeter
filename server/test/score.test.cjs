const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  average, scoreLabel, multipleChoiceScore, numberScore, scoreAnswer, calculateScores,
} = require('../dist/score/score');

const thresholds = { sufficientFrom: 55, goodFrom: 75 };

// Test data in the same shape as the database: two pillars with three questions.
const yesNo = {
  id: 1, pillarId: 10, type: 'ja_nee', minValue: null, maxValue: null, ranges: [],
  options: [{ id: 11, score: 100 }, { id: 12, score: 0 }],
};
const smiley = {
  id: 2, pillarId: 10, type: 'smiley', minValue: null, maxValue: null, ranges: [], options: [],
};
const multiple = {
  id: 3, pillarId: 20, type: 'meerkeuze', minValue: null, maxValue: null, ranges: [],
  options: [{ id: 31, score: 40 }, { id: 32, score: 30 }, { id: 33, score: 50 }, { id: 34, score: -30 }],
};
const sleep = {
  id: 4, pillarId: 20, type: 'getal', minValue: 0, maxValue: 24, options: [],
  ranges: [
    { minValue: 0, maxValue: 6, score: 20 },
    { minValue: 6, maxValue: 7, score: 60 },
    { minValue: 7, maxValue: 9, score: 100 },
    { minValue: 9, maxValue: 24, score: 70 },
  ],
};

test('average rounds to whole numbers and is 0 without scores', () => {
  assert.equal(average([70, 75]), 73);
  assert.equal(average([33, 33, 34]), 33);
  assert.equal(average([]), 0);
});

test('label follows the two thresholds', () => {
  assert.equal(scoreLabel(54, thresholds), 'onvoldoende');
  assert.equal(scoreLabel(55, thresholds), 'voldoende');
  assert.equal(scoreLabel(74, thresholds), 'voldoende');
  assert.equal(scoreLabel(75, thresholds), 'goed');
  assert.equal(scoreLabel(60, { sufficientFrom: 40, goodFrom: 60 }), 'goed');
});

test('multiple choice adds the options and stays between 0 and 100', () => {
  assert.equal(multipleChoiceScore([40, 30]), 70);
  assert.equal(multipleChoiceScore([40, 30, 50]), 100);
  assert.equal(multipleChoiceScore([-30]), 0);
  assert.equal(multipleChoiceScore([40, -30]), 10);
});

test('number ranges include the lower bound, and the upper bound only for the last range', () => {
  assert.equal(numberScore(0, sleep.ranges), 20);
  assert.equal(numberScore(6, sleep.ranges), 60);
  assert.equal(numberScore(8.5, sleep.ranges), 100);
  assert.equal(numberScore(9, sleep.ranges), 70);
  assert.equal(numberScore(24, sleep.ranges), 70);
  assert.equal(numberScore(5, [{ minValue: 6, maxValue: 8, score: 90 }]), 0);
});

test('real database ranges: the last range ends at maximum + 1, so the maximum still counts', () => {
  const minutes = [[0, 10, 0], [10, 20, 30], [20, 30, 55], [30, 45, 75], [45, 60, 90], [60, 601, 100]]
    .map(([minValue, maxValue, score]) => ({ minValue, maxValue, score }));

  assert.equal(numberScore(9, minutes), 0);
  assert.equal(numberScore(30, minutes), 75);
  assert.equal(numberScore(600, minutes), 100);
  // Real food question: all healthy options together give exactly 100, snacks take 20 off.
  assert.equal(multipleChoiceScore([30, 20, 20, 10, 20]), 100);
  assert.equal(multipleChoiceScore([30, 20, 20, 10, 20, -20]), 80);
});

test('single choice uses the score of the chosen option', () => {
  assert.equal(scoreAnswer(yesNo, { questionId: 1, optionIds: [11] }).score, 100);
  assert.equal(scoreAnswer(yesNo, { questionId: 1, optionIds: [12] }).score, 0);
});

test('smiley 1 to 5 gives 0, 25, 50, 75 or 100 and keeps the chosen value', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(value => scoreAnswer(smiley, { questionId: 2, value }).score),
    [0, 25, 50, 75, 100]);
  assert.equal(scoreAnswer(smiley, { questionId: 2, value: 4 }).value, 4);
});

test('answers that do not fit the question are refused', () => {
  assert.equal(scoreAnswer(yesNo, { questionId: 1, optionIds: [11, 12] }), null);
  assert.equal(scoreAnswer(yesNo, { questionId: 1, optionIds: [99] }), null);
  assert.equal(scoreAnswer(yesNo, { questionId: 1, optionIds: [] }), null);
  assert.equal(scoreAnswer(yesNo, { questionId: 1, optionIds: [11], value: 3 }), null);
  assert.equal(scoreAnswer(multiple, { questionId: 3, optionIds: [31, 31] }), null);
  assert.equal(scoreAnswer(sleep, { questionId: 4, value: 25 }), null);
  assert.equal(scoreAnswer(sleep, { questionId: 4, value: -1 }), null);
  assert.equal(scoreAnswer(sleep, { questionId: 4, value: Number.NaN }), null);
  assert.equal(scoreAnswer(sleep, { questionId: 4 }), null);
  assert.equal(scoreAnswer(sleep, { questionId: 4, value: 8, optionIds: [11] }), null);
  assert.equal(scoreAnswer(smiley, { questionId: 2, value: 0 }), null);
  assert.equal(scoreAnswer(smiley, { questionId: 2, value: 6 }), null);
  assert.equal(scoreAnswer(smiley, { questionId: 2, value: 2.5 }), null);
  assert.equal(scoreAnswer(smiley, { questionId: 2, optionIds: [11] }), null);
});

test('pillar score is the average of its questions and day score the average of the pillars', () => {
  const result = calculateScores([yesNo, smiley, multiple, sleep], [
    { questionId: 1, optionIds: [11] },
    { questionId: 2, value: 2 },
    { questionId: 3, optionIds: [31, 34] },
    { questionId: 4, value: 6.5 },
  ], thresholds);

  // Pillar 10: (100 + 25) / 2 = 62.5 -> 63. Pillar 20: (10 + 60) / 2 = 35. Day: (63 + 35) / 2 = 49.
  assert.deepEqual(result.pillars, [
    { pillarId: 10, score: 63, label: 'voldoende' },
    { pillarId: 20, score: 35, label: 'onvoldoende' },
  ]);
  assert.equal(result.total, 49);
  assert.equal(result.label, 'onvoldoende');
  assert.deepEqual(result.answers.map(answer => answer.score), [100, 25, 10, 60]);
});

test('a check-in needs exactly one valid answer for every question', () => {
  const questions = [yesNo, sleep];
  const valid = [{ questionId: 1, optionIds: [11] }, { questionId: 4, value: 8 }];

  assert.equal(calculateScores(questions, valid, thresholds).total, 100);
  assert.equal(calculateScores(questions, valid.slice(0, 1), thresholds), null);
  assert.equal(calculateScores(questions, [valid[0], valid[0]], thresholds), null);
  assert.equal(calculateScores(questions, [valid[0], { questionId: 5, value: 8 }], thresholds), null);
  assert.equal(calculateScores(questions, [valid[0], { questionId: 4, value: 30 }], thresholds), null);
  assert.equal(calculateScores([], [], thresholds), null);
});

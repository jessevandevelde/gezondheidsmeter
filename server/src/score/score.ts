// Score rules for the daily check-in. No database or Express here, so the rules can be tested on their own.

const minScore = 0;
const maxScore = 100;
const smileyMin = 1;
const smileyMax = 5;

export type QuestionType = 'ja_nee' | 'enkele_keuze' | 'meerkeuze' | 'getal' | 'smiley';
export type ScoreLabel = 'onvoldoende' | 'voldoende' | 'goed';

export interface ScoreOption {
  id: number
  score: number
}

export interface ScoreRange {
  minValue: number
  maxValue: number
  score: number
}

export interface ScoreQuestion {
  id: number
  pillarId: number
  type: QuestionType
  minValue: number | null
  maxValue: number | null
  options: ScoreOption[]
  ranges: ScoreRange[]
}

export interface GivenAnswer {
  questionId: number
  optionIds?: number[]
  value?: number
}

export interface Thresholds {
  sufficientFrom: number
  goodFrom: number
}

export interface ScoredAnswer {
  questionId: number
  optionIds: number[]
  value: number | null
  score: number
}

export interface PillarScore {
  pillarId: number
  score: number
  label: ScoreLabel
}

export interface CheckinScores {
  answers: ScoredAnswer[]
  pillars: PillarScore[]
  total: number
  label: ScoreLabel
}

function clamp(score: number): number {
  return Math.min(maxScore, Math.max(minScore, score));
}

export function average(scores: number[]): number {
  if (scores.length === 0) {
    return minScore;
  }

  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}

export function scoreLabel(score: number, thresholds: Thresholds): ScoreLabel {
  if (score >= thresholds.goodFrom) {
    return 'goed';
  }

  return score >= thresholds.sufficientFrom ? 'voldoende' : 'onvoldoende';
}

// Multiple choice: the scores of the chosen options are added up and kept between 0 and 100.
// Change only this function if the team chooses another rule (for example the average).
export function multipleChoiceScore(scores: number[]): number {
  return clamp(scores.reduce((sum, score) => sum + score, 0));
}

// Ranges include their lower bound. The upper bound only counts for the highest range.
export function numberScore(value: number, ranges: ScoreRange[]): number {
  const highest = Math.max(...ranges.map(range => range.maxValue));

  const match = ranges.find(range => value >= range.minValue
    && (value < range.maxValue || (value === highest && range.maxValue === highest)));

  return match ? clamp(match.score) : minScore;
}

// Smiley questions have no options in the database: 1 = 0, 2 = 25, 3 = 50, 4 = 75, 5 = 100.
export function smileyScore(value: number): number {
  return Math.round((value - smileyMin) / (smileyMax - smileyMin) * maxScore);
}

function validNumber(question: ScoreQuestion, value: number | undefined): value is number {
  if (value === undefined || !Number.isFinite(value)) {
    return false;
  }

  if (question.type === 'smiley') {
    return Number.isInteger(value) && value >= smileyMin && value <= smileyMax;
  }

  return question.minValue !== null && question.maxValue !== null
    && value >= question.minValue && value <= question.maxValue;
}

function chosenScores(question: ScoreQuestion, optionIds: number[]): number[] | null {
  if (new Set(optionIds).size !== optionIds.length) {
    return null;
  }

  const scores = optionIds.map(id => question.options.find(option => option.id === id)?.score);

  return scores.every(score => score !== undefined) ? scores : null;
}

// Returns null when the answer does not fit the question.
export function scoreAnswer(question: ScoreQuestion, answer: GivenAnswer): ScoredAnswer | null {
  const optionIds = answer.optionIds ?? [];

  if (question.type === 'getal' || question.type === 'smiley') {
    const { value } = answer;

    if (optionIds.length > 0 || !validNumber(question, value)) {
      return null;
    }

    const score = question.type === 'smiley' ? smileyScore(value) : numberScore(value, question.ranges);

    return { questionId: question.id, optionIds, value, score };
  }

  const scores = chosenScores(question, optionIds);

  if (!scores || answer.value !== undefined || scores.length === 0
    || (question.type !== 'meerkeuze' && scores.length !== 1)) {
    return null;
  }

  const score = question.type === 'meerkeuze' ? multipleChoiceScore(scores) : clamp(scores[0] ?? minScore);

  return { questionId: question.id, optionIds, value: null, score };
}

// Every active question needs exactly one answer. Returns null when an answer is missing, double or invalid.
export function calculateScores(
  questions: ScoreQuestion[],
  answers: GivenAnswer[],
  thresholds: Thresholds,
): CheckinScores | null {
  if (questions.length === 0 || answers.length !== questions.length) {
    return null;
  }

  const scored: ScoredAnswer[] = [];
  const pillarAnswers = new Map<number, number[]>();

  for (const question of questions) {
    const given = answers.filter(answer => answer.questionId === question.id);
    const result = given.length === 1 && given[0] ? scoreAnswer(question, given[0]) : null;

    if (!result) {
      return null;
    }

    scored.push(result);
    pillarAnswers.set(question.pillarId, [...pillarAnswers.get(question.pillarId) ?? [], result.score]);
  }

  const pillars = [...pillarAnswers].map(([pillarId, scores]) => {
    const score = average(scores);

    return { pillarId, score, label: scoreLabel(score, thresholds) };
  });

  const total = average(pillars.map(pillar => pillar.score));

  return { answers: scored, pillars, total, label: scoreLabel(total, thresholds) };
}

import { isRecord } from '../supabase';
import { scoreLabel } from '../score/score';
import type { QuestionType, ScoreLabel, ScoreOption, ScoreQuestion, Thresholds } from '../score/score';

const questionTypes: readonly string[] = ['ja_nee', 'enkele_keuze', 'meerkeuze', 'getal', 'smiley'];

export interface CheckinOption extends ScoreOption {
  label: string
}

export interface CheckinQuestion extends ScoreQuestion {
  text: string
  unit: string | null
  options: CheckinOption[]
}

export interface CheckinPillar {
  id: number
  name: string
  description: string | null
}

export interface CheckinData {
  date: string
  checkedIn: boolean
  thresholds: Thresholds
  pillars: CheckinPillar[]
  questions: CheckinQuestion[]
}

export interface PillarResult {
  id: number
  name: string
  score: number
  label: ScoreLabel
  text: string
}

export type CheckinResult = { checkedIn: false } | {
  checkedIn: true
  date: string
  total: number
  label: ScoreLabel
  streak: number
  longestStreak: number
  pillars: PillarResult[]
};

function unexpected(): never {
  throw new Error('Onverwacht antwoord van Supabase.');
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) && value.every(isRecord) ? value : unexpected();
}

function numberOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : unexpected();
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : unexpected();
}

function numberOrNull(value: unknown): number | null {
  return value === null ? null : numberOf(value);
}

function textOrNull(value: unknown): string | null {
  return value === null ? null : textOf(value);
}

function thresholdsOf(value: unknown): Thresholds {
  return isRecord(value)
    ? { sufficientFrom: numberOf(value['sufficientFrom']), goodFrom: numberOf(value['goodFrom']) }
    : unexpected();
}

function isQuestionType(value: unknown): value is QuestionType {
  return typeof value === 'string' && questionTypes.includes(value);
}

function typeOf(value: unknown): QuestionType {
  return isQuestionType(value) ? value : unexpected();
}

function questionOf(data: Record<string, unknown>): CheckinQuestion {
  return {
    id: numberOf(data['id']),
    pillarId: numberOf(data['pillarId']),
    text: textOf(data['text']),
    type: typeOf(data['type']),
    unit: textOrNull(data['unit']),
    minValue: numberOrNull(data['minValue']),
    maxValue: numberOrNull(data['maxValue']),
    options: records(data['options']).map(option => ({
      id: numberOf(option['id']),
      label: textOf(option['label']),
      score: numberOf(option['score']),
    })),
    ranges: records(data['ranges']).map(range => ({
      minValue: numberOf(range['minValue']),
      maxValue: numberOf(range['maxValue']),
      score: numberOf(range['score']),
    })),
  };
}

export function checkinData(data: Record<string, unknown>): CheckinData {
  return {
    date: textOf(data['date']),
    checkedIn: data['checkedIn'] === true,
    thresholds: thresholdsOf(data['thresholds']),
    pillars: records(data['pillars']).map(pillar => ({
      id: numberOf(pillar['id']),
      name: textOf(pillar['name']),
      description: textOrNull(pillar['description']),
    })),
    questions: records(data['questions']).map(questionOf),
  };
}

// What the browser may see: no scores or ranges, so the answers stay honest.
export function publicQuestions(data: CheckinData): Record<string, unknown> {
  return {
    date: data.date,
    checkedIn: data.checkedIn,
    pillars: data.pillars,
    questions: data.questions.map(question => ({
      id: question.id,
      pillarId: question.pillarId,
      text: question.text,
      type: question.type,
      unit: question.unit,
      minValue: question.minValue,
      maxValue: question.maxValue,
      options: question.options.map(option => ({ id: option.id, label: option.label })),
    })),
  };
}

// The label is set with the current thresholds, and the explanation text belongs to that label.
export function checkinResult(data: Record<string, unknown>): CheckinResult {
  if (data['checkedIn'] !== true) {
    return { checkedIn: false };
  }

  const thresholds = thresholdsOf(data['thresholds']);
  const total = numberOf(data['total']);

  return {
    checkedIn: true,
    date: textOf(data['date']),
    total,
    label: scoreLabel(total, thresholds),
    streak: numberOf(data['streak']),
    longestStreak: numberOf(data['longestStreak']),
    pillars: records(data['pillars']).map((pillar) => {
      const score = numberOf(pillar['score']);
      const label = scoreLabel(score, thresholds);
      const { texts } = pillar;
      const text = isRecord(texts) && typeof texts[label] === 'string' ? texts[label] : '';

      return { id: numberOf(pillar['id']), name: textOf(pillar['name']), score, label, text };
    }),
  };
}

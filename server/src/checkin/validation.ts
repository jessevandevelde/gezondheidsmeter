import { isRecord } from '../supabase';
import type { GivenAnswer } from '../score/score';

const answerLimit = 100;
const optionLimit = 50;

function validId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function answer(data: unknown): GivenAnswer | null {
  if (!isRecord(data) || !validId(data['questionId'])) {
    return null;
  }

  const result: GivenAnswer = { questionId: data['questionId'] };
  const { optionIds, value } = data;

  if (optionIds !== undefined) {
    if (!Array.isArray(optionIds) || optionIds.length > optionLimit || !optionIds.every(validId)) {
      return null;
    }

    result.optionIds = optionIds;
  }

  if (value !== undefined) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return null;
    }

    result.value = value;
  }

  return result;
}

// Checks only the shape of the request. Whether the answers fit the questions is checked by the score rules.
export function checkinAnswers(body: unknown): GivenAnswer[] | null {
  const list = isRecord(body) ? body['answers'] : undefined;

  if (!Array.isArray(list) || list.length === 0 || list.length > answerLimit) {
    return null;
  }

  const answers = list.map(answer);

  return answers.every(item => item !== null) ? answers : null;
}

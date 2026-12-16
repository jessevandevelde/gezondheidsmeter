import { list, numberOf, record, textOf } from './convert';

export type TeamScoreLabel = 'onvoldoende' | 'voldoende' | 'goed';

export interface TeamScore {
  score: number
  label: TeamScoreLabel
  // The score of the week before, or null when that week had too few participants.
  previous: number | null
}

export interface TeamParticipation {
  participants: number
  members: number
}

export interface TeamStats {
  minimum: number
  weekStart: string
  weekEnd: string
  // Null when the week had fewer participants than the minimum.
  figures: {
    total: TeamScore
    participation: TeamParticipation & { previous: TeamParticipation | null }
    pillars: ({ id: number, name: string } & (TeamScore | { score: null }))[]
  } | null
}

interface Week extends TeamParticipation {
  score: number
  pillars: Record<string, unknown>
}

function weekOf(value: unknown): Week | null {
  if (value === null) {
    return null;
  }

  const data = record(value);

  return {
    score: numberOf(data['score']),
    participants: numberOf(data['participants']),
    members: numberOf(data['members']),
    pillars: record(data['pillars']),
  };
}

function scoreOrNull(value: unknown): number | null {
  return value === undefined ? null : numberOf(value);
}

export function teamStats(data: Record<string, unknown>): TeamStats {
  const thresholds = record(data['thresholds']);
  const sufficientFrom = numberOf(thresholds['sufficientFrom']);
  const goodFrom = numberOf(thresholds['goodFrom']);
  const current = weekOf(data['current']);
  const previous = weekOf(data['previous']);

  const scored = (score: number, before: number | null): TeamScore => {
    const passed = score >= sufficientFrom ? 'voldoende' : 'onvoldoende';

    return { score, label: score >= goodFrom ? 'goed' : passed, previous: before };
  };

  const period = {
    minimum: numberOf(data['minimum']),
    weekStart: textOf(data['weekStart']),
    weekEnd: textOf(data['weekEnd']),
  };

  if (current === null) {
    return { ...period, figures: null };
  }

  return {
    ...period,
    figures: {
      total: scored(current.score, previous?.score ?? null),
      participation: {
        participants: current.participants,
        members: current.members,
        previous: previous && { participants: previous.participants, members: previous.members },
      },
      pillars: list(data['pillars']).map((value) => {
        const pillar = record(value);
        const id = numberOf(pillar['id']);
        const name = textOf(pillar['name']);
        const score = scoreOrNull(current.pillars[String(id)]);

        return score === null
          ? { id, name, score }
          : { id, name, ...scored(score, scoreOrNull(previous?.pillars[String(id)])) };
      }),
    },
  };
}

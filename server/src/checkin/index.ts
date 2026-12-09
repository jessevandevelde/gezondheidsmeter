import { Router, json } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { requireAuth } from '../auth';
import { calculateScores } from '../score/score';
import { isRecord, rpc } from '../supabase';
import { checkinData, checkinResult, publicQuestions } from './convert';
import { checkinAnswers } from './validation';

const router = Router();
const created = 201;

const status = {
  invalidInput: 400,
  forbidden: 403,
  unavailable: 503,
};

function reject(res: Response, error: keyof typeof status): void {
  res.status(status[error]).json({ error });
}

// The user always comes from the session, never from the request. So nobody sees someone else's answers.
function userId(res: Response): number {
  const user: unknown = res.locals['user'];

  if (!isRecord(user) || typeof user['id'] !== 'number') {
    throw new Error('Geen gebruiker na requireAuth.');
  }

  return user['id'];
}

async function todayResult(user: number): Promise<ReturnType<typeof checkinResult>> {
  return checkinResult(await rpc('gm_checkin_result', { user }));
}

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');

  if (req.method === 'POST' && (req.get('sec-fetch-site') === 'cross-site' || !req.is('application/json'))) {
    reject(res, 'forbidden');

    return;
  }

  next();
});

router.use(json({ limit: '16kb' }));
router.use(requireAuth);

// U-05: the questions per pillar, and whether today's check-in is already done.
router.get('/', async (_req, res) => {
  const data = checkinData(await rpc('gm_checkin_questions', { user: userId(res) }));

  res.json(publicQuestions(data));
});

// U-05 and U-20: send the answers. Sending again on the same day returns the existing result with 200.
router.post('/', async (req, res) => {
  const answers = checkinAnswers(req.body);

  if (!answers) {
    reject(res, 'invalidInput');

    return;
  }

  const user = userId(res);
  const data = checkinData(await rpc('gm_checkin_questions', { user }));
  let isNew = false;

  if (!data.checkedIn) {
    const scores = calculateScores(data.questions, answers, data.thresholds);

    if (!scores) {
      reject(res, 'invalidInput');

      return;
    }

    const saved = await rpc('gm_checkin_submit', {
      user,
      answers: scores.answers,
      pillars: scores.pillars.map(pillar => ({ pillarId: pillar.pillarId, score: pillar.score })),
      total: scores.total,
    });

    if (typeof saved['checkinId'] !== 'number' && saved['duplicate'] !== true) {
      reject(res, 'unavailable');

      return;
    }

    isNew = typeof saved['checkinId'] === 'number';
  }

  const result = await todayResult(user);

  if (isNew) {
    res.status(created);
  }

  res.json(result);
});

// U-06: today's result.
router.get('/result', async (_req, res) => {
  res.json(await todayResult(userId(res)));
});

router.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (isRecord(error) && typeof error['status'] === 'number' && error['status'] < status.unavailable
    && typeof error['type'] === 'string') {
    reject(res, 'invalidInput');

    return;
  }

  reject(res, 'unavailable');
});

export default router;

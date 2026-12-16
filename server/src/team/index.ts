import { Router, json } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { requireAuth } from '../auth';
import { isRecord, rpc } from '../supabase';
import { teamInvitation, teamOverview } from './convert';
import { teamStats } from './stats';
import { invitationLabel, pathId } from './validation';

const router = Router();
const created = 201;
const noContent = 204;

const status = {
  invalidInput: 400,
  forbidden: 403,
  notFound: 404,
  noLicense: 409,
  unavailable: 503,
};

function reject(res: Response, error: keyof typeof status): void {
  res.status(status[error]).json({ error });
}

function failed(res: Response, data: Record<string, unknown>): boolean {
  const { error } = data;

  if (error === undefined) {
    return false;
  }

  if (error === 'forbidden') {
    reject(res, 'forbidden');
  }
  else if (error === 'not_found') {
    reject(res, 'notFound');
  }
  else if (error === 'no_license') {
    reject(res, 'noLicense');
  }
  else {
    reject(res, 'unavailable');
  }

  return true;
}

// Runs after requireAuth. The database checks the role again and looks up the team itself.
function requireTeamAdmin(_req: Request, res: Response, next: NextFunction): void {
  const user: unknown = res.locals['user'];

  if (!isRecord(user) || user['role'] !== 'team_admin' || typeof user['id'] !== 'number') {
    reject(res, 'forbidden');

    return;
  }

  res.locals['admin'] = user['id'];
  next();
}

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');

  if ((req.method !== 'GET' && req.get('sec-fetch-site') === 'cross-site')
    || (req.method === 'POST' && !req.is('application/json'))) {
    reject(res, 'forbidden');

    return;
  }

  next();
});

router.use(requireAuth, requireTeamAdmin, json({ limit: '8kb' }));

// TA-01, TA-02 and TA-04: licences, open invitations and members of the own team.
router.get('/', async (_req, res) => {
  const data = await rpc('gm_team_overview', { admin: res.locals['admin'] });

  if (!failed(res, data)) {
    res.json(teamOverview(data));
  }
});

// TA-07: averages of the own team in the last complete week, compared with the week before.
router.get('/stats', async (_req, res) => {
  const data = await rpc('gm_team_stats', { admin: res.locals['admin'] });

  if (!failed(res, data)) {
    res.json(teamStats(data));
  }
});

// TA-02: create an invitation link.
router.post('/invitations', async (req, res) => {
  const label = invitationLabel(req.body);

  if (label === null) {
    reject(res, 'invalidInput');

    return;
  }

  const data = await rpc('gm_team_invite', { admin: res.locals['admin'], label });

  if (!failed(res, data)) {
    res.status(created).json(teamInvitation(data));
  }
});

// TA-03: delete an unused invitation link.
router.delete('/invitations/:id', async (req, res) => {
  const invitation = pathId(req.params.id);

  if (invitation === null) {
    reject(res, 'invalidInput');

    return;
  }

  const data = await rpc('gm_team_invite_delete', { admin: res.locals['admin'], invitation });

  if (failed(res, data)) {
    return;
  }

  if (data['deleted'] === true) {
    res.status(noContent).end();
  }
  else {
    reject(res, 'unavailable');
  }
});

// TA-05: revoke the access of a member.
router.post('/members/:id/revoke', async (req, res) => {
  const member = pathId(req.params.id);

  if (member === null) {
    reject(res, 'invalidInput');

    return;
  }

  const data = await rpc('gm_team_member_revoke', { admin: res.locals['admin'], member });

  if (failed(res, data)) {
    return;
  }

  if (data['revoked'] === true) {
    res.status(noContent).end();
  }
  else {
    reject(res, 'unavailable');
  }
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

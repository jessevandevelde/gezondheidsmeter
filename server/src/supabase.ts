import process from 'node:process';

const timeoutMs = 10_000;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type RpcName = 'gm_login' | 'gm_register' | 'gm_session'
  | 'gm_team_overview' | 'gm_team_invite' | 'gm_team_invite_delete' | 'gm_team_member_revoke' | 'gm_team_stats';

export async function rpc(
  name: RpcName,
  parameters: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_SECRET_KEY'];

  if (!url || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/u.test(url) || !key?.startsWith('sb_secret_')) {
    throw new Error('Controleer SUPABASE_URL en SUPABASE_SECRET_KEY.');
  }

  // The SQL functions use p_snake_case parameters.
  const args = Object.entries(parameters).map(([field, value]) => [
    'p_' + field.replace(/[A-Z]/gu, letter => '_' + letter.toLowerCase()), value,
  ]);

  const response = await fetch(new URL(`/rest/v1/rpc/${name}`, url), {
    method: 'POST',
    headers: [['apikey', key], ['Content-Type', 'application/json']],
    body: JSON.stringify(Object.fromEntries(args)),
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Supabase RPC ${name} gaf HTTP ${String(response.status)}.`);
  }

  const data: unknown = await response.json();

  if (!isRecord(data)) {
    throw new Error('Onverwacht antwoord van Supabase.');
  }

  return data;
}

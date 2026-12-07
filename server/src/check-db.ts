import process from 'node:process';
import { rpc } from './supabase';

async function checkDatabase(): Promise<void> {
  // A malformed hash cannot match a session. No account or login attempt is created.
  const result = await rpc('gm_session', { action: 'me', hash: 'connection-check' });

  if (result['error'] !== 'unauthorized') {
    throw new Error('Onverwacht antwoord van gm_session.');
  }

  process.stdout.write('Supabase is bereikbaar en gm_session werkt.\n');
}

checkDatabase().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Verbinding met Supabase mislukt.');
  process.exitCode = 1;
});

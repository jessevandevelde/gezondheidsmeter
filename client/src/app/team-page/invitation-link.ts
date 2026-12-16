import type { TeamInvitation } from './team-page.interfaces';

export function linkOf(invitation: TeamInvitation): string {
  return `${location.origin}/registreren?token=${invitation.token}`;
}

// TA-06: opens a filled in message in the mail program of the admin. The admin checks it and sends it.
export function mailOf(invitation: TeamInvitation, team: string): string {
  const label = invitation.label.trim();
  const isAddress = /^[^\s@,;:<>"]+@[^\s@,;:<>"]+\.[^\s@,;:<>"]+$/u.test(label);
  const address = isAddress ? encodeURIComponent(label).replace('%40', '@') : '';
  const subject = 'Uitnodiging voor de Gezondheidsmeter';

  const body = [
    'Hallo,',
    '',
    `Je bent uitgenodigd om met ${team} mee te doen aan de Gezondheidsmeter.`,
    'Maak je account aan via deze persoonlijke link:',
    '',
    linkOf(invitation),
    '',
    'De link werkt één keer. Stuur hem niet door.',
    '',
    'Je antwoorden en scores zijn alleen voor jou zichtbaar.',
  ].join('\r\n');

  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

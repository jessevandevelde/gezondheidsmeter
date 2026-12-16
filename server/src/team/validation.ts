import { isRecord } from '../supabase';

const labelLimit = 100;
const idLimit = 2_147_483_647;

// The label tells the admin who the link is for, for example a name or department.
export function invitationLabel(body: unknown): string | null {
  const value = isRecord(body) ? body['label'] : undefined;
  const label = typeof value === 'string' ? value.trim() : '';

  return label && label.length <= labelLimit && !/\p{Cc}/u.test(label) ? label : null;
}

export function pathId(value: unknown): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/u.test(value)) {
    return null;
  }

  const id = Number(value);

  return id <= idLimit ? id : null;
}

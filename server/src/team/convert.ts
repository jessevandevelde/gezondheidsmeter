import { isRecord } from '../supabase';

export interface TeamInvitation {
  id: number
  label: string
  code: string
  token: string
  createdAt: string
}

export interface TeamMember {
  id: number
  firstName: string
  lastName: string
  email: string
  joinedAt: string
  revokedAt: string | null
}

export interface TeamOverview {
  team: string
  licenses: { total: number, inUse: number, outstanding: number, available: number }
  invitations: TeamInvitation[]
  members: TeamMember[]
}

function unexpected(): never {
  throw new Error('Onverwacht antwoord van Supabase.');
}

export function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : unexpected();
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : unexpected();
}

export function numberOf(value: unknown): number {
  return typeof value === 'number' ? value : unexpected();
}

export function textOf(value: unknown): string {
  return typeof value === 'string' ? value : unexpected();
}

export function teamInvitation(value: unknown): TeamInvitation {
  const data = record(value);

  return {
    id: numberOf(data['id']),
    label: textOf(data['label']),
    code: textOf(data['code']),
    token: textOf(data['token']),
    createdAt: textOf(data['createdAt']),
  };
}

// Only the fields below reach the browser, so health data of a member can never slip through.
function teamMember(value: unknown): TeamMember {
  const data = record(value);

  return {
    id: numberOf(data['id']),
    firstName: textOf(data['firstName']),
    lastName: textOf(data['lastName']),
    email: textOf(data['email']),
    joinedAt: textOf(data['joinedAt']),
    revokedAt: data['revokedAt'] === null ? null : textOf(data['revokedAt']),
  };
}

export function teamOverview(data: Record<string, unknown>): TeamOverview {
  const licenses = record(data['licenses']);

  return {
    team: textOf(data['team']),
    licenses: {
      total: numberOf(licenses['total']),
      inUse: numberOf(licenses['inUse']),
      outstanding: numberOf(licenses['outstanding']),
      available: numberOf(licenses['available']),
    },
    invitations: list(data['invitations']).map(teamInvitation),
    members: list(data['members']).map(teamMember),
  };
}

import { Buffer } from 'node:buffer';
import { isRecord } from '../supabase';

const emailLimit = 255;
const passwordLimit = 72;
const passwordMinimum = 12;
const firstNameLimit = 50;
const lastNameLimit = 80;
const versionLimit = 20;

function field(data: unknown, key: string): string {
  const value = isRecord(data) ? data[key] : undefined;

  return typeof value === 'string' && !value.includes('\u0000') ? value : '';
}

function validPassword(password: string, minimum: number): boolean {
  return password.length >= minimum && Buffer.byteLength(password) <= passwordLimit;
}

function validDate(value: string): boolean {
  const date = new Date(value);

  return /^\d{4}-\d{2}-\d{2}$/u.test(value) && !value.startsWith('0000')
    && date.getTime() <= Date.now() && date.toISOString().startsWith(value);
}

export function credentials(body: unknown): { email: string, password: string } | null {
  const email = field(body, 'email').trim().toLowerCase();
  const password = field(body, 'password');

  if (email.length > emailLimit || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) || !validPassword(password, 1)) {
    return null;
  }

  return { email, password };
}

export function registration(body: unknown): Record<string, string> | null {
  const login = credentials(body);
  const invitation = field(body, 'invitationToken');
  const firstName = field(body, 'firstName').trim();
  const lastName = field(body, 'lastName').trim();
  const birthDate = field(body, 'birthDate');
  const version = field(body, 'privacyVersion').trim();

  if (!login || !validPassword(login.password, passwordMinimum)
    || !firstName || firstName.length > firstNameLimit || !lastName || lastName.length > lastNameLimit
    || !validDate(birthDate) || !/^[\w-]{64}$/u.test(invitation)
    || !isRecord(body) || body['privacyAccepted'] !== true || !version || version.length > versionLimit) {
    return null;
  }

  return {
    ...login,
    invitation,
    firstName,
    lastName,
    birthDate,
    privacyVersion: version,
  };
}

export function passwordChange(body: unknown): Record<string, string> | null {
  const current = field(body, 'currentPassword');
  const next = field(body, 'newPassword');

  if (!validPassword(current, 1) || !validPassword(next, passwordMinimum) || current === next) {
    return null;
  }

  return { password: current, newPassword: next };
}

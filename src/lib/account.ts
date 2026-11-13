// Username-only accounts: auth needs an email, so each username maps to a
// synthetic address that never receives mail.
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export function normalizeUsername(u: string) {
  return u.trim().toLowerCase();
}

export function isValidUsername(u: string) {
  return USERNAME_RE.test(normalizeUsername(u));
}

export function usernameToEmail(u: string) {
  return `${normalizeUsername(u)}@players.eraofgiants.app`;
}

import fs from 'node:fs';

const SECRET_PATHS: Record<string, string> = {
  DATABASE_URL: '/run/secrets/database_url',
  DATABASE_USERNAME: '/run/secrets/database_username',
  DATABASE_PASSWORD: '/run/secrets/database_password',
  SESSION_SECRET: '/run/secrets/session_secret',
  ONESIGNAL_REST_API_KEY: '/run/secrets/onesignal_rest_api_key',
  GOOGLE_RECAPTCHA_SECRET_KEY: '/run/secrets/google_recaptcha_secret_key',
};

const DATABASE_SETTINGS = new Set([
  'DATABASE_URL',
  'DATABASE_USERNAME',
  'DATABASE_PASSWORD',
]);

/** Resolve a runtime secret from its fixed Docker mount, then its environment fallback. */
export function readRuntimeSecret(
  setting: string,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const filePath = SECRET_PATHS[setting];
  if (!filePath) {
    throw new Error(`Unknown runtime secret setting: ${setting}`);
  }

  let value: string;
  try {
    value = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new Error(`${setting} secret file could not be read`);
    }
    const fallback = env[setting];
    if (DATABASE_SETTINGS.has(setting)) {
      return fallback || undefined;
    }
    return fallback?.trim() || undefined;
  }

  if (setting === 'DATABASE_USERNAME' || setting === 'DATABASE_PASSWORD') {
    value = value.replace(/\r?\n$/, '');
  } else {
    value = value.trim();
  }

  if (!value) {
    throw new Error(`${setting} secret file is empty`);
  }
  return value;
}

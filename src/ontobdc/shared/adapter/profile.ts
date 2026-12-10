import { personHeaders } from '@/ontobdc/shared/adapter/person-headers';
import { Config } from '@/ontobdc/shared/adapter/config';

/**
 * The profile the server of Brasidata has of the person the access token belongs to. The token is sent as the type it was
 * given with, `Bearer` when it came with none.
 */
export async function readProfile(accessToken: string, tokenType?: string): Promise<Record<string, unknown>> {
  const url = new URL(Config.url('server.profile'));
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    throw new Error('Profile URL must use HTTPS.');
  }

  const type = !tokenType || tokenType.toLowerCase() === 'bearer' ? 'Bearer' : tokenType;
  const response = await fetch(url, {
    headers: { Authorization: `${type} ${accessToken}`, Accept: 'application/json', ...personHeaders() },
    credentials: 'omit',
  });
  if (!response.ok) throw new Error(`Reading the profile failed (HTTP ${response.status}).`);

  const profile: unknown = await response.json();
  if (typeof profile !== 'object' || profile === null || Array.isArray(profile)) {
    throw new Error('The profile response is not an object.');
  }
  return profile as Record<string, unknown>;
}

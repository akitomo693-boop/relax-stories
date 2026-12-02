import { community } from '../config';

export function communityConfig() {
  const supabaseUrl = community.supabaseUrl.trim().replace(/\/$/, '');
  const supabaseAnonKey = community.supabaseAnonKey.trim();
  const turnstileSiteKey = community.turnstileSiteKey.trim();
  const localhost = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(supabaseUrl);
  const https = /^https:\/\/.+/i.test(supabaseUrl);
  const ready =
    community.enabled
    && (https || localhost)
    && supabaseAnonKey.length >= 10
    && turnstileSiteKey.length >= 10;
  return { ready, supabaseUrl, supabaseAnonKey, turnstileSiteKey };
}

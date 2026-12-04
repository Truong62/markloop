import envConfig from 'src/shared/config';

export const REALTIME_TOKEN_TTL_SECONDS = 60 * 60;
export const MS_PER_SECOND = 1000;

export interface RealtimeConfig {
  tokenSecret: string;
  httpDomain: string;
  realtimeDomain: string;
}

export const resolveRealtimeConfig = (): RealtimeConfig | null => {
  const {
    REALTIME_TOKEN_SECRET: tokenSecret,
    APPSYNC_HTTP_DOMAIN: httpDomain,
    APPSYNC_REALTIME_DOMAIN: realtimeDomain,
  } = envConfig;
  if (!tokenSecret || !httpDomain || !realtimeDomain) return null;
  return { tokenSecret, httpDomain, realtimeDomain };
};

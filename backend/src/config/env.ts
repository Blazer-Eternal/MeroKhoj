import dotenv from 'dotenv';

// Load `.env.local` first so local credentials win, then fall back to `.env`.
// dotenv does not overwrite variables that are already set.
dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });

/**
 * Typed, validated access to process.env.
 * Reading env vars through this single module keeps configuration
 * centralized and fails fast when something required is missing.
 */

/** Return the first non-empty value among the given keys. */
const firstOf = (...keys: string[]): string | undefined => {
  for (const key of keys) {
    const value = process.env[key];
    if (value !== undefined && value !== '') return value;
  }
  return undefined;
};

const isProduction = () => (process.env.ENVIRONMENT ?? process.env.NODE_ENV) === 'production';
const isTest = () => (process.env.ENVIRONMENT ?? process.env.NODE_ENV) === 'test';

const required = (key: string, fallback?: string): string => {
  const value = process.env[key] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
};

const optional = (key: string, fallback: string): string => process.env[key] || fallback;

const optionalInt = (key: string, fallback: number): number => {
  const parsed = parseInt(process.env[key] ?? '', 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const optionalBool = (key: string, fallback: boolean): boolean => {
  const value = process.env[key];
  if (value === undefined) return fallback;
  return value === 'true' || value === '1';
};

const csv = (key: string, fallback: string[]): string[] => {
  const value = process.env[key];
  if (!value) return fallback;
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
};

export const env = {
  nodeEnv: process.env.ENVIRONMENT ?? process.env.NODE_ENV ?? 'development',
  get isProduction() {
    return isProduction();
  },
  get isTest() {
    return isTest();
  },

  app: {
    name: 'MeroKhoj',
    tagline: "Find what's yours",
    port: optionalInt('PORT', 5000),
    apiVersion: optional('API_VERSION', 'v1'),
    // How often (in minutes) the in-process job-alert worker runs.
    alertDispatchIntervalMinutes: optionalInt('ALERT_DISPATCH_INTERVAL_MINUTES', 15),
  },

  db: {
    host: required('DB_HOST', 'localhost'),
    port: optionalInt('DB_PORT', 5432),
    name: required('DB_NAME', 'merokhoj'),
    user: required('DB_USER', 'postgres'),
    password: required('DB_PASSWORD', 'postgres'),
    logging: optionalBool('DB_LOGGING', false),
    ssl: optionalBool('DB_SSL', false),
  },

  jwt: {
    // JWT_ACCESS_SECRET / JWT_REFRESH_SECRET, falling back to a shared JWT_SECRET_KEY.
    accessSecret: firstOf('JWT_ACCESS_SECRET', 'JWT_SECRET_KEY') ?? 'dev-access-secret',
    refreshSecret: firstOf('JWT_REFRESH_SECRET', 'JWT_SECRET_KEY') ?? 'dev-refresh-secret',
    accessExpires: optional('JWT_ACCESS_EXPIRES', '15m'),
    refreshExpires: optional('JWT_REFRESH_EXPIRES', '30d'),
  },

  cors: {
    clientUrl: optional('CLIENT_URL', 'http://localhost:3000'),
    allowedOrigins: csv('ALLOWED_ORIGINS', ['http://localhost:3000', 'http://localhost:5173']),
  },

  security: {
    bcryptSaltRounds: optionalInt('BCRYPT_SALT_ROUNDS', 10),
  },

  rateLimit: {
    windowMs: optionalInt('RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
    max: optionalInt('RATE_LIMIT_MAX', 300),
  },

  smtp: {
    host: optional('SMTP_HOST', ''),
    port: optionalInt('SMTP_PORT', 587),
    secure: optionalBool('SMTP_SECURE', false),
    user: optional('SMTP_USER', ''),
    password: optional('SMTP_PASSWORD', ''),
    from: optional('SMTP_FROM', 'MeroKhoj <noreply@merokhoj.com>'),
  },

  upload: {
    dir: optional('UPLOAD_DIR', 'uploads'),
    maxFileSizeMb: optionalInt('MAX_FILE_SIZE_MB', 5),
  },

  ai: {
    // Google Gemini (AI Studio) provider. An empty key disables every generative
    // feature with a clear 503 (AI_NOT_CONFIGURED); semantic search degrades
    // to keyword ranking instead of failing.
    apiKey: optional('GEMINI_API_KEY', ''),
    baseUrl: optional('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta').replace(
      /\/+$/,
      '',
    ),
    // Comma-separated: first model is primary, rest are tried when the
    // provider answers with a transient 429/500/503 or the call times out.
    chatModel: optional(
      'GEMINI_CHAT_MODEL',
      'gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-3.1-flash-lite,gemini-3.5-flash',
    ),
    embeddingModel: optional('GEMINI_EMBEDDING_MODEL', 'gemini-embedding-001'),
    embeddingDimensions: optionalInt('GEMINI_EMBEDDING_DIMENSIONS', 768),
    timeoutMs: optionalInt('GEMINI_TIMEOUT_MS', 30000),
    maxTokens: optionalInt('GEMINI_MAX_TOKENS', 2048),
  },

  payment: {
    // HMAC-SHA256 secret for verifying provider webhook signatures.
    // Empty = webhook endpoint fails closed (503) until configured.
    webhookSecret: optional('PAYMENT_WEBHOOK_SECRET', ''),
    // When true, a company needs an active paid plan entitlement
    // (remaining job-posting allowance) before its first job publish.
    // Default false: every verified company may publish freely.
    billingRequired: optionalBool('COMPANY_BILLING_REQUIRED', false),
  },

  pagination: {
    defaultPageSize: optionalInt('DEFAULT_PAGE_SIZE', 20),
    maxPageSize: optionalInt('MAX_PAGE_SIZE', 100),
  },
} as const;

export type Env = typeof env;
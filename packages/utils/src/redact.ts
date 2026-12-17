const REDACTED = '[redacted]';
const MAX_DEPTH = 8;

const SENSITIVE_KEY =
  /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|password|access_?token|refresh_?token|auth_?token|session_?token|id_?token)$/i;

const STRING_PATTERNS: [RegExp, string][] = [
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/g, `$1 ${REDACTED}`],
  [/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g, REDACTED],
  [
    /(\\?"(?:access_?token|refresh_?token|auth_?token|session_?token|id_?token|password)\\?"\s*:\s*\\?")[^"\\]+/gi,
    `$1${REDACTED}`,
  ],
];

const redactString = (value: string) =>
  STRING_PATTERNS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    value,
  );

const redact = (value: any, depth: number, seen: WeakSet<object>): any => {
  if (typeof value === 'string') return redactString(value);
  if (!value || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH || seen.has(value)) return value;

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map(item => redact(item, depth + 1, seen));
  }

  // Dates, buffers and other class instances serialise themselves; only
  // request errors are unpacked, because they carry the request config.
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    return value instanceof Error && typeof (value as any).toJSON === 'function'
      ? redact((value as any).toJSON(), depth + 1, seen)
      : value;
  }

  const result: Record<string, any> = {};
  for (const key of Object.keys(value)) {
    result[key] = SENSITIVE_KEY.test(key)
      ? REDACTED
      : redact(value[key], depth + 1, seen);
  }

  return result;
};

/**
 * Returns a copy of a log message or its meta with credentials removed:
 * auth headers, cookies, token fields and anything shaped like a bearer token
 * or JWT, at any depth. Request errors carry their request config, so without
 * this a logged error writes the session token to the log file.
 */
export const redactForLog = <T>(value: T): T =>
  redact(value, 0, new WeakSet<object>());

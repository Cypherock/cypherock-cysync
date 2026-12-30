export const ZcashErrorType = {
  NETWORK_UPGRADED: 'ZCASH_NETWORK_UPGRADED',
  SHIELDED_BUILD_FAILED: 'ZCASH_SHIELDED_BUILD_FAILED',
} as const;

export type ZcashErrorCode =
  (typeof ZcashErrorType)[keyof typeof ZcashErrorType];

/** Errors cySync shows with Zcash-specific dialogs. */
export class ZcashError extends Error {
  public readonly isZcashError = true;

  public readonly code: ZcashErrorCode;

  public readonly cause?: unknown;

  constructor(code: ZcashErrorCode, message: string, cause?: unknown) {
    super(message);
    this.code = code;
    this.cause = cause;
  }
}

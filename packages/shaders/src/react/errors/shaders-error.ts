export type ShadersErrorCode = 'renderer-init';

export class ShadersError extends Error {
  readonly code: ShadersErrorCode;

  constructor(code: ShadersErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ShadersError';
    this.code = code;
  }
}

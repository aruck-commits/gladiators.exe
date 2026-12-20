import { describe, expect, it } from 'vitest';
import { isPrivacyEngineError, PrivacyEngineError } from '@/lib/privacy-engine';

describe('PrivacyEngineError', () => {
  it('is a typed Error with a stable name and code', () => {
    const error = new PrivacyEngineError('EMPTY_INPUT', 'Document text is required.');

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('PrivacyEngineError');
    expect(error.code).toBe('EMPTY_INPUT');
    expect(error.message).toBe('Document text is required.');
  });

  it('carries every documented P0 error code', () => {
    const codes = [
      'EMPTY_INPUT',
      'INPUT_TOO_LARGE',
      'INVALID_FINDING',
      'INVALID_SELECTION',
      'OVERLAPPING_FINDINGS',
      'SOURCE_MISMATCH',
    ] as const;

    for (const code of codes) {
      const error = new PrivacyEngineError(code, 'safe message');
      expect(error.code).toBe(code);
    }
  });

  it('is distinguishable from ordinary errors via the type guard', () => {
    expect(isPrivacyEngineError(new PrivacyEngineError('INVALID_SELECTION', 'x'))).toBe(true);
    expect(isPrivacyEngineError(new Error('x'))).toBe(false);
    expect(isPrivacyEngineError('EMPTY_INPUT')).toBe(false);
    expect(isPrivacyEngineError(undefined)).toBe(false);
  });
});

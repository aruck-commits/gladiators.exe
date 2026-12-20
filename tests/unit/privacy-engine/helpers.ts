import { expect } from 'vitest';
import { PrivacyEngineError } from '@/lib/privacy-engine';
import type { PrivacyEngineErrorCode } from '@/lib/privacy-engine';

/**
 * Asserts that `run` throws a `PrivacyEngineError` carrying exactly `code`.
 * If nothing is thrown, the first assertion fails the test.
 */
export function expectEngineError(run: () => unknown, code: PrivacyEngineErrorCode): void {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(PrivacyEngineError);
  expect((caught as PrivacyEngineError).code).toBe(code);
}

/**
 * DPRIV P0 privacy engine — stable import path `@/lib/privacy-engine`.
 *
 * Pure, deterministic, browser-local TypeScript. No network, no storage,
 * no console output, no React/Next dependencies. See `docs/P0_API_CONTRACT.md`
 * for the shared contract with the frontend.
 */

export { scanText } from './scan';
export { redactText, getHighlightedSegments } from './redact';
export type { HighlightSegment } from './redact';

export { MAX_INPUT_LENGTH, DEFAULT_REPLACEMENT } from './validate';

export { PrivacyEngineError, isPrivacyEngineError } from './types';
export { interpretPrivacyInstruction, validatePrivacyInstruction, PrivacyInstructionError } from './instruction-policy';
export type {
  FindingCategory,
  SensitiveFinding,
  CategoryCounts,
  ScanResult,
  RedactionRequest,
  RedactionResult,
  PrivacyEngineErrorCode,
  DetectionMethod,
  ReviewStatus,
  CustomPrivacyRule,
  PrivacyScanOptions,
} from './types';

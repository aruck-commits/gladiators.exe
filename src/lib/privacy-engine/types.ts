/**
 * Shared domain types for the DPRIV P0 privacy engine.
 *
 * These types are the contract described in `docs/P0_API_CONTRACT.md`.
 * They are plain data structures with no React/Next dependencies so the
 * engine can be imported and unit-tested in isolation.
 */

export type FindingCategory =
  | 'EMAIL'
  | 'PHONE'
  | 'NAME'
  | 'ADDRESS'
  | 'PAN'
  | 'AADHAAR'
  | 'PASSPORT'
  | 'BANK_ACCOUNT'
  | 'IFSC'
  | 'UPI'
  | 'PASSWORD'
  | 'API_KEY'
  | 'JWT'
  | 'CREDENTIAL'
  | 'CUSTOM_KEYWORD'
  | 'CUSTOM_PHRASE';

export type DetectionMethod = 'REGEX' | 'CONTEXT' | 'CUSTOM' | 'LOCAL_NLP';
export type ReviewStatus = 'unreviewed' | 'approved' | 'dismissed';

export interface CustomPrivacyRule {
  value: string;
  category?: 'CUSTOM_KEYWORD' | 'CUSTOM_PHRASE';
  caseSensitive?: boolean;
  wholeWord?: boolean;
}

export interface PrivacyScanOptions {
  includeAdvanced?: boolean;
  customRules?: CustomPrivacyRule[];
}

export interface SensitiveFinding {
  /** Deterministic per-occurrence identifier (never derived from the value itself). */
  id: string;
  category: FindingCategory;
  /** The exact source substring that was matched. */
  value: string;
  /** UTF-16 code unit offset, inclusive. */
  start: number;
  /** UTF-16 code unit offset, exclusive. */
  end: number;
  detector: DetectionMethod;
  confidence?: number;
  reviewStatus?: ReviewStatus;
  pageNumber?: number;
}

export type CategoryCounts = Record<string, number> & {
  EMAIL: number;
  PHONE: number;
};

export interface ScanResult {
  sourceText: string;
  findings: SensitiveFinding[];
  counts: CategoryCounts;
  warnings: string[];
}

export interface RedactionRequest {
  sourceText: string;
  findings: SensitiveFinding[];
  selectedFindingIds: string[];
  /** Defaults to exactly `[REDACTED]`. */
  replacement?: string;
  replacementLabels?: Partial<Record<FindingCategory, string>>;
}

export interface RedactionResult {
  redactedText: string;
  redactedFindings: SensitiveFinding[];
  remainingFindings: SensitiveFinding[];
  counts: CategoryCounts;
  replacement: string;
  replacementLabels?: Partial<Record<FindingCategory, string>>;
  verification: {
    verified: boolean;
    checkedFindingIds: string[];
    failedFindingIds: string[];
  };
}

export type PrivacyEngineErrorCode =
  | 'EMPTY_INPUT'
  | 'INPUT_TOO_LARGE'
  | 'INVALID_FINDING'
  | 'INVALID_SELECTION'
  | 'INVALID_RULE'
  | 'OVERLAPPING_FINDINGS'
  | 'SOURCE_MISMATCH';

/**
 * Typed error thrown by every validation failure in the engine.
 *
 * Messages are fixed, human-readable strings that never embed source text,
 * finding values, email addresses or phone numbers.
 */
export class PrivacyEngineError extends Error {
  readonly code: PrivacyEngineErrorCode;

  constructor(code: PrivacyEngineErrorCode, message: string) {
    super(message);
    this.name = 'PrivacyEngineError';
    this.code = code;
  }
}

/** Type guard so the UI can branch on `error.code` without catching blindly. */
export function isPrivacyEngineError(error: unknown): error is PrivacyEngineError {
  return error instanceof PrivacyEngineError;
}

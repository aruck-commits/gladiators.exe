import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REPLACEMENT,
  MAX_INPUT_LENGTH,
  redactText,
  scanText,
} from '@/lib/privacy-engine';
import type { RedactionRequest, SensitiveFinding } from '@/lib/privacy-engine';
import { expectEngineError } from './helpers';

const TEXT = 'Contact john@example.com or call 9876543210 today, or write to jane@test.org.';

function scanFixture() {
  const scan = scanText(TEXT);
  expect(scan.findings).toHaveLength(3);
  expect(scan.counts).toEqual({ EMAIL: 2, PHONE: 1 });
  return scan;
}

/** Independent oracle: splice replacements left to right over original offsets. */
function buildExpected(text: string, findings: SensitiveFinding[], ids: string[]): string {
  const selected = findings
    .filter((finding) => ids.includes(finding.id))
    .sort((a, b) => a.start - b.start);
  let out = '';
  let cursor = 0;
  for (const finding of selected) {
    out += text.slice(cursor, finding.start) + DEFAULT_REPLACEMENT;
    cursor = finding.end;
  }
  return out + text.slice(cursor);
}

describe('redactText — successful redaction', () => {
  it('selects one finding and leaves the others untouched', () => {
    const scan = scanFixture();
    const first = scan.findings[0];

    const result = redactText({
      sourceText: TEXT,
      findings: scan.findings,
      selectedFindingIds: [first.id],
    });

    expect(result.redactedText).toBe(buildExpected(TEXT, scan.findings, [first.id]));
    expect(result.redactedText).not.toContain(first.value);
    expect(result.redactedText).toContain(scan.findings[1].value);
    expect(result.redactedText).toContain(scan.findings[2].value);
    expect(result.replacement).toBe('[REDACTED]');
    expect(result.redactedFindings.map((f) => f.id)).toEqual([first.id]);
    expect(result.remainingFindings.map((f) => f.id)).toEqual([
      scan.findings[1].id,
      scan.findings[2].id,
    ]);
    expect(result.counts).toEqual({ EMAIL: 1, PHONE: 1 });
  });

  it('places [REDACTED] exactly where the selected text was located', () => {
    const scan = scanFixture();
    const phone = scan.findings[1];

    const result = redactText({
      sourceText: TEXT,
      findings: scan.findings,
      selectedFindingIds: [phone.id],
    });

    const index = TEXT.indexOf(phone.value);
    expect(index).toBe(phone.start);
    expect(result.redactedText).toBe(
      `${TEXT.slice(0, phone.start)}[REDACTED]${TEXT.slice(phone.end)}`,
    );
    expect(result.redactedText.split('[REDACTED]').length - 1).toBe(1);
  });

  it('redacts multiple findings in different positions', () => {
    const scan = scanFixture();
    const ids = [scan.findings[0].id, scan.findings[2].id];

    const result = redactText({
      sourceText: TEXT,
      findings: scan.findings,
      selectedFindingIds: ids,
    });

    expect(result.redactedText).toBe(buildExpected(TEXT, scan.findings, ids));
    expect(result.redactedText.split('[REDACTED]').length - 1).toBe(2);
    expect(result.redactedText).not.toContain(scan.findings[0].value);
    expect(result.redactedText).not.toContain(scan.findings[2].value);
    expect(result.redactedText).toContain(scan.findings[1].value);
    expect(result.counts).toEqual({ EMAIL: 0, PHONE: 1 });
    expect(result.redactedFindings).toHaveLength(2);
    expect(result.remainingFindings).toHaveLength(1);
  });

  it('returns the input unchanged when nothing is selected', () => {
    const scan = scanFixture();

    const result = redactText({
      sourceText: TEXT,
      findings: scan.findings,
      selectedFindingIds: [],
    });

    expect(result.redactedText).toBe(TEXT);
    expect(result.redactedFindings).toEqual([]);
    expect(result.remainingFindings).toEqual(scan.findings);
    expect(result.counts).toEqual({ EMAIL: 2, PHONE: 1 });
    expect(result.replacement).toBe(DEFAULT_REPLACEMENT);
  });

  it('uses exactly [REDACTED] by default and supports a custom token', () => {
    const scan = scanFixture();
    const id = scan.findings[0].id;

    const defaulted = redactText({
      sourceText: TEXT,
      findings: scan.findings,
      selectedFindingIds: [id],
    });
    expect(defaulted.replacement).toBe('[REDACTED]');
    expect(defaulted.redactedText).toContain('[REDACTED]');

    const custom = redactText({
      sourceText: TEXT,
      findings: scan.findings,
      selectedFindingIds: [id],
      replacement: '[HIDDEN]',
    });
    expect(custom.replacement).toBe('[HIDDEN]');
    expect(custom.redactedText).toContain('[HIDDEN]');
    expect(custom.redactedText).not.toContain('[REDACTED]');
    expect(custom.redactedText).not.toContain(scan.findings[0].value);
  });

  it('never mutates the request, its findings or its selection', () => {
    const scan = scanFixture();
    const findings = scan.findings.map((finding) => ({ ...finding }));
    const selectedFindingIds = [scan.findings[1].id];
    const request: RedactionRequest = { sourceText: TEXT, findings, selectedFindingIds };
    const snapshot = JSON.parse(JSON.stringify(request)) as RedactionRequest;

    redactText(request);

    expect(request).toEqual(snapshot);
    expect(request.sourceText).toBe(TEXT);
    expect(request.findings).toEqual(findings);
    expect(request.selectedFindingIds).toEqual(selectedFindingIds);
  });
});

describe('redactText — rejections', () => {
  it('rejects an unknown finding id with INVALID_SELECTION', () => {
    const scan = scanFixture();
    expectEngineError(
      () =>
        redactText({
          sourceText: TEXT,
          findings: scan.findings,
          selectedFindingIds: ['NO_SUCH_ID'],
        }),
      'INVALID_SELECTION',
    );
  });

  it('rejects duplicate selected ids with INVALID_SELECTION', () => {
    const scan = scanFixture();
    const id = scan.findings[0].id;
    expectEngineError(
      () =>
        redactText({
          sourceText: TEXT,
          findings: scan.findings,
          selectedFindingIds: [id, id],
        }),
      'INVALID_SELECTION',
    );
  });

  it('rejects a stale finding whose value no longer matches the source', () => {
    const scan = scanFixture();
    const stale: SensitiveFinding = { ...scan.findings[0], value: 'stale@example.com' };

    expectEngineError(
      () =>
        redactText({
          sourceText: TEXT,
          findings: [stale],
          selectedFindingIds: [stale.id],
        }),
      'SOURCE_MISMATCH',
    );
  });

  it('rejects findings carried over from an edited source text', () => {
    const scan = scanFixture();
    const edited = TEXT.replace('john@example.com', 'jane.doe@example.com');

    expectEngineError(
      () =>
        redactText({
          sourceText: edited,
          findings: scan.findings,
          selectedFindingIds: [scan.findings[0].id],
        }),
      'SOURCE_MISMATCH',
    );
  });

  it('rejects out-of-range, negative, reversed and empty ranges with INVALID_FINDING', () => {
    const scan = scanFixture();
    const base = scan.findings[0];

    const cases: SensitiveFinding[] = [
      { ...base, end: TEXT.length + 5 },
      { ...base, start: -1 },
      { ...base, start: 10, end: 5 },
      { ...base, end: base.start },
    ];

    for (const bad of cases) {
      expectEngineError(
        () =>
          redactText({
            sourceText: TEXT,
            findings: [bad],
            selectedFindingIds: [bad.id],
          }),
        'INVALID_FINDING',
      );
    }
  });

  it('rejects overlapping findings with OVERLAPPING_FINDINGS', () => {
    const scan = scanFixture();
    const clone: SensitiveFinding = { ...scan.findings[0], id: 'EMAIL_CLONE' };

    expectEngineError(
      () =>
        redactText({
          sourceText: TEXT,
          findings: [scan.findings[0], clone],
          selectedFindingIds: [],
        }),
      'OVERLAPPING_FINDINGS',
    );
  });

  it('rejects a non-array findings list with INVALID_FINDING', () => {
    expectEngineError(
      () =>
        redactText({
          sourceText: TEXT,
          findings: 'nope' as unknown as SensitiveFinding[],
          selectedFindingIds: [],
        }),
      'INVALID_FINDING',
    );
  });

  it('rejects malformed selections with INVALID_SELECTION', () => {
    const scan = scanFixture();
    expectEngineError(
      () =>
        redactText({
          sourceText: TEXT,
          findings: scan.findings,
          selectedFindingIds: 7 as unknown as string[],
        }),
      'INVALID_SELECTION',
    );
    expectEngineError(
      () =>
        redactText({
          sourceText: TEXT,
          findings: scan.findings,
          selectedFindingIds: [42] as unknown as string[],
        }),
      'INVALID_SELECTION',
    );
  });

  it('rejects a missing request object with INVALID_SELECTION', () => {
    expectEngineError(() => redactText(null as unknown as RedactionRequest), 'INVALID_SELECTION');
  });

  it('rejects empty and oversized source text', () => {
    expectEngineError(
      () => redactText({ sourceText: '', findings: [], selectedFindingIds: [] }),
      'EMPTY_INPUT',
    );
    expectEngineError(
      () =>
        redactText({
          sourceText: `a`.repeat(MAX_INPUT_LENGTH + 1),
          findings: [],
          selectedFindingIds: [],
        }),
      'INPUT_TOO_LARGE',
    );
  });
});

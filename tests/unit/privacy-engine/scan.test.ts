import { describe, expect, it } from 'vitest';
import { MAX_INPUT_LENGTH, scanText } from '@/lib/privacy-engine';
import { expectEngineError } from './helpers';

describe('scanText — email detection', () => {
  it('finds one common email with exact offsets', () => {
    const text = 'Please contact john.doe@example.com for details.';
    const result = scanText(text);

    expect(result.findings).toHaveLength(1);
    const finding = result.findings[0];
    expect(finding.category).toBe('EMAIL');
    expect(finding.value).toBe('john.doe@example.com');
    expect(finding.detector).toBe('REGEX');
    expect(text.slice(finding.start, finding.end)).toBe(finding.value);
    expect(finding.id).toBe(`EMAIL_${finding.start}`);
    expect(result.counts).toEqual({ EMAIL: 1, PHONE: 0 });
    expect(result.sourceText).toBe(text);
  });

  it('finds multiple emails sorted by ascending start', () => {
    const text = 'a@example.com then b@test.org.uk and c@site.dev end';
    const result = scanText(text);

    expect(result.findings).toHaveLength(3);
    expect(result.findings.map((f) => f.value)).toEqual([
      'a@example.com',
      'b@test.org.uk',
      'c@site.dev',
    ]);
    const starts = result.findings.map((f) => f.start);
    expect(starts).toEqual([...starts].sort((x, y) => x - y));
    expect(result.counts).toEqual({ EMAIL: 3, PHONE: 0 });
  });

  it('handles subdomains and plus addressing', () => {
    const text = 'Send to user.name+news@mail.example.co.uk please';
    const result = scanText(text);

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].value).toBe('user.name+news@mail.example.co.uk');
    expect(result.findings[0].category).toBe('EMAIL');
  });

  it('never includes trailing punctuation in the value', () => {
    const cases: Array<[string, string]> = [
      ['Email (john.doe+tag@example.com), then call us!', 'john.doe+tag@example.com'],
      ['Write to jane@site.io.', 'jane@site.io'],
      ['Mail admin@mail.example.co.uk; CC none', 'admin@mail.example.co.uk'],
      ['Reach bob+work@example.com!', 'bob+work@example.com'],
    ];

    for (const [text, expected] of cases) {
      const result = scanText(text);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0].value).toBe(expected);
      const { start, end } = result.findings[0];
      expect(text.slice(start, end)).toBe(expected);
    }
  });
});

describe('scanText — phone detection', () => {
  it('finds a common Indian 10-digit number', () => {
    const text = 'Call 9876543210 tomorrow';
    const result = scanText(text);

    expect(result.findings).toHaveLength(1);
    const finding = result.findings[0];
    expect(finding.category).toBe('PHONE');
    expect(finding.value).toBe('9876543210');
    expect(text.slice(finding.start, finding.end)).toBe(finding.value);
    expect(result.counts).toEqual({ EMAIL: 0, PHONE: 1 });
  });

  it('finds +91 forms with and without separators', () => {
    const cases: Array<[string, string]> = [
      ['Reach +91 98765 43210 now', '+91 98765 43210'],
      ['Reach +91-98765-43210 now', '+91-98765-43210'],
      ['Reach +919876543210 now', '+919876543210'],
      ['Reach 91 98765 43210 now', '91 98765 43210'],
      ['Reach 09876543210 now', '09876543210'],
    ];

    for (const [text, expected] of cases) {
      const result = scanText(text);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0].category).toBe('PHONE');
      expect(result.findings[0].value).toBe(expected);
    }
  });

  it('supports spaces, parentheses and hyphens as separators', () => {
    const cases: Array<[string, string]> = [
      ['Dial 98765 43210 please', '98765 43210'],
      ['Dial 98765-43210 please', '98765-43210'],
      ['Dial (9876543210) please', '9876543210'],
      ['Dial (98765 43210) please', '98765 43210'],
    ];

    for (const [text, expected] of cases) {
      const result = scanText(text);
      expect(result.findings).toHaveLength(1);
      expect(result.findings[0].value).toBe(expected);
      const { start, end } = result.findings[0];
      expect(text.slice(start, end)).toBe(expected);
    }
  });

  it('finds multiple phone numbers with distinct ids and offsets', () => {
    const text = 'Call 9876543210 or +91 70123 45678 today';
    const result = scanText(text);

    expect(result.findings).toHaveLength(2);
    expect(result.findings.map((f) => f.value)).toEqual(['9876543210', '+91 70123 45678']);
    const ids = result.findings.map((f) => f.id);
    expect(new Set(ids).size).toBe(2);
    const starts = result.findings.map((f) => f.start);
    expect(starts).toEqual([...starts].sort((x, y) => x - y));
    expect(result.counts).toEqual({ EMAIL: 0, PHONE: 2 });
  });

  it('does not flag date-like or ID-like digit sequences', () => {
    const nonFindings = [
      'Dated 12/05/1990 in the file',
      'Range 1990-05-12 to 1991-06-13',
      'Invoice 12345-67890 was paid',
      'Code 1234567890 end',
      'Ref AB1234567890 end',
      'Version 2023123456 released',
      'Expires 25-12-2026, see note',
    ];

    for (const text of nonFindings) {
      expect(scanText(text).findings, text).toHaveLength(0);
    }
  });

  it('does not flag digits glued to words or IDs', () => {
    const nonFindings = [
      'Order AB1234567890Z was shipped',
      'Build v1.9876543210 is live',
      'Ticket#9876543210 closed',
    ];

    for (const text of nonFindings) {
      expect(scanText(text).findings, text).toHaveLength(0);
    }
  });
});

describe('scanText — precedence and overlap', () => {
  it('treats a digit-heavy email as one EMAIL finding with no overlapping phone', () => {
    const result = scanText('Send to 9876543210@example.com now');

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].category).toBe('EMAIL');
    expect(result.findings[0].value).toBe('9876543210@example.com');
    expect(result.counts).toEqual({ EMAIL: 1, PHONE: 0 });
  });

  it('keeps an email whose local part contains digits free of phone findings', () => {
    const result = scanText('Reach user9876543210@example.com today');

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].category).toBe('EMAIL');
    expect(result.findings[0].value).toBe('user9876543210@example.com');
  });

  it('returns non-overlapping findings sorted by start then end', () => {
    const text = 'a@b.com 9876543210 x@y.org +91 70123 45678';
    const { findings } = scanText(text);

    expect(findings.map((f) => f.category)).toEqual(['EMAIL', 'PHONE', 'EMAIL', 'PHONE']);
    for (let i = 1; i < findings.length; i += 1) {
      expect(findings[i].start).toBeGreaterThanOrEqual(findings[i - 1].end);
    }
    for (const finding of findings) {
      expect(text.slice(finding.start, finding.end)).toBe(finding.value);
    }
    expect(new Set(findings.map((f) => f.id)).size).toBe(findings.length);
  });
});

describe('scanText — repeated values and determinism', () => {
  it('gives repeated identical emails distinct ids and offsets', () => {
    const text = 'a@b.com then a@b.com again';
    const result = scanText(text);

    expect(result.findings).toHaveLength(2);
    expect(result.findings[0].value).toBe(result.findings[1].value);
    expect(result.findings[0].id).not.toBe(result.findings[1].id);
    expect(result.findings[0].start).not.toBe(result.findings[1].start);
    expect(result.counts).toEqual({ EMAIL: 2, PHONE: 0 });
  });

  it('gives repeated identical phones distinct ids and offsets', () => {
    const text = '9876543210 and 9876543210 again';
    const result = scanText(text);

    expect(result.findings).toHaveLength(2);
    expect(result.findings[0].value).toBe(result.findings[1].value);
    expect(result.findings[0].id).not.toBe(result.findings[1].id);
    expect(result.counts).toEqual({ EMAIL: 0, PHONE: 2 });
  });

  it('is deterministic: identical input produces identical results', () => {
    const text = 'x@y.org 9876543210 and x@y.org plus +91 70123 45678';
    expect(scanText(text)).toEqual(scanText(text));
  });
});

describe('scanText — Unicode offsets', () => {
  it('slices exact values from text containing astral characters', () => {
    const text = 'नमस्ते 👋🏽 john@example.com ✓धन्यवाद';
    const result = scanText(text);

    expect(result.findings).toHaveLength(1);
    const finding = result.findings[0];
    expect(finding.value).toBe('john@example.com');
    expect(finding.start).toBe(text.indexOf('john@example.com'));
    expect(finding.end).toBe(finding.start + finding.value.length);
    expect(text.slice(finding.start, finding.end)).toBe(finding.value);
  });
});

describe('scanText — input validation', () => {
  it('rejects empty input with EMPTY_INPUT', () => {
    expectEngineError(() => scanText(''), 'EMPTY_INPUT');
  });

  it('rejects whitespace-only input with EMPTY_INPUT', () => {
    expectEngineError(() => scanText('   \n\t  '), 'EMPTY_INPUT');
  });

  it('rejects oversized input with INPUT_TOO_LARGE and leaks no content', () => {
    const oversized = `secret-pii-${'a'.repeat(MAX_INPUT_LENGTH)}`;
    let message = '';
    try {
      scanText(oversized);
    } catch (error) {
      message = error instanceof Error ? error.message : '';
    }
    expect(oversized.length).toBeGreaterThan(MAX_INPUT_LENGTH);
    expect(message).toContain(String(MAX_INPUT_LENGTH));
    expect(message).not.toContain('secret-pii');
    expectEngineError(() => scanText(oversized), 'INPUT_TOO_LARGE');
  });

  it('accepts input exactly at the size limit', () => {
    const atLimit = `a@b.com${'a'.repeat(MAX_INPUT_LENGTH - 'a@b.com'.length)}`;
    const result = scanText(atLimit);
    expect(result.findings).toHaveLength(1);
    expect(result.counts).toEqual({ EMAIL: 1, PHONE: 0 });
  });
});

describe('scanText — result shape and safety', () => {
  it('returns safe, P0-appropriate warnings without leaking text', () => {
    const result = scanText('secret note to john@example.com');

    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings.every((w) => typeof w === 'string')).toBe(true);
    expect(result.warnings.join(' ')).not.toContain('john@example.com');
    expect(result.warnings.join(' ')).not.toContain('secret note');
  });

  it('uses ids that never embed the matched value', () => {
    const result = scanText('john@example.com 9876543210');
    for (const finding of result.findings) {
      expect(finding.id).toMatch(/^(EMAIL|PHONE)_\d+$/);
      expect(finding.id).not.toContain(finding.value);
    }
  });

  it('returns no findings for plain text without targets', () => {
    const result = scanText('Nothing to see here, just prose.');
    expect(result.findings).toEqual([]);
    expect(result.counts).toEqual({ EMAIL: 0, PHONE: 0 });
  });
});

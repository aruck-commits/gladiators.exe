import { describe, expect, it } from 'vitest';
import { getHighlightedSegments, scanText } from '@/lib/privacy-engine';
import type { SensitiveFinding } from '@/lib/privacy-engine';
import { expectEngineError } from './helpers';

const TEXT = 'Hi 👋🏽 john@example.com call 9876543210 bye';

describe('getHighlightedSegments', () => {
  it('splits the source into gap-free segments that concatenate back to it', () => {
    const scan = scanText(TEXT);
    const segments = getHighlightedSegments(TEXT, scan.findings);

    expect(segments.map((segment) => segment.text).join('')).toBe(TEXT);

    const flagged = segments.filter((segment) => segment.findingId !== undefined);
    expect(flagged).toHaveLength(2);
    expect(flagged[0].text).toBe('john@example.com');
    expect(flagged[0].findingId).toBe(scan.findings[0].id);
    expect(flagged[0].category).toBe('EMAIL');
    expect(flagged[1].text).toBe('9876543210');
    expect(flagged[1].findingId).toBe(scan.findings[1].id);
    expect(flagged[1].category).toBe('PHONE');

    for (const segment of segments) {
      if (segment.findingId === undefined) {
        expect(segment.category).toBeUndefined();
      }
    }
  });

  it('returns one plain segment when there are no findings', () => {
    expect(getHighlightedSegments('plain text only', [])).toEqual([
      { text: 'plain text only' },
    ]);
  });

  it('returns an empty list for empty source text with no findings', () => {
    expect(getHighlightedSegments('', [])).toEqual([]);
  });

  it('handles a finding at the very start without empty segments', () => {
    const text = 'john@example.com';
    const scan = scanText(text);
    const segments = getHighlightedSegments(text, scan.findings);

    expect(segments).toHaveLength(1);
    expect(segments[0].findingId).toBe(scan.findings[0].id);
    expect(segments[0].text).toBe('john@example.com');
  });

  it('accepts unsorted findings without mutating the caller array', () => {
    const scan = scanText(TEXT);
    const reversed: SensitiveFinding[] = [...scan.findings].reverse();
    const snapshot = reversed.map((finding) => ({ ...finding }));

    const segments = getHighlightedSegments(TEXT, reversed);

    expect(reversed).toEqual(snapshot);
    expect(segments.map((segment) => segment.text).join('')).toBe(TEXT);
    const flagged = segments.filter((segment) => segment.findingId !== undefined);
    expect(flagged[0].text).toBe('john@example.com');
    expect(flagged[1].text).toBe('9876543210');
  });

  it('rejects out-of-range findings with INVALID_FINDING', () => {
    const scan = scanText(TEXT);
    const bad: SensitiveFinding = { ...scan.findings[0], end: TEXT.length + 3 };
    expectEngineError(() => getHighlightedSegments(TEXT, [bad]), 'INVALID_FINDING');
  });

  it('rejects overlapping findings with OVERLAPPING_FINDINGS', () => {
    const scan = scanText(TEXT);
    const clone: SensitiveFinding = { ...scan.findings[0], id: 'EMAIL_CLONE' };
    expectEngineError(
      () => getHighlightedSegments(TEXT, [scan.findings[0], clone]),
      'OVERLAPPING_FINDINGS',
    );
  });

  it('rejects stale findings with SOURCE_MISMATCH', () => {
    const scan = scanText(TEXT);
    const stale: SensitiveFinding = { ...scan.findings[0], value: 'other@example.com' };
    expectEngineError(() => getHighlightedSegments(TEXT, [stale]), 'SOURCE_MISMATCH');
  });

  it('rejects non-string source text with EMPTY_INPUT', () => {
    expectEngineError(
      () => getHighlightedSegments(undefined as unknown as string, []),
      'EMPTY_INPUT',
    );
  });
});

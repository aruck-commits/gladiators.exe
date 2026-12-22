import type { CustomPrivacyRule, DetectionMethod, FindingCategory, SensitiveFinding } from '../types';

type PatternSpec = {
  category: FindingCategory;
  pattern: RegExp;
  confidence: number;
  detector?: DetectionMethod;
  accept?: (value: string, text: string, start: number) => boolean;
};

function createFinding(category: FindingCategory, value: string, start: number, confidence: number, detector: DetectionMethod = 'REGEX'): SensitiveFinding {
  return {
    id: `${category}_${start}`,
    category,
    value,
    start,
    end: start + value.length,
    detector,
    confidence,
    reviewStatus: 'unreviewed',
  };
}

function findPattern(text: string, spec: PatternSpec): SensitiveFinding[] {
  const findings: SensitiveFinding[] = [];
  const pattern = new RegExp(spec.pattern.source, spec.pattern.flags.includes('g') ? spec.pattern.flags : `${spec.pattern.flags}g`);
  let match = pattern.exec(text);
  while (match) {
    const value = match[1] ?? match[0];
    const start = match[1] ? match.index + match[0].indexOf(value) : match.index;
    if (value && (!spec.accept || spec.accept(value, text, start))) findings.push(createFinding(spec.category, value, start, spec.confidence, spec.detector));
    match = pattern.exec(text);
  }
  return findings;
}

function hasNearbyContext(text: string, start: number, words: readonly string[]): boolean {
  const context = text.slice(Math.max(0, start - 48), Math.min(text.length, start + 48)).toLowerCase();
  return words.some((word) => context.includes(word));
}

// Words that make a Capitalized phrase a heading/label, not a person's name.
// Without these, every "Project Completion" or "Hour Hackathon" heading in a
// document floods the findings list as a fake NAME (LOCAL_NLP) finding.
const excludedNameWords = new Set([
  'Please', 'Forward', 'Invoice', 'Registration', 'Problem', 'Statement', 'Statements',
  'Online', 'Discussion', 'Software', 'Development', 'Privacy', 'Scan', 'Document',
  'Documents', 'Hackathon', 'Evaluation', 'Criterion', 'Marks', 'Project', 'Projects',
  'Completion', 'Feature', 'Features', 'Implementation', 'Information', 'Technology',
  'Department', 'Hour', 'Student', 'Students', 'Team', 'Teams', 'Challenge', 'Challenges',
  'Requirement', 'Requirements', 'Workflow', 'Prototype', 'Optional', 'Core', 'Period',
  'Workspace', 'College', 'Arts', 'Science', 'Commerce', 'Innovation', 'Problematic',
  'Certificate', 'Summary', 'Overview', 'Introduction', 'Conclusion', 'Appendix',
]);

/** True when the match sits at the start of a line (headings, list items). */
function atLineStart(text: string, start: number): boolean {
  for (let i = start - 1; i >= 0; i -= 1) {
    const char = text[i];
    if (char === ' ' || char === '\t') continue;
    return char === '\n' || char === '\r';
  }
  return true;
}

export function detectNames(text: string): SensitiveFinding[] {
  const contextual = findPattern(text, {
    category: 'NAME',
    pattern: /\b(?:name|full name|applicant|customer|employee|patient|tenant|contact person)[ \t]*[:\-][ \t]*([A-Z][a-z]{2,}(?:[ \t]+[A-Z][a-z]{2,}){1,3})/gi,
    confidence: 0.94,
    detector: 'CONTEXT',
  });
  const titleCase = findPattern(text, {
    category: 'NAME',
    pattern: /\b([A-Z][a-z]{2,}(?:[ \t]+[A-Z][a-z]{2,}){1,2})\b/g,
    confidence: 0.72,
    detector: 'LOCAL_NLP',
    accept: (value, source, start) => {
      if (value.split(/\s+/).some((word) => excludedNameWords.has(word))) return false;
      // Headings and labels ("Project Completion", "48-Hour Hackathon") are
      // not person names — skip line-start matches and matches glued to a
      // digit or label punctuation ("48-Hour", "#Security"). A comma before
      // the phrase ("Regards, Alex Kumar") still counts as a name.
      if (atLineStart(source, start)) return false;
      const before = start > 0 ? source[start - 1] : '';
      if (before && /[0-9\-#|/(]/.test(before)) return false;
      return true;
    },
  });
  return [...contextual, ...titleCase];
}

export function detectAddresses(text: string): SensitiveFinding[] {
  return findPattern(text, {
    category: 'ADDRESS',
    pattern: /\b(?:home address|work address|street address|residential address|business address|residence|office|address)\s*[:\-]\s*([^\n]{8,160})/gi,
    confidence: 0.9,
    detector: 'CONTEXT',
  });
}

export function detectAdvancedPatterns(text: string): SensitiveFinding[] {
  const specs: PatternSpec[] = [
    { category: 'PAN', pattern: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g, confidence: 0.98 },
    { category: 'AADHAAR', pattern: /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, confidence: 0.9, detector: 'CONTEXT', accept: (_value, source, start) => hasNearbyContext(source, start, ['aadhaar', 'aadhar', 'uidai', 'uid']) },
    { category: 'PASSPORT', pattern: /\b[A-Z][0-9]{7}\b/g, confidence: 0.84, detector: 'CONTEXT', accept: (_value, source, start) => hasNearbyContext(source, start, ['passport', 'travel document']) },
    { category: 'BANK_ACCOUNT', pattern: /\b\d{9,18}\b/g, confidence: 0.78, detector: 'CONTEXT', accept: (_value, source, start) => hasNearbyContext(source, start, ['account', 'bank a/c', 'bank account', 'a/c no', 'account no']) },
    { category: 'IFSC', pattern: /\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, confidence: 0.98 },
    { category: 'UPI', pattern: /\b[A-Za-z0-9][A-Za-z0-9._-]{1,100}@[A-Za-z][A-Za-z0-9._-]{1,50}\b/g, confidence: 0.91, accept: (value) => !value.includes('.') || value.split('@')[1].split('.').length < 2 },
    { category: 'JWT', pattern: /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, confidence: 0.97 },
    { category: 'API_KEY', pattern: /\b(?:sk_live|sk_test|ghp|github_pat|xox[baprs]|AIza|AKIA)[A-Za-z0-9_\-]{12,}\b/g, confidence: 0.96 },
    { category: 'API_KEY', pattern: /\b(?:api[_ -]?key|access[_ -]?token|secret[_ -]?key)\s*[:=]\s*([^\s,;]+)\b/gi, confidence: 0.9, detector: 'CONTEXT' },
    { category: 'PASSWORD', pattern: /\b(?:password|passwd|pwd)\s*[:=]\s*([^\s,;]+)\b/gi, confidence: 0.97, detector: 'CONTEXT' },
    { category: 'CREDENTIAL', pattern: /\b(?:bearer|basic)\s+([A-Za-z0-9+/_=.-]{12,})\b/gi, confidence: 0.88, detector: 'CONTEXT' },
  ];
  return specs.flatMap((spec) => findPattern(text, spec));
}

export function detectCustomRules(text: string, rules: readonly CustomPrivacyRule[] = []): SensitiveFinding[] {
  const findings: SensitiveFinding[] = [];
  for (const rule of rules) {
    const value = rule.value.trim();
    if (!value) continue;
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const boundary = rule.wholeWord ? '\\b' : '';
    const pattern = new RegExp(`${boundary}${escaped}${boundary}`, rule.caseSensitive ? 'g' : 'gi');
    let match = pattern.exec(text);
    while (match) {
      findings.push(createFinding(rule.category ?? (rule.wholeWord ? 'CUSTOM_KEYWORD' : 'CUSTOM_PHRASE'), match[0], match.index, 1, 'CUSTOM'));
      match = pattern.exec(text);
    }
  }
  return findings;
}

export function detectAdvanced(text: string, customRules: readonly CustomPrivacyRule[] = []): SensitiveFinding[] {
  return [
    ...detectNames(text),
    ...detectAddresses(text),
    ...detectAdvancedPatterns(text),
    ...detectCustomRules(text, customRules),
  ];
}

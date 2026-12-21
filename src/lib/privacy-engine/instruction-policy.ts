import type { FindingCategory } from './types';

export interface PrivacyInstructionPolicy {
  selectCategories: FindingCategory[];
  excludeCategories: FindingCategory[];
  explanation: string;
}

export class PrivacyInstructionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PrivacyInstructionError';
  }
}

const TERMS: Array<{ category: FindingCategory; terms: string[] }> = [
  { category: 'NAME', terms: ['name', 'names', 'personal name', 'personal names'] },
  { category: 'EMAIL', terms: ['email', 'emails', 'email address', 'email addresses'] },
  { category: 'PHONE', terms: ['phone', 'phones', 'phone number', 'phone numbers', 'mobile'] },
  { category: 'ADDRESS', terms: ['address', 'addresses', 'home address', 'residential address'] },
  { category: 'PAN', terms: ['pan'] },
  { category: 'AADHAAR', terms: ['aadhaar', 'aadhar'] },
  { category: 'PASSPORT', terms: ['passport', 'passports'] },
  { category: 'BANK_ACCOUNT', terms: ['bank account', 'bank accounts', 'account number', 'account numbers'] },
  { category: 'IFSC', terms: ['ifsc'] },
  { category: 'UPI', terms: ['upi'] },
  { category: 'PASSWORD', terms: ['password', 'passwords'] },
  { category: 'API_KEY', terms: ['api key', 'api keys', 'access token', 'access tokens'] },
  { category: 'JWT', terms: ['jwt', 'jwt token', 'jwt tokens'] },
  { category: 'CREDENTIAL', terms: ['credential', 'credentials', 'secret', 'secrets'] },
];

export function interpretPrivacyInstruction(instruction: string): PrivacyInstructionPolicy {
  const normalized = instruction.trim().toLowerCase();
  if (!normalized) throw new PrivacyInstructionError('Enter an instruction first.');
  const selectCategories = new Set<FindingCategory>();
  const excludeCategories = new Set<FindingCategory>();
  let matched = 0;
  for (const entry of TERMS) {
    const found = entry.terms.some((term) => normalized.includes(term));
    if (!found) continue;
    matched += 1;
    const termIndex = Math.min(...entry.terms.map((term) => {
      const index = normalized.indexOf(term);
      return index === -1 ? Number.POSITIVE_INFINITY : index;
    }));
    const keepBefore = normalized.slice(Math.max(0, termIndex - 24), termIndex).match(/\bkeep\b|\bpreserve\b/);
    (keepBefore ? excludeCategories : selectCategories).add(entry.category);
  }
  if (matched === 0) throw new PrivacyInstructionError('I could not identify supported privacy categories in that instruction. Use names, emails, phone numbers, addresses, IDs, financial identifiers or secrets.');
  return {
    selectCategories: [...selectCategories],
    excludeCategories: [...excludeCategories],
    explanation: `Select ${[...selectCategories].join(', ') || 'no categories'}${excludeCategories.size ? `; keep ${[...excludeCategories].join(', ')}` : ''}. Review the proposed policy before redacting.`,
  };
}

export function validatePrivacyInstruction(instruction: string): boolean {
  try {
    interpretPrivacyInstruction(instruction);
    return true;
  } catch {
    return false;
  }
}

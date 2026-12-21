let pendingDraft: string | null = null;

export function setPrivacyScanDraft(text: string): void {
  pendingDraft = text;
}

export function consumePrivacyScanDraft(): string | null {
  const draft = pendingDraft;
  pendingDraft = null;
  return draft;
}

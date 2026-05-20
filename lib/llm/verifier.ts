function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[*_#[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export type VerificationResult = {
  ok: boolean;
  missing: string[];
  reason?: string;
};

export function verifyCitations(policyText: string, citations: string[]): VerificationResult {
  if (citations.length === 0) {
    return { ok: false, missing: [], reason: "No citations provided" };
  }
  const haystack = normalize(policyText);
  const missing = citations.filter((c) => !haystack.includes(normalize(c)));
  return { ok: missing.length === 0, missing };
}

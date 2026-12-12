export interface VerifiedPhraseResult {
  matchedPhrase: string;
  sourceStart: number;
  sourceEnd: number;
  verified: boolean;
}

/**
 * Verifies that an extracted supporting phrase actually exists in the original client request.
 * Never fabricates positions or wording: if an exact or case-insensitive substring match fails,
 * verified is marked false so the UI flags it for manual review.
 */
export function verifyEvidencePhrase(
  originalRequest: string,
  candidatePhrase: string | undefined | null
): VerifiedPhraseResult {
  if (!originalRequest || !candidatePhrase) {
    return {
      matchedPhrase: candidatePhrase?.trim() || '',
      sourceStart: -1,
      sourceEnd: -1,
      verified: false,
    };
  }

  const trimmed = candidatePhrase.trim().replace(/^["'“”]+|["'“”]+$/g, '');
  if (!trimmed) {
    return {
      matchedPhrase: '',
      sourceStart: -1,
      sourceEnd: -1,
      verified: false,
    };
  }

  // 1. Exact case-sensitive match
  const exactIdx = originalRequest.indexOf(trimmed);
  if (exactIdx !== -1) {
    return {
      matchedPhrase: originalRequest.slice(exactIdx, exactIdx + trimmed.length),
      sourceStart: exactIdx,
      sourceEnd: exactIdx + trimmed.length,
      verified: true,
    };
  }

  // 2. Case-insensitive match preserving original text slice
  const lowerOriginal = originalRequest.toLowerCase();
  const lowerCandidate = trimmed.toLowerCase();
  const ciIdx = lowerOriginal.indexOf(lowerCandidate);
  if (ciIdx !== -1) {
    return {
      matchedPhrase: originalRequest.slice(ciIdx, ciIdx + trimmed.length),
      sourceStart: ciIdx,
      sourceEnd: ciIdx + trimmed.length,
      verified: true,
    };
  }

  // 3. Normalized whitespace fallback (only if contiguous words match verbatim in original)
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const escapedPattern = words
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s+');
    const regex = new RegExp(escapedPattern, 'i');
    const match = regex.exec(originalRequest);
    if (match && match.index !== undefined) {
      return {
        matchedPhrase: match[0],
        sourceStart: match.index,
        sourceEnd: match.index + match[0].length,
        verified: true,
      };
    }
  }

  return {
    matchedPhrase: trimmed,
    sourceStart: -1,
    sourceEnd: -1,
    verified: false,
  };
}

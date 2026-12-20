export interface NormalizedClause {
  raw: string;
  normalized: string;
  tokens: string[];
  isPostAdversative: boolean;
  salienceMultiplier: number;
}

const ADVERSATIVE_SPLIT_REGEX =
  /\b(?:mais|cependant|toutefois|en revanche|pourtant|tandis que|alors que|plutot que|au lieu de|sans pour autant|tout en)\b/gi;

const ELISION_REGEX = /\b([ldnsjcqm]|qu)'/gi;

export function normalizeFrenchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’‘`]/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(ELISION_REGEX, '$1 ')
    .replace(/[€]/g, ' euros ')
    .replace(/%/g, ' % ')
    .replace(/[^a-z0-9%.,;:!?\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeNormalized(normalized: string): string[] {
  return normalized
    .replace(/[.,;:!?]/g, ' ')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

export function segmentFrenchClauses(rawInput: string): NormalizedClause[] {
  const normalizedFull = normalizeFrenchText(rawInput);
  if (!normalizedFull) return [];

  // First split by sentence punctuation
  const sentences = normalizedFull
    .split(/[.;!?:]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses: NormalizedClause[] = [];

  for (const sentence of sentences) {
    // Split on adversative connectors while preserving post-adversative emphasis
    let lastIdx = 0;
    let match: RegExpExecArray | null;
    ADVERSATIVE_SPLIT_REGEX.lastIndex = 0;
    let isFirst = true;

    while ((match = ADVERSATIVE_SPLIT_REGEX.exec(sentence)) !== null) {
      const part = sentence.slice(lastIdx, match.index).trim();
      if (part) {
        clauses.push({
          raw: part,
          normalized: part,
          tokens: tokenizeNormalized(part),
          isPostAdversative: !isFirst,
          salienceMultiplier: isFirst ? 1.0 : 1.25,
        });
      }
      isFirst = false;
      lastIdx = match.index + match[0].length;
    }

    const tail = sentence.slice(lastIdx).trim();
    if (tail) {
      clauses.push({
        raw: tail,
        normalized: tail,
        tokens: tokenizeNormalized(tail),
        isPostAdversative: !isFirst,
        salienceMultiplier: isFirst ? 1.0 : 1.25,
      });
    }
  }

  return clauses;
}

/**
 * Fast bounded Damerau-Levenshtein distance <= 1 check for French typo tolerance on words >= 6 chars.
 */
export function isWithinEditDistanceOne(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (la < 6 || lb < 6) return false;

  if (la === lb) {
    let diffs = 0;
    let firstDiff = -1;
    for (let i = 0; i < la; i++) {
      if (a[i] !== b[i]) {
        diffs++;
        if (firstDiff === -1) firstDiff = i;
        else if (
          diffs === 2 &&
          i === firstDiff + 1 &&
          a[firstDiff] === b[i] &&
          a[i] === b[firstDiff]
        ) {
          // Single adjacent transposition
          continue;
        } else {
          return false;
        }
      }
    }
    return diffs <= 2;
  }

  // Insertion / deletion of 1 char
  const shorter = la < lb ? a : b;
  const longer = la < lb ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) {
      i++;
      j++;
    } else if (!skipped) {
      skipped = true;
      j++;
    } else {
      return false;
    }
  }
  return true;
}

/** Edits needed to turn one word into the other (Levenshtein). */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** ", did you mean …?" for a typo, otherwise nothing. */
export function meant(word: string, known: string[]): string {
  const [best] = known.map((k) => [distance(word, k), k] as const).sort((a, b) => a[0] - b[0]);
  return best && best[0] <= 2 && best[0] > 0 ? `, did you mean "${best[1]}"?` : "";
}

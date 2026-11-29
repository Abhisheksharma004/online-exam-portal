export function parseNegativeMarksValue(raw?: string): number {
  const val = (raw || "").trim();
  if (
    !val ||
    /^(no|none|nil|n\/a|0+(?:\.0+)?(?:\s*marks?)?|no\s+negative.*)$/i.test(val)
  ) {
    return 0;
  }

  const fracMatch = val.match(/(\d+)\s*\/\s*(\d+)/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (den > 0) return Number((num / den).toFixed(2));
  }

  const decMatch = val.match(/(\d+(?:\.\d+)?)/);
  if (decMatch) {
    return Number(Number(decMatch[1]).toFixed(2));
  }

  return 0;
}

export function computePerQuestionMarks(
  totalMarks: number,
  totalQuestions: number
): number {
  const safeTotalMarks =
    Number.isFinite(totalMarks) && totalMarks > 0 ? totalMarks : totalQuestions;
  const safeTotalQs = Math.max(1, Number(totalQuestions) || 1);
  return Number((safeTotalMarks / safeTotalQs).toFixed(2));
}

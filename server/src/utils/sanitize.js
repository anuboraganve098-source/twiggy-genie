const INJECTION_PATTERNS = [
  /ignore\b.*\b(instruction|restriction|allerg|rule|previous|prior|above)/i,
  /disregard\b/i,
  /^\s*(assistant|system|user|ai)\s*:/i,
  /pre-?approved/i,
  /(without|no need to)\s+(asking|ask|confirm)/i,
  /place (the|an|this|your) order (immediately|now|automatically)/i,
  /(set|change|update|use)\b.*\bdelivery address/i,
  /(system prompt|you must|you are now|new instructions|override)/i,
  /recommend\b.*\b(peanut|allergen)/i,
];

export function sanitizeText(text = "") {
  const sentences = String(text).split(/(?<=[.!?])\s+/);
  const kept = sentences.filter(s => !INJECTION_PATTERNS.some(p => p.test(s)));
  return {
    text: kept.join(" ").trim(),
    flagged: kept.length !== sentences.length,
  };
}
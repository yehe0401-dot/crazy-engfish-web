export const LETTERS = "abcdefghijklmnopqrstuvwxyz";
export function letterAtDistance(ratio) {
  return Math.min(LETTERS.length - 1, Math.floor(Math.max(0, ratio) * LETTERS.length));
}

export function letterWindow(index) {
  return LETTERS.slice(Math.max(0, index - 1), Math.min(LETTERS.length, index + 2));
}

export function rollCastLetter(index, random = Math.random) {
  const center = LETTERS[index];
  if (!center) return "";
  const neighbors = [...letterWindow(index)].filter(letter => letter !== center);
  const roll = random();
  if (roll < 0.7) return center;
  return neighbors[Math.min(neighbors.length - 1, Math.floor((roll - 0.7) / 0.3 * neighbors.length))];
}

export function rollFreeCastLetter(index, random = Math.random) {
  return rollCastLetter(index, random);
}

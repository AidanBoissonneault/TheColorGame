// Card IDs follow EQUINOX's suit rows, from deuce to ace.
export const rank = (card: number) => (card % 13) + 2;
export const suit = (card: number) => Math.floor(card / 13);
export const titles = [
  "High card",
  "Pair",
  "Two pair",
  "Three of a kind",
  "Straight",
  "Flush",
  "Full house",
  "Four of a kind",
  "Straight flush",
];
export const title = (score: number) => titles[Math.floor(score / 15 ** 5)];

function five(cards: number[]) {
  const counts = new Map<number, number>();
  for (const c of cards) counts.set(rank(c), (counts.get(rank(c)) ?? 0) + 1);
  const ranks = [...counts.keys()].sort(
    (a, b) => counts.get(b)! - counts.get(a)! || b - a,
  );
  const flush = cards.every((c) => suit(c) === suit(cards[0]));
  const straight =
    ranks.length === 5 &&
    (ranks[0] - ranks[4] === 4 || ranks.join() === "14,5,4,3,2");
  const first = counts.get(ranks[0]);
  const second = counts.get(ranks[1]);
  const category =
    straight && flush
      ? 8
      : first === 4
        ? 7
        : first === 3 && second === 2
          ? 6
          : flush
            ? 5
            : straight
              ? 4
              : first === 3
                ? 3
                : second === 2
                  ? 2
                  : first === 2
                    ? 1
                    : 0;
  // Fixed-width base 15 keeps every kicker below the next category.
  if (straight && ranks[4] === 2 && ranks[0] === 14) ranks.shift();
  let score = category;
  for (let i = 0; i < 5; i++) score = score * 15 + (ranks[i] ?? 0);
  return score;
}

export function best(cards: number[], start = 0): number {
  if (cards.length === 5) return five(cards);
  let score = 0;
  for (let i = start; i < cards.length; i++)
    score = Math.max(
      score,
      best(
        cards.filter((_, j) => j !== i),
        i,
      ),
    );
  return score;
}

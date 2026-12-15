const colors = [
  "#64728a",
  "#da394c",
  "#247ad6",
  "#11865f",
  "#453e69",
  "#7846bd",
  "#bd5b18",
  "#167980",
  "#a82e73",
  "#4752b8",
  "#216544",
  "#843225",
];
const denominations = [
  1, 5, 10, 25, 100, 500, 1000, 5000, 10000, 25000, 100000, 500000,
]
  .map((value, i) => ({
    value,
    color: colors[i],
    label: value >= 1000 ? value / 1000 + "K" : String(value),
  }))
  .reverse();

// Keep several playable chips in a starting stack. Exchange large piles
// for higher denominations without rounding away the remainder.
export function tokens(amount: number, unit: number, seed = 0) {
  const chips: (typeof denominations)[number][] = [];
  const limit = Math.max(10, unit / 8);
  for (const [index, chip] of denominations.entries()) {
    const smaller = denominations[index + 1];
    // Exchange oversized stacks, or give some seats one larger chip.
    if (chip.value > limit && smaller && amount < 12 * smaller.value) {
      if (seed % 2 && amount >= chip.value * 1.5 && smaller.value <= limit) {
        chips.push(chip);
        amount -= chip.value;
      }
      continue;
    }
    let qty = Math.floor(amount / chip.value);
    // Reserve a little change in smaller denominations for each seat.
    if (
      seed &&
      smaller &&
      qty >= 2 &&
      chips.length < 10 &&
      (chips.length < 2 || seed % 3 === 0)
    )
      qty--;
    for (let n = 0; n < qty; n++) chips.push(chip);
    amount -= qty * chip.value;
  }
  // Keep the shuffle stable between renders, even during a chip flight.
  if (seed) {
    for (let i = chips.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = seed % (i + 1);
      [chips[i], chips[j]] = [chips[j], chips[i]];
    }
  }
  return chips;
}

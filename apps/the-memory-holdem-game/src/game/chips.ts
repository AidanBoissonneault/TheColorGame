// Every vector uses the original seat order for this match.
export type Chips = number[];
export function source(seat: number, amount: number): Chips {
  const values = Array(seat + 1).fill(0);
  values[seat] = amount;
  return values;
}
export function count(values: Chips) {
  return values.reduce((sum, n) => sum + n, 0);
}
export function add(to: Chips, values: Chips) {
  values.forEach((n, i) => (to[i] = (to[i] ?? 0) + n));
}

// Take a proportional mix, assigning indivisible chips by largest remainder.
export function take(from: Chips, amount: number): Chips {
  if (!amount) return [];
  const total = count(from);
  if (amount > total) throw new Error("Insufficient chips");
  const part = from.map((n) => Math.floor((n * amount) / total));
  const order = from
    .map((n, i) => ({ i, remainder: (n * amount) % total }))
    .sort((a, b) => b.remainder - a.remainder);
  const extra = amount - count(part);
  for (let k = 0; k < extra; k++) part[order[k].i]++;
  part.forEach((n, i) => (from[i] -= n));
  return part;
}

export interface ChipAccount {
  held: Chips;
  committed: Chips;
  // Gross transfers won from opponents, indexed by payer, across all hands.
  wonFrom: Chips;
  payout: Chips;
}
export function account(i: number, stack: number, paid = 0): ChipAccount {
  return {
    held: source(i, stack),
    committed: source(i, paid),
    wonFrom: [],
    payout: [],
  };
}
export function wager(chips: ChipAccount, amount: number) {
  add(chips.committed, take(chips.held, amount));
}

// For a split pot each winner first gets their own stake back. Only the
// losing seats fund the rest, so neither ties nor uncalled bets inflate wins.
export function award(
  accounts: ChipAccount[],
  remaining: Chips[],
  paid: number[],
  stake: number,
  winners: number[],
) {
  if (!stake) return;
  const pool = accounts.map(() => [] as Chips);
  const payers = accounts.map(() => 0);
  for (const i of paid) {
    const part = take(remaining[i], stake);
    if (winners.includes(i)) add(accounts[i].payout, part);
    else {
      pool[i] = part;
      payers[i] = stake;
    }
  }
  const prize = count(payers);
  winners.forEach((winner, index) => {
    const amount =
      Math.floor(prize / winners.length) +
      (index < prize % winners.length ? 1 : 0);
    const shares = take(payers, amount);
    add(accounts[winner].wonFrom, shares);
    shares.forEach((share, i) =>
      add(accounts[winner].payout, take(pool[i], share)),
    );
  });
}

/**
 * How a group offer is read, shared by both roles so they never disagree.
 *
 * The model (M2) gives one number: the breakeven rate -- the lowest group rate
 * at which taking the block is worth the rooms it displaces (Delta = 0). The
 * verdict is exactly that comparison, with no extra margin: at or above the
 * breakeven take the block; below it decline and counter at the breakeven.
 */
export type GroupVerdictKind = "take" | "decline";

export interface GroupVerdict {
  kind: GroupVerdictKind;
  /** Lowest rate worth accepting: the model's breakeven. */
  minimum: number;
  /** Rate to quote when countering: the breakeven, rounded up to the cent. */
  ask: number;
}

export function groupVerdict(
  offered: number,
  breakeven: number,
  nonGroupRate: number,
): GroupVerdict {
  const minimum = Math.max(0, breakeven);
  const ask = Math.ceil(minimum * 100) / 100;
  // at or above the individual rate a block can never lose to holding rooms
  if (offered >= nonGroupRate || offered >= minimum) {
    return { kind: "take", minimum, ask };
  }
  return { kind: "decline", minimum, ask };
}

export type RoomAllocation = {
  houseId: string | null;
  gender: string | null;
  religion: string | null;
  /** "12-40", a single roll, or several of either separated by commas. */
  rollRange: string | null;
  roomNo: string | null;
};

export type RoomCandidate = {
  houseId: string;
  gender: string | null;
  religion: string | null;
  roll: number;
};

/** True when `roll` is covered by a range such as "1-30", "7" or "1-30, 45". */
export function rollInRange(roll: number, range: string | null): boolean {
  if (!range) return false;
  for (const part of range.split(/[,;]/)) {
    const segment = part.trim();
    if (!segment) continue;
    const bounds = segment.split("-").map((value) => Number(value.trim()));
    if (bounds.length === 1 && Number.isInteger(bounds[0])) {
      if (bounds[0] === roll) return true;
    } else if (bounds.length === 2 && bounds.every(Number.isFinite)) {
      const [low, high] = bounds[0] <= bounds[1] ? bounds : [bounds[1], bounds[0]];
      if (roll >= low && roll <= high) return true;
    }
  }
  return false;
}

/**
 * Tidies a roll range to the form it is kept in, e.g. "1-30, 45, 7", or null
 * when any part is not a roll number or a run of rolls. Runs are written
 * lowest first.
 */
export function normalizeRollRange(range: string): string | null {
  const parts: string[] = [];
  for (const piece of range.split(/[,;]/)) {
    const segment = piece.trim();
    if (!segment) continue;
    const bounds = segment.split("-").map((value) => value.trim());
    const single = bounds.length === 1 ? Number(bounds[0]) : NaN;
    if (Number.isInteger(single) && single > 0) {
      parts.push(String(single));
      continue;
    }
    if (
      bounds.length !== 2 ||
      !bounds.every((value) => /^\d+$/.test(value) && Number(value) > 0)
    ) {
      return null;
    }
    const [low, high] = [Number(bounds[0]), Number(bounds[1])].sort((a, b) => a - b);
    parts.push(low === high ? String(low) : `${low}-${high}`);
  }
  return parts.length > 0 ? parts.join(",") : null;
}

/**
 * Finds the room a student was allocated to. An allocation applies when each
 * of its section, gender and religion limits is empty or matches and the roll
 * is in range. When several apply, the most specific one wins: gender, then
 * religion, then section.
 */
export function resolveRoom(
  allocations: RoomAllocation[],
  student: RoomCandidate,
): string | null {
  const matches = allocations.filter(
    (allocation) =>
      allocation.roomNo &&
      (!allocation.houseId || allocation.houseId === student.houseId) &&
      (!allocation.gender || allocation.gender === student.gender) &&
      (!allocation.religion || allocation.religion === student.religion) &&
      rollInRange(student.roll, allocation.rollRange),
  );
  if (matches.length === 0) return null;

  const score = (allocation: RoomAllocation) =>
    (allocation.gender ? 4 : 0) +
    (allocation.religion ? 2 : 0) +
    (allocation.houseId ? 1 : 0);
  // Stable: among equally specific allocations the first one entered wins.
  return matches.reduce((best, allocation) =>
    score(allocation) > score(best) ? allocation : best,
  ).roomNo;
}

/** Arcade art only: for a turning craft select the rear plume on the
 * opposite projected side. Thrust/turn physics remain unchanged. */
export function rearDriveVisualPowers(bells: readonly (readonly [number, number])[],
  thrust: number, turn: number, differential = false): number[] {
  const steady = Math.max(0, thrust);
  if (!differential || Math.abs(turn) <= .08 || bells.length === 0) return bells.map(() => steady);
  // Projected bank order can reverse during a longitudinal roll. Choose by
  // local Y instead of array index so the visible side is always consistent.
  const side = Math.sign(turn);
  const selected = bells.reduce((best, bell, i) => side*bell[1] < side*bells[best][1] ? i : best, 0);
  return bells.map((_, i) => i === selected ? Math.max(steady, Math.abs(turn)) : 0);
}

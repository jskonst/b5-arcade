/** Fictional dimensions for the arcade's common display scale.
 * Aurora: Babylon 5 Security Manual as summarized by b5tech.org (9.56 × 17.87 m).
 * Delta-V: A Call to Arms revised edition (2005), p. 81, length 16 m.
 * Its span is inferred from the credited miniature's 128.56 / 59.25 aspect.
 * Armor is a gameplay choice, not a claim about canonical hit counts.
 */
export const STARFURY_LENGTH_M = 9.56;
export const STARFURY_SPAN_M = 17.87;
export const STARFURY_LEVEL_SPAN_PX = 85;
export const WORLD_PIXELS_PER_METER = STARFURY_LEVEL_SPAN_PX / STARFURY_SPAN_M;
export const RAIDER_LENGTH_M = 16;
export const RAIDER_SPAN_M = RAIDER_LENGTH_M * 128.561474 / 59.25;
export const STARFURY_HULL_MAX = 6;
export const RAIDER_HULL_MAX = 4;

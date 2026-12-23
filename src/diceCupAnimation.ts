/**
 * Client dice-cup presentation controller.
 *
 * ChatGPT integration contract (2-second transparent dice-cup):
 * 1. Server remains authoritative. `actionRoll` decides `[d1, d2]` immediately
 *    and broadcasts `state.dice` / `state.lastMove`. Do not change server turn
 *    logic to wait for this animation.
 * 2. Import `DICE_ANIMATION_MS` (default 2000) from this module or
 *    `shared/constants.ts`. Keep the duration at 2000 unless the visual needs
 *    a documented override via `startDiceCupAnimation(..., { durationMs })`.
 * 3. When a new dice key arrives, App calls `startDiceCupAnimation`. Token hops
 *    stay held (`holdHop`) until `onComplete`.
 * 4. Plug in the visual by rendering a component while `diceFx` is non-null.
 *    The HUD dice cup calls `complete()` when the 2-second presentation ends.
 *    A duration timer also completes at `durationMs`, and a fallback always
 *    fires at `durationMs + DICE_ANIMATION_FALLBACK_GRACE_MS` so a missing
 *    callback cannot stall hops.
 * 5. Do not start tile hops, landing prompts, or the next player's roll button
 *    until this controller reports completion.
 * 6. Tests may pass a short `durationMs` so verify scripts stay fast.
 */

import { DICE_ANIMATION_MS } from "../shared/constants";

export { DICE_ANIMATION_MS };

/** Extra wait after the nominal duration if the visual never calls complete(). */
export const DICE_ANIMATION_FALLBACK_GRACE_MS = 250;

export interface DiceRollPresentation {
  a: number;
  b: number;
  total: number;
  playerId: string | null;
  key: string;
}

export interface DiceCupAnimationOptions {
  durationMs?: number;
  fallbackGraceMs?: number;
}

export interface DiceCupAnimationHandle {
  key: string;
  durationMs: number;
  /** Call when the transparent dice-cup visual finishes. Safe to call more than once. */
  complete: () => void;
  /** Cancel timers without treating the animation as finished. */
  cancel: () => void;
}

type TimerHandle = ReturnType<typeof setTimeout>;

export function dicePresentationKey(input: {
  playerId?: string | null;
  dice: [number, number] | null | undefined;
  from?: number | null;
  to?: number | null;
  path?: number[] | null;
}): string | null {
  if (!input.dice) return null;
  // Do not include round/turnIndex: auto-end-turn keeps the last dice/move on the
  // next snapshot, and a round wrap must not replay the same presentation.
  return `${input.playerId ?? ""}-${input.dice[0]}-${input.dice[1]}-${input.from ?? ""}-${input.to ?? ""}-${(input.path ?? []).join(",")}`;
}

export function startDiceCupAnimation(
  roll: DiceRollPresentation,
  onComplete: (roll: DiceRollPresentation) => void,
  opts: DiceCupAnimationOptions = {},
): DiceCupAnimationHandle {
  const durationMs = Math.max(0, opts.durationMs ?? DICE_ANIMATION_MS);
  const fallbackGraceMs = Math.max(0, opts.fallbackGraceMs ?? DICE_ANIMATION_FALLBACK_GRACE_MS);
  let finished = false;
  let fallbackTimer: TimerHandle | null = null;
  let durationTimer: TimerHandle | null = null;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (durationTimer) clearTimeout(durationTimer);
    if (fallbackTimer) clearTimeout(fallbackTimer);
    durationTimer = null;
    fallbackTimer = null;
    onComplete(roll);
  };

  const cancel = () => {
    if (finished) return;
    finished = true;
    if (durationTimer) clearTimeout(durationTimer);
    if (fallbackTimer) clearTimeout(fallbackTimer);
    durationTimer = null;
    fallbackTimer = null;
  };

  // Visual path: GameHud calls complete() when the transparent cup finishes.
  // Duration timer still completes the reserved window if that callback is late.
  durationTimer = setTimeout(finish, durationMs);
  // Safety net if neither the visual nor the duration timer reports completion.
  fallbackTimer = setTimeout(finish, durationMs + fallbackGraceMs);

  return {
    key: roll.key,
    durationMs,
    complete: finish,
    cancel,
  };
}

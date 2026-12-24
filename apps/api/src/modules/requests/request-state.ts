import type { RequestStatus, TripStatus } from '@prisma/client';

export type Actor = 'OWNER' | 'SENDER';
export type RequestAction = 'accept' | 'decline' | 'cancel';

const ACTIONS: Record<
  RequestAction,
  { actor: Actor; from: readonly RequestStatus[]; to: RequestStatus }
> = {
  accept: { actor: 'OWNER', from: ['PENDING'], to: 'ACCEPTED' },
  decline: { actor: 'OWNER', from: ['PENDING'], to: 'DECLINED' },
  cancel: { actor: 'SENDER', from: ['PENDING', 'ACCEPTED'], to: 'CANCELLED' },
};

export type TransitionResult =
  | { ok: true; to: RequestStatus }
  | { ok: false; reason: 'FORBIDDEN' | 'ILLEGAL' };

/** FORBIDDEN: wrong person for this action. ILLEGAL: right person, wrong current state. */
export function applyAction(
  action: RequestAction,
  actor: Actor,
  current: RequestStatus,
): TransitionResult {
  const rule = ACTIONS[action];
  if (rule.actor !== actor) return { ok: false, reason: 'FORBIDDEN' };
  if (!rule.from.includes(current)) return { ok: false, reason: 'ILLEGAL' };
  return { ok: true, to: rule.to };
}

/**
 * A trip is CLOSED exactly when every seat is taken, and a cancelled trip stays cancelled.
 * (If owners ever get a manual "close trip" action, CLOSED will need a reason.)
 */
export function tripStatusAfter(input: {
  status: TripStatus;
  maxCompanions: number;
  acceptedCount: number;
}): TripStatus {
  if (input.status === 'CANCELLED') return 'CANCELLED';
  return input.acceptedCount >= input.maxCompanions ? 'CLOSED' : 'OPEN';
}
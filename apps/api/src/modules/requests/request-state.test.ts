import type { RequestStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { applyAction, tripStatusAfter, type Actor, type RequestAction } from './request-state.js';

const STATUSES: RequestStatus[] = ['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED'];
const ACTIONS: RequestAction[] = ['accept', 'decline', 'cancel'];
const ACTORS: Actor[] = ['OWNER', 'SENDER'];

const LEGAL: Record<string, RequestStatus> = {
  'accept|OWNER|PENDING': 'ACCEPTED',
  'decline|OWNER|PENDING': 'DECLINED',
  'cancel|SENDER|PENDING': 'CANCELLED',
  'cancel|SENDER|ACCEPTED': 'CANCELLED',
};
const RIGHT_ACTOR: Record<RequestAction, Actor> = { accept: 'OWNER', decline: 'OWNER', cancel: 'SENDER' };

describe('applyAction', () => {
  it('allows exactly the four legal transitions and nothing else', () => {
    for (const action of ACTIONS) {
      for (const actor of ACTORS) {
        for (const status of STATUSES) {
          const result = applyAction(action, actor, status);
          const legalTo = LEGAL[`${action}|${actor}|${status}`];
          if (legalTo) {
            expect(result).toEqual({ ok: true, to: legalTo });
          } else if (actor !== RIGHT_ACTOR[action]) {
            expect(result).toEqual({ ok: false, reason: 'FORBIDDEN' });
          } else {
            expect(result).toEqual({ ok: false, reason: 'ILLEGAL' });
          }
        }
      }
    }
  });

  it('treats DECLINED and CANCELLED as final', () => {
    for (const status of ['DECLINED', 'CANCELLED'] as const) {
      for (const action of ACTIONS) {
        for (const actor of ACTORS) {
          expect(applyAction(action, actor, status).ok).toBe(false);
        }
      }
    }
  });

  it('does not let the owner cancel or the sender accept', () => {
    expect(applyAction('cancel', 'OWNER', 'PENDING')).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(applyAction('accept', 'SENDER', 'PENDING')).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });

  it('does not accept the same request twice', () => {
    expect(applyAction('accept', 'OWNER', 'ACCEPTED')).toEqual({ ok: false, reason: 'ILLEGAL' });
  });
});

describe('tripStatusAfter', () => {
  it('closes a trip when every seat is taken and reopens it when one frees up', () => {
    expect(tripStatusAfter({ status: 'OPEN', maxCompanions: 2, acceptedCount: 1 })).toBe('OPEN');
    expect(tripStatusAfter({ status: 'OPEN', maxCompanions: 2, acceptedCount: 2 })).toBe('CLOSED');
    expect(tripStatusAfter({ status: 'CLOSED', maxCompanions: 2, acceptedCount: 1 })).toBe('OPEN');
  });

  it('closes a one-seat trip as soon as it is filled', () => {
    expect(tripStatusAfter({ status: 'OPEN', maxCompanions: 1, acceptedCount: 1 })).toBe('CLOSED');
  });

  it('never resurrects a cancelled trip', () => {
    expect(tripStatusAfter({ status: 'CANCELLED', maxCompanions: 5, acceptedCount: 0 })).toBe('CANCELLED');
  });
});
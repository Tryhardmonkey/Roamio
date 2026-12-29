import { describe, expect, it } from 'vitest';
import { decodeMessageCursor, encodeMessageCursor } from './message-cursor.js';

const id = '8f091c2c-cb36-4d93-a4ad-586c9f5105d3';

describe('message cursor', () => {
  it('round-trips, keeping millisecond precision', () => {
    const cursor = { createdAt: new Date('2027-01-01T10:00:00.123Z'), id };
    expect(decodeMessageCursor(encodeMessageCursor(cursor))).toEqual(cursor);
  });

  it('rejects garbage and tampered cursors with a 400', () => {
    expect(() => decodeMessageCursor('garbage')).toThrow(expect.objectContaining({ status: 400 }));
    const tampered = Buffer.from(JSON.stringify({ t: "2027'; DROP", id })).toString('base64url');
    expect(() => decodeMessageCursor(tampered)).toThrow(expect.objectContaining({ status: 400 }));
  });
});
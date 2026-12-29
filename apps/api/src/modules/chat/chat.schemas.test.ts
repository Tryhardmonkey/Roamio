import { describe, expect, it } from 'vitest';
import { listMessagesQuerySchema, sendMessageSchema, tripPayloadSchema } from './chat.schemas.js';

const tripId = '8f091c2c-cb36-4d93-a4ad-586c9f5105d3';

describe('sendMessageSchema', () => {
  it('trims the body and keeps the client id', () => {
    const parsed = sendMessageSchema.parse({ tripId, body: '  hello  ', clientId: 'abc' });
    expect(parsed).toEqual({ tripId, body: 'hello', clientId: 'abc' });
  });

  it('rejects empty, whitespace-only and oversized bodies', () => {
    expect(sendMessageSchema.safeParse({ tripId, body: '' }).success).toBe(false);
    expect(sendMessageSchema.safeParse({ tripId, body: '   ' }).success).toBe(false);
    expect(sendMessageSchema.safeParse({ tripId, body: 'x'.repeat(2001) }).success).toBe(false);
    expect(sendMessageSchema.safeParse({ tripId, body: 'x'.repeat(2000) }).success).toBe(true);
  });

  it('rejects a non-uuid trip id and non-object payloads', () => {
    expect(sendMessageSchema.safeParse({ tripId: 'nope', body: 'hi' }).success).toBe(false);
    expect(sendMessageSchema.safeParse(null).success).toBe(false);
    expect(tripPayloadSchema.safeParse('trip').success).toBe(false);
  });
});

describe('listMessagesQuerySchema', () => {
  it('defaults the limit and caps it at 100', () => {
    expect(listMessagesQuerySchema.parse({}).limit).toBe(30);
    expect(listMessagesQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
  });
});
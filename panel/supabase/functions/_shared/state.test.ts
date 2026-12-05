import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { signState, STATE_TTL_MS, verifyState } from './state.ts';

const secret = 'state-secret-for-tests-only-0123456789';
const now = new Date('2026-11-24T09:00:00Z');
const later = (ms: number) => new Date(now.getTime() + ms);

describe('OAuth state', () => {
  it('returns the user it was signed for, within its lifetime', async () => {
    const { state } = await signState(secret, 'user-a', 'google', now);
    expect(await verifyState(secret, state, 'google', later(STATE_TTL_MS - 1000))).toMatchObject({ ok: true, user: 'user-a' });
  });

  it('refuses it once expired, for the other provider or under another secret', async () => {
    const { state } = await signState(secret, 'user-a', 'google', now);
    expect(await verifyState(secret, state, 'google', later(STATE_TTL_MS + 1000))).toEqual({ ok: false, reason: 'expired' });
    expect(await verifyState(secret, state, 'notion', now)).toEqual({ ok: false, reason: 'invalid' });
    expect(await verifyState('another-secret-0123456789-0123456789', state, 'google', now)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses a state whose payload names someone else', async () => {
    const [, signature] = (await signState(secret, 'user-a', 'google', now)).state.split('.');
    const forged = btoa(JSON.stringify({ u: 'user-b', p: 'google', n: 'x', e: later(60_000).getTime() })).replace(/=+$/, '');
    expect(await verifyState(secret, `${forged}.${signature}`, 'google', now)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses malformed values', async () => {
    for (const bad of ['', 'abc', 'a.b.c', '.', 'a.', '.b', 'é.é']) expect((await verifyState(secret, bad, 'google', now)).ok).toBe(false);
  });

  it('refuses a signature written differently, even one that decodes to the same bytes', async () => {
    const { state } = await signState(secret, 'u-1', 'notion', now);
    const [payload, signature] = state.split('.');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    // Its last character holds 2 spare bits: flipping the lowest gives a twin that decodes to the same 32 bytes.
    const twin = alphabet[alphabet.indexOf(signature.at(-1)!) ^ 1];
    expect((await verifyState(secret, `${payload}.${signature.slice(0, -1)}${twin}`, 'notion', now)).ok).toBe(false);
  });

  it('round-trips any user and fails on any changed character (property)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.uuid(), fc.nat(), async (user, at) => {
        const { state, nonce } = await signState(secret, user, 'notion', now);
        expect(await verifyState(secret, state, 'notion', now)).toEqual({ ok: true, user, nonce });
        const i = at % state.length;
        const flipped = state.slice(0, i) + (state[i] === 'A' ? 'B' : 'A') + state.slice(i + 1);
        expect((await verifyState(secret, flipped, 'notion', now)).ok).toBe(false);
      }),
      { numRuns: 60 },
    );
  });
});

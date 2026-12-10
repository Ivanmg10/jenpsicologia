import { describe, expect, it } from 'vitest';
import { addChoice, builtInPaymentMethods, choiceLabel, enabledChoices, inSentence, moveChoice, originOf, paymentLabel, usedPaymentMethods } from './labels';

describe('payment methods and origins', () => {
  it('start with the four built-in methods, Tarjeta included, all on', () => {
    expect(builtInPaymentMethods.map((m) => m.label)).toEqual(['Efectivo', 'Transferencia', 'Bizum', 'Tarjeta']);
    expect(builtInPaymentMethods.every((m) => m.enabled)).toBe(true);
    expect(paymentLabel({}, 'card')).toBe('Tarjeta');
  });

  it('use her labels and order once she edits them', () => {
    const mine = [
      { id: 'card', label: 'Datáfono', enabled: true },
      { id: 'cash', label: 'Efectivo', enabled: false },
    ];
    expect(paymentLabel({ paymentMethods: mine }, 'card')).toBe('Datáfono');
    expect(enabledChoices(mine).map((m) => m.id)).toEqual(['card']);
    // A switched-off method stays visible where a record already uses it.
    expect(enabledChoices(mine, 'cash').map((m) => m.id)).toEqual(['card', 'cash']);
  });

  it('names an id no list knows by the built-in label, else the id', () => {
    expect(choiceLabel([], 'bizum')).toBe('Bizum');
    expect(choiceLabel([], 'paypal')).toBe('paypal');
  });

  it('adds entries with readable, unique ids', () => {
    const one = addChoice([], ' Top Doctors ');
    expect(one).toEqual([{ id: 'top-doctors', label: 'Top Doctors', enabled: true }]);
    expect(addChoice(one, 'Top doctors').at(-1)?.id).toBe('top-doctors-2');
    // Never an id a built-in owns, even when she removed the built-in from her list.
    expect(addChoice([], 'Card').at(-1)?.id).toBe('card-2');
    expect(addChoice([], '¡!').at(-1)?.id).toBe('otro');
  });

  it('reorders within the ends', () => {
    const list = addChoice(addChoice(addChoice([], 'A'), 'B'), 'C');
    expect(moveChoice(list, 2, -1).map((c) => c.label)).toEqual(['A', 'C', 'B']);
    expect(moveChoice(list, 0, -1).map((c) => c.label)).toEqual(['A', 'B', 'C']);
    expect(moveChoice(list, 1, 5).map((c) => c.label)).toEqual(['A', 'C', 'B']);
  });

  it('knows which methods data still uses', () => {
    const used = usedPaymentMethods([{ payment: 'card' }, { payment: null }], [{ defaultPayment: 'bizum' }], { defaultPayment: 'transfer' });
    expect([...used].sort()).toEqual(['bizum', 'card', 'transfer']);
  });

  it('reads a session without an origin as Directa', () => {
    expect(originOf({})).toBe('direct');
    expect(originOf({ origin: 'doctoralia' })).toBe('doctoralia');
  });

  it('writes a label inside a sentence the Spanish way', () => {
    expect(inSentence('Tarjeta')).toBe('tarjeta');
    expect(inSentence('Transferencia bancaria')).toBe('transferencia bancaria');
    expect(inSentence('PayPal')).toBe('PayPal');
    expect(inSentence('TPV')).toBe('TPV');
  });
});

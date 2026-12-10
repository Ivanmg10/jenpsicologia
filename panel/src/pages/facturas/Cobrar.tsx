import type { Patient, PaymentMethod, Session } from '../../domain/types';
import { euros } from '../../format';
import { Icon } from '../../Icon';
import { actions } from '../../store';
import { Button, useToast } from '../../ui';
import { usePaymentMethods } from '../sesiones/parts';

/** Marks sessions paid with one method and offers to undo it. */
export function useMarkPaid() {
  const toast = useToast();
  const methods = usePaymentMethods();
  return (sessions: Session[], method: PaymentMethod) => {
    for (const session of sessions) actions.updateSession(session.id, { payment: method });
    const cents = sessions.reduce((sum, s) => sum + s.priceCents, 0);
    toast(`Cobrado · ${euros(cents)} · ${methods.label(method)}`, () => {
      for (const session of sessions) actions.updateSession(session.id, { payment: session.payment });
    });
  };
}

/** One tap with the patient's usual method; without one, she picks the method in the same tap. */
export function CobrarButton({ patient, sessions, label, ariaLabel, onPaid }: { patient: Patient; sessions: Session[]; label: string; ariaLabel: string; onPaid?: () => void }) {
  const markPaid = useMarkPaid();
  const methods = usePaymentMethods();
  const pay = (method: PaymentMethod) => {
    markPaid(sessions, method);
    onPaid?.();
  };
  if (patient.defaultPayment) {
    const method = patient.defaultPayment;
    return (
      <Button className="px-3 text-sm font-semibold" aria-label={ariaLabel} onClick={() => pay(method)}>
        <Icon name="check" size={16} />
        {label}
      </Button>
    );
  }
  return (
    <select
      aria-label={`${ariaLabel}: forma de pago`}
      value=""
      onChange={(e) => pay(e.target.value)}
      className="min-h-11 rounded-control border border-field bg-surface px-3 text-sm font-semibold text-ink"
    >
      <option value="" disabled>
        {label}…
      </option>
      {methods.offer().map((method) => (
        <option key={method.id} value={method.id}>
          {method.label}
        </option>
      ))}
    </select>
  );
}

import { useAutofillStore } from '@/stores/autofillStore';
import { MapPin, CreditCard, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export function AutofillSavePrompt() {
  const addressPrompt = useAutofillStore((s) => s.addressPrompt);
  const addressVisible = useAutofillStore((s) => s.addressPromptVisible);
  const confirmAddressSave = useAutofillStore((s) => s.confirmAddressSave);

  const paymentPrompt = useAutofillStore((s) => s.paymentPrompt);
  const paymentVisible = useAutofillStore((s) => s.paymentPromptVisible);
  const confirmPaymentSave = useAutofillStore((s) => s.confirmPaymentSave);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (addressVisible || paymentVisible) {
      timerRef.current = setTimeout(() => {
        if (addressVisible) confirmAddressSave(false);
        if (paymentVisible) confirmPaymentSave(false);
      }, 30000);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [addressVisible, paymentVisible, confirmAddressSave, confirmPaymentSave]);

  if (addressVisible && addressPrompt) {
    return (
      <div className="fixed top-14 right-4 z-[9999] w-80 shadow-2xl rounded-xl border border-[rgb(var(--border-default))] bg-[rgb(var(--surface-elevated))] overflow-hidden animate-in slide-in-from-top-2 duration-200">
        <div className="flex items-start gap-3 p-4">
          <div className="w-8 h-8 rounded-full bg-[rgb(var(--accent-500))]/10 flex items-center justify-center flex-shrink-0 mt-0.5">
            <MapPin size={16} className="text-[rgb(var(--accent-500))]" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold truncate">Save address?</h3>
              <button
                onClick={() => confirmAddressSave(false)}
                className="p-0.5 rounded hover:bg-[rgb(var(--surface-hover))] flex-shrink-0 transition-colors text-[rgb(var(--text-muted))]"
              >
                <X size={14} />
              </button>
            </div>
            <p className="text-xs text-[rgb(var(--text-muted))] mt-0.5 truncate">
              Save this address for autofill
            </p>
            <div className="mt-2 text-xs text-[rgb(var(--text-primary))] font-medium truncate">
              {addressPrompt.fullName}
            </div>
            <div className="text-xs text-[rgb(var(--text-muted))] truncate">
              {addressPrompt.streetAddress}
            </div>
            <div className="text-xs text-[rgb(var(--text-muted))] truncate">
              {addressPrompt.city}, {addressPrompt.state} {addressPrompt.zipCode}
            </div>
          </div>
        </div>
        <div className="flex border-t border-[rgb(var(--border-default))]">
          <button
            onClick={() => confirmAddressSave(false)}
            className="flex-1 py-2 text-xs font-medium text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-hover))] transition-colors"
          >
            No thanks
          </button>
          <button
            onClick={() => confirmAddressSave(true)}
            className="flex-1 py-2 text-xs font-medium text-[rgb(var(--accent-500))] hover:bg-[rgb(var(--accent-500))]/5 transition-colors border-l border-[rgb(var(--border-default))]"
          >
            Save
          </button>
        </div>
      </div>
    );
  }

  if (paymentVisible && paymentPrompt) {
    return (
      <div className="fixed top-14 right-4 z-[9999] w-80 shadow-2xl rounded-xl border border-[rgb(var(--border-default))] bg-[rgb(var(--surface-elevated))] overflow-hidden animate-in slide-in-from-top-2 duration-200">
        <div className="flex items-start gap-3 p-4">
          <div className="w-8 h-8 rounded-full bg-[rgb(var(--accent-500))]/10 flex items-center justify-center flex-shrink-0 mt-0.5">
            <CreditCard size={16} className="text-[rgb(var(--accent-500))]" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold truncate">Save card?</h3>
              <button
                onClick={() => confirmPaymentSave(false)}
                className="p-0.5 rounded hover:bg-[rgb(var(--surface-hover))] flex-shrink-0 transition-colors text-[rgb(var(--text-muted))]"
              >
                <X size={14} />
              </button>
            </div>
            <p className="text-xs text-[rgb(var(--text-muted))] mt-0.5 truncate">
              Save this card for autofill
            </p>
            <div className="mt-2 text-xs text-[rgb(var(--text-primary))] font-medium truncate">
              {paymentPrompt.cardholderName}
            </div>
            <div className="text-xs text-[rgb(var(--text-muted))] font-mono tracking-wide truncate">
              {paymentPrompt.cardNumber}
            </div>
            <div className="text-xs text-[rgb(var(--text-muted))] truncate">
              Expires {paymentPrompt.expirationMonth}/{paymentPrompt.expirationYear}
            </div>
          </div>
        </div>
        <div className="flex border-t border-[rgb(var(--border-default))]">
          <button
            onClick={() => confirmPaymentSave(false)}
            className="flex-1 py-2 text-xs font-medium text-[rgb(var(--text-muted))] hover:bg-[rgb(var(--surface-hover))] transition-colors"
          >
            No thanks
          </button>
          <button
            onClick={() => confirmPaymentSave(true)}
            className="flex-1 py-2 text-xs font-medium text-[rgb(var(--accent-500))] hover:bg-[rgb(var(--accent-500))]/5 transition-colors border-l border-[rgb(var(--border-default))]"
          >
            Save
          </button>
        </div>
      </div>
    );
  }

  return null;
}

import { useEffect, useState } from 'react';
import { useAutofillStore } from '@/stores/autofillStore';
import { usePasskeyStore } from '@/stores/passkeyStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { SettingsRow, SettingsCard } from '../SettingsPrimitives';
import { Toggle } from '@/components/shared/Toggle';
import { Button } from '@/components/shared/Button';
import { MapPin, CreditCard, Fingerprint, Trash2, Plus, X } from 'lucide-react';

interface Props {
  searchQuery?: string;
}

export function AutofillSettings({ searchQuery = '' }: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const setSetting = useSettingsStore((s) => s.set);

  // Autofill store states
  const addresses = useAutofillStore((s) => s.addresses);
  const paymentMethods = useAutofillStore((s) => s.paymentMethods);
  const refreshAddresses = useAutofillStore((s) => s.refreshAddresses);
  const refreshPaymentMethods = useAutofillStore((s) => s.refreshPaymentMethods);
  const deleteAddress = useAutofillStore((s) => s.deleteAddress);
  const deletePaymentMethod = useAutofillStore((s) => s.deletePaymentMethod);
  const saveAddress = useAutofillStore((s) => s.saveAddress);
  const savePaymentMethod = useAutofillStore((s) => s.savePaymentMethod);

  // Passkeys store states
  const passkeys = usePasskeyStore((s) => s.saved);
  const refreshPasskeys = usePasskeyStore((s) => s.refresh);
  const deletePasskey = usePasskeyStore((s) => s.deletePasskey);

  // Modals / forms visibility
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [showCardForm, setShowCardForm] = useState(false);

  // Form states
  const [addressForm, setAddressForm] = useState({
    fullName: '', company: '', streetAddress: '', city: '', state: '', zipCode: '', country: '', phone: '', email: ''
  });
  const [cardForm, setCardForm] = useState({
    cardholderName: '', cardNumber: '', expMonth: 12, expYear: 2030, cvc: '', nickname: ''
  });

  useEffect(() => {
    refreshAddresses();
    refreshPaymentMethods();
    refreshPasskeys();
  }, [refreshAddresses, refreshPaymentMethods, refreshPasskeys]);

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addressForm.fullName || !addressForm.streetAddress) return;
    await saveAddress(addressForm);
    setAddressForm({
      fullName: '', company: '', streetAddress: '', city: '', state: '', zipCode: '', country: '', phone: '', email: ''
    });
    setShowAddressForm(false);
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardForm.cardholderName || !cardForm.cardNumber) return;
    await savePaymentMethod({
      cardholderName: cardForm.cardholderName,
      cardNumber: '•••• •••• •••• ' + cardForm.cardNumber.slice(-4), // safe mask
      expirationMonth: cardForm.expMonth,
      expirationYear: cardForm.expYear,
      cvc: '•••',
      nickname: cardForm.nickname || 'My Card',
      realCardNumber: cardForm.cardNumber,
      realCvc: cardForm.cvc,
    });
    setCardForm({
      cardholderName: '', cardNumber: '', expMonth: 12, expYear: 2030, cvc: '', nickname: ''
    });
    setShowCardForm(false);
  };

  return (
    <div className="space-y-8">
      {/* Save Settings */}
      <SettingsCard title="Autofill Preferences">
        <SettingsRow
          label="Save and fill addresses"
          description="Includes info like phone numbers, email addresses, and shipping destinations."
        >
          <Toggle
            checked={settings.autofillAddressesEnabled ?? true}
            onChange={(v) => setSetting('autofillAddressesEnabled', v)}
          />
        </SettingsRow>
        <SettingsRow
          label="Save and fill payment methods"
          description="Fills card forms with encrypted credit card details."
          hideDivider
        >
          <Toggle
            checked={settings.autofillPaymentsEnabled ?? true}
            onChange={(v) => setSetting('autofillPaymentsEnabled', v)}
          />
        </SettingsRow>
      </SettingsCard>

      {/* Addresses Section */}
      <SettingsCard title="Addresses">
        <div className="px-6 py-4 border-b border-[rgb(var(--border))]/40 flex justify-between items-center">
          <p className="text-xs text-[rgb(var(--muted-fg))]">Saved addresses for form completion.</p>
          <Button variant="secondary" size="sm" onClick={() => setShowAddressForm(true)}>
            <Plus size={14} className="mr-1" /> Add Address
          </Button>
        </div>
        
        {showAddressForm && (
          <form onSubmit={handleAddAddress} className="p-6 bg-[rgb(var(--hover-bg))]/30 border-b border-[rgb(var(--border))]/40 space-y-4 animate-in fade-in duration-200">
            <div className="flex justify-between items-center mb-2">
              <h4 className="text-sm font-semibold">New Address</h4>
              <button type="button" onClick={() => setShowAddressForm(false)} className="text-[rgb(var(--muted-fg))] hover:text-[rgb(var(--fg))]">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Full Name"
                value={addressForm.fullName}
                onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
                required
              />
              <input
                type="text"
                placeholder="Company"
                value={addressForm.company}
                onChange={(e) => setAddressForm({ ...addressForm, company: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
              />
              <input
                type="text"
                placeholder="Street Address"
                value={addressForm.streetAddress}
                onChange={(e) => setAddressForm({ ...addressForm, streetAddress: e.target.value })}
                className="col-span-2 h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
                required
              />
              <input
                type="text"
                placeholder="City"
                value={addressForm.city}
                onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
              />
              <input
                type="text"
                placeholder="State/Province"
                value={addressForm.state}
                onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
              />
              <input
                type="text"
                placeholder="Zip/Postal Code"
                value={addressForm.zipCode}
                onChange={(e) => setAddressForm({ ...addressForm, zipCode: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
              />
              <input
                type="text"
                placeholder="Country"
                value={addressForm.country}
                onChange={(e) => setAddressForm({ ...addressForm, country: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
              />
              <input
                type="text"
                placeholder="Phone"
                value={addressForm.phone}
                onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
              />
              <input
                type="email"
                placeholder="Email Address"
                value={addressForm.email}
                onChange={(e) => setAddressForm({ ...addressForm, email: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowAddressForm(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm">Save</Button>
            </div>
          </form>
        )}

        <div className="divide-y divide-[rgb(var(--border))]/40">
          {addresses.length > 0 ? (
            addresses.map((a) => (
              <div key={a.id} className="p-4 flex justify-between items-center hover:bg-[rgb(var(--hover-bg))]/20 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-[rgb(var(--accent-500))]/10 flex items-center justify-center text-[rgb(var(--accent-500))] mt-0.5">
                    <MapPin size={14} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[rgb(var(--fg))]">{a.fullName}</div>
                    <div className="text-[10px] text-[rgb(var(--muted-fg))] mt-0.5">
                      {[a.streetAddress, a.city, a.state, a.zipCode].filter(Boolean).join(', ')}
                    </div>
                    {a.phone && <div className="text-[10px] text-[rgb(var(--muted-fg))]">{a.phone}</div>}
                  </div>
                </div>
                <button onClick={() => deleteAddress(a.id)} className="p-1.5 rounded hover:bg-[rgb(var(--border))]/20 text-[rgb(var(--muted-fg))] hover:text-red-500 transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          ) : (
            <div className="p-6 text-center text-xs text-[rgb(var(--muted-fg))]">No addresses saved.</div>
          )}
        </div>
      </SettingsCard>

      {/* Payment Methods Section */}
      <SettingsCard title="Payment Methods">
        <div className="px-6 py-4 border-b border-[rgb(var(--border))]/40 flex justify-between items-center">
          <p className="text-xs text-[rgb(var(--muted-fg))]">Saved credit or debit cards, encrypted at rest.</p>
          <Button variant="secondary" size="sm" onClick={() => setShowCardForm(true)}>
            <Plus size={14} className="mr-1" /> Add Card
          </Button>
        </div>

        {showCardForm && (
          <form onSubmit={handleAddCard} className="p-6 bg-[rgb(var(--hover-bg))]/30 border-b border-[rgb(var(--border))]/40 space-y-4 animate-in fade-in duration-200">
            <div className="flex justify-between items-center mb-2">
              <h4 className="text-sm font-semibold">New Payment Card</h4>
              <button type="button" onClick={() => setShowCardForm(false)} className="text-[rgb(var(--muted-fg))] hover:text-[rgb(var(--fg))]">
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Cardholder Name"
                value={cardForm.cardholderName}
                onChange={(e) => setCardForm({ ...cardForm, cardholderName: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
                required
              />
              <input
                type="text"
                placeholder="Card Nickname (e.g. Personal)"
                value={cardForm.nickname}
                onChange={(e) => setCardForm({ ...cardForm, nickname: e.target.value })}
                className="h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
              />
              <input
                type="text"
                placeholder="Card Number"
                value={cardForm.cardNumber}
                onChange={(e) => setCardForm({ ...cardForm, cardNumber: e.target.value })}
                className="col-span-2 h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
                required
              />
              <div className="flex gap-2 col-span-2">
                <input
                  type="number"
                  placeholder="MM"
                  min="1"
                  max="12"
                  value={cardForm.expMonth}
                  onChange={(e) => setCardForm({ ...cardForm, expMonth: parseInt(e.target.value, 10) })}
                  className="w-16 h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
                  required
                />
                <input
                  type="number"
                  placeholder="YYYY"
                  min="2026"
                  max="2050"
                  value={cardForm.expYear}
                  onChange={(e) => setCardForm({ ...cardForm, expYear: parseInt(e.target.value, 10) })}
                  className="w-24 h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
                  required
                />
                <input
                  type="password"
                  placeholder="CVC"
                  maxLength={4}
                  value={cardForm.cvc}
                  onChange={(e) => setCardForm({ ...cardForm, cvc: e.target.value })}
                  className="w-20 h-9 px-3 text-xs rounded-lg border border-[rgb(var(--border))] bg-[rgb(var(--input-bg))] text-[rgb(var(--fg))] focus:outline-none focus:ring-1 focus:ring-[rgb(var(--accent-500))]"
                  required
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowCardForm(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm">Save</Button>
            </div>
          </form>
        )}

        <div className="divide-y divide-[rgb(var(--border))]/40">
          {paymentMethods.length > 0 ? (
            paymentMethods.map((pm) => (
              <div key={pm.id} className="p-4 flex justify-between items-center hover:bg-[rgb(var(--hover-bg))]/20 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-[rgb(var(--accent-500))]/10 flex items-center justify-center text-[rgb(var(--accent-500))] mt-0.5">
                    <CreditCard size={14} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[rgb(var(--fg))]">{pm.nickname}</div>
                    <div className="text-[10px] text-[rgb(var(--muted-fg))] mt-0.5 font-mono">
                      {pm.cardNumber}
                    </div>
                    <div className="text-[10px] text-[rgb(var(--muted-fg))]">
                      {pm.cardholderName} • Expires {pm.expirationMonth}/{pm.expirationYear}
                    </div>
                  </div>
                </div>
                <button onClick={() => deletePaymentMethod(pm.id)} className="p-1.5 rounded hover:bg-[rgb(var(--border))]/20 text-[rgb(var(--muted-fg))] hover:text-red-500 transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          ) : (
            <div className="p-6 text-center text-xs text-[rgb(var(--muted-fg))]">No payment methods saved.</div>
          )}
        </div>
      </SettingsCard>

      {/* Resident Passkeys Section */}
      <SettingsCard title="Resident Passkeys">
        <div className="px-6 py-4 border-b border-[rgb(var(--border))]/40">
          <p className="text-xs text-[rgb(var(--muted-fg))]">Saved hardware/biometric WebAuthn passkeys for passwordless authentication.</p>
        </div>

        <div className="divide-y divide-[rgb(var(--border))]/40">
          {passkeys.length > 0 ? (
            passkeys.map((pk) => (
              <div key={pk.id} className="p-4 flex justify-between items-center hover:bg-[rgb(var(--hover-bg))]/20 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-[rgb(var(--accent-500))]/10 flex items-center justify-center text-[rgb(var(--accent-500))] mt-0.5">
                    <Fingerprint size={14} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[rgb(var(--fg))]">{pk.rpId}</div>
                    <div className="text-[10px] text-[rgb(var(--muted-fg))] mt-0.5">
                      User: <span className="font-medium text-[rgb(var(--fg))]">{pk.userDisplayName || pk.userName}</span> ({pk.userName})
                    </div>
                    <div className="text-[10px] text-[rgb(var(--muted-fg))]">
                      Created: {new Date(pk.createdAt).toLocaleDateString()} • Used {pk.timesUsed} times
                    </div>
                  </div>
                </div>
                <button onClick={() => deletePasskey(pk.id)} className="p-1.5 rounded hover:bg-[rgb(var(--border))]/20 text-[rgb(var(--muted-fg))] hover:text-red-500 transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          ) : (
            <div className="p-6 text-center text-xs text-[rgb(var(--muted-fg))]">No passkeys saved.</div>
          )}
        </div>
      </SettingsCard>
    </div>
  );
}

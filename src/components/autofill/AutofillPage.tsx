import { useEffect, useState } from 'react';
import { useAutofillStore } from '@/stores/autofillStore';
import { MapPin, CreditCard, Search, Plus, Trash2, X, Shield } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import type { AddressEntry, PaymentMethodEntry } from '../../../shared/tab-types';

function maskCard(num: string): string {
  const cleaned = num.replace(/\D/g, '');
  const last4 = cleaned.slice(-4);
  return `•••• •••• •••• ${last4.padStart(4, '0')}`;
}

function formatExpiry(m: number, y: number): string {
  return `${String(m).padStart(2, '0')}/${y}`;
}

export function AutofillPage() {
  const addresses = useAutofillStore((s) => s.addresses);
  const paymentMethods = useAutofillStore((s) => s.paymentMethods);
  const refreshAddresses = useAutofillStore((s) => s.refreshAddresses);
  const refreshPaymentMethods = useAutofillStore((s) => s.refreshPaymentMethods);
  const saveAddress = useAutofillStore((s) => s.saveAddress);
  const deleteAddress = useAutofillStore((s) => s.deleteAddress);
  const savePaymentMethod = useAutofillStore((s) => s.savePaymentMethod);
  const deletePaymentMethod = useAutofillStore((s) => s.deletePaymentMethod);

  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'addresses' | 'payments'>('addresses');
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [showCardForm, setShowCardForm] = useState(false);

  const [addrForm, setAddrForm] = useState({ fullName: '', company: '', streetAddress: '', city: '', state: '', zipCode: '', country: '', phone: '', email: '' });
  const [cardForm, setCardForm] = useState({ cardholderName: '', cardNumber: '', expMonth: 12, expYear: 2030, cvc: '', nickname: '' });

  useEffect(() => {
    refreshAddresses();
    refreshPaymentMethods();
  }, [refreshAddresses, refreshPaymentMethods]);

  const filteredAddresses = addresses.filter((a) =>
    !search.trim() || a.fullName.toLowerCase().includes(search.toLowerCase()) || a.streetAddress.toLowerCase().includes(search.toLowerCase()) || a.email.toLowerCase().includes(search.toLowerCase())
  );

  const filteredCards = paymentMethods.filter((p) =>
    !search.trim() || p.cardholderName.toLowerCase().includes(search.toLowerCase()) || p.nickname.toLowerCase().includes(search.toLowerCase()) || p.cardNumber.includes(search)
  );

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addrForm.fullName || !addrForm.streetAddress) return;
    await saveAddress(addrForm);
    setAddrForm({ fullName: '', company: '', streetAddress: '', city: '', state: '', zipCode: '', country: '', phone: '', email: '' });
    setShowAddressForm(false);
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardForm.cardholderName || !cardForm.cardNumber) return;
    await savePaymentMethod({
      cardholderName: cardForm.cardholderName,
      cardNumber: maskCard(cardForm.cardNumber),
      expirationMonth: cardForm.expMonth,
      expirationYear: cardForm.expYear,
      cvc: '•••',
      nickname: cardForm.nickname || 'My Card',
      realCardNumber: cardForm.cardNumber,
      realCvc: cardForm.cvc,
    });
    setCardForm({ cardholderName: '', cardNumber: '', expMonth: 12, expYear: 2030, cvc: '', nickname: '' });
    setShowCardForm(false);
  };

  return (
    <div className="max-w-4xl mx-auto py-10 px-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-full bg-accent-500/10 flex items-center justify-center">
          <CreditCard size={22} className="text-accent-500" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Autofill</h1>
          <p className="text-sm text-text-muted">Manage saved addresses and payment methods</p>
        </div>
      </div>

      {/* Tab bar */}
      <div className="flex items-center gap-1 p-1 bg-surface-overlay rounded-lg w-fit mb-6">
        <button
          onClick={() => setTab('addresses')}
          className={`px-4 py-1.5 rounded-md text-sm font-medium capitalize transition-colors ${
            tab === 'addresses' ? 'bg-surface-elevated shadow-soft-sm text-text-primary' : 'text-text-secondary'
          }`}
        >
          <MapPin size={14} className="inline mr-1.5 -mt-0.5" />
          Addresses ({addresses.length})
        </button>
        <button
          onClick={() => setTab('payments')}
          className={`px-4 py-1.5 rounded-md text-sm font-medium capitalize transition-colors ${
            tab === 'payments' ? 'bg-surface-elevated shadow-soft-sm text-text-primary' : 'text-text-secondary'
          }`}
        >
          <CreditCard size={14} className="inline mr-1.5 -mt-0.5" />
          Payment methods ({paymentMethods.length})
        </button>
      </div>

      {/* Search + Add button */}
      <div className="flex items-center gap-3 mb-6">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${tab === 'addresses' ? 'addresses' : 'cards'}...`}
            className="w-full h-10 pl-9 pr-4 rounded-lg bg-surface-elevated border border-border-subtle/60 text-sm text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-accent-500/50 focus:ring-2 focus:ring-accent-500/20"
          />
        </div>
        <Button size="sm" onClick={() => tab === 'addresses' ? setShowAddressForm(true) : setShowCardForm(true)}>
          <Plus size={14} className="mr-1.5" />
          Add {tab === 'addresses' ? 'Address' : 'Card'}
        </Button>
      </div>

      {tab === 'addresses' ? (
        <>
          {showAddressForm && (
            <form onSubmit={handleAddAddress} className="mb-6 p-5 rounded-xl border border-border-subtle/60 bg-surface-elevated space-y-3">
              <div className="flex justify-between items-center mb-1">
                <h4 className="text-sm font-semibold text-text-primary">New Address</h4>
                <button type="button" onClick={() => setShowAddressForm(false)} className="text-text-muted hover:text-text-primary">
                  <X size={16} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(['fullName', 'company', 'streetAddress', 'city', 'state', 'zipCode', 'country', 'phone', 'email'] as const).map((field) => (
                  <input
                    key={field}
                    type={field === 'email' ? 'email' : 'text'}
                    placeholder={
                      field === 'fullName' ? 'Full Name' :
                      field === 'streetAddress' ? 'Street Address' :
                      field === 'zipCode' ? 'ZIP / Postal Code' :
                      field.charAt(0).toUpperCase() + field.slice(1)
                    }
                    value={addrForm[field]}
                    onChange={(e) => setAddrForm({ ...addrForm, [field]: e.target.value })}
                    className={`h-9 px-3 text-xs rounded-lg border border-border-subtle/60 bg-surface text-text-primary placeholder:text-text-muted outline-none focus:border-accent-500/50 ${field === 'streetAddress' || field === 'fullName' ? '' : ''}`}
                    required={field === 'fullName' || field === 'streetAddress'}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowAddressForm(false)}>Cancel</Button>
                <Button type="submit" size="sm">Save</Button>
              </div>
            </form>
          )}

          {filteredAddresses.length > 0 ? (
            <div className="rounded-xl border border-border-subtle/60 bg-surface-elevated divide-y divide-border-subtle/40">
              {filteredAddresses.map((a) => (
                <div key={a.id} className="p-4 flex justify-between items-center hover:bg-surface-hover transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-accent-500/10 flex items-center justify-center text-accent-500 mt-0.5">
                      <MapPin size={15} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-text-primary">{a.fullName}</div>
                      <div className="text-xs text-text-muted mt-0.5">
                        {[a.streetAddress, a.city, a.state, a.zipCode].filter(Boolean).join(', ')}
                      </div>
                      {a.company && <div className="text-xs text-text-muted">{a.company}</div>}
                      {a.phone && <div className="text-xs text-text-muted">{a.phone}</div>}
                      {a.email && <div className="text-xs text-text-muted">{a.email}</div>}
                    </div>
                  </div>
                  <button onClick={() => deleteAddress(a.id)} className="p-2 rounded-lg hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-colors">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-full bg-accent-500/5 flex items-center justify-center mb-4">
                <MapPin size={28} className="text-text-muted" />
              </div>
              <h2 className="text-lg font-medium text-text-primary mb-1">
                {search ? 'No matching addresses' : 'No saved addresses'}
              </h2>
              <p className="text-sm text-text-muted max-w-sm">
                {search ? 'Try a different search term.' : 'Addresses you save will appear here. Use the form above to add one.'}
              </p>
            </div>
          )}
        </>
      ) : (
        <>
          {showCardForm && (
            <form onSubmit={handleAddCard} className="mb-6 p-5 rounded-xl border border-border-subtle/60 bg-surface-elevated space-y-3">
              <div className="flex justify-between items-center mb-1">
                <h4 className="text-sm font-semibold text-text-primary">New Payment Card</h4>
                <button type="button" onClick={() => setShowCardForm(false)} className="text-text-muted hover:text-text-primary">
                  <X size={16} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text" placeholder="Cardholder Name" value={cardForm.cardholderName}
                  onChange={(e) => setCardForm({ ...cardForm, cardholderName: e.target.value })}
                  className="h-9 px-3 text-xs rounded-lg border border-border-subtle/60 bg-surface text-text-primary placeholder:text-text-muted outline-none focus:border-accent-500/50" required
                />
                <input
                  type="text" placeholder="Nickname (e.g. Personal)" value={cardForm.nickname}
                  onChange={(e) => setCardForm({ ...cardForm, nickname: e.target.value })}
                  className="h-9 px-3 text-xs rounded-lg border border-border-subtle/60 bg-surface text-text-primary placeholder:text-text-muted outline-none focus:border-accent-500/50"
                />
                <input
                  type="text" placeholder="Card Number" value={cardForm.cardNumber}
                  onChange={(e) => setCardForm({ ...cardForm, cardNumber: e.target.value })}
                  className="col-span-2 h-9 px-3 text-xs rounded-lg border border-border-subtle/60 bg-surface text-text-primary placeholder:text-text-muted focus:border-accent-500/50" required
                />
                <div className="flex gap-2 col-span-2">
                  <input
                    type="number" placeholder="MM" min={1} max={12} value={cardForm.expMonth}
                    onChange={(e) => setCardForm({ ...cardForm, expMonth: parseInt(e.target.value, 10) })}
                    className="w-16 h-9 px-3 text-xs rounded-lg border border-border-subtle/60 bg-surface text-text-primary placeholder:text-text-muted outline-none focus:border-accent-500/50" required
                  />
                  <input
                    type="number" placeholder="YYYY" min={2026} max={2050} value={cardForm.expYear}
                    onChange={(e) => setCardForm({ ...cardForm, expYear: parseInt(e.target.value, 10) })}
                    className="w-24 h-9 px-3 text-xs rounded-lg border border-border-subtle/60 bg-surface text-text-primary placeholder:text-text-muted outline-none focus:border-accent-500/50" required
                  />
                  <input
                    type="password" placeholder="CVC" maxLength={4} value={cardForm.cvc}
                    onChange={(e) => setCardForm({ ...cardForm, cvc: e.target.value })}
                    className="w-20 h-9 px-3 text-xs rounded-lg border border-border-subtle/60 bg-surface text-text-primary placeholder:text-text-muted outline-none focus:border-accent-500/50" required
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" size="sm" onClick={() => setShowCardForm(false)}>Cancel</Button>
                <Button type="submit" size="sm">Save</Button>
              </div>
            </form>
          )}

          {filteredCards.length > 0 ? (
            <div className="rounded-xl border border-border-subtle/60 bg-surface-elevated divide-y divide-border-subtle/40">
              {filteredCards.map((pm) => (
                <div key={pm.id} className="p-4 flex justify-between items-center hover:bg-surface-hover transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-accent-500/10 flex items-center justify-center text-accent-500 mt-0.5">
                      <CreditCard size={15} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-text-primary">{pm.nickname}</div>
                      <div className="text-xs text-text-muted mt-0.5 font-mono">{pm.cardNumber}</div>
                      <div className="text-xs text-text-muted">
                        {pm.cardholderName} &middot; Expires {formatExpiry(pm.expirationMonth, pm.expirationYear)}
                      </div>
                    </div>
                  </div>
                  <button onClick={() => deletePaymentMethod(pm.id)} className="p-2 rounded-lg hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-colors">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-full bg-accent-500/5 flex items-center justify-center mb-4">
                <CreditCard size={28} className="text-text-muted" />
              </div>
              <h2 className="text-lg font-medium text-text-primary mb-1">
                {search ? 'No matching cards' : 'No saved payment methods'}
              </h2>
              <p className="text-sm text-text-muted max-w-sm">
                {search ? 'Try a different search term.' : 'Cards you save will appear here. Use the form above to add one.'}
              </p>
            </div>
          )}
        </>
      )}

      <p className="text-xs text-text-muted mt-4 text-center">
        {tab === 'addresses' ? addresses.length : paymentMethods.length} saved
      </p>
    </div>
  );
}

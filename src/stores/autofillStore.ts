import { create } from 'zustand';
import type { AddressEntry, PaymentMethodEntry } from '@shared/tab-types';

interface AutofillStore {
  addresses: AddressEntry[];
  paymentMethods: PaymentMethodEntry[];
  addressPrompt: Omit<AddressEntry, 'id' | 'createdAt' | 'updatedAt'> | null;
  addressPromptVisible: boolean;
  paymentPrompt: Omit<PaymentMethodEntry, 'id' | 'createdAt' | 'updatedAt'> | null;
  paymentPromptVisible: boolean;

  refreshAddresses: () => Promise<void>;
  refreshPaymentMethods: () => Promise<void>;
  saveAddress: (address: Omit<AddressEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: number }) => Promise<void>;
  deleteAddress: (id: number) => Promise<void>;
  savePaymentMethod: (payment: Omit<PaymentMethodEntry, 'id' | 'createdAt' | 'updatedAt'> & { realCardNumber?: string; realCvc?: string; id?: number }) => Promise<void>;
  deletePaymentMethod: (id: number) => Promise<void>;
  confirmAddressSave: (confirm: boolean) => Promise<void>;
  confirmPaymentSave: (confirm: boolean) => Promise<void>;
}

export const useAutofillStore = create<AutofillStore>((set, get) => ({
  addresses: [],
  paymentMethods: [],
  addressPrompt: null,
  addressPromptVisible: false,
  paymentPrompt: null,
  paymentPromptVisible: false,

  refreshAddresses: async () => {
    try {
      const addrs = await window.bridge.getAddresses();
      set({ addresses: addrs });
    } catch (err) {
      console.error('Failed to get addresses:', err);
    }
  },

  refreshPaymentMethods: async () => {
    try {
      const cards = await window.bridge.getPaymentMethods();
      set({ paymentMethods: cards });
    } catch (err) {
      console.error('Failed to get cards:', err);
    }
  },

  saveAddress: async (address) => {
    try {
      await window.bridge.saveAddress(address);
      await get().refreshAddresses();
    } catch (err) {
      console.error('Failed to save address:', err);
    }
  },

  deleteAddress: async (id) => {
    try {
      await window.bridge.deleteAddress(id);
      set((s) => ({ addresses: s.addresses.filter((a) => a.id !== id) }));
    } catch (err) {
      console.error('Failed to delete address:', err);
    }
  },

  savePaymentMethod: async (payment) => {
    try {
      await window.bridge.savePaymentMethod(payment);
      await get().refreshPaymentMethods();
    } catch (err) {
      console.error('Failed to save payment method:', err);
    }
  },

  deletePaymentMethod: async (id) => {
    try {
      await window.bridge.deletePaymentMethod(id);
      set((s) => ({ paymentMethods: s.paymentMethods.filter((p) => p.id !== id) }));
    } catch (err) {
      console.error('Failed to delete payment method:', err);
    }
  },

  confirmAddressSave: async (confirm) => {
    try {
      await window.bridge.confirmAddressSave(confirm);
      await get().refreshAddresses();
      set({ addressPrompt: null, addressPromptVisible: false });
    } catch (err) {
      console.error('Failed to confirm address save:', err);
    }
  },

  confirmPaymentSave: async (confirm) => {
    try {
      await window.bridge.confirmPaymentSave(confirm);
      await get().refreshPaymentMethods();
      set({ paymentPrompt: null, paymentPromptVisible: false });
    } catch (err) {
      console.error('Failed to confirm payment save:', err);
    }
  },
}));

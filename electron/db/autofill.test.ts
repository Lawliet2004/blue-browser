import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGetDb, mockAddressStore, mockCardStore } = vi.hoisted(() => {
  const addressStore = new Map<number, any>();
  const cardStore = new Map<number, any>();
  let addrAutoIncrement = 1;
  let cardAutoIncrement = 1;

  const db = {
    prepare: (sql: string) => ({
      get: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.startsWith('insert into addresses')) {
          const [profile_id, full_name, company, street_address, city, state, zip_code, country, phone, email, created_at, updated_at] = args;
          const id = addrAutoIncrement++;
          const row = {
            id,
            full_name,
            company,
            street_address,
            city,
            state,
            zip_code,
            country,
            phone,
            email,
            created_at,
            updated_at,
          };
          addressStore.set(id, row);
          return row;
        } else if (s.startsWith('insert into payment_methods')) {
          const [profile_id, cardholder_name, encrypted_card_number, expiration_month, expiration_year, encrypted_cvc, nickname, created_at, updated_at] = args;
          const id = cardAutoIncrement++;
          const row = {
            id,
            cardholder_name,
            encrypted_card_number,
            expiration_month,
            expiration_year,
            encrypted_cvc,
            nickname,
            created_at,
            updated_at,
          };
          cardStore.set(id, row);
          return row;
        } else if (s.includes('select * from addresses where profile_id = ? and id = ?')) {
          const [profileId, id] = args;
          return addressStore.get(id);
        } else if (s.includes('select * from payment_methods where profile_id = ? and id = ?')) {
          const [profileId, id] = args;
          return cardStore.get(id);
        }
        return undefined;
      },
      run: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.startsWith('delete from addresses')) {
          const [profileId, id] = args;
          addressStore.delete(id);
        } else if (s.startsWith('delete from payment_methods')) {
          const [profileId, id] = args;
          cardStore.delete(id);
        } else if (s.startsWith('update addresses')) {
          const [fullName, company, streetAddress, city, state, zipCode, country, phone, email, now, profileId, id] = args;
          const current = addressStore.get(id);
          if (current) {
            if (fullName !== null) current.full_name = fullName;
            if (company !== null) current.company = company;
            if (streetAddress !== null) current.street_address = streetAddress;
            if (city !== null) current.city = city;
            if (state !== null) current.state = state;
            if (zipCode !== null) current.zip_code = zipCode;
            if (country !== null) current.country = country;
            if (phone !== null) current.phone = phone;
            if (email !== null) current.email = email;
            current.updated_at = now;
          }
        }
      },
      all: (...args: any[]) => {
        const s = sql.trim().toLowerCase();
        if (s.includes('from addresses')) {
          return Array.from(addressStore.values());
        } else if (s.includes('from payment_methods')) {
          return Array.from(cardStore.values());
        }
        return [];
      },
    }),
  };

  return { mockGetDb: vi.fn(() => db), mockAddressStore: addressStore, mockCardStore: cardStore };
});

vi.mock('./database', () => ({
  getDb: mockGetDb,
  initDatabase: vi.fn(),
  closeDatabase: vi.fn(),
}));

vi.mock('electron', () => ({
  app: { getPath: vi.fn().mockReturnValue('/tmp/test') },
  safeStorage: {
    isEncryptionAvailable: vi.fn().mockReturnValue(true),
    encryptString: vi.fn((str) => Buffer.from(`enc_${str}`)),
    decryptString: vi.fn((buf) => Buffer.from(buf).toString().replace('enc_', '')),
  },
}));

// Mock app-key encryption/decryption
vi.mock('../security/app-key', () => ({
  encryptValue: vi.fn((val) => `enc_${val}`),
  decryptValue: vi.fn((val) => val.replace('enc_', '')),
}));

import { addAddress, updateAddress, deleteAddress, getAllAddresses, addPaymentMethod, deletePaymentMethod, getAllPaymentMethods, getDecryptedPaymentMethod } from './autofill';

describe('autofill db', () => {
  beforeEach(() => {
    mockAddressStore.clear();
    mockCardStore.clear();
  });

  it('inserts, updates and deletes addresses', () => {
    const addr = addAddress('default', {
      fullName: 'Jane Doe',
      company: 'ACME',
      streetAddress: '123 Main St',
      city: 'Boston',
      state: 'MA',
      zipCode: '02108',
      country: 'USA',
      phone: '555-0199',
      email: 'jane@example.com',
    });

    expect(addr.id).toBe(1);
    expect(addr.fullName).toBe('Jane Doe');

    const list = getAllAddresses('default');
    expect(list.length).toBe(1);

    updateAddress('default', addr.id, { fullName: 'Jane Smith' });
    const updated = getAllAddresses('default')[0];
    expect(updated.fullName).toBe('Jane Smith');

    deleteAddress('default', addr.id);
    expect(getAllAddresses('default').length).toBe(0);
  });

  it('inserts and masks payment methods', () => {
    const card = addPaymentMethod('default', {
      cardholderName: 'John Smith',
      cardNumber: '•••• •••• •••• 4321',
      expirationMonth: 10,
      expirationYear: 2028,
      cvc: '•••',
      nickname: 'Personal Card',
      realCardNumber: '1234567812344321',
      realCvc: '123',
    });

    expect(card.id).toBe(1);
    expect(card.cardNumber).toBe('•••• •••• •••• 4321');

    const decrypted = getDecryptedPaymentMethod('default', card.id);
    expect(decrypted).toBeDefined();
    expect(decrypted?.realCardNumber).toBe('1234567812344321');
    expect(decrypted?.realCvc).toBe('123');

    deletePaymentMethod('default', card.id);
    expect(getAllPaymentMethods('default').length).toBe(0);
  });
});

import { getDb } from './database';
import { safeStorage } from 'electron';

export interface AddressRow {
  id: number;
  full_name: string;
  company: string;
  street_address: string;
  city: string;
  state: string;
  zip_code: string;
  country: string;
  phone: string;
  email: string;
  created_at: number;
  updated_at: number;
}

export interface AddressEntry {
  id: number;
  fullName: string;
  company: string;
  streetAddress: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  phone: string;
  email: string;
  createdAt: number;
  updatedAt: number;
}

export interface PaymentMethodRow {
  id: number;
  cardholder_name: string;
  encrypted_card_number: string;
  expiration_month: number;
  expiration_year: number;
  encrypted_cvc: string;
  nickname: string;
  created_at: number;
  updated_at: number;
}

export interface PaymentMethodEntry {
  id: number;
  cardholderName: string;
  cardNumber: string; // Masked for safety in UI
  expirationMonth: number;
  expirationYear: number;
  cvc: string; // Masked in UI
  nickname: string;
  createdAt: number;
  updatedAt: number;
}

export interface DecryptedPaymentMethodEntry extends PaymentMethodEntry {
  realCardNumber: string;
  realCvc: string;
}

function rowToAddressEntry(row: AddressRow): AddressEntry {
  return {
    id: row.id,
    fullName: row.full_name,
    company: row.company,
    streetAddress: row.street_address,
    city: row.city,
    state: row.state,
    zipCode: row.zip_code,
    country: row.country,
    phone: row.phone,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function maskCardNumber(realNum: string): string {
  const clean = realNum.replace(/\s+/g, '');
  if (clean.length <= 4) return '••••';
  return `•••• •••• •••• ${clean.slice(-4)}`;
}

function rowToPaymentEntry(row: PaymentMethodRow): PaymentMethodEntry {
  let realCardNum = '';
  try {
    if (safeStorage.isEncryptionAvailable()) {
      realCardNum = safeStorage.decryptString(Buffer.from(row.encrypted_card_number, 'base64'));
    }
  } catch {
    realCardNum = '0000000000000000';
  }
  return {
    id: row.id,
    cardholderName: row.cardholder_name,
    cardNumber: maskCardNumber(realCardNum),
    expirationMonth: row.expiration_month,
    expirationYear: row.expiration_year,
    cvc: '•••',
    nickname: row.nickname,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ----- Addresses CRUD -----

export function addAddress(profileId: string, a: Omit<AddressEntry, 'id' | 'createdAt' | 'updatedAt'>): AddressEntry {
  const db = getDb();
  const now = Date.now();
  const row = db
    .prepare(
      `INSERT INTO addresses (profile_id, full_name, company, street_address, city, state, zip_code, country, phone, email, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(profileId, a.fullName, a.company, a.streetAddress, a.city, a.state, a.zipCode, a.country, a.phone, a.email, now, now) as AddressRow;
  return rowToAddressEntry(row);
}

export function updateAddress(profileId: string, id: number, a: Partial<Omit<AddressEntry, 'id' | 'createdAt' | 'updatedAt'>>): AddressEntry {
  const db = getDb();
  const now = Date.now();
  
  db.prepare(
    `UPDATE addresses SET
      full_name = COALESCE(?, full_name),
      company = COALESCE(?, company),
      street_address = COALESCE(?, street_address),
      city = COALESCE(?, city),
      state = COALESCE(?, state),
      zip_code = COALESCE(?, zip_code),
      country = COALESCE(?, country),
      phone = COALESCE(?, phone),
      email = COALESCE(?, email),
      updated_at = ?
     WHERE profile_id = ? AND id = ?`
  ).run(
    a.fullName ?? null,
    a.company ?? null,
    a.streetAddress ?? null,
    a.city ?? null,
    a.state ?? null,
    a.zipCode ?? null,
    a.country ?? null,
    a.phone ?? null,
    a.email ?? null,
    now,
    profileId,
    id
  );

  const row = db.prepare('SELECT * FROM addresses WHERE profile_id = ? AND id = ?').get(profileId, id) as AddressRow;
  return rowToAddressEntry(row);
}

export function deleteAddress(profileId: string, id: number): void {
  getDb().prepare('DELETE FROM addresses WHERE profile_id = ? AND id = ?').run(profileId, id);
}

export function getAllAddresses(profileId: string): AddressEntry[] {
  const rows = getDb().prepare('SELECT * FROM addresses WHERE profile_id = ? ORDER BY full_name, id DESC').all(profileId) as AddressRow[];
  return rows.map(rowToAddressEntry);
}

// ----- Payment Methods CRUD -----

export function addPaymentMethod(profileId: string, p: Omit<PaymentMethodEntry, 'id' | 'createdAt' | 'updatedAt'> & { realCardNumber: string; realCvc: string }): PaymentMethodEntry {
  const db = getDb();
  const now = Date.now();
  let encryptedCard = '';
  let encryptedCvc = '';
  if (safeStorage.isEncryptionAvailable()) {
    encryptedCard = safeStorage.encryptString(p.realCardNumber).toString('base64');
    encryptedCvc = safeStorage.encryptString(p.realCvc).toString('base64');
  }
  const row = db
    .prepare(
      `INSERT INTO payment_methods (profile_id, cardholder_name, encrypted_card_number, expiration_month, expiration_year, encrypted_cvc, nickname, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(profileId, p.cardholderName, encryptedCard, p.expirationMonth, p.expirationYear, encryptedCvc, p.nickname, now, now) as PaymentMethodRow;
  return rowToPaymentEntry(row);
}

export function updatePaymentMethod(
  profileId: string,
  id: number,
  p: Partial<Omit<PaymentMethodEntry, 'id' | 'createdAt' | 'updatedAt'> & { realCardNumber?: string; realCvc?: string }>
): PaymentMethodEntry {
  const db = getDb();
  const now = Date.now();

  const current = db.prepare('SELECT * FROM payment_methods WHERE profile_id = ? AND id = ?').get(profileId, id) as PaymentMethodRow;
  if (!current) throw new Error('Payment method not found');

  let encCardNum = current.encrypted_card_number;
  let encCvc = current.encrypted_cvc;
  if (safeStorage.isEncryptionAvailable()) {
    if (p.realCardNumber) encCardNum = safeStorage.encryptString(p.realCardNumber).toString('base64');
    if (p.realCvc) encCvc = safeStorage.encryptString(p.realCvc).toString('base64');
  }

  db.prepare(
    `UPDATE payment_methods SET
      cardholder_name = COALESCE(?, cardholder_name),
      encrypted_card_number = ?,
      expiration_month = COALESCE(?, expiration_month),
      expiration_year = COALESCE(?, expiration_year),
      encrypted_cvc = ?,
      nickname = COALESCE(?, nickname),
      updated_at = ?
     WHERE profile_id = ? AND id = ?`
  ).run(
    p.cardholderName ?? null,
    encCardNum,
    p.expirationMonth ?? null,
    p.expirationYear ?? null,
    encCvc,
    p.nickname ?? null,
    now,
    profileId,
    id
  );

  const row = db.prepare('SELECT * FROM payment_methods WHERE profile_id = ? AND id = ?').get(profileId, id) as PaymentMethodRow;
  return rowToPaymentEntry(row);
}

export function deletePaymentMethod(profileId: string, id: number): void {
  getDb().prepare('DELETE FROM payment_methods WHERE profile_id = ? AND id = ?').run(profileId, id);
}

export function getAllPaymentMethods(profileId: string): PaymentMethodEntry[] {
  const rows = getDb().prepare('SELECT * FROM payment_methods WHERE profile_id = ? ORDER BY nickname, id DESC').all(profileId) as PaymentMethodRow[];
  return rows.map(rowToPaymentEntry);
}

export function getDecryptedPaymentMethod(profileId: string, id: number): DecryptedPaymentMethodEntry | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM payment_methods WHERE profile_id = ? AND id = ?').get(profileId, id) as PaymentMethodRow | undefined;
  if (!row) return null;

  let realCardNumber = '';
  let realCvc = '';
  try {
    if (safeStorage.isEncryptionAvailable()) {
      realCardNumber = safeStorage.decryptString(Buffer.from(row.encrypted_card_number, 'base64'));
      realCvc = safeStorage.decryptString(Buffer.from(row.encrypted_cvc, 'base64'));
    }
  } catch (err) {
    console.error('Failed to decrypt payment method', err);
  }

  return {
    ...rowToPaymentEntry(row),
    realCardNumber,
    realCvc,
  };
}

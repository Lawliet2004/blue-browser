// Shared types for tabs, history, bookmarks, downloads
// Used by both main and renderer processes.

export interface CertificateInfo {
  subjectName: string;
  issuerName: string;
  validFrom: number;
  validTo: number;
  fingerprint: string;
  serialNumber: string;
}

export interface Tab {
  id: string;
  windowId: string;
  url: string;
  title: string;
  favicon: string | null;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  zoomFactor: number;
  isInternal: boolean;
  pinned?: boolean;
  muted?: boolean;
  audible?: boolean;
  asleep?: boolean;
  sleepReason?: 'manual' | 'timeout' | 'memory' | 'crash' | 'security';
  groupId?: string | null;
  blockedCount?: number;
  isPrivate?: boolean;
  certificate?: CertificateInfo;
}

export interface TabGroup {
  id: string;
  windowId: string;
  title: string;
  color: string;
  collapsed: boolean;
}

export interface HistoryEntry {
  id: number;
  url: string;
  title: string | null;
  favicon: string | null;
  visitTime: number;
  visitCount: number;
}

export interface Bookmark {
  id?: number;
  url: string;
  title: string;
  favicon: string | null;
  folder: string;
  createdAt: number;
  position?: number;
}

export interface DownloadItem {
  id: number;
  url: string;
  filename: string;
  savePath: string | null;
  totalBytes: number;
  receivedBytes: number;
  state: 'in_progress' | 'completed' | 'cancelled' | 'interrupted' | 'paused';
  startedAt: number;
  completedAt: number | null;
}

export interface OmniboxSuggestion {
  type: 'history' | 'bookmark' | 'search' | 'navigate';
  title: string;
  url: string;
  favicon: string | null;
  visitCount?: number;
}

export interface FindInPageResult {
  requestId: number;
  activeMatchOrdinal: number;
  matches: number;
  finalUpdate: boolean;
}

// Password Manager
export interface PasswordEntry {
  id: number;
  origin: string;
  actionUrl: string;
  usernameElement: string;
  passwordElement: string;
  usernameValue: string;
  password: string;
  displayName: string;
  avatarUrl: string;
  createdAt: number;
  updatedAt: number;
  timesUsed: number;
}

export interface PasswordSavePrompt {
  tabId: string;
  origin: string;
  actionUrl: string;
  usernameValue: string;
  passwordValue: string;
  isUpdate: boolean;
  existingId?: number;
}

export interface PasswordGeneration {
  password: string;
  strength: 'weak' | 'fair' | 'strong' | 'very-strong';
}

export interface ReadingListItem {
  id?: number;
  url: string;
  title: string;
  favicon: string | null;
  createdAt: number;
  readStatus: number; // 0: Unread, 1: Read
}

// Passkeys & WebAuthn
export interface PasskeyEntry {
  id: number;
  rpId: string;
  userId: string;
  userName: string;
  userDisplayName: string;
  credentialId: string;
  publicKey: string;
  createdAt: number;
  timesUsed: number;
}

// Autofill Addresses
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

// Autofill Payment Methods
export interface PaymentMethodEntry {
  id: number;
  cardholderName: string;
  cardNumber: string; // Masked string
  expirationMonth: number;
  expirationYear: number;
  cvc: string; // Masked string
  nickname: string;
  createdAt: number;
  updatedAt: number;
}

export interface SessionTab {
  id: string;
  profileId: string;
  windowId: string;
  url: string;
  title: string;
  favicon: string | null;
  isActive: boolean;
  isPinned: boolean;
  groupId: string | null;
  orderIndex: number;
}


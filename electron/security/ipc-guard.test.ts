import { describe, it, expect } from 'vitest';
import { Schemas } from './ipc-guard';
import { IPC } from '../../shared/ipc-types';

describe('IPC Guard Schemas', () => {
  describe('TabCreate', () => {
    const schema = Schemas[IPC.TabCreate];

    it('accepts valid payload', () => {
      expect(schema?.safeParse({ url: 'https://example.com', background: true, windowId: 'win-1' }).success).toBe(true);
      expect(schema?.safeParse({ windowId: 'win-1' }).success).toBe(true);
    });

    it('rejects invalid URL', () => {
      expect(schema?.safeParse({ url: '', windowId: 'win-1' }).success).toBe(false);
    });

    it('rejects invalid background type', () => {
      expect(schema?.safeParse({ background: 'yes', windowId: 'win-1' }).success).toBe(false);
    });
  });

  describe('Navigate', () => {
    const schema = Schemas[IPC.Navigate];

    it('accepts valid navigation', () => {
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), url: 'https://example.com', windowId: 'win-1' }).success).toBe(true);
    });

    it('rejects non-UUID tabId', () => {
      expect(schema?.safeParse({ tabId: 'not-a-uuid', url: 'https://example.com', windowId: 'win-1' }).success).toBe(false);
      expect(schema?.safeParse({ tabId: '', url: 'https://example.com', windowId: 'win-1' }).success).toBe(false);
    });

    it('rejects empty URL', () => {
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), url: '', windowId: 'win-1' }).success).toBe(false);
    });

    it('rejects overly long URL', () => {
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), url: 'x'.repeat(9999), windowId: 'win-1' }).success).toBe(false);
    });
  });

  describe('SetZoom', () => {
    const schema = Schemas[IPC.SetZoom];

    it('accepts valid zoom range', () => {
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), factor: 1, windowId: 'win-1' }).success).toBe(true);
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), factor: 0.25, windowId: 'win-1' }).success).toBe(true);
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), factor: 5, windowId: 'win-1' }).success).toBe(true);
    });

    it('rejects out-of-range zoom', () => {
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), factor: 0, windowId: 'win-1' }).success).toBe(false);
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), factor: 10, windowId: 'win-1' }).success).toBe(false);
      expect(schema?.safeParse({ tabId: crypto.randomUUID(), factor: -1, windowId: 'win-1' }).success).toBe(false);
    });
  });

  describe('FindInPage', () => {
    const schema = Schemas[IPC.FindInPage];

    it('accepts valid payload', () => {
      expect(schema?.safeParse({
        tabId: crypto.randomUUID(),
        query: 'test',
        forward: true,
        findNext: false,
        windowId: 'win-1',
      }).success).toBe(true);
    });

    it('rejects overly long query', () => {
      expect(schema?.safeParse({
        tabId: crypto.randomUUID(),
        query: 'x'.repeat(5000),
        forward: true,
        findNext: false,
        windowId: 'win-1',
      }).success).toBe(false);
    });
  });

  describe('BookmarkAdd', () => {
    const schema = Schemas[IPC.BookmarkAdd];

    it('accepts valid bookmark', () => {
      expect(schema?.safeParse({
        url: 'https://example.com',
        title: 'Example',
        favicon: null,
        folder: 'Bookmarks bar',
        createdAt: Date.now(),
        position: 0,
      }).success).toBe(true);
    });

    it('rejects missing required fields', () => {
      expect(schema?.safeParse({ url: 'https://example.com' }).success).toBe(false);
    });

    it('rejects empty title', () => {
      expect(schema?.safeParse({
        url: 'https://example.com',
        title: '',
        favicon: null,
        createdAt: Date.now(),
      }).success).toBe(false);
    });
  });

  describe('TerminalStart', () => {
    const schema = Schemas[IPC.TerminalStart];

    it('accepts valid terminal start', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        tabId: crypto.randomUUID(),
        shell: 'powershell',
        cols: 80,
        rows: 24,
      }).success).toBe(true);
    });

    it('accepts minimal payload', () => {
      expect(schema?.safeParse({ windowId: 'win-1', tabId: crypto.randomUUID() }).success).toBe(true);
    });

    it('rejects invalid shell value', () => {
      expect(schema?.safeParse({
        tabId: crypto.randomUUID(),
        shell: 'invalid-shell',
      }).success).toBe(false);
    });
  });

  describe('TerminalInput', () => {
    const schema = Schemas[IPC.TerminalInput];

    it('accepts valid input', () => {
      expect(schema?.safeParse({
        tabId: crypto.randomUUID(),
        data: 'ls -la',
      }).success).toBe(true);
    });

    it('rejects oversized input', () => {
      expect(schema?.safeParse({
        tabId: crypto.randomUUID(),
        data: 'x'.repeat(70000),
      }).success).toBe(false);
    });
  });

  describe('SettingsSet', () => {
    const schema = Schemas[IPC.SettingsSet];

    it('accepts valid small setting', () => {
      expect(schema?.safeParse({ key: 'theme', value: 'dark' }).success).toBe(true);
      expect(schema?.safeParse({ key: 'fontSize', value: 14 }).success).toBe(true);
    });

    it('rejects oversized value', () => {
      const hugeValue = 'x'.repeat(70000);
      expect(schema?.safeParse({ key: 'someKey', value: hugeValue }).success).toBe(false);
    });

    it('rejects non-serializable value', () => {
      const circular: any = {};
      circular.self = circular;
      expect(schema?.safeParse({ key: 'circular', value: circular }).success).toBe(false);
    });
  });

  describe('WebAuthnCreate', () => {
    const schema = Schemas[IPC.WebAuthnCreate];

    it('accepts valid payload', () => {
      expect(schema?.safeParse({
        rpId: 'example.com',
        userId: 'user123',
        userName: 'user@example.com',
        userDisplayName: 'User Name',
      }).success).toBe(true);
    });

    it('rejects missing or too long fields', () => {
      expect(schema?.safeParse({
        rpId: '',
        userId: 'user123',
      }).success).toBe(false);
    });
  });

  describe('PasskeysSaveConfirm', () => {
    const schema = Schemas[IPC.PasskeysSaveConfirm];
    const VALID_UUID = '123e4567-e89b-12d3-a456-426614174000';

    it('accepts valid payload with txId, windowId, and confirm', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        txId: VALID_UUID,
        confirm: true,
      }).success).toBe(true);
    });

    it('accepts confirm: false (cancellation)', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        txId: VALID_UUID,
        confirm: false,
      }).success).toBe(true);
    });

    it('rejects payload missing txId', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        confirm: true,
      }).success).toBe(false);
    });

    it('rejects payload with non-UUID txId', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        txId: 'not-a-uuid',
        confirm: true,
      }).success).toBe(false);
    });

    it('rejects payload missing confirm', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        txId: VALID_UUID,
      }).success).toBe(false);
    });
  });

  describe('PasskeysSelectConfirm', () => {
    const schema = Schemas[IPC.PasskeysSelectConfirm];
    const VALID_UUID = '123e4567-e89b-12d3-a456-426614174000';

    it('accepts valid payload with credentialId', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        txId: VALID_UUID,
        credentialId: 'cred-abc123',
      }).success).toBe(true);
    });

    it('accepts null credentialId (user dismissed)', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        txId: VALID_UUID,
        credentialId: null,
      }).success).toBe(true);
    });

    it('rejects payload missing txId', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        credentialId: 'cred-abc123',
      }).success).toBe(false);
    });

    it('rejects payload with non-UUID txId', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        txId: 'totally-invalid',
        credentialId: 'cred-abc123',
      }).success).toBe(false);
    });

    it('rejects credentialId exceeding max length', () => {
      expect(schema?.safeParse({
        windowId: 'win-1',
        txId: VALID_UUID,
        credentialId: 'x'.repeat(4097),
      }).success).toBe(false);
    });
  });

  describe('AutofillSaveAddress', () => {
    const schema = Schemas[IPC.AutofillSaveAddress];

    it('accepts valid address', () => {
      expect(schema?.safeParse({
        fullName: 'Jane Doe',
        streetAddress: '123 Main St',
        city: 'Metropolis',
        state: 'NY',
        zipCode: '10001',
        country: 'USA',
        phone: '555-1234',
        email: 'jane@example.com',
      }).success).toBe(true);
    });

    it('accepts minimal address with default properties', () => {
      const parsed = schema?.safeParse({});
      expect(parsed?.success).toBe(true);
      expect(parsed?.data?.fullName).toBe('');
    });
  });

  describe('AutofillSavePaymentMethod', () => {
    const schema = Schemas[IPC.AutofillSavePaymentMethod];

    it('accepts valid payment method', () => {
      expect(schema?.safeParse({
        cardholderName: 'Jane Doe',
        realCardNumber: '1234567890123456',
        expirationMonth: 12,
        expirationYear: 2028,
        realCvc: '123',
        nickname: 'My Card',
      }).success).toBe(true);
    });

    it('rejects invalid card info', () => {
      expect(schema?.safeParse({
        cardholderName: 'Jane Doe',
        realCardNumber: '',
        expirationMonth: 13,
        expirationYear: 2028,
      }).success).toBe(false);
    });
  });

  describe('InstallPWA', () => {
    const schema = Schemas[IPC.InstallPWA];

    it('accepts valid payload', () => {
      expect(schema?.safeParse({
        url: 'https://example.com',
        title: 'Example PWA',
        favicon: 'https://example.com/favicon.ico',
      }).success).toBe(true);
    });

    it('rejects missing url', () => {
      expect(schema?.safeParse({
        title: 'Example PWA',
      }).success).toBe(false);
    });

    it('rejects overly long title', () => {
      expect(schema?.safeParse({
        url: 'https://example.com',
        title: 'a'.repeat(3000),
      }).success).toBe(false);
    });
  });

  describe('ShowPwaInstallPrompt', () => {
    const schema = Schemas[IPC.ShowPwaInstallPrompt];

    it('accepts valid payload', () => {
      expect(schema?.safeParse({
        windowId: 'win-123',
        url: 'https://example.com',
        title: 'Example PWA',
        favicon: 'https://example.com/favicon.ico',
      }).success).toBe(true);
    });

    it('rejects missing windowId', () => {
      expect(schema?.safeParse({
        url: 'https://example.com',
        title: 'Example PWA',
      }).success).toBe(false);
    });
  });

  describe('GenerateAIResponse', () => {
    const schema = Schemas[IPC.GenerateAIResponse];

    it('accepts valid payload', () => {
      expect(schema?.safeParse({
        query: 'What is 2+2?',
        config: {
          provider: 'openai',
          apiKey: 'key-123',
          model: 'gpt-4o-mini',
        },
      }).success).toBe(true);
      expect(schema?.safeParse({
        query: 'Hello',
        config: {
          provider: 'anthropic',
        },
      }).success).toBe(true);
    });

    it('rejects invalid provider', () => {
      expect(schema?.safeParse({
        query: 'Hello',
        config: {
          provider: 'other-ai',
        },
      }).success).toBe(false);
    });
  });

  describe('TestAIConnection', () => {
    const schema = Schemas[IPC.TestAIConnection];

    it('accepts valid payload', () => {
      expect(schema?.safeParse({
        provider: 'openai',
        apiKey: 'key-123',
        model: 'gpt-4',
      }).success).toBe(true);
    });

    it('rejects invalid provider', () => {
      expect(schema?.safeParse({
        provider: 'other-ai',
      }).success).toBe(false);
    });
  });

  describe('FetchHtml', () => {
    const schema = Schemas[IPC.FetchHtml];

    it('accepts valid url', () => {
      expect(schema?.safeParse('https://example.com/article').success).toBe(true);
    });

    it('rejects empty or invalid payload type', () => {
      expect(schema?.safeParse('').success).toBe(false);
      expect(schema?.safeParse({ url: 'https://example.com' }).success).toBe(false);
    });
  });

  describe('SessionSaveTabs', () => {
    const schema = Schemas[IPC.SessionSaveTabs];

    it('accepts valid session tab array', () => {
      expect(schema?.safeParse([
        {
          id: 'tab-1',
          windowId: 'win-1',
          url: 'https://example.com',
          title: 'Example',
          isActive: true,
          isPinned: false,
          groupId: null,
          orderIndex: 0,
        }
      ]).success).toBe(true);
    });

    it('rejects payload missing windowId', () => {
      expect(schema?.safeParse([
        {
          id: 'tab-1',
          url: 'https://example.com',
          title: 'Example',
          isActive: true,
          isPinned: false,
          groupId: null,
          orderIndex: 0,
        }
      ]).success).toBe(false);
    });
  });

  describe('Backfilled channel schemas', () => {
    it('AdblockToggleFilterList accepts valid and rejects malformed', () => {
      const s = Schemas[IPC.AdblockToggleFilterList];
      expect(s?.safeParse({ id: 'easylist', enabled: true }).success).toBe(true);
      expect(s?.safeParse({ id: 'easylist', enabled: 'yes' }).success).toBe(false);
      expect(s?.safeParse({ id: 'easylist' }).success).toBe(false);
    });

    it('SetCaretBrowsing rejects non-boolean', () => {
      const s = Schemas[IPC.SetCaretBrowsing];
      expect(s?.safeParse(true).success).toBe(true);
      expect(s?.safeParse('true').success).toBe(false);
    });

    it('AuthenticateOS accepts a string and rejects oversized', () => {
      const s = Schemas[IPC.AuthenticateOS];
      expect(s?.safeParse('Unlock passwords').success).toBe(true);
      expect(s?.safeParse('x'.repeat(600)).success).toBe(false);
    });

    it('HardwareSelectDevice requires requestId and nullable deviceId', () => {
      const s = Schemas[IPC.HardwareSelectDevice];
      expect(s?.safeParse({ requestId: 'r1', deviceId: null }).success).toBe(true);
      expect(s?.safeParse({ requestId: 'r1', deviceId: 'dev1' }).success).toBe(true);
      expect(s?.safeParse({ deviceId: 'dev1' }).success).toBe(false);
    });
  });
});

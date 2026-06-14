
import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc-types';

// ---- Anti-Fingerprinting Logic ----
const isFingerprintingProtectionEnabled = process.argv.some(arg => arg === '--fingerprinting-protection=true');

if (isFingerprintingProtectionEnabled) {
  try {
    const script = `
      (function() {
        // 1. Canvas Fingerprinting Protection
        const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
        const originalGetImageData = CanvasRenderingContext2D.prototype.getImageData;
        const originalToBlob = HTMLCanvasElement.prototype.toBlob;

        CanvasRenderingContext2D.prototype.getImageData = function(sx, sy, sw, sh) {
          const imageData = originalGetImageData.apply(this, arguments);
          if (imageData.width > 0 && imageData.height > 0) {
            const x = Math.floor(Math.random() * imageData.width);
            const y = Math.floor(Math.random() * imageData.height);
            const idx = (y * imageData.width + x) * 4;
            imageData.data[idx] = (imageData.data[idx] + 1) % 256;
          }
          return imageData;
        };

        HTMLCanvasElement.prototype.toDataURL = function(type, encoderOptions) {
          const context = this.getContext('2d');
          if (context) {
            try {
              const imageData = originalGetImageData.call(context, 0, 0, this.width, this.height);
              if (imageData.width > 0 && imageData.height > 0) {
                const x = Math.floor(Math.random() * imageData.width);
                const y = Math.floor(Math.random() * imageData.height);
                const idx = (y * imageData.width + x) * 4;
                imageData.data[idx] = (imageData.data[idx] + 1) % 256;
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = this.width;
                tempCanvas.height = this.height;
                const tempCtx = tempCanvas.getContext('2d');
                tempCtx.putImageData(imageData, 0, 0);
                return originalToDataURL.apply(tempCanvas, [type, encoderOptions]);
              }
            } catch (e) { console.warn('[Fingerprint spoof] failed:', e); }
          }
          return originalToDataURL.apply(this, [type, encoderOptions]);
        };

        HTMLCanvasElement.prototype.toBlob = function(callback, type, encoderOptions) {
          const context = this.getContext('2d');
          if (context) {
            try {
              const imageData = originalGetImageData.call(context, 0, 0, this.width, this.height);
              if (imageData.width > 0 && imageData.height > 0) {
                const x = Math.floor(Math.random() * imageData.width);
                const y = Math.floor(Math.random() * imageData.height);
                const idx = (y * imageData.width + x) * 4;
                imageData.data[idx] = (imageData.data[idx] + 1) % 256;
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = this.width;
                tempCanvas.height = this.height;
                const tempCtx = tempCanvas.getContext('2d');
                tempCtx.putImageData(imageData, 0, 0);
                return originalToBlob.apply(tempCanvas, [callback, type, encoderOptions]);
              }
            } catch (e) { console.warn('[Fingerprint spoof] failed:', e); }
          }
          return originalToBlob.apply(this, [callback, type, encoderOptions]);
        };

        // 2. WebGL Fingerprinting Protection
        const spoofWebGL = (proto) => {
          if (!proto) return;
          const originalGetParameter = proto.getParameter;
          proto.getParameter = function(parameter) {
            if (parameter === 0x9245) { // UNMASKED_VENDOR_WEBGL
              return "Google Inc. (NVIDIA)";
            }
            if (parameter === 0x9246) { // UNMASKED_RENDERER_WEBGL
              return "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, vs_5_0 ps_5_0)";
            }
            return originalGetParameter.apply(this, arguments);
          };
        };
        if (window.WebGLRenderingContext) spoofWebGL(WebGLRenderingContext.prototype);
        if (window.WebGL2RenderingContext) spoofWebGL(WebGL2RenderingContext.prototype);

        // 3. Audio Fingerprinting Protection
        if (window.AudioBuffer) {
          const originalGetChannelData = AudioBuffer.prototype.getChannelData;
          AudioBuffer.prototype.getChannelData = function() {
            const data = originalGetChannelData.apply(this, arguments);
            for (let i = 0; i < Math.min(data.length, 100); i += 10) {
              data[i] += (Math.random() - 0.5) * 1e-7;
            }
            return data;
          };
        }

        // 4. Hardware and Screen Properties Spoofing
        try {
          const fakeConcurrency = navigator.hardwareConcurrency >= 8 ? 8 : 4;
          const fakeMemory = navigator.deviceMemory >= 8 ? 8 : 4;
          Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => fakeConcurrency });
          Object.defineProperty(navigator, 'deviceMemory', { get: () => fakeMemory });
          Object.defineProperty(navigator, 'languages', { get: () => navigator.languages.includes('en-US') ? navigator.languages : ['en-US', 'en'] });
          Object.defineProperty(navigator, 'platform', { get: () => navigator.platform.includes('Win') ? 'Win32' : 'MacIntel' });
        } catch (e) { console.warn('[Fingerprint spoof] failed:', e); }

        const screenProps = ['width', 'height', 'availWidth', 'availHeight'];
        screenProps.forEach(prop => {
          try {
            const original = screen[prop];
            Object.defineProperty(screen, prop, { get: () => original });
          } catch (e) { console.warn('[Fingerprint spoof] failed:', e); }
        });
        try {
          Object.defineProperty(screen, 'colorDepth', { get: () => 24 });
          Object.defineProperty(screen, 'pixelDepth', { get: () => 24 });
        } catch (e) { console.warn('[Fingerprint spoof] failed:', e); }

        console.log('[Privacy] Comprehensive Fingerprinting Protection Active');
      })();
    `;
    const s = document.createElement('script');
    s.textContent = script;
    (document.head || document.documentElement).appendChild(s);
    s.remove();
  } catch (err) {
    console.error('Failed to inject fingerprinting protection:', err);
  }
}

interface DetectedForm {
  action: string;
  usernameName: string;
  usernameId: string;
  passwordName: string;
  passwordId: string;
  isSignup: boolean;
}

interface FormSubmitPayload {
  action: string;
  origin: string;
  usernameName: string;
  usernameValue: string;
  passwordName: string;
  passwordValue: string;
  displayName: string;
  avatarUrl: string;
}

const bvPw = {
  detectPasswordForms(): DetectedForm[] {
    const forms: DetectedForm[] = [];
    const allForms = Array.from(document.querySelectorAll('form'));
    for (const form of allForms) {
      const pwInput = form.querySelector('input[type="password"]') as HTMLInputElement | null;
      if (!pwInput) continue;
      const usernameInput = form.querySelector(
        'input[type="text"]:not([role]), ' +
        'input[type="email"]:not([role]), ' +
        'input[type="tel"]:not([role]), ' +
        'input[name*="user" i]:not([role]), ' +
        'input[name*="login" i]:not([role]), ' +
        'input[name*="email" i]:not([role]), ' +
        'input[autocomplete="username"]:not([role]), ' +
        'input[autocomplete="email"]:not([role])',
      ) as HTMLInputElement | null;
      if (!usernameInput) continue;
      forms.push({
        action: form.action || window.location.href,
        usernameName: usernameInput.name || usernameInput.id,
        usernameId: usernameInput.id,
        passwordName: pwInput.name || pwInput.id,
        passwordId: pwInput.id,
        isSignup: form.querySelector('input[autocomplete="new-password"]') !== null,
      });
    }
    return forms;
  },

  fillCredentials(
    usernameValue: string,
    passwordValue: string,
    usernameElement: string,
    passwordElement: string,
  ): boolean {
    const el = (sel: string): HTMLInputElement | null => {
      const byName = document.querySelector<HTMLInputElement>(`[name="${CSS.escape(sel)}"]`);
      if (byName) return byName;
      const byId = document.getElementById(sel) as HTMLInputElement | null;
      return byId;
    };
    const u = el(usernameElement);
    const p = el(passwordElement);
    let filled = false;
    if (u) {
      u.value = usernameValue;
      u.dispatchEvent(new Event('input', { bubbles: true }));
      u.dispatchEvent(new Event('change', { bubbles: true }));
      filled = true;
    }
    if (p) {
      p.value = passwordValue;
      p.dispatchEvent(new Event('input', { bubbles: true }));
      p.dispatchEvent(new Event('change', { bubbles: true }));
      filled = true;
    }
    return filled;
  },

  fillGeneratedPassword(password: string, targetElement: string): boolean {
    const p = document.querySelector<HTMLInputElement>(
      `[type="password"]#${CSS.escape(targetElement)}, [type="password"][name="${CSS.escape(targetElement)}"]`,
    );
    if (p) {
      p.value = password;
      p.dispatchEvent(new Event('input', { bubbles: true }));
      p.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    return false;
  },

  listenForSubmissions(): void {
    document.addEventListener(
      'submit',
      (e: Event) => {
        const form = e.target as HTMLFormElement;
        const pwInput = form.querySelector('input[type="password"]') as HTMLInputElement | null;
        if (!pwInput || !pwInput.value) return;
        const usernameInput = form.querySelector(
          'input[type="text"]:not([role]), ' +
          'input[type="email"]:not([role]), ' +
          'input[name*="user" i]:not([role]), ' +
          'input[name*="login" i]:not([role])',
        ) as HTMLInputElement | null;
        if (!usernameInput || !usernameInput.value) return;
        const payload: FormSubmitPayload = {
          action: form.action || window.location.href,
          origin: window.location.origin,
          usernameName: usernameInput.name || usernameInput.id,
          usernameValue: usernameInput.value,
          passwordName: pwInput.name || pwInput.id,
          passwordValue: pwInput.value,
          displayName: window.location.hostname,
          avatarUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(window.location.hostname)}&sz=32`,
        };
        ipcRenderer.send('bv-pw:form-submitted', payload);
      },
      true,
    );
  },
};

// --- Media Controls API ---
const bvMedia = {
  _timer: null as ReturnType<typeof setInterval> | null,
  _lastState: '',
  _activeEl: null as HTMLMediaElement | null,

  _findActiveMedia(): HTMLMediaElement | null {
    if (this._activeEl
        && this._activeEl.isConnected
        && !this._activeEl.paused) {
      return this._activeEl;
    }
    const els = Array.from(document.querySelectorAll<HTMLMediaElement>('video, audio'));
    // Prefer the longest currently-playing element (skips short ad/preview clips)
    const playing = els.filter((el) => !el.paused && (el.duration || 0) > 1);
    if (playing.length > 0) {
      playing.sort((a, b) => (b.duration || 0) - (a.duration || 0));
      this._activeEl = playing[0];
      return this._activeEl;
    }
    // Fallback: longest element with any duration so the popup still shows metadata
    const withDur = els.filter((el) => (el.duration || 0) > 1);
    withDur.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    this._activeEl = withDur[0] || els[0] || null;
    return this._activeEl;
  },

  getMetadata() {
    const ms = (navigator as any).mediaSession;
    if (ms && ms.metadata) {
      const m = ms.metadata;
      const artwork = m.artwork && m.artwork.length > 0
        // Pick the largest available artwork for the popup
        ? [...m.artwork].sort((a: any, b: any) => {
            const sa = parseInt((a.sizes || '0x0').split('x')[0], 10) || 0;
            const sb = parseInt((b.sizes || '0x0').split('x')[0], 10) || 0;
            return sb - sa;
          })[0]
        : null;
      return {
        title: m.title || undefined,
        artist: m.artist || undefined,
        album: m.album || undefined,
        artworkUrl: artwork ? artwork.src : undefined,
      };
    }
    // Graceful fallback for sites that don't set MediaSession metadata.
    // Use document title + the page's largest poster/thumbnail as a guess.
    const el = this._findActiveMedia();
    const title = document.title || undefined;
    let artworkUrl: string | undefined;
    if (el && el.tagName === 'VIDEO') {
      const v = el as HTMLVideoElement;
      if (v.poster) artworkUrl = v.poster;
    }
    if (!artworkUrl) {
      const og = document.querySelector('meta[property="og:image"]') as HTMLMetaElement | null;
      if (og && og.content) artworkUrl = og.content;
    }
    return title || artworkUrl ? { title, artworkUrl } : null;
  },

  getPosition() {
    const el = this._findActiveMedia();
    if (!el) return null;
    if (!el.duration || isNaN(el.duration) || el.duration === Infinity) return null;
    return { currentTime: el.currentTime, duration: el.duration };
  },

  isPlaying() {
    const el = this._findActiveMedia();
    return !!(el && !el.paused && !el.ended);
  },

  isPiP() {
    const el = this._findActiveMedia();
    return !!(el && el.tagName === 'VIDEO' && (document as any).pictureInPictureElement === el);
  },

  performAction(action: string, seekTime?: number) {
    const el = this._findActiveMedia();
    if (!el && action !== 'pip') return;

    const SEEK_STEP = 10;
    switch (action) {
      case 'play':
        el!.play().catch(() => {});
        break;
      case 'pause':
        el!.pause();
        break;
      case 'previoustrack':
        // Many sites bind this via MediaSession; we mirror Chrome's behavior of
        // restarting the current track when the page hasn't registered a handler.
        try { (navigator as any).mediaSession?.actionHandler?.('previoustrack')?.(); } catch {}
        el!.currentTime = 0;
        break;
      case 'nexttrack':
        try { (navigator as any).mediaSession?.actionHandler?.('nexttrack')?.(); } catch {}
        el!.dispatchEvent(new CustomEvent('nexttrack'));
        break;
      case 'seekbackward':
        el!.currentTime = Math.max(0, el!.currentTime - SEEK_STEP);
        break;
      case 'seekforward':
        if (isFinite(el!.duration)) {
          el!.currentTime = Math.min(el!.duration, el!.currentTime + SEEK_STEP);
        } else {
          el!.currentTime = el!.currentTime + SEEK_STEP;
        }
        break;
      case 'stop':
        el!.pause();
        el!.currentTime = 0;
        break;
      case 'seekto':
        if (seekTime != null && isFinite(seekTime)) el!.currentTime = seekTime;
        break;
      case 'pip': {
        if (!el || el.tagName !== 'VIDEO') return;
        const vid = el as HTMLVideoElement;
        const doc = document as any;
        if (doc.pictureInPictureElement === vid) {
          doc.exitPictureInPicture?.().catch(() => {});
        } else if ((vid as any).requestPictureInPicture) {
          (vid as any).requestPictureInPicture().catch(() => {});
        }
        break;
      }
    }
    // Trigger an immediate state push so the UI reflects the action without waiting
    // for the next polling tick.
    setTimeout(() => bvMedia._pushState(true), 50);
  },

  _pushState(force: boolean) {
    const meta = bvMedia.getMetadata();
    const pos = bvMedia.getPosition();
    const playing = bvMedia.isPlaying();
    const pip = bvMedia.isPiP();
    const origin = window.location.host || window.location.hostname || '';
    const snapshot = JSON.stringify({ meta, pos, playing, pip, origin });
    if (!force && snapshot === bvMedia._lastState) return;
    bvMedia._lastState = snapshot;
    ipcRenderer.send('bv-media:state-changed', {
      metadata: meta,
      position: pos,
      playing,
      pictureInPicture: pip,
      origin,
    });
  },

  startPolling() {
    if (bvMedia._timer) return;
    bvMedia._pushState(true);
    bvMedia._timer = setInterval(() => bvMedia._pushState(false), 500);
  },

  stopPolling() {
    if (bvMedia._timer) {
      clearInterval(bvMedia._timer);
      bvMedia._timer = null;
      bvMedia._activeEl = null;
    }
  }
  };

  // --- Caret Browsing ---
  const bvCaret = {
  enabled: false,
  _caret: null as HTMLDivElement | null,

  init() {
    ipcRenderer.on('bv:set-caret-browsing', (_e, enabled: boolean) => {
      this.enabled = enabled;
      if (enabled) {
        this.enable();
      } else {
        this.disable();
      }
    });

    // Check initial state
    ipcRenderer.invoke(IPC.GetCaretBrowsing).then((enabled: boolean) => {
      if (enabled) {
        this.enabled = true;
        this.enable();
      }
    });
  },

  enable() {
    console.log('[Accessibility] Caret Browsing Enabled');
    document.addEventListener('keydown', this.handleKeyDown, true);
    this.showCaret();
  },

  disable() {
    console.log('[Accessibility] Caret Browsing Disabled');
    document.removeEventListener('keydown', this.handleKeyDown, true);
    this.hideCaret();
  },

  showCaret() {
    if (this._caret) return;
    this._caret = document.createElement('div');
    Object.assign(this._caret.style, {
      position: 'absolute',
      width: '1px',
      height: '1.2em',
      backgroundColor: '#1a73e8',
      zIndex: '999999',
      pointerEvents: 'none',
      transition: 'all 0.1s ease-out',
      boxShadow: '0 0 4px rgba(26, 115, 232, 0.5)',
    });
    document.body.appendChild(this._caret);

    // Initial position
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      this.updateCaretPosition();
    } else {
      // Start at top left of first text node
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const node = walker.nextNode();
      if (node) {
        const range = document.createRange();
        range.setStart(node, 0);
        range.collapse(true);
        selection?.removeAllRanges();
        selection?.addRange(range);
        this.updateCaretPosition();
      }
    }
  },

  hideCaret() {
    if (this._caret) {
      this._caret.remove();
      this._caret = null;
    }
  },

  updateCaretPosition() {
    if (!this._caret) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    const rects = range.getClientRects();
    const rect = rects.length > 0 ? rects[0] : range.getBoundingClientRect();

    if (rect) {
      this._caret.style.top = `${rect.top + window.scrollY}px`;
      this._caret.style.left = `${rect.left + window.scrollX}px`;
      this._caret.style.height = `${rect.height || 20}px`;

      // Ensure it's visible
      if (rect.top < 0 || rect.bottom > window.innerHeight) {
        this._caret.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  },

  handleKeyDown(e: KeyboardEvent) {
    if (!bvCaret.enabled) return;

    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
      return;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      // Let the native selection move, then update our caret
      setTimeout(() => bvCaret.updateCaretPosition(), 0);
    } else if (e.key === 'Enter') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const node = selection.anchorNode;
        let parent = node?.parentElement;
        while (parent && parent !== document.body) {
          if (parent.tagName === 'A' || parent.tagName === 'BUTTON' || parent.onclick) {
            (parent as HTMLElement).click();
            break;
          }
          parent = parent.parentElement;
        }
      }
    }
  }
};

contextBridge.exposeInMainWorld('bvPw', bvPw);

contextBridge.exposeInMainWorld('bvMedia', bvMedia);

// --- WebAuthn / Passkeys Bridge ---
contextBridge.exposeInMainWorld('__webauthn_bridge__', {
  create: (payload: any) => ipcRenderer.invoke(IPC.WebAuthnCreate, payload),
  get: (payload: any) => ipcRenderer.invoke(IPC.WebAuthnGet, payload),
});

// Autofill logic
const bvAutofill = {
  activeDropdown: null as HTMLDivElement | null,

  detectFieldType(input: HTMLInputElement): 'name' | 'company' | 'street' | 'city' | 'state' | 'zip' | 'country' | 'phone' | 'email' | 'cc-number' | 'cc-name' | 'cc-month' | 'cc-year' | 'cc-csc' | null {
    const autocomplete = (input.getAttribute('autocomplete') || '').toLowerCase();
    const name = (input.name || '').toLowerCase();
    const id = (input.id || '').toLowerCase();
    const placeholder = (input.placeholder || '').toLowerCase();

    // Credit Card fields
    if (autocomplete === 'cc-number' || name.includes('cardnumber') || id.includes('cardnumber') || name.includes('cc-num') || id.includes('cc-num') || name.includes('card-num') || id.includes('card-num') || placeholder.includes('card number')) {
      return 'cc-number';
    }
    if (autocomplete === 'cc-name' || name.includes('ccname') || id.includes('ccname') || name.includes('cardholder') || id.includes('cardholder') || name.includes('cc-owner') || id.includes('cc-owner')) {
      return 'cc-name';
    }
    if (autocomplete === 'cc-exp-month' || name.includes('ccmonth') || id.includes('ccmonth') || name.includes('expmonth') || id.includes('expmonth') || name.includes('exp-month') || id.includes('exp-month')) {
      return 'cc-month';
    }
    if (autocomplete === 'cc-exp-year' || name.includes('ccyear') || id.includes('ccyear') || name.includes('expyear') || id.includes('expyear') || name.includes('exp-year') || id.includes('exp-year')) {
      return 'cc-year';
    }
    if (autocomplete === 'cc-csc' || name.includes('cvc') || id.includes('cvc') || name.includes('cvv') || id.includes('cvv') || name.includes('csc') || id.includes('csc') || name.includes('securitycode') || id.includes('securitycode')) {
      return 'cc-csc';
    }

    // Address fields
    if (autocomplete === 'name' || name.includes('fname') || id.includes('fname') || name.includes('lname') || id.includes('lname') || name === 'name' || id === 'name' || name.includes('fullname') || id.includes('fullname')) {
      return 'name';
    }
    if (autocomplete === 'organization' || name.includes('company') || id.includes('company') || name.includes('org') || id.includes('org')) {
      return 'company';
    }
    if (autocomplete === 'street-address' || autocomplete === 'address-line1' || autocomplete === 'address-line2' || name.includes('address') || id.includes('address') || name.includes('addr') || id.includes('addr') || name.includes('street') || id.includes('street')) {
      return 'street';
    }
    if (autocomplete === 'address-level2' || name.includes('city') || id.includes('city')) {
      return 'city';
    }
    if (autocomplete === 'address-level1' || name.includes('state') || id.includes('state') || name.includes('region') || id.includes('region') || name.includes('province') || id.includes('province')) {
      return 'state';
    }
    if (autocomplete === 'postal-code' || name.includes('zip') || id.includes('zip') || name.includes('postal') || id.includes('postal') || name.includes('postcode') || id.includes('postcode')) {
      return 'zip';
    }
    if (autocomplete === 'country' || name.includes('country') || id.includes('country')) {
      return 'country';
    }
    if (autocomplete === 'tel' || name.includes('phone') || id.includes('phone') || name.includes('tel') || id.includes('tel') || name.includes('mobile') || id.includes('mobile')) {
      return 'phone';
    }
    if (autocomplete === 'email' || name.includes('email') || id.includes('email')) {
      return 'email';
    }

    return null;
  },

  findFormFields(input: HTMLInputElement) {
    const container = input.form || document.body;
    const inputs = Array.from(container.querySelectorAll('input, select'));
    const fields: Record<string, HTMLInputElement | HTMLSelectElement> = {};
    for (const el of inputs) {
      const inp = el as HTMLInputElement | HTMLSelectElement;
      if (inp.tagName === 'INPUT') {
        const type = this.detectFieldType(inp as HTMLInputElement);
        if (type) {
          fields[type] = inp;
        }
      }
    }
    return fields;
  },

  async showSuggestions(input: HTMLInputElement, type: string) {
    this.removeDropdown();

    const isCard = type.startsWith('cc-');
    let items: any[] = [];
    if (isCard) {
      items = await ipcRenderer.invoke('autofill:get-payment-methods');
    } else {
      items = await ipcRenderer.invoke('autofill:get-addresses');
    }

    if (!items || items.length === 0) return;

    const rect = input.getBoundingClientRect();
    const dropdown = document.createElement('div');
    dropdown.className = 'autofill-suggestions-dropdown';
    Object.assign(dropdown.style, {
      position: 'absolute',
      top: `${rect.bottom + window.scrollY}px`,
      left: `${rect.left + window.scrollX}px`,
      width: `${Math.max(rect.width, 220)}px`,
      backgroundColor: '#ffffff',
      border: '1px solid #e2e8f0',
      borderRadius: '8px',
      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
      zIndex: '999999',
      maxHeight: '200px',
      overflowY: 'auto',
      fontFamily: 'system-ui, sans-serif',
      fontSize: '13px',
      padding: '4px 0',
      color: '#1a202c',
    });

    // Dark mode detection
    const isDarkMode = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (isDarkMode) {
      dropdown.style.backgroundColor = '#1e293b';
      dropdown.style.borderColor = '#334155';
      dropdown.style.color = '#f8fafc';
    }

    for (const item of items) {
      const el = document.createElement('div');
      Object.assign(el.style, {
        padding: '8px 12px',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
        borderBottom: '1px solid #f1f5f9',
      });
      if (isDarkMode) {
        el.style.borderBottomColor = '#334155';
      }

      if (isCard) {
        const title = document.createElement('div');
        title.style.fontWeight = '500';
        title.textContent = item.nickname || item.cardholderName;
        const sub = document.createElement('div');
        sub.style.fontSize = '11px';
        sub.style.color = '#64748b';
        sub.textContent = item.cardNumber;
        el.appendChild(title);
        el.appendChild(sub);
      } else {
        const title = document.createElement('div');
        title.style.fontWeight = '500';
        title.textContent = item.fullName;
        const sub = document.createElement('div');
        sub.style.fontSize = '11px';
        sub.style.color = '#64748b';
        sub.textContent = item.streetAddress;
        el.appendChild(title);
        el.appendChild(sub);
      }

      el.addEventListener('mouseenter', () => {
        el.style.backgroundColor = isDarkMode ? '#334155' : '#f1f5f9';
      });
      el.addEventListener('mouseleave', () => {
        el.style.backgroundColor = 'transparent';
      });

      el.addEventListener('mousedown', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.removeDropdown();

        // Autofill form
        const formFields = this.findFormFields(input);
        if (isCard) {
          const decrypted = await ipcRenderer.invoke('autofill:get-decrypted-payment', item.id);
          if (decrypted) {
            this.fillValue(formFields['cc-number'], decrypted.realCardNumber);
            this.fillValue(formFields['cc-name'], decrypted.cardholderName);
            this.fillValue(formFields['cc-month'], String(decrypted.expirationMonth));
            this.fillValue(formFields['cc-year'], String(decrypted.expirationYear));
            this.fillValue(formFields['cc-csc'], decrypted.realCvc);
          }
        } else {
          this.fillValue(formFields['name'], item.fullName);
          this.fillValue(formFields['company'], item.company);
          this.fillValue(formFields['street'], item.streetAddress);
          this.fillValue(formFields['city'], item.city);
          this.fillValue(formFields['state'], item.state);
          this.fillValue(formFields['zip'], item.zipCode);
          this.fillValue(formFields['country'], item.country);
          this.fillValue(formFields['phone'], item.phone);
          this.fillValue(formFields['email'], item.email);
        }
      });

      dropdown.appendChild(el);
    }

    document.body.appendChild(dropdown);
    this.activeDropdown = dropdown;
  },

  fillValue(inp: HTMLInputElement | HTMLSelectElement | undefined, value: string) {
    if (!inp) return;
    inp.value = value;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  },

  removeDropdown() {
    if (this.activeDropdown) {
      this.activeDropdown.remove();
      this.activeDropdown = null;
    }
  },

  listenForAutofill() {
    document.addEventListener('focusin', (e) => {
      const target = e.target as HTMLInputElement;
      if (target && target.tagName === 'INPUT') {
        const type = this.detectFieldType(target);
        if (type) {
          this.showSuggestions(target, type);
        } else {
          this.removeDropdown();
        }
      } else {
        this.removeDropdown();
      }
    });

    document.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (this.activeDropdown && !this.activeDropdown.contains(target)) {
        if (target.tagName === 'INPUT') {
          const type = this.detectFieldType(target as HTMLInputElement);
          if (!type) {
            this.removeDropdown();
          }
        } else {
          this.removeDropdown();
        }
      }
    });

    document.addEventListener('scroll', () => {
      this.removeDropdown();
    }, true);

    document.addEventListener('submit', (e) => {
      const form = e.target as HTMLFormElement;
      const inputs = Array.from(form.querySelectorAll('input'));
      const addressData: any = {};
      const cardData: any = {};
      
      let hasAddress = false;
      let hasCard = false;

      for (const inp of inputs) {
        const type = this.detectFieldType(inp);
        if (type) {
          if (type.startsWith('cc-')) {
            hasCard = true;
            if (type === 'cc-number') cardData.realCardNumber = inp.value;
            if (type === 'cc-name') cardData.cardholderName = inp.value;
            if (type === 'cc-month') cardData.expirationMonth = parseInt(inp.value, 10);
            if (type === 'cc-year') cardData.expirationYear = parseInt(inp.value, 10);
            if (type === 'cc-csc') cardData.realCvc = inp.value;
          } else {
            hasAddress = true;
            if (type === 'name') addressData.fullName = inp.value;
            if (type === 'company') addressData.company = inp.value;
            if (type === 'street') addressData.streetAddress = inp.value;
            if (type === 'city') addressData.city = inp.value;
            if (type === 'state') addressData.state = inp.value;
            if (type === 'zip') addressData.zipCode = inp.value;
            if (type === 'country') addressData.country = inp.value;
            if (type === 'phone') addressData.phone = inp.value;
            if (type === 'email') addressData.email = inp.value;
          }
        }
      }

      // Check if data is valid and trigger prompts
      if (hasCard && cardData.realCardNumber && cardData.realCardNumber.length >= 12) {
        ipcRenderer.send('autofill:form-submitted', {
          type: 'payment',
          data: {
            cardholderName: cardData.cardholderName || '',
            realCardNumber: cardData.realCardNumber,
            expirationMonth: cardData.expirationMonth || 12,
            expirationYear: cardData.expirationYear || 2030,
            realCvc: cardData.realCvc || '',
            nickname: 'New Card',
          }
        });
      } else if (hasAddress && addressData.fullName && addressData.streetAddress) {
        ipcRenderer.send('autofill:form-submitted', {
          type: 'address',
          data: {
            fullName: addressData.fullName,
            company: addressData.company || '',
            streetAddress: addressData.streetAddress,
            city: addressData.city || '',
            state: addressData.state || '',
            zipCode: addressData.zipCode || '',
            country: addressData.country || '',
            phone: addressData.phone || '',
            email: addressData.email || '',
          }
        });
      }
    }, true);
  }
};

// Inject WebAuthn monkey-patch
const injectWebAuthnPatch = () => {
  try {
    const scriptText = `
      (function() {
        if (navigator.credentials) {
          const origCreate = navigator.credentials.create;
          const origGet = navigator.credentials.get;

          function arrayBufferToBase64url(buffer) {
            const bytes = new Uint8Array(buffer);
            let binary = '';
            for (let i = 0; i < bytes.byteLength; i++) {
              binary += String.fromCharCode(bytes[i]);
            }
            return btoa(binary).replace(/=/g, '').replace(/\\+/g, '-').replace(/\\//g, '_');
          }

          function base64urlToArrayBuffer(base64url) {
            const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
            const binary = atob(base64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            return bytes.buffer;
          }

          navigator.credentials.create = async function(options) {
            if (options && options.publicKey) {
              const pubKey = options.publicKey;
              const rpId = pubKey.rp.id || window.location.hostname;
              
              let userId = '';
              if (pubKey.user && pubKey.user.id) {
                userId = arrayBufferToBase64url(pubKey.user.id);
              }
              
              const userName = (pubKey.user && pubKey.user.name) || '';
              const userDisplayName = (pubKey.user && pubKey.user.displayName) || '';
              const challenge = arrayBufferToBase64url(pubKey.challenge);

              // Detect requested algorithm (prefer ES256 (-7), then RS256 (-257))
              let alg = -7;
              if (pubKey.pubKeyCredParams && Array.isArray(pubKey.pubKeyCredParams)) {
                const algs = pubKey.pubKeyCredParams.map(p => p.alg);
                if (algs.includes(-7)) {
                  alg = -7;
                } else if (algs.includes(-257)) {
                  alg = -257;
                } else if (algs.length > 0) {
                  alg = algs[0];
                }
              }

              const res = await window.__webauthn_bridge__.create({
                rpId,
                userId,
                userName,
                userDisplayName,
                challenge,
                alg,
              });

              if (res && res.status === 'use-native') {
                return origCreate.call(navigator.credentials, options);
              }

              if (res && res.status === 'ok') {
                const credentialIdBytes = base64urlToArrayBuffer(res.credentialId);
                const attestationBytes = base64urlToArrayBuffer(res.attestationObject);
                
                const clientDataObj = {
                  type: 'webauthn.create',
                  challenge: challenge,
                  origin: window.location.origin,
                  crossOrigin: false
                };
                const clientDataJSONBytes = new TextEncoder().encode(JSON.stringify(clientDataObj));

                return {
                  id: res.credentialId,
                  rawId: credentialIdBytes,
                  type: 'public-key',
                  response: {
                    clientDataJSON: clientDataJSONBytes.buffer,
                    attestationObject: attestationBytes,
                    getTransports: () => ['internal'],
                    getAuthenticatorData: () => new ArrayBuffer(0),
                    getPublicKey: () => new ArrayBuffer(0),
                    getPublicKeyAlgorithm: () => res.algorithm || -7,
                  },
                  getClientExtensionResults: () => ({})
                };
              } else {
                throw new DOMException('User cancelled or credential creation failed', 'NotAllowedError');
              }
            }
            return origCreate.call(this, options);
          };

          navigator.credentials.get = async function(options) {
            if (options && options.publicKey) {
              const pubKey = options.publicKey;
              const rpId = pubKey.rpId || window.location.hostname;
              const credentialIds = pubKey.allowCredentials
                ? pubKey.allowCredentials.map(c => arrayBufferToBase64url(c.id))
                : [];

              const challenge = arrayBufferToBase64url(pubKey.challenge);
              const clientDataObj = {
                type: 'webauthn.get',
                challenge: challenge,
                origin: window.location.origin,
                crossOrigin: false
              };
              const clientDataJSONStr = JSON.stringify(clientDataObj);
              const clientDataJSONBase64url = btoa(clientDataJSONStr).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

              const res = await window.__webauthn_bridge__.get({
                rpId,
                challenge,
                credentialIds,
                clientDataJSON: clientDataJSONBase64url,
              });

              if (res && res.status === 'use-native') {
                return origGet.call(navigator.credentials, options);
              }

              if (res && res.status === 'ok') {
                const credentialIdBytes = base64urlToArrayBuffer(res.credentialId);
                const authDataBytes = base64urlToArrayBuffer(res.authenticatorData);
                const sigBytes = base64urlToArrayBuffer(res.signature);
                const userHandleBytes = res.userHandle
                  ? base64urlToArrayBuffer(res.userHandle)
                  : new ArrayBuffer(0);

                const clientDataJSONBytes = new TextEncoder().encode(clientDataJSONStr);

                return {
                  id: res.credentialId,
                  rawId: credentialIdBytes,
                  type: 'public-key',
                  response: {
                    clientDataJSON: clientDataJSONBytes.buffer,
                    authenticatorData: authDataBytes,
                    signature: sigBytes,
                    userHandle: userHandleBytes,
                  },
                  getClientExtensionResults: () => ({})
                };
              } else {
                throw new DOMException('User cancelled or assertion verification failed', 'NotAllowedError');
              }
            }
            return origGet.call(this, options);
          };
          console.log('[WebAuthn] Resident key monkey-patch active');
        }
      })();
    `;
    const s = document.createElement('script');
    s.textContent = scriptText;
    (document.head || document.documentElement).appendChild(s);
    s.remove();
  } catch (err) {
    console.error('Failed to inject WebAuthn patch:', err);
  }
};

// --- Secure credential fill via IPC (avoids executeJavaScript string injection) ---
ipcRenderer.on('bv-pw:fill-credentials', (_e, data: {
  usernameValue: string;
  passwordValue: string;
  usernameElement: string;
  passwordElement: string;
}) => {
  bvPw.fillCredentials(data.usernameValue, data.passwordValue, data.usernameElement, data.passwordElement);
});

document.addEventListener('DOMContentLoaded', () => {
  ipcRenderer.send('bv-pw:ready', { origin: window.location.origin });
  bvPw.listenForSubmissions();
  bvAutofill.listenForAutofill();
  bvCaret.init();
  injectWebAuthnPatch();
});

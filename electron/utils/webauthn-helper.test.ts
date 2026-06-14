import { describe, it, expect } from 'vitest';
import { generateWebAuthnKeys, makeAttestationObject, makeAssertionSignature } from './webauthn-helper';

describe('webauthn-helper', () => {
  it('generates credentials and EC keys', () => {
    const keys = generateWebAuthnKeys();
    expect(keys.credentialId).toBeDefined();
    expect(keys.publicKeyPem).toContain('PUBLIC KEY');
    expect(keys.privateKeyPem).toContain('PRIVATE KEY');
    expect(keys.publicKeyCose).toBeDefined();
    expect(keys.publicKeyCose.length).toBeGreaterThan(60);
  });

  it('compiles a valid CBOR attestation object', () => {
    const keys = generateWebAuthnKeys();
    const attObj = makeAttestationObject('test.com', keys.credentialId, keys.publicKeyCose);
    expect(attObj).toBeDefined();
    expect(attObj.length).toBeGreaterThan(100);
    // CBOR Map prefix checks: map of 3 items (0xa3)
    expect(attObj[0]).toBe(0xa3);
  });

  it('generates assertion signatures', () => {
    const keys = generateWebAuthnKeys();
    const clientDataJSON = Buffer.from(JSON.stringify({
      type: 'webauthn.get',
      challenge: 'abcd',
      origin: 'https://test.com',
    })).toString('base64url');
    
    const assert = makeAssertionSignature('test.com', keys.privateKeyPem, clientDataJSON, 1);
    expect(assert.authenticatorData).toBeDefined();
    expect(assert.signature).toBeDefined();
  });

  it('generates credentials and RSA keys', () => {
    const keys = generateWebAuthnKeys(-257);
    expect(keys.credentialId).toBeDefined();
    expect(keys.publicKeyPem).toContain('PUBLIC KEY');
    expect(keys.privateKeyPem).toContain('PRIVATE KEY');
    expect(keys.publicKeyCose).toBeDefined();
    expect(keys.publicKeyCose.length).toBeGreaterThan(260);
    expect(keys.algorithm).toBe(-257);
  });

  it('generates assertion signatures for RSA keys', () => {
    const keys = generateWebAuthnKeys(-257);
    const clientDataJSON = Buffer.from(JSON.stringify({
      type: 'webauthn.get',
      challenge: 'abcd',
      origin: 'https://test.com',
    })).toString('base64url');
    
    const assert = makeAssertionSignature('test.com', keys.privateKeyPem, clientDataJSON, 1);
    expect(assert.authenticatorData).toBeDefined();
    expect(assert.signature).toBeDefined();
  });
});

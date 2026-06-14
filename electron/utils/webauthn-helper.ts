import crypto from 'node:crypto';

export interface WebAuthnRegistrationResult {
  attestationObject: string; // base64url
  clientDataJSON: string; // base64url
}

export function generateRsaWebAuthnKeys(): {
  credentialId: string;
  publicKeyPem: string;
  privateKeyPem: string;
  publicKeyCose: Buffer;
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });

  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  const credentialId = crypto.randomBytes(32).toString('base64url');

  // Export as JWK to get modulus (n) and exponent (e)
  const jwk = publicKey.export({ format: 'jwk' }) as { n: string; e: string };
  const modulusBytes = Buffer.from(jwk.n, 'base64');
  const exponentBytes = Buffer.from(jwk.e, 'base64');

  // COSE Key representation for RS256:
  // 1 (kty) = 3 (RSA)
  // 3 (alg) = -257 (RS256) (represented in CBOR as 0x39, 0x01, 0x00 since -1 - 256 = -257)
  // -1 (n) = modulusBytes
  // -2 (e) = exponentBytes
  // Map of 4 pairs -> 0xa4
  const publicKeyCose = Buffer.concat([
    Buffer.from([
      0xa4,
      0x01, 0x03, // kty: 3 (RSA)
      0x03, 0x39, 0x01, 0x00, // alg: -257 (RS256)
      0x20, 0x59, 0x01, 0x00 // key -1 (n): byte string with length 256 (0x0100)
    ]),
    modulusBytes,
    Buffer.from([
      0x21, // key -2 (e)
      0x40 + exponentBytes.length // byte string header
    ]),
    exponentBytes
  ]);

  return {
    credentialId,
    publicKeyPem,
    privateKeyPem,
    publicKeyCose,
  };
}

export function generateWebAuthnKeys(alg = -7): {
  credentialId: string;
  publicKeyPem: string;
  privateKeyPem: string;
  publicKeyCose: Buffer;
  algorithm: number;
} {
  if (alg === -257) {
    const keys = generateRsaWebAuthnKeys();
    return { ...keys, algorithm: -257 };
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });

  const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
  const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  const credentialId = crypto.randomBytes(32).toString('base64url');

  // Export as JWK to retrieve raw x and y coordinates
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  const xBytes = Buffer.from(jwk.x, 'base64');
  const yBytes = Buffer.from(jwk.y, 'base64');

  // COSE Key representation for ES256 (P-256):
  // 1: kty = 2 (EC2)
  // 3: alg = -7 (ES256)
  // -1: crv = 1 (P-256)
  // -2: x-coordinate (32 bytes)
  // -3: y-coordinate (32 bytes)
  const publicKeyCose = Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 32]),
    xBytes,
    Buffer.from([0x22, 0x58, 32]),
    yBytes,
  ]);

  return {
    credentialId,
    publicKeyPem,
    privateKeyPem,
    publicKeyCose,
    algorithm: -7,
  };
}

export function makeAttestationObject(
  rpId: string,
  credentialId: string,
  publicKeyCose: Buffer
): Buffer {
  const rpIdHash = crypto.createHash('sha256').update(rpId).digest();
  
  // flags: UP (0x01) | UV (0x04) | AT (0x40) = 0x45
  const flags = 0x45;
  const signCountBuf = Buffer.alloc(4);
  signCountBuf.writeUInt32BE(0, 0);

  const aaguid = Buffer.alloc(16); // zero AAGUID
  const credIdBytes = Buffer.from(credentialId, 'base64url');
  
  const idLenBuf = Buffer.alloc(2);
  idLenBuf.writeUInt16BE(credIdBytes.length, 0);

  // Construct authData
  const authData = Buffer.concat([
    rpIdHash,
    Buffer.from([flags]),
    signCountBuf,
    aaguid,
    idLenBuf,
    credIdBytes,
    publicKeyCose,
  ]);

  // Construct CBOR map with 3 keys: fmt, attStmt, authData
  // fmt: "none"
  // attStmt: {}
  // authData: authData byte string
  const attestationObject = Buffer.concat([
    Buffer.from([0xa3]), // Map of 3 items
    Buffer.from([0x63]), Buffer.from('fmt', 'ascii'), // key: "fmt"
    Buffer.from([0x64]), Buffer.from('none', 'ascii'), // value: "none"
    Buffer.from([0x67]), Buffer.from('attStmt', 'ascii'), // key: "attStmt"
    Buffer.from([0xa0]), // value: empty map {}
    Buffer.from([0x68]), Buffer.from('authData', 'ascii'), // key: "authData"
    authData.length < 256
      ? Buffer.from([0x58, authData.length]) // 1-byte length header
      : Buffer.from([0x59, (authData.length >> 8) & 0xff, authData.length & 0xff]), // 2-byte length header
    authData,
  ]);

  return attestationObject;
}

export function makeAssertionSignature(
  rpId: string,
  privateKeyPem: string,
  clientDataJSON: string,
  timesUsed: number
): {
  authenticatorData: string; // base64url
  signature: string; // base64url
} {
  const rpIdHash = crypto.createHash('sha256').update(rpId).digest();
  // flags: UP (0x01) | UV (0x04) = 0x05
  const flags = 0x05;
  const signCountBuf = Buffer.alloc(4);
  signCountBuf.writeUInt32BE(timesUsed, 0);

  const authenticatorData = Buffer.concat([
    rpIdHash,
    Buffer.from([flags]),
    signCountBuf,
  ]);

  const clientDataHash = crypto.createHash('sha256').update(Buffer.from(clientDataJSON, 'base64url')).digest();
  const signatureInput = Buffer.concat([authenticatorData, clientDataHash]);

  const sign = crypto.createSign('SHA256');
  sign.update(signatureInput);
  const signatureDer = sign.sign(privateKeyPem);

  return {
    authenticatorData: authenticatorData.toString('base64url'),
    signature: signatureDer.toString('base64url'),
  };
}

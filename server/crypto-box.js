import crypto from 'node:crypto';

const RSA_OAEP_PADDING = crypto.constants.RSA_PKCS1_OAEP_PADDING;

/**
 * Per-process key pair used to seal sensitive payloads (credentials, QR token)
 * in the browser. RSA-OAEP (SHA-256) wraps a random AES-256-GCM key that
 * encrypts the JSON body. TLS protects the whole exchange; this extra layer
 * hides the secrets from a TLS-terminating proxy or tunnel too.
 */
export function createCryptoBox() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });

  return {
    getPublicKey() {
      return { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RSA-OAEP-256', ext: true, key_ops: ['encrypt'] };
    },
    decrypt(envelope) {
      if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
        throw new Error('invalid_envelope');
      }
      const { key, iv, data } = envelope;
      if (typeof key !== 'string' || typeof iv !== 'string' || typeof data !== 'string') {
        throw new Error('invalid_envelope');
      }
      const wrappedKey = Buffer.from(key, 'base64');
      const ivBytes = Buffer.from(iv, 'base64');
      const cipherBytes = Buffer.from(data, 'base64');
      if (ivBytes.length !== 12 || cipherBytes.length < 17 || wrappedKey.length === 0 || wrappedKey.length > 512) {
        throw new Error('invalid_envelope');
      }
      const aesKey = crypto.privateDecrypt(
        { key: privateKey, padding: RSA_OAEP_PADDING, oaepHash: 'sha256' },
        wrappedKey,
      );
      if (aesKey.length !== 32) throw new Error('invalid_envelope');
      const tag = cipherBytes.subarray(cipherBytes.length - 16);
      const body = cipherBytes.subarray(0, cipherBytes.length - 16);
      const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, ivBytes);
      decipher.setAuthTag(tag);
      const plain = Buffer.concat([decipher.update(body), decipher.final()]);
      const value = JSON.parse(plain.toString('utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_payload');
      return value;
    },
  };
}

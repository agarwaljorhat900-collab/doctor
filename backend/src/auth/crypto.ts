import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;

/**
 * Hash a plaintext password using scrypt with a unique 16-byte random salt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored `salt:hash` string in constant time.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Generate a cryptographically random 6-digit numeric OTP.
 */
export function generateOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Hash a session token or OTP code using SHA-256 before storing/comparing.
 */
export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Generate an opaque, URL-safe session token.
 */
export function generateSessionToken(): string {
  return `cura_${crypto.randomBytes(32).toString('hex')}`;
}

const AES_KEY = crypto
  .createHash('sha256')
  .update(process.env.ENCRYPTION_MASTER_KEY || 'curaos-dev-aes256-master-key-change-in-prod')
  .digest();

/**
 * Encrypt sensitive text or file buffers using AES-256-GCM (End-to-End & File Encryption).
 */
export function encryptAes256Gcm(plaintext: string): {
  iv: string;
  authTag: string;
  ciphertext: string;
  algorithm: 'AES-256-GCM';
} {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    iv: iv.toString('hex'),
    authTag: cipher.getAuthTag().toString('hex'),
    ciphertext: encrypted.toString('base64'),
    algorithm: 'AES-256-GCM',
  };
}

/**
 * Decrypt AES-256-GCM encrypted payload.
 */
export function decryptAes256Gcm(payload: {
  iv: string;
  authTag: string;
  ciphertext: string;
}): string {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    AES_KEY,
    Buffer.from(payload.iv, 'hex')
  );
  decipher.setAuthTag(Buffer.from(payload.authTag, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

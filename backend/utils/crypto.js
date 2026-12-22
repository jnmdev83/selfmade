import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const SCRYPT_KEYLEN = 64;

/**
 * Hashes a plain-text password using Node crypto.scrypt and a 16-byte random salt.
 * @param {string} password
 * @returns {Promise<string>}
 */
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(password, salt, SCRYPT_KEYLEN);
  return `${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Verifies a plain-text password against a stored scrypt salt:hash string.
 * @param {string} password
 * @param {string} storedHash
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) {
    return false;
  }
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedKey = await scryptAsync(password, salt, keyBuf.length);
  if (derivedKey.length !== keyBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedKey, keyBuf);
}

/**
 * Produces a hex SHA-256 digest of a token or string.
 * @param {string} value
 * @returns {string}
 */
export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Generates a cryptographically strong URL-safe random token.
 * @param {number} [bytes=32]
 * @returns {string}
 */
export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Computes an HMAC-SHA256 signature for local signed file URLs.
 * @param {string} payload
 * @param {string} secret
 * @returns {string}
 */
export function signHmac(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

/**
 * Constant-time verification of an HMAC-SHA256 signature.
 * @param {string} payload
 * @param {string} signature
 * @param {string} secret
 * @returns {boolean}
 */
export function verifyHmac(payload, signature, secret) {
  if (!signature) return false;
  const expected = signHmac(payload, secret);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(String(signature), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

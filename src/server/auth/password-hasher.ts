import "server-only";
import bcrypt from "bcryptjs";

/**
 * Bcrypt silently truncates input beyond 72 UTF-8 bytes.
 * Per Gate B security requirements, we explicitly measure UTF-8 byte length
 * and reject passwords exceeding 72 bytes rather than silently truncating them.
 */
export const BCRYPT_MAX_UTF8_BYTES = 72;
export const DEFAULT_BCRYPT_COST = 12;

export class PasswordPolicyError extends Error {
  public readonly code = "PASSWORD_POLICY_VIOLATION";

  constructor(message: string) {
    super(message);
    this.name = "PasswordPolicyError";
  }
}

export interface PasswordHasher {
  readonly schemeId: string;
  hash(plainPassword: string): Promise<string>;
  verify(plainPassword: string, encodedHash: string): Promise<boolean>;
  needsRehash(encodedHash: string): boolean;
}

export function getUtf8ByteLength(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

export function assertPasswordByteLength(plainPassword: string): void {
  const bytes = getUtf8ByteLength(plainPassword);
  if (bytes === 0) {
    throw new PasswordPolicyError("Password cannot be empty.");
  }
  if (bytes > BCRYPT_MAX_UTF8_BYTES) {
    throw new PasswordPolicyError(
      `Password exceeds maximum supported length of ${BCRYPT_MAX_UTF8_BYTES} UTF-8 bytes.`,
    );
  }
}

const BCRYPT_PREFIX = "v1:bcrypt:";

/**
 * Precomputed valid bcrypt hash (cost 12) for an unguessable random string,
 * used to equalize timing when a login email does not exist.
 */
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKxGhu6pL9M6pJ7f5r8g2Y2H2K4qM9L6v8cW.";

export class VersionedBcryptPasswordHasher implements PasswordHasher {
  public readonly schemeId = "v1:bcrypt";
  private readonly cost: number;

  constructor(cost: number = DEFAULT_BCRYPT_COST) {
    if (!Number.isInteger(cost) || cost < 4 || cost > 15) {
      throw new RangeError("Bcrypt cost factor must be an integer between 4 and 15.");
    }
    this.cost = cost;
  }

  async hash(plainPassword: string): Promise<string> {
    assertPasswordByteLength(plainPassword);
    const rawHash = await bcrypt.hash(plainPassword, this.cost);
    return `${BCRYPT_PREFIX}${rawHash}`;
  }

  async verify(plainPassword: string, encodedHash: string): Promise<boolean> {
    // Reject inputs > 72 UTF-8 bytes explicitly so truncation collisions can never succeed.
    if (getUtf8ByteLength(plainPassword) > BCRYPT_MAX_UTF8_BYTES) {
      return false;
    }
    if (!encodedHash.startsWith(BCRYPT_PREFIX)) {
      return false;
    }
    const rawHash = encodedHash.slice(BCRYPT_PREFIX.length);
    if (!rawHash.startsWith("$2a$") && !rawHash.startsWith("$2b$")) {
      return false;
    }
    return bcrypt.compare(plainPassword, rawHash);
  }

  async verifyDummy(plainPassword: string): Promise<void> {
    const candidate =
      getUtf8ByteLength(plainPassword) <= BCRYPT_MAX_UTF8_BYTES
        ? plainPassword
        : "dummy-password-fallback";
    await bcrypt.compare(candidate, DUMMY_BCRYPT_HASH);
  }

  needsRehash(encodedHash: string): boolean {
    if (!encodedHash.startsWith(BCRYPT_PREFIX)) {
      return true;
    }
    const rawHash = encodedHash.slice(BCRYPT_PREFIX.length);
    const match = /^\$2[ab]\$(\d{2})\$/.exec(rawHash);
    if (!match || !match[1]) {
      return true;
    }
    const hashCost = Number.parseInt(match[1], 10);
    return hashCost !== this.cost;
  }
}

export const defaultPasswordHasher = new VersionedBcryptPasswordHasher(
  DEFAULT_BCRYPT_COST,
);

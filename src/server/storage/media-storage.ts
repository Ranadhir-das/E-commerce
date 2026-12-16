import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { getServerEnv } from "@/config/env";
import { DomainError } from "@/server/services/domain-errors";

/**
 * Strict storage key format generated exclusively by the server:
 * `YYYY/MM/<uuid-v4>.webp`
 * Eliminates arbitrary filenames, subdirectories, null bytes, and `..` path traversal.
 */
export const SAFE_MEDIA_STORAGE_KEY_REGEX =
  /^(20\d{2})\/(0[1-9]|1[0-2])\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/;

export function assertValidStorageKey(storageKey: string): string {
  const normalized = storageKey.trim();
  if (
    !SAFE_MEDIA_STORAGE_KEY_REGEX.test(normalized) ||
    normalized.includes("..") ||
    normalized.includes("\\") ||
    normalized.includes("\0")
  ) {
    throw new DomainError(400, "INVALID_MEDIA_KEY", "Invalid media asset path.");
  }
  return normalized;
}

export interface MediaStorageAdapter {
  readonly driver: "local" | "s3";
  put(storageKey: string, buffer: Buffer): Promise<void>;
  get(storageKey: string): Promise<Buffer | null>;
  delete(storageKey: string): Promise<void>;
}

/**
 * Persistent local filesystem storage adapter rooted strictly inside `MEDIA_LOCAL_DIR`
 * (outside `.next` build output and outside `public/` so uploads are served exclusively
 * through the validated `/api/v1/media/[...path]` route with `X-Content-Type-Options: nosniff`).
 */
export class LocalDiskMediaStorageAdapter implements MediaStorageAdapter {
  public readonly driver = "local" as const;
  private readonly baseDirOverride?: string;

  constructor(baseDir?: string) {
    this.baseDirOverride = baseDir;
  }

  private resolveBaseDir(): string {
    const raw = this.baseDirOverride ?? getServerEnv().MEDIA_LOCAL_DIR;
    return path.resolve(/*turbopackIgnore: true*/ process.cwd(), raw);
  }

  private resolveSafeAbsolutePath(storageKey: string): string {
    const safeKey = assertValidStorageKey(storageKey);
    const rootDir = this.resolveBaseDir();
    const targetPath = path.resolve(rootDir, safeKey);
    const relative = path.relative(rootDir, targetPath);

    if (
      relative.startsWith("..") ||
      path.isAbsolute(relative) ||
      relative.includes("..")
    ) {
      throw new DomainError(
        400,
        "PATH_TRAVERSAL_BLOCKED",
        "Media storage path resolved outside permitted upload directory.",
      );
    }

    return targetPath;
  }

  async put(storageKey: string, buffer: Buffer): Promise<void> {
    const absPath = this.resolveSafeAbsolutePath(storageKey);
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    await fs.writeFile(absPath, buffer, { mode: 0o644 });
  }

  async get(storageKey: string): Promise<Buffer | null> {
    const absPath = this.resolveSafeAbsolutePath(storageKey);
    try {
      return await fs.readFile(absPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async delete(storageKey: string): Promise<void> {
    const absPath = this.resolveSafeAbsolutePath(storageKey);
    try {
      await fs.unlink(absPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return;
      }
      throw error;
    }
  }
}

export const defaultMediaStorageAdapter = new LocalDiskMediaStorageAdapter();

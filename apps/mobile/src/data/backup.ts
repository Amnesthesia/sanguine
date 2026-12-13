// Encrypted backup file: an export bundle sealed with the backup.v1 format (PLAN.md §6.3). Upload to iCloud/Drive is P3-7.
import { type Argon2id, openBackup, type KdfParams, type PrecomputedKey, type Random, sealBackup } from '@sanguine/crypto';
import type { Database } from './database';
import { exportBundle, importBundle, type ImportResult } from './exportImport';
import type { Clock } from './ids';
import type { EventStore } from './store';
import type { ProgressFn } from './progress';

/** JavaScript Argon2id on Hermes took ~39 s at the plan's 64 MiB x 3 (measured, D-034), so the JS build uses the OWASP minimum (19 MiB, 2 passes).
 *  The device secret is XORed into the key, so a guessed passphrase alone never opens a file. Phase 3 moves to native libsodium and the plan's cost. */
export const BACKUP_KDF: KdfParams = { memKiB: 19 * 1024, iterations: 2, parallelism: 1 };

export interface CreateBackupOptions { passphrase: string; deviceSecret: Uint8Array; clock: Clock; kdf?: Partial<KdfParams>; onProgress?: (f: number) => void; /** Stage reports (P8-56): deriving (with done/total out of 100) then encrypting; the caller adds uploading and done. */ onStage?: ProgressFn; /** From `precomputeKey`: seals without the passphrase (automatic cloud upload, D-061). */ precomputed?: PrecomputedKey; argon2id?: Argon2id }

export async function createBackup(db: Database, store: EventStore, o: CreateBackupOptions): Promise<Uint8Array> {
  const { zip } = await exportBundle(db, store, o.clock, { forBackup: true });
  const random: Random = (n) => o.clock.randomBytes(n);
  // stages: the key derivation is the slow step (no stage with a precomputed key); encrypting starts when it ends and is announced once
  let encrypting = false;
  const encrypt = () => { if (!encrypting) { encrypting = true; o.onStage?.('encrypting'); } };
  if (o.onStage && !o.precomputed) o.onStage('deriving', 0, 100);
  const onProgress = o.onProgress || o.onStage ? (f: number) => { o.onProgress?.(f); if (f >= 1) encrypt(); else o.onStage?.('deriving', Math.round(f * 100), 100); } : undefined;
  if (o.precomputed) encrypt();
  const sealed = await sealBackup({ payload: zip, passphrase: o.passphrase, deviceSecret: o.deviceSecret, random, kdf: { ...BACKUP_KDF, ...o.kdf }, ...(onProgress ? { onProgress } : {}), ...(o.precomputed ? { precomputed: o.precomputed } : {}), ...(o.argon2id ? { argon2id: o.argon2id } : {}) });
  encrypt();
  return sealed;
}

/** Throws BackupError('auth') for a wrong passphrase or device secret, before anything is written. */
export async function restoreBackup(db: Database, store: EventStore, file: Uint8Array, passphrase: string, deviceSecret: Uint8Array, onProgress?: (f: number) => void, argon2id?: Argon2id, onStage?: ProgressFn): Promise<ImportResult> {
  onStage?.('deriving', 0, 100);
  const zip = await openBackup(file, passphrase, deviceSecret, onStage ? (f) => { onProgress?.(f); onStage('deriving', Math.round(f * 100), 100); } : onProgress, argon2id);
  return importBundle(db, store, zip, onStage);
}

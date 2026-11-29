import { sha256Fallback } from './sha256Fallback';
import { canonicalJson } from './canonicalJson';
import type { CampaignSaveV1, DigestProvider } from './types';

export const sha256Digest: DigestProvider = async (data) => {
  if (!globalThis.crypto?.subtle) {
    return sha256Fallback(new Uint8Array(data));
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new Uint8Array(data).buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

export function checksumPayload(save: Omit<CampaignSaveV1, 'checksum'> | CampaignSaveV1): Omit<CampaignSaveV1, 'checksum'> {
  const { checksum: _checksum, ...payload } = save as CampaignSaveV1;
  return payload;
}

export async function calculateSaveChecksum(
  payload: Omit<CampaignSaveV1, 'checksum'>,
  digest: DigestProvider = sha256Digest,
): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(payload));
  return `sha256:${await digest(bytes)}`;
}

export async function verifySaveChecksum(
  save: CampaignSaveV1,
  digest: DigestProvider = sha256Digest,
): Promise<boolean> {
  const { checksum, ...payload } = save;
  return checksum === await calculateSaveChecksum(payload, digest);
}

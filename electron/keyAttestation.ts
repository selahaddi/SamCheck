import crypto from 'node:crypto';
import { HardwareAttestationResult } from '../src/shared/types';

/**
 * Android Key Attestation verifier.
 *
 * The companion APK asks the phone's secure hardware (TEE / StrongBox) to create a key and a
 * certificate chain for a random challenge chosen by this PC. The leaf certificate carries the
 * hardware's own statement of "bootloader locked?" and "verified boot state", signed by a key
 * that chains up to Google. Hidden root tools can fake getprop values, but not this signature.
 */

/**
 * SHA-256 of the SubjectPublicKeyInfo of Google's attestation roots, from
 * https://android.googleapis.com/attestation/root (fetched 2026-12-14).
 * Pinned by PUBLIC KEY so re-issued copies of the same root (2016 / 2019 / 2022) all match.
 */
const GOOGLE_ROOT_SPKI_SHA256: Record<string, string> = {
  feb2ea7551ee316ed4bb443c8293b884dbfdea40b603ee3e4f4a897e4580fbae: 'Google Hardware Attestation Root (RSA)',
  '3ee44512a1af2beb39c889490c60ea3f82e43f5d5a5532f5ab9419f676cd07ec': 'Google Key Attestation CA1 (2025)',
};

const KEY_DESCRIPTION_OID = '1.3.6.1.4.1.11129.2.1.17';
const STATUS_LIST_URL = 'https://android.googleapis.com/attestation/status';

// ---------------------------------------------------------------- minimal DER reader

interface Tlv {
  tagClass: number; // 0 universal, 1 application, 2 context, 3 private
  constructed: boolean;
  tagNumber: number;
  start: number;
  valueStart: number;
  end: number;
}

function readTlv(buf: Buffer, offset: number): Tlv {
  const start = offset;
  const first = buf[offset++];
  if (first === undefined) throw new Error('DER: beklenmeyen son');
  const tagClass = first >> 6;
  const constructed = (first & 0x20) !== 0;
  let tagNumber = first & 0x1f;
  if (tagNumber === 0x1f) {
    tagNumber = 0;
    let b: number;
    do {
      b = buf[offset++];
      if (b === undefined) throw new Error('DER: etiket bozuk');
      tagNumber = tagNumber * 128 + (b & 0x7f);
    } while (b & 0x80);
  }
  let len = buf[offset++];
  if (len === undefined) throw new Error('DER: uzunluk yok');
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4) throw new Error('DER: desteklenmeyen uzunluk');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[offset++];
  }
  const end = offset + len;
  if (end > buf.length) throw new Error('DER: uzunluk taşması');
  return { tagClass, constructed, tagNumber, start, valueStart: offset, end };
}

function children(buf: Buffer, parent: Tlv): Tlv[] {
  const out: Tlv[] = [];
  let off = parent.valueStart;
  while (off < parent.end) {
    const t = readTlv(buf, off);
    out.push(t);
    off = t.end;
  }
  return out;
}

function decodeOid(bytes: Buffer): string {
  const parts: number[] = [Math.floor(bytes[0] / 40), bytes[0] % 40];
  let v = 0;
  for (let i = 1; i < bytes.length; i++) {
    v = v * 128 + (bytes[i] & 0x7f);
    if (!(bytes[i] & 0x80)) {
      parts.push(v);
      v = 0;
    }
  }
  return parts.join('.');
}

function intValue(buf: Buffer, t: Tlv): number {
  let v = 0;
  for (let i = t.valueStart; i < t.end; i++) v = v * 256 + buf[i];
  return v;
}

/** Finds the raw KeyDescription extension value inside a DER X.509 certificate. */
export function extractKeyDescription(certDer: Buffer): Buffer | null {
  const cert = readTlv(certDer, 0);
  const tbs = children(certDer, cert)[0];
  for (const field of children(certDer, tbs)) {
    // extensions are wrapped in context tag [3]
    if (field.tagClass !== 2 || field.tagNumber !== 3) continue;
    const extSeq = children(certDer, field)[0];
    for (const ext of children(certDer, extSeq)) {
      const parts = children(certDer, ext);
      const oid = decodeOid(certDer.subarray(parts[0].valueStart, parts[0].end));
      if (oid !== KEY_DESCRIPTION_OID) continue;
      const octet = parts[parts.length - 1];
      return certDer.subarray(octet.valueStart, octet.end);
    }
  }
  return null;
}

export interface ParsedKeyDescription {
  attestationVersion: number;
  attestationSecurityLevel: number;
  challengeHex: string;
  deviceLocked: boolean | null;
  verifiedBootState: number | null;
  osPatchLevel: number | null;
}

/** Parses KeyDescription; RootOfTrust is looked up in the hardware list first (tag 704). */
export function parseKeyDescription(kd: Buffer): ParsedKeyDescription {
  const seq = readTlv(kd, 0);
  const f = children(kd, seq);
  const attestationVersion = intValue(kd, f[0]);
  const attestationSecurityLevel = intValue(kd, f[1]);
  const challengeHex = kd.subarray(f[4].valueStart, f[4].end).toString('hex');

  let deviceLocked: boolean | null = null;
  let verifiedBootState: number | null = null;
  let osPatchLevel: number | null = null;

  for (const listTlv of [f[7], f[6]]) {
    if (!listTlv) continue;
    for (const item of children(kd, listTlv)) {
      if (item.tagClass !== 2) continue;
      const inner = children(kd, item)[0];
      if (!inner) continue;
      if (item.tagNumber === 704 && deviceLocked === null) {
        const rot = children(kd, inner);
        if (rot.length >= 3) {
          deviceLocked = kd[rot[1].valueStart] !== 0;
          verifiedBootState = intValue(kd, rot[2]);
        }
      } else if (item.tagNumber === 706 && osPatchLevel === null) {
        osPatchLevel = intValue(kd, inner);
      }
    }
  }
  return {
    attestationVersion,
    attestationSecurityLevel,
    challengeHex,
    deviceLocked,
    verifiedBootState,
    osPatchLevel,
  };
}

const BOOT_STATE_LABELS = ['Verified', 'SelfSigned', 'Unverified', 'Failed'];
const SECURITY_LEVEL_LABELS = ['Software', 'TrustedEnvironment', 'StrongBox'];

// ---------------------------------------------------------------- revocation list (online)

let revokedSerials: Set<string> | null = null;
let revocationFetchStarted = false;

/** Downloads Google's revoked-key list once per app session; offline = check skipped. */
export function prefetchRevocationList(): void {
  if (revocationFetchStarted) return;
  revocationFetchStarted = true;
  fetch(STATUS_LIST_URL, { signal: AbortSignal.timeout(10000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((data: unknown) => {
      const entries = (data as { entries?: Record<string, unknown> } | null)?.entries;
      if (entries && typeof entries === 'object') {
        revokedSerials = new Set(Object.keys(entries).map((k) => k.toLowerCase().replace(/^0+/, '')));
      }
    })
    .catch(() => {
      revocationFetchStarted = false; // retry on a later poll
    });
}

// ---------------------------------------------------------------- verification

export function verifyAttestationChain(
  chainBase64: string[],
  expectedChallengeHex: string
): HardwareAttestationResult {
  const base: HardwareAttestationResult = {
    status: 'invalid_chain',
    securityLevel: null,
    deviceLocked: null,
    verifiedBootState: null,
    osPatchLevel: null,
    rootLabel: null,
    revocationChecked: false,
  };
  try {
    if (!Array.isArray(chainBase64) || chainBase64.length < 2 || chainBase64.length > 10) {
      return { ...base, detail: 'Sertifika zinciri eksik.' };
    }
    const ders = chainBase64.map((b) => Buffer.from(b, 'base64'));
    const certs = ders.map((d) => new crypto.X509Certificate(d));

    // 1) every certificate must be signed by the next one; the last one is self-signed
    for (let i = 0; i < certs.length; i++) {
      const issuer = i + 1 < certs.length ? certs[i + 1] : certs[i];
      if (!certs[i].verify(issuer.publicKey)) {
        return { ...base, detail: `Zincirdeki ${i + 1}. sertifikanın imzası geçersiz.` };
      }
    }

    // 2) root must be one of Google's attestation roots (pinned public key)
    const rootSpki = certs[certs.length - 1].publicKey.export({ type: 'spki', format: 'der' });
    const rootHash = crypto.createHash('sha256').update(rootSpki).digest('hex');
    const rootLabel = GOOGLE_ROOT_SPKI_SHA256[rootHash] ?? null;

    // 3) parse the hardware statement from the leaf
    const kdRaw = extractKeyDescription(ders[0]);
    if (!kdRaw) return { ...base, detail: 'Donanım beyanı (KeyDescription) bulunamadı.' };
    const kd = parseKeyDescription(kdRaw);

    const result: HardwareAttestationResult = {
      ...base,
      status: 'verified',
      securityLevel: SECURITY_LEVEL_LABELS[kd.attestationSecurityLevel] as HardwareAttestationResult['securityLevel'],
      deviceLocked: kd.deviceLocked,
      verifiedBootState: kd.verifiedBootState !== null ? (BOOT_STATE_LABELS[kd.verifiedBootState] as HardwareAttestationResult['verifiedBootState']) ?? null : null,
      osPatchLevel: kd.osPatchLevel,
      rootLabel,
    };

    if (kd.challengeHex.toLowerCase() !== expectedChallengeHex.toLowerCase()) {
      return { ...result, status: 'challenge_mismatch', detail: 'Doğrulama kodu eşleşmedi (eski veya yeniden oynatılmış sertifika).' };
    }
    if (!rootLabel) {
      return { ...result, status: 'untrusted_root', detail: 'Zincir Google kök sertifikasına bağlanmıyor.' };
    }

    // 4) leaked / revoked attestation keys (optional, needs internet once)
    if (revokedSerials) {
      result.revocationChecked = true;
      for (const c of certs) {
        const serial = c.serialNumber.toLowerCase().replace(/^0+/, '');
        if (revokedSerials.has(serial)) {
          return { ...result, status: 'revoked', detail: `İptal edilmiş (sızdırılmış) anahtar: ${serial}` };
        }
      }
    }
    return result;
  } catch (err: unknown) {
    return { ...base, status: 'parse_error', detail: err instanceof Error ? err.message : 'Ayrıştırılamadı' };
  }
}

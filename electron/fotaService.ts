import * as https from 'node:https';
import { FotaVerificationStatus } from '../src/shared/types';

export interface ParsedBinaryBit {
  char: string;
  value: number;
}

export interface ParsedFotaXml {
  latestPda: string | null;
  upgradePdas: string[];
  accessDenied: boolean;
}

export interface FotaCheckResult {
  pdaVersion: string | null;
  binaryBit: string | null;
  fotaStatus: FotaVerificationStatus;
  fotaLatestPda: string | null;
  fotaSummary: string;
}

/**
 * Extracts Samsung bootloader binary revision (SW REV / Binary Bit) — 5th character from the right
 * in the PDA string (e.g., S928BXXS6DZG1 -> '6' = 6, S931BXXUDDZJB -> 'D' = 13).
 */
export function extractBootloaderBinaryBit(pda: string | null | undefined): ParsedBinaryBit | null {
  const clean = (pda || '').trim().toUpperCase().split('/')[0];
  if (clean.length < 8) return null;
  const ch = clean[clean.length - 5];
  if (!ch) return null;
  if (ch >= '0' && ch <= '9') {
    return { char: ch, value: ch.charCodeAt(0) - 48 };
  }
  if (ch >= 'A' && ch <= 'Z') {
    return { char: ch, value: ch.charCodeAt(0) - 55 };
  }
  return null;
}

/**
 * Parses Samsung FOTA CDN `version.xml` payload (`<latest>` and `<upgrade><value>...</value></upgrade>`).
 */
export function parseFotaVersionXml(xml: string): ParsedFotaXml {
  const text = xml || '';
  if (/<Code>\s*AccessDenied\s*<\/Code>/i.test(text)) {
    return { latestPda: null, upgradePdas: [], accessDenied: true };
  }

  const latestMatch = text.match(/<latest[^>]*>\s*([^<\s]+)\s*<\/latest>/i);
  const latestPda = latestMatch ? latestMatch[1].split('/')[0].trim().toUpperCase() : null;

  const upgradePdas: string[] = [];
  const valMatches = text.matchAll(/<value[^>]*>\s*([^<\s]+)\s*<\/value>/gi);
  for (const m of valMatches) {
    const pda = m[1].split('/')[0].trim().toUpperCase();
    if (pda && !upgradePdas.includes(pda)) {
      upgradePdas.push(pda);
    }
  }

  return { latestPda, upgradePdas, accessDenied: false };
}

/**
 * Evaluates a device's PDA string against Samsung's official FOTA `version.xml` list and binary bit.
 */
export function evaluateFotaCompliance(params: {
  devicePda: string | null;
  csc: string;
  xml: ParsedFotaXml | null;
}): FotaCheckResult {
  const cleanPda = (params.devicePda || '').trim().toUpperCase() || null;
  const devBit = extractBootloaderBinaryBit(cleanPda);
  const binaryBit = devBit ? devBit.char : null;

  if (!cleanPda) {
    return {
      pdaVersion: null,
      binaryBit: null,
      fotaStatus: 'offline_or_unavailable',
      fotaLatestPda: params.xml?.latestPda ?? null,
      fotaSummary: 'Yazılım sürüm kodu (PDA) okunamadı.',
    };
  }

  if (!params.xml) {
    return {
      pdaVersion: cleanPda,
      binaryBit,
      fotaStatus: 'offline_or_unavailable',
      fotaLatestPda: null,
      fotaSummary: 'Çevrimdışı veya Samsung FOTA sunucusuna ulaşılamadı (ekspertiz etkilenmez).',
    };
  }

  if (params.xml.accessDenied || !params.xml.latestPda) {
    return {
      pdaVersion: cleanPda,
      binaryBit,
      fotaStatus: 'unofficial_or_csc_mismatch',
      fotaLatestPda: null,
      fotaSummary: `Model ve ${params.csc || 'CSC'} bölge ikilisi için resmi OTA kaydı bulunamadı (bölge kodu değiştirilmiş olabilir).`,
    };
  }

  const latestPda = params.xml.latestPda;
  const latestBit = extractBootloaderBinaryBit(latestPda);

  if (cleanPda === latestPda) {
    return {
      pdaVersion: cleanPda,
      binaryBit,
      fotaStatus: 'up_to_date',
      fotaLatestPda: latestPda,
      fotaSummary: `En güncel resmi Samsung yazılımı yüklü (${latestPda}).`,
    };
  }

  if (devBit && latestBit && devBit.value > latestBit.value) {
    return {
      pdaVersion: cleanPda,
      binaryBit,
      fotaStatus: 'higher_binary_downgrade_locked',
      fotaLatestPda: latestPda,
      fotaSummary: `Cihazdaki bootloader revizyonu (Bit ${devBit.char}), bölgenin en güncel resmi sürümünden (Bit ${latestBit.char}) daha yüksek; eski resmi sürüme geri dönülemez (sızdırılmış beta veya farklı bölge yazılımı olabilir).`,
    };
  }

  if (params.xml.upgradePdas.includes(cleanPda)) {
    return {
      pdaVersion: cleanPda,
      binaryBit,
      fotaStatus: 'official_outdated',
      fotaLatestPda: latestPda,
      fotaSummary: `Resmi Samsung yazılımı doğrulandı; daha yeni resmi güncelleme mevcut (${latestPda}).`,
    };
  }

  return {
    pdaVersion: cleanPda,
    binaryBit,
    fotaStatus: 'unofficial_or_csc_mismatch',
    fotaLatestPda: latestPda,
    fotaSummary: `Yüklü yazılım (${cleanPda}), ${params.csc || 'aktif CSC'} bölgesinin güncel OTA yükseltme listesinde görünmüyor (bölge kodu değiştirilmiş, durdurulmuş OTA veya test yazılımı olabilir).`,
  };
}

const fotaCache = new Map<string, FotaCheckResult>();

function fetchTextWithTimeout(url: string, userAgent: string, timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val: string | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const req = https.get(
      url,
      {
        headers: { 'User-Agent': userAgent, Accept: 'application/xml,text/xml,*/*' },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total <= 128 * 1024) chunks.push(chunk);
        });
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          if ((res.statusCode && res.statusCode >= 200 && res.statusCode < 300) || /AccessDenied/i.test(body)) {
            done(body);
          } else {
            done(null);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      done(null);
    });
    req.on('error', () => done(null));
  });
}

/**
 * Checks Samsung's public FOTA CDN (`fota-cloud-dn.ospserver.net`) with a 5-second timeout and
 * in-memory cache. Never throws and never blocks inspection when offline.
 */
export async function checkSamsungFotaVersion(params: {
  modelCode: string;
  cscCode: string;
  devicePda: string | null;
  timeoutMs?: number;
}): Promise<FotaCheckResult> {
  const cleanModel = (params.modelCode || '').trim().toUpperCase().split('/')[0];
  const cleanCsc = (params.cscCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanPda = (params.devicePda || '').trim().toUpperCase() || null;

  if (!cleanModel.startsWith('SM-') || cleanCsc.length !== 3 || !cleanPda) {
    return evaluateFotaCompliance({ devicePda: cleanPda, csc: cleanCsc, xml: null });
  }

  const cacheKey = `${cleanModel}|${cleanCsc}|${cleanPda}`;
  const cached = fotaCache.get(cacheKey);
  if (cached) return cached;

  const url = `https://fota-cloud-dn.ospserver.net/firmware/${encodeURIComponent(cleanCsc)}/${encodeURIComponent(cleanModel)}/version.xml`;
  const rawXml = await fetchTextWithTimeout(
    url,
    `samsung ${cleanModel} SyncML DM Client`,
    params.timeoutMs ?? 5000
  );

  const parsedXml = rawXml ? parseFotaVersionXml(rawXml) : null;
  const result = evaluateFotaCompliance({ devicePda: cleanPda, csc: cleanCsc, xml: parsedXml });

  // Cache definitive results (and briefly cache offline only if network responded)
  if (parsedXml !== null) {
    fotaCache.set(cacheKey, result);
  }
  return result;
}

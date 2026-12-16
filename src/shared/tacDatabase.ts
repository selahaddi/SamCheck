import tacData from '../../resources/tacdb-samsung.json';
import { validateImeiLuhn } from './samsungDatabase';

export interface TacRecord {
  brand: string;
  modelPrefix: string;
  model: string;
}

export interface TacVerificationResult {
  status: 'matched' | 'mismatch' | 'corrupt_test_imei' | 'invalid_luhn' | 'unknown' | 'empty';
  tac: string | null;
  matchedBrand?: string;
  matchedModel?: string;
  detail: string;
}

const TAC_MAP: Record<string, TacRecord> = (tacData as { tacs: Record<string, TacRecord> }).tacs || {};

/**
 * Checks whether an IMEI is a known corrupt/factory-test EFS placeholder (`004999...` or all zeros).
 */
export function isCorruptOrTestImei(rawImei: string | null | undefined): boolean {
  const digits = (rawImei || '').replace(/\D/g, '');
  if (!digits) return false;
  return /^0{14,15}$/.test(digits) || digits.startsWith('004999') || digits.startsWith('00000000');
}

/**
 * Cross-checks the 8-digit TAC prefix of a 15-digit IMEI against the reported Samsung model code
 * using the CC-BY-SA 3.0 Osmocom TACDB-derived reference table.
 * Unknown/brand-new TACs return `unknown` (zero false alarms).
 */
export function verifyImeiTacAgainstModel(
  rawImei: string | null | undefined,
  modelCode: string
): TacVerificationResult {
  const digits = (rawImei || '').replace(/\D/g, '');
  if (!digits) {
    return { status: 'empty', tac: null, detail: 'IMEI girilmedi.' };
  }

  if (isCorruptOrTestImei(digits)) {
    return {
      status: 'corrupt_test_imei',
      tac: digits.slice(0, 8),
      detail: 'IMEI fabrika test / bozuk EFS değerine (004999... / sıfır) düşmüş!',
    };
  }

  const luhn = validateImeiLuhn(digits);
  if (!luhn.valid) {
    return {
      status: 'invalid_luhn',
      tac: digits.length >= 8 ? digits.slice(0, 8) : null,
      detail: luhn.reason || 'IMEI Luhn doğrulaması başarısız.',
    };
  }

  const tac = digits.slice(0, 8);
  const entry = TAC_MAP[tac];
  if (!entry) {
    return {
      status: 'unknown',
      tac,
      detail: `TAC (${tac}) yerel tabloda kayıtlı değil — Luhn geçerli.`,
    };
  }

  const normalizedModel = (modelCode || '').trim().toUpperCase().split('/')[0];
  const prefix7 = normalizedModel.slice(0, 7);

  if (entry.brand.toLowerCase() !== 'samsung') {
    return {
      status: 'mismatch',
      tac,
      matchedBrand: entry.brand,
      matchedModel: entry.model,
      detail: `IMEI'nin ilk 8 hanesi (${tac}) Samsung yerine ${entry.brand} (${entry.model}) cihazına ait! Klonlanmış / atılmış IMEI şüphesi.`,
    };
  }

  if (prefix7.startsWith('SM-') && entry.modelPrefix && prefix7 !== entry.modelPrefix.toUpperCase()) {
    return {
      status: 'mismatch',
      tac,
      matchedBrand: entry.brand,
      matchedModel: entry.model,
      detail: `IMEI'nin ilk 8 hanesi (${tac}) ${entry.model} (${entry.modelPrefix}) modeline ait, ancak bağlı cihaz ${normalizedModel}! Farklı modelden klonlanmış IMEI şüphesi.`,
    };
  }

  return {
    status: 'matched',
    tac,
    matchedBrand: entry.brand,
    matchedModel: entry.model,
    detail: `IMEI TAC (${tac}) ${entry.model} ile doğrulandı.`,
  };
}

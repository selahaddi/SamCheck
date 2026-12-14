import { OriginClassification } from './types';

export interface SamsungModelSpec {
  name: string;
  panel: string;
  maxHz: number;
  underDisplayFp: boolean;
}

/**
 * Known Samsung model prefixes -> Marketing name + Factory Screen Originality specs
 * (Expected panel technology, factory maximum refresh rate Hz, and under-display fingerprint sensor presence).
 */
const SAMSUNG_MODEL_SPECS: Record<string, SamsungModelSpec> = {
  // Galaxy S25 series
  'SM-S938': { name: 'Galaxy S25 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S936': { name: 'Galaxy S25+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S931': { name: 'Galaxy S25', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  // Galaxy S24 series
  'SM-S928': { name: 'Galaxy S24 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S926': { name: 'Galaxy S24+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S921': { name: 'Galaxy S24', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S721': { name: 'Galaxy S24 FE', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  // Galaxy S23 series
  'SM-S918': { name: 'Galaxy S23 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S916': { name: 'Galaxy S23+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S911': { name: 'Galaxy S23', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S711': { name: 'Galaxy S23 FE', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  // Galaxy S22 series
  'SM-S908': { name: 'Galaxy S22 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S906': { name: 'Galaxy S22+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-S901': { name: 'Galaxy S22', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  // Galaxy S21 series
  'SM-G998': { name: 'Galaxy S21 Ultra 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-G996': { name: 'Galaxy S21+ 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-G991': { name: 'Galaxy S21 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-G990': { name: 'Galaxy S21 FE 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  // Galaxy S20 series
  'SM-G988': { name: 'Galaxy S20 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-G986': { name: 'Galaxy S20+ 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-G985': { name: 'Galaxy S20+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-G981': { name: 'Galaxy S20 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-G980': { name: 'Galaxy S20', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-G780': { name: 'Galaxy S20 FE', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  'SM-G781': { name: 'Galaxy S20 FE 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  // Galaxy S10 series
  'SM-G975': { name: 'Galaxy S10+', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-G973': { name: 'Galaxy S10', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-G970': { name: 'Galaxy S10e', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: false },
  'SM-G770': { name: 'Galaxy S10 Lite', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true },
  // Galaxy Z Fold / Flip
  'SM-F956': { name: 'Galaxy Z Fold6', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F741': { name: 'Galaxy Z Flip6', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F946': { name: 'Galaxy Z Fold5', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F731': { name: 'Galaxy Z Flip5', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F936': { name: 'Galaxy Z Fold4', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F721': { name: 'Galaxy Z Flip4', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F926': { name: 'Galaxy Z Fold3 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F711': { name: 'Galaxy Z Flip3 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  // Galaxy Note series
  'SM-N986': { name: 'Galaxy Note20 Ultra 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-N985': { name: 'Galaxy Note20 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true },
  'SM-N981': { name: 'Galaxy Note20 5G', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true },
  'SM-N980': { name: 'Galaxy Note20', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true },
  'SM-N975': { name: 'Galaxy Note10+', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-N970': { name: 'Galaxy Note10', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-N770': { name: 'Galaxy Note10 Lite', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true },
  // Galaxy A series (2019 - 2026 popular TR models)
  'SM-A556': { name: 'Galaxy A55 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  'SM-A356': { name: 'Galaxy A35 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  'SM-A256': { name: 'Galaxy A25 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: false },
  'SM-A155': { name: 'Galaxy A15', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false },
  'SM-A156': { name: 'Galaxy A15 5G', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false },
  'SM-A546': { name: 'Galaxy A54 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  'SM-A346': { name: 'Galaxy A34 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  'SM-A245': { name: 'Galaxy A24', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false },
  'SM-A145': { name: 'Galaxy A14', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false },
  'SM-A146': { name: 'Galaxy A14 5G', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false },
  'SM-A536': { name: 'Galaxy A53 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  'SM-A336': { name: 'Galaxy A33 5G', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: true },
  'SM-A736': { name: 'Galaxy A73 5G', panel: 'Super AMOLED Plus', maxHz: 120, underDisplayFp: true },
  'SM-A235': { name: 'Galaxy A23', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false },
  'SM-A528': { name: 'Galaxy A52s 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  'SM-A526': { name: 'Galaxy A52 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true },
  'SM-A525': { name: 'Galaxy A52', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: true },
  'SM-A725': { name: 'Galaxy A72', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: true },
  'SM-A325': { name: 'Galaxy A32', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: true },
  'SM-A715': { name: 'Galaxy A71', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true },
  'SM-A515': { name: 'Galaxy A51', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-A315': { name: 'Galaxy A31', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-A705': { name: 'Galaxy A70', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-A507': { name: 'Galaxy A50s', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-A505': { name: 'Galaxy A50', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-A307': { name: 'Galaxy A30s', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true },
  'SM-A305': { name: 'Galaxy A30', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false },
  'SM-A205': { name: 'Galaxy A20', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false },
  // Galaxy M series
  'SM-M556': { name: 'Galaxy M55 5G', panel: 'Super AMOLED+', maxHz: 120, underDisplayFp: true },
  'SM-M346': { name: 'Galaxy M34 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: false },
  'SM-M146': { name: 'Galaxy M14 5G', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false },
  'SM-M536': { name: 'Galaxy M53 5G', panel: 'Super AMOLED+', maxHz: 120, underDisplayFp: false },
  'SM-M336': { name: 'Galaxy M33 5G', panel: 'TFT LCD', maxHz: 120, underDisplayFp: false },
  'SM-M526': { name: 'Galaxy M52 5G', panel: 'Super AMOLED+', maxHz: 120, underDisplayFp: false },
  'SM-M515': { name: 'Galaxy M51', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: false },
  'SM-M315': { name: 'Galaxy M31', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false },
};

const CSC_REGION_MAP: Record<string, { label: string; isTurkey: boolean }> = {
  TUR: { label: 'Türkiye (Samsung Türkiye Resmi)', isTurkey: true },
  EUX: { label: 'Avrupa Birliği (Yurtdışı)', isTurkey: false },
  EUY: { label: 'Avrupa Bölgesi (Yurtdışı)', isTurkey: false },
  DBT: { label: 'Almanya (Yurtdışı)', isTurkey: false },
  BTU: { label: 'Birleşik Krallık (Yurtdışı)', isTurkey: false },
  ITV: { label: 'İtalya (Yurtdışı)', isTurkey: false },
  XEF: { label: 'Fransa (Yurtdışı)', isTurkey: false },
  PHN: { label: 'Hollanda (Yurtdışı)', isTurkey: false },
  AUT: { label: 'İsviçre (Yurtdışı)', isTurkey: false },
  XSG: { label: 'Birleşik Arap Emirlikleri / Dubai (Yurtdışı)', isTurkey: false },
  KSA: { label: 'Suudi Arabistan (Yurtdışı)', isTurkey: false },
  MID: { label: 'Irak / Orta Doğu (Yurtdışı)', isTurkey: false },
  ILO: { label: 'İsrail / Orta Doğu (Yurtdışı)', isTurkey: false },
  EGY: { label: 'Mısır (Yurtdışı)', isTurkey: false },
  CAU: { label: 'Kafkasya / Gürcistan-Azerbaycan (Yurtdışı)', isTurkey: false },
  SER: { label: 'Rusya (Yurtdışı)', isTurkey: false },
  SEK: { label: 'Ukrayna (Yurtdışı)', isTurkey: false },
  INS: { label: 'Hindistan (Yurtdışı)', isTurkey: false },
  XXV: { label: 'Vietnam (Yurtdışı)', isTurkey: false },
  THL: { label: 'Tayland (Yurtdışı)', isTurkey: false },
  TGY: { label: 'Hong Kong (Yurtdışı)', isTurkey: false },
  BRI: { label: 'Tayvan (Yurtdışı)', isTurkey: false },
  CHC: { label: 'Çin Açık Pazar (Yurtdışı)', isTurkey: false },
  KOO: { label: 'Güney Kore Açık Pazar (Yurtdışı)', isTurkey: false },
  SKC: { label: 'Güney Kore SK Telecom (Yurtdışı)', isTurkey: false },
  KTC: { label: 'Güney Kore KT (Yurtdışı)', isTurkey: false },
  LUC: { label: 'Güney Kore LG U+ (Yurtdışı)', isTurkey: false },
  XAA: { label: 'ABD Kilitsiz (Yurtdışı)', isTurkey: false },
  ATT: { label: 'ABD AT&T (Yurtdışı)', isTurkey: false },
  TMB: { label: 'ABD T-Mobile (Yurtdışı)', isTurkey: false },
  VZW: { label: 'ABD Verizon (Yurtdışı)', isTurkey: false },
  XAC: { label: 'Kanada (Yurtdışı)', isTurkey: false },
};

const TURKISH_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

export function lookupModelSpec(modelCode: string): SamsungModelSpec | null {
  const normalized = modelCode.trim().toUpperCase().split('/')[0];
  const prefix7 = normalized.slice(0, 7);
  return SAMSUNG_MODEL_SPECS[prefix7] || null;
}

export function resolveMarketingName(modelCode: string, propMarketingName?: string): string {
  const cleanedProp = (propMarketingName || '').trim();
  if (cleanedProp && cleanedProp.length > 2 && !cleanedProp.startsWith('SM-')) {
    return cleanedProp.startsWith('Samsung') ? cleanedProp : `Samsung ${cleanedProp}`;
  }

  const spec = lookupModelSpec(modelCode);
  if (spec) {
    return `Samsung ${spec.name}`;
  }

  const normalized = modelCode.trim().toUpperCase().split('/')[0];
  if (normalized.startsWith('SM-')) {
    return `Samsung Galaxy (${normalized})`;
  }

  return normalized || 'Bilinmeyen Samsung Cihaz';
}

export function detectHardwareRegionFromModel(modelCode: string): {
  isStrictlyForeignHardware: boolean;
  regionLabel: string | null;
} {
  const base = modelCode.trim().toUpperCase().split('/')[0];
  if (!base.startsWith('SM-') || base.length < 8) {
    return { isStrictlyForeignHardware: false, regionLabel: null };
  }

  const suffix = base.slice(7);
  if (suffix === 'U' || suffix === 'U1') {
    return { isStrictlyForeignHardware: true, regionLabel: 'ABD Donanım Varyantı' };
  }
  if (suffix === 'N') {
    return { isStrictlyForeignHardware: true, regionLabel: 'Güney Kore Donanım Varyantı' };
  }
  if (suffix === '0' || suffix === '8') {
    return { isStrictlyForeignHardware: true, regionLabel: 'Çin / Hong Kong Donanım Varyantı' };
  }
  if (suffix === 'W') {
    return { isStrictlyForeignHardware: true, regionLabel: 'Kanada Donanım Varyantı' };
  }
  if (suffix === 'J' || suffix === 'D' || suffix === 'C') {
    return { isStrictlyForeignHardware: true, regionLabel: 'Japonya Donanım Varyantı' };
  }
  return { isStrictlyForeignHardware: false, regionLabel: null };
}

export function classifyOrigin(
  modelCode: string,
  cscCodeRaw: string,
  countryIsoRaw?: string
): {
  cscCode: string;
  cscCountryLabel: string;
  origin: OriginClassification;
  originBadgeText: string;
  originDetailText: string;
  hardwareRegionHint: string | null;
} {
  const csc = (cscCodeRaw || '').trim().toUpperCase();
  const iso = (countryIsoRaw || '').trim().toUpperCase();
  const hw = detectHardwareRegionFromModel(modelCode);

  if (hw.isStrictlyForeignHardware) {
    const cscInfo = CSC_REGION_MAP[csc];
    const regionDesc = hw.regionLabel || 'Yurtdışı Donanım';
    return {
      cscCode: csc || 'BİLİNMİYOR',
      cscCountryLabel: cscInfo ? `${cscInfo.label} (${regionDesc})` : regionDesc,
      origin: 'FOREIGN',
      originBadgeText: 'Yurtdışı Cihazı',
      originDetailText:
        csc === 'TUR'
          ? `Dikkat: Yazılım kodu TUR görünse de donanım modeli (${modelCode}) yurtdışı üretimdir.`
          : `${regionDesc} (${csc || 'Yurtdışı'}). Türkiye resmi distribütör cihazı değildir.`,
      hardwareRegionHint: hw.regionLabel,
    };
  }

  if (csc === 'TUR') {
    return {
      cscCode: 'TUR',
      cscCountryLabel: 'Türkiye (TUR)',
      origin: 'TR_OFFICIAL',
      originBadgeText: 'Türkiye Cihazı (TR)',
      originDetailText: 'Samsung Türkiye resmi bölge kodu (TUR) doğrulandı.',
      hardwareRegionHint: null,
    };
  }

  if (csc && CSC_REGION_MAP[csc]) {
    const info = CSC_REGION_MAP[csc];
    return {
      cscCode: csc,
      cscCountryLabel: `${info.label} [${csc}]`,
      origin: info.isTurkey ? 'TR_OFFICIAL' : 'FOREIGN',
      originBadgeText: info.isTurkey ? 'Türkiye Cihazı (TR)' : 'Yurtdışı Cihazı',
      originDetailText: info.isTurkey
        ? 'Samsung Türkiye resmi bölge kodu doğrulandı.'
        : `Bölge kodu ${csc} (${info.label}). Türkiye dışı pazar için üretilmiş cihaz.`,
      hardwareRegionHint: null,
    };
  }

  if (csc) {
    const isTrIso = iso === 'TR';
    return {
      cscCode: csc,
      cscCountryLabel: isTrIso ? `Türkiye / Özel Kod [${csc}]` : `Yurtdışı Bölge Kodu [${csc}]`,
      origin: 'FOREIGN',
      originBadgeText: 'Yurtdışı Cihazı',
      originDetailText: `Cihazın bölge kodu "${csc}" olarak kayıtlı (Samsung Türkiye resmi kodu TUR değildir).`,
      hardwareRegionHint: null,
    };
  }

  return {
    cscCode: 'BİLİNMİYOR',
    cscCountryLabel: 'Tespit Edilemedi',
    origin: 'UNKNOWN',
    originBadgeText: 'Menşei Doğrulanamadı',
    originDetailText: 'Bölge (CSC) bilgisi cihazdan okunamadı. IMEI üzerinden kontrol ediniz.',
    hardwareRegionHint: null,
  };
}

export function decodeManufactureDate(
  serialNumber: string,
  rawManufactureProp?: string
): {
  label: string;
  year: number | null;
  month: number | null;
} {
  const cleanProp = (rawManufactureProp || '').replace(/\D/g, '');
  if (cleanProp.length === 8) {
    const y = parseInt(cleanProp.slice(0, 4), 10);
    const m = parseInt(cleanProp.slice(4, 6), 10);
    if (y >= 2014 && y <= 2030 && m >= 1 && m <= 12) {
      return {
        label: `${TURKISH_MONTHS[m - 1]} ${y}`,
        year: y,
        month: m,
      };
    }
  }

  const sn = (serialNumber || '').trim().toUpperCase();
  if (sn.length === 11 && sn.startsWith('R')) {
    const yearChar = sn[3];
    const monthChar = sn[4];

    const yearMap: Record<string, number> = {
      H: 2016,
      J: 2017,
      K: 2018,
      M: 2019,
      N: 2020,
      R: 2021,
      T: 2022,
      W: 2023,
      X: 2024,
      Y: 2025,
      Z: 2026,
      A: 2026,
    };

    const monthMap: Record<string, number> = {
      '1': 1,
      '2': 2,
      '3': 3,
      '4': 4,
      '5': 5,
      '6': 6,
      '7': 7,
      '8': 8,
      '9': 9,
      A: 10,
      B: 11,
      C: 12,
    };

    const year = yearMap[yearChar] ?? null;
    const month = monthMap[monthChar] ?? null;
    if (year && month) {
      return {
        label: `${TURKISH_MONTHS[month - 1]} ${year}`,
        year,
        month,
      };
    }
  }

  return {
    label: 'Seri No Üzerinden Okunamadı',
    year: null,
    month: null,
  };
}

export function formatYyyyMmDdTurkish(rawDate?: string | null): string | null {
  const clean = (rawDate || '').replace(/\D/g, '');
  if (clean.length !== 8) return null;
  const y = parseInt(clean.slice(0, 4), 10);
  const m = parseInt(clean.slice(4, 6), 10);
  const d = parseInt(clean.slice(6, 8), 10);
  if (y < 2014 || y > 2035 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${d} ${TURKISH_MONTHS[m - 1]} ${y}`;
}

export function formatOneUiVersion(rawOneUi?: string, rawSep?: string): string {
  const clean = (rawOneUi || '').trim();
  if (/^\d{5,6}$/.test(clean)) {
    const num = parseInt(clean, 10);
    const major = Math.floor(num / 10000);
    const minor = Math.floor((num % 10000) / 100);
    const patch = num % 100;
    if (major > 0) {
      return patch > 0 ? `One UI ${major}.${minor}.${patch}` : `One UI ${major}.${minor}`;
    }
  }

  const cleanSep = (rawSep || '').trim();
  if (/^\d{6}$/.test(cleanSep)) {
    const num = parseInt(cleanSep, 10);
    const sepMajor = Math.floor(num / 10000);
    const sepMinor = Math.floor((num % 10000) / 100);
    if (sepMajor >= 10) {
      return `One UI ${sepMajor - 9}.${sepMinor}`;
    }
  }

  return 'One UI (Samsung)';
}

export function inferMarketingStorageGb(usableDataGb: number): number {
  const tiers = [16, 32, 64, 128, 256, 512, 1024, 2048];
  for (const tier of tiers) {
    if (usableDataGb <= tier * 0.98) {
      return tier;
    }
  }
  return Math.round(usableDataGb);
}

export function classifyBatteryHealthLabel(
  healthPercent: number | null,
  androidHealthCode?: number
): string {
  if (healthPercent !== null) {
    if (healthPercent >= 92) return 'Mükemmel';
    if (healthPercent >= 85) return 'İyi';
    if (healthPercent >= 78) return 'Orta (Normal Yıpranma)';
    return 'Zayıf (Değişim Önerilir)';
  }

  switch (androidHealthCode) {
    case 2:
      return 'İyi (Sistem Beyanı)';
    case 3:
      return 'Aşırı Isınma Uyarısı';
    case 4:
      return 'Arızalı / Ölü';
    case 5:
      return 'Aşırı Voltaj';
    default:
      return 'Bilinmiyor';
  }
}

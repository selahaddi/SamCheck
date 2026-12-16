import { OriginClassification, SecurityUpdateCadence } from './types';

export interface ModelUpdateSupportInfo {
  cadence: SecurityUpdateCadence;
  label: string;
}

export interface SamsungModelSpec {
  name: string;
  panel: string;
  maxHz: number;
  underDisplayFp: boolean;
  maxWidthPx?: number;
  /** Generational battery cycle rating (~500 for S23 & older, 1000 for 2024, 2000 for S25/Fold7+ EU label) */
  ratedCycles?: number;
  /** True for USB 3.2 SuperSpeed hardware models (S/Note/Z Fold); false for USB 2.0 models (A/M/Z Flip) */
  supportsUsb3?: boolean;
  /** 2026 Samsung Mobile Security update scope (workScope.smsb) */
  updateSupport?: ModelUpdateSupportInfo;
}

/**
 * Known Samsung model prefixes -> Marketing name + Factory Screen Originality specs
 * (Expected panel technology, factory maximum refresh rate Hz, native width px, and under-display fingerprint sensor presence).
 */
const SAMSUNG_MODEL_SPECS: Record<string, SamsungModelSpec> = {
  // Galaxy S26 series (2026)
  'SM-S948': { name: 'Galaxy S26 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S946': { name: 'Galaxy S26+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S941': { name: 'Galaxy S26', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy S25 series (2025)
  'SM-S938': { name: 'Galaxy S25 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S937': { name: 'Galaxy S25 Edge', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S936': { name: 'Galaxy S25+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S931': { name: 'Galaxy S25', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-S731': { name: 'Galaxy S25 FE', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy S24 series
  'SM-S928': { name: 'Galaxy S24 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S926': { name: 'Galaxy S24+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S921': { name: 'Galaxy S24', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-S721': { name: 'Galaxy S24 FE', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy S23 series
  'SM-S918': { name: 'Galaxy S23 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S916': { name: 'Galaxy S23+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-S911': { name: 'Galaxy S23', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-S711': { name: 'Galaxy S23 FE', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy S22 series
  'SM-S908': { name: 'Galaxy S22 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-S906': { name: 'Galaxy S22+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-S901': { name: 'Galaxy S22', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy S21 series
  'SM-G998': { name: 'Galaxy S21 Ultra 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-G996': { name: 'Galaxy S21+ 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-G991': { name: 'Galaxy S21 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-G990': { name: 'Galaxy S21 FE 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy S20 series
  'SM-G988': { name: 'Galaxy S20 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-G986': { name: 'Galaxy S20+ 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-G985': { name: 'Galaxy S20+', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-G981': { name: 'Galaxy S20 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-G980': { name: 'Galaxy S20', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-G780': { name: 'Galaxy S20 FE', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-G781': { name: 'Galaxy S20 FE 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy S10 series
  'SM-G975': { name: 'Galaxy S10+', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-G973': { name: 'Galaxy S10', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-G970': { name: 'Galaxy S10e', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-G770': { name: 'Galaxy S10 Lite', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy S9 / S8 / Note9 / Note8 (rear fingerprint)
  'SM-G965': { name: 'Galaxy S9+', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1440 },
  'SM-G960': { name: 'Galaxy S9', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1440 },
  'SM-G955': { name: 'Galaxy S8+', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1440 },
  'SM-G950': { name: 'Galaxy S8', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1440 },
  'SM-N960': { name: 'Galaxy Note9', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1440 },
  'SM-N950': { name: 'Galaxy Note8', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1440 },
  // Galaxy Z Fold / Flip
  'SM-F966': { name: 'Galaxy Z Fold7', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F761': { name: 'Galaxy Z Flip7', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F751': { name: 'Galaxy Z Flip7 FE', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F956': { name: 'Galaxy Z Fold6', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F741': { name: 'Galaxy Z Flip6', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F946': { name: 'Galaxy Z Fold5', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F731': { name: 'Galaxy Z Flip5', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F936': { name: 'Galaxy Z Fold4', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F721': { name: 'Galaxy Z Flip4', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F926': { name: 'Galaxy Z Fold3 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  'SM-F711': { name: 'Galaxy Z Flip3 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: false },
  // Galaxy Note series
  'SM-N986': { name: 'Galaxy Note20 Ultra 5G', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-N985': { name: 'Galaxy Note20 Ultra', panel: 'Dynamic AMOLED 2X', maxHz: 120, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-N981': { name: 'Galaxy Note20 5G', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-N980': { name: 'Galaxy Note20', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-N975': { name: 'Galaxy Note10+', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1440 },
  'SM-N970': { name: 'Galaxy Note10', panel: 'Dynamic AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-N770': { name: 'Galaxy Note10 Lite', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy A series (2019 - 2026 popular TR models)
  'SM-A566': { name: 'Galaxy A56 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A366': { name: 'Galaxy A36 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A266': { name: 'Galaxy A26 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A165': { name: 'Galaxy A16', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A166': { name: 'Galaxy A16 5G', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A065': { name: 'Galaxy A06', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A057': { name: 'Galaxy A05s', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A055': { name: 'Galaxy A05', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A556': { name: 'Galaxy A55 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A356': { name: 'Galaxy A35 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A256': { name: 'Galaxy A25 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A155': { name: 'Galaxy A15', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A156': { name: 'Galaxy A15 5G', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A546': { name: 'Galaxy A54 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A346': { name: 'Galaxy A34 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A245': { name: 'Galaxy A24', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A145': { name: 'Galaxy A14', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A146': { name: 'Galaxy A14 5G', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A536': { name: 'Galaxy A53 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A336': { name: 'Galaxy A33 5G', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A736': { name: 'Galaxy A73 5G', panel: 'Super AMOLED Plus', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A235': { name: 'Galaxy A23', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A528': { name: 'Galaxy A52s 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A526': { name: 'Galaxy A52 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A525': { name: 'Galaxy A52', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A725': { name: 'Galaxy A72', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A325': { name: 'Galaxy A32', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A715': { name: 'Galaxy A71', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A515': { name: 'Galaxy A51', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A315': { name: 'Galaxy A31', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A705': { name: 'Galaxy A70', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A507': { name: 'Galaxy A50s', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A505': { name: 'Galaxy A50', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A307': { name: 'Galaxy A30s', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 720 },
  'SM-A305': { name: 'Galaxy A30', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A205': { name: 'Galaxy A20', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A236': { name: 'Galaxy A23 5G', panel: 'PLS LCD', maxHz: 120, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A226': { name: 'Galaxy A22 5G', panel: 'TFT LCD', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A225': { name: 'Galaxy A22', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A326': { name: 'Galaxy A32 5G', panel: 'TFT LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A136': { name: 'Galaxy A13 5G', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A135': { name: 'Galaxy A13', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-A125': { name: 'Galaxy A12', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A217': { name: 'Galaxy A21s', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A215': { name: 'Galaxy A21', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A115': { name: 'Galaxy A11', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A047': { name: 'Galaxy A04s', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A045': { name: 'Galaxy A04', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A037': { name: 'Galaxy A03s', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A035': { name: 'Galaxy A03', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A025': { name: 'Galaxy A02s', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A015': { name: 'Galaxy A01', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A207': { name: 'Galaxy A20s', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A107': { name: 'Galaxy A10s', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A105': { name: 'Galaxy A10', panel: 'PLS LCD', maxHz: 60, underDisplayFp: false, maxWidthPx: 720 },
  'SM-A516': { name: 'Galaxy A51 5G', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-A716': { name: 'Galaxy A71 5G', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: true, maxWidthPx: 1080 },
  // Galaxy M series
  'SM-M556': { name: 'Galaxy M55 5G', panel: 'Super AMOLED+', maxHz: 120, underDisplayFp: true, maxWidthPx: 1080 },
  'SM-M356': { name: 'Galaxy M35 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-M346': { name: 'Galaxy M34 5G', panel: 'Super AMOLED', maxHz: 120, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-M156': { name: 'Galaxy M15 5G', panel: 'Super AMOLED', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-M146': { name: 'Galaxy M14 5G', panel: 'PLS LCD', maxHz: 90, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-M536': { name: 'Galaxy M53 5G', panel: 'Super AMOLED+', maxHz: 120, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-M336': { name: 'Galaxy M33 5G', panel: 'TFT LCD', maxHz: 120, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-M526': { name: 'Galaxy M52 5G', panel: 'Super AMOLED+', maxHz: 120, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-M515': { name: 'Galaxy M51', panel: 'Super AMOLED Plus', maxHz: 60, underDisplayFp: false, maxWidthPx: 1080 },
  'SM-M315': { name: 'Galaxy M31', panel: 'Super AMOLED', maxHz: 60, underDisplayFp: false, maxWidthPx: 1080 },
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

/**
 * 2026 Samsung Mobile Security update scope (security.samsungmobile.com/workScope.smsb)
 * + generational battery cycle rating (S23 & older: 500, 2024: 1000, S25/Fold7/A56+: 2000)
 * + USB 3.2 SuperSpeed hardware support (Galaxy S, Note, Z Fold = true; A, M, Z Flip = false).
 */
const RATED_2000_PREFIXES = new Set([
  'SM-S948', 'SM-S946', 'SM-S941', // S26 series
  'SM-S938', 'SM-S937', 'SM-S936', 'SM-S931', 'SM-S731', // S25 series
  'SM-F966', 'SM-F761', 'SM-F751', // Z Fold7 / Flip7
  'SM-A566', 'SM-A366', 'SM-A266', 'SM-A165', 'SM-A166', // 2025-2026 A series
]);

const RATED_1000_PREFIXES = new Set([
  'SM-S928', 'SM-S926', 'SM-S921', 'SM-S721', // S24 series
  'SM-F956', 'SM-F741', // Z Fold6 / Flip6
  'SM-A556', 'SM-A356', 'SM-A256', 'SM-A155', 'SM-A156', 'SM-M556', 'SM-M356', 'SM-M156',
]);

const USB3_CAPABLE_PREFIXES = new Set([
  // Galaxy S26 - S8 (except S10 Lite which is USB 2.0)
  'SM-S948', 'SM-S946', 'SM-S941',
  'SM-S938', 'SM-S937', 'SM-S936', 'SM-S931', 'SM-S731',
  'SM-S928', 'SM-S926', 'SM-S921', 'SM-S721',
  'SM-S918', 'SM-S916', 'SM-S911', 'SM-S711',
  'SM-S908', 'SM-S906', 'SM-S901',
  'SM-G998', 'SM-G996', 'SM-G991', 'SM-G990',
  'SM-G988', 'SM-G986', 'SM-G985', 'SM-G981', 'SM-G980', 'SM-G780', 'SM-G781',
  'SM-G975', 'SM-G973', 'SM-G970',
  'SM-G965', 'SM-G960', 'SM-G955', 'SM-G950',
  // Galaxy Note (except Note10 Lite which is USB 2.0)
  'SM-N986', 'SM-N985', 'SM-N981', 'SM-N980',
  'SM-N975', 'SM-N970', 'SM-N960', 'SM-N950',
  // Galaxy Z Fold (Flip series uses USB 2.0 on Flip3-5; Flip6/7 remain USB 3.2 on Flip6/7? Keep Fold3-7 strict USB 3.2)
  'SM-F966', 'SM-F956', 'SM-F946', 'SM-F936', 'SM-F926',
]);

const UPDATE_SUPPORT_2026: Record<string, ModelUpdateSupportInfo> = {
  // Monthly (7 years: S24-S26, Fold6-7, Flip6-7, A56/A36/A26/A16 6 years)
  'SM-S948': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2033’e kadar)' },
  'SM-S946': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2033’e kadar)' },
  'SM-S941': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2033’e kadar)' },
  'SM-S938': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2032’ye kadar)' },
  'SM-S937': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2032’ye kadar)' },
  'SM-S936': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2032’ye kadar)' },
  'SM-S931': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2032’ye kadar)' },
  'SM-S731': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2032’ye kadar)' },
  'SM-S928': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2031’e kadar)' },
  'SM-S926': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2031’e kadar)' },
  'SM-S921': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2031’e kadar)' },
  'SM-S721': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2031’e kadar)' },
  'SM-S918': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-S916': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-S911': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-S711': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-F966': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2032’ye kadar)' },
  'SM-F761': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2032’ye kadar)' },
  'SM-F751': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2032’ye kadar)' },
  'SM-F956': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2031’e kadar)' },
  'SM-F741': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2031’e kadar)' },
  'SM-F946': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-F731': { cadence: 'monthly', label: 'Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-A566': { cadence: 'monthly', label: 'Aylık / Kurumsal Güncelleme (2031’e kadar)' },
  'SM-A556': { cadence: 'monthly', label: 'Aylık / Kurumsal Güncelleme (2029’a kadar)' },
  'SM-A546': { cadence: 'monthly', label: 'Aylık / Kurumsal Güncelleme (2028’e kadar)' },
  // Quarterly (2026 workScope.smsb)
  'SM-S908': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-S906': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-S901': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-G990': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (S21 FE — 2027’ye kadar)' },
  'SM-F936': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-F721': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-A366': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2031’e kadar)' },
  'SM-A266': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2031’e kadar)' },
  'SM-A165': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2030’a kadar)' },
  'SM-A166': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2030’a kadar)' },
  'SM-A065': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-A057': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-A055': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-A356': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2029’a kadar)' },
  'SM-A256': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-A155': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-A156': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-A346': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-A245': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-A145': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-A146': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-A536': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-A336': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-A736': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-M556': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2029’a kadar)' },
  'SM-M356': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2029’a kadar)' },
  'SM-M346': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2028’e kadar)' },
  'SM-M156': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2029’a kadar)' },
  'SM-M146': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi (2027’ye kadar)' },
  'SM-M536': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi' },
  'SM-M336': { cadence: 'quarterly', label: '3 Aylık Güvenlik Güncellemesi' },
  // EOL (S21 series ended Feb 2026; older S/Note/Fold1-3/A52 and earlier ended)
  'SM-G998': { cadence: 'eol', label: 'Güvenlik Desteği Sona Erdi (Şubat 2026)' },
  'SM-G996': { cadence: 'eol', label: 'Güvenlik Desteği Sona Erdi (Şubat 2026)' },
  'SM-G991': { cadence: 'eol', label: 'Güvenlik Desteği Sona Erdi (Şubat 2026)' },
};

export function lookupModelSpec(modelCode: string): SamsungModelSpec | null {
  const normalized = modelCode.trim().toUpperCase().split('/')[0];
  const prefix7 = normalized.slice(0, 7);
  const base = SAMSUNG_MODEL_SPECS[prefix7];
  if (!base) return null;
  const ratedCycles = RATED_2000_PREFIXES.has(prefix7)
    ? 2000
    : RATED_1000_PREFIXES.has(prefix7)
    ? 1000
    : 500;
  const supportsUsb3 = USB3_CAPABLE_PREFIXES.has(prefix7);
  const updateSupport: ModelUpdateSupportInfo = UPDATE_SUPPORT_2026[prefix7] ?? {
    cadence: 'eol',
    label: 'Güvenlik Güncellemesi Desteği Sona Erdi',
  };
  return {
    ...base,
    ratedCycles,
    supportsUsb3,
    updateSupport,
  };
}

export function parseFlexibleSamsungDate(raw: string | null | undefined): {
  utcMs: number;
  raw8: string;
  label: string;
} | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /^none$/i.test(trimmed) || /^0+$/.test(trimmed)) return null;
  let y = 0;
  let m = 0;
  let d = 0;
  const sepMatch = trimmed.match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})$/);
  if (sepMatch) {
    y = parseInt(sepMatch[1], 10);
    m = parseInt(sepMatch[2], 10);
    d = parseInt(sepMatch[3], 10);
  } else {
    const digits = trimmed.replace(/[^0-9]/g, '');
    if (digits.length < 8) return null;
    y = parseInt(digits.slice(0, 4), 10);
    m = parseInt(digits.slice(4, 6), 10);
    d = parseInt(digits.slice(6, 8), 10);
  }
  if (y < 2012 || y > 2035 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const utcMs = Date.UTC(y, m - 1, d);
  const dt = new Date(utcMs);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  const raw8 = `${String(y).padStart(4, '0')}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
  return {
    utcMs,
    raw8,
    label: `${d} ${TURKISH_MONTHS[m - 1]} ${y}`,
  };
}

export function resolveMarketingName(
  modelCode: string,
  propMarketingName?: string,
  manufacturer?: string
): string {
  const cleanedProp = (propMarketingName || '').trim();
  const cleanMfg = (manufacturer || '').trim();
  const isNonSamsung =
    cleanMfg.length > 0 && !cleanMfg.toLowerCase().includes('samsung');

  if (isNonSamsung) {
    if (cleanedProp && cleanedProp.length > 2) {
      return cleanedProp.toLowerCase().startsWith(cleanMfg.toLowerCase())
        ? cleanedProp
        : `${cleanMfg} ${cleanedProp}`;
    }
    return `${cleanMfg} ${modelCode.trim()}`.trim();
  }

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
  countryIsoRaw?: string,
  activatedCscRaw?: string
): {
  cscCode: string;
  cscCountryLabel: string;
  activatedCscCode: string | null;
  cscTampered: boolean;
  origin: OriginClassification;
  originBadgeText: string;
  originDetailText: string;
  hardwareRegionHint: string | null;
} {
  const csc = (cscCodeRaw || '').trim().toUpperCase();
  const iso = (countryIsoRaw || '').trim().toUpperCase();
  const actClean = (activatedCscRaw || '').trim().toUpperCase();
  const activatedCscCode =
    /^[A-Z0-9]{3}$/.test(actClean) && actClean !== 'UNK' && actClean !== 'NON' ? actClean : null;
  const hw = detectHardwareRegionFromModel(modelCode);

  if (hw.isStrictlyForeignHardware) {
    const cscInfo = CSC_REGION_MAP[csc];
    const regionDesc = hw.regionLabel || 'Yurtdışı Donanım';
    const tampered = csc === 'TUR';
    return {
      cscCode: csc || 'BİLİNMİYOR',
      cscCountryLabel: cscInfo ? `${cscInfo.label} (${regionDesc})` : regionDesc,
      activatedCscCode,
      cscTampered: tampered,
      origin: 'FOREIGN',
      originBadgeText: tampered ? 'Yurtdışı (Bölge Kodu Değiştirilmiş)' : 'Yurtdışı Cihazı',
      originDetailText: tampered
        ? `Dikkat: Yazılım kodu TUR görünse de donanım modeli (${modelCode}) yurtdışı üretimdir.`
        : `${regionDesc} (${csc || 'Yurtdışı'}). Türkiye resmi distribütör cihazı değildir.`,
      hardwareRegionHint: hw.regionLabel,
    };
  }

  // SamFw / CSC-change spoofing detection: active CSC is TUR, but bootloader factory activation CSC is foreign!
  if (csc === 'TUR' && activatedCscCode && activatedCscCode !== 'TUR') {
    const actInfo = CSC_REGION_MAP[activatedCscCode];
    const actDesc = actInfo ? `${actInfo.label} [${activatedCscCode}]` : activatedCscCode;
    return {
      cscCode: 'TUR',
      cscCountryLabel: `Aktif: TUR • Fabrika İlk Bölgesi: ${actDesc}`,
      activatedCscCode,
      cscTampered: true,
      origin: 'FOREIGN',
      originBadgeText: 'Yurtdışı (Bölge Kodu Değiştirilmiş)',
      originDetailText: `Dikkat: Aktif yazılım kodu TUR görünse de cihazın fabrika ilk aktivasyon kodu (${activatedCscCode}) yurtdışı çıkışlıdır. Bölge kodu yazılımla (SamFw vb.) sonradan TUR yapılmış olabilir.`,
      hardwareRegionHint: `Fabrika İlk Bölge Kodu: ${activatedCscCode}`,
    };
  }

  if (csc === 'TUR') {
    return {
      cscCode: 'TUR',
      cscCountryLabel: 'Türkiye (TUR)',
      activatedCscCode,
      cscTampered: false,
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
      activatedCscCode,
      cscTampered: false,
      origin: info.isTurkey ? 'TR_OFFICIAL' : 'FOREIGN',
      originBadgeText: info.isTurkey ? 'Türkiye Cihazı (TR)' : 'Yurtdışı Cihazı',
      originDetailText: info.isTurkey
        ? 'Samsung Türkiye resmi bölge kodu doğrulandı.'
        : `Bölge kodu ${csc} (${info.label}). Türkiye dışı pazar için üretilmiş cihaz.`,
      hardwareRegionHint: null,
    };
  }

  if (csc) {
    if (iso === 'TR') {
      // Unknown code but the phone reports Turkey (e.g. operator-specific firmware):
      // neither proven Turkish nor proven foreign — let the e-Devlet query decide.
      return {
        cscCode: csc,
        cscCountryLabel: `Türkiye / Özel Kod [${csc}]`,
        activatedCscCode,
        cscTampered: false,
        origin: 'UNKNOWN',
        originBadgeText: 'Menşei Teyit Edilmeli',
        originDetailText: `Cihaz Türkiye'de kullanılıyor ancak bölge kodu "${csc}" Samsung Türkiye resmi kodu (TUR) değil. Operatör yazılımı olabilir; IMEI kaydını e-Devlet üzerinden kontrol edin.`,
        hardwareRegionHint: null,
      };
    }
    return {
      cscCode: csc,
      cscCountryLabel: `Yurtdışı Bölge Kodu [${csc}]`,
      activatedCscCode,
      cscTampered: false,
      origin: 'FOREIGN',
      originBadgeText: 'Yurtdışı Cihazı',
      originDetailText: `Cihazın bölge kodu "${csc}" olarak kayıtlı (Samsung Türkiye resmi kodu TUR değildir).`,
      hardwareRegionHint: null,
    };
  }

  return {
    cscCode: 'BİLİNMİYOR',
    cscCountryLabel: 'Tespit Edilemedi',
    activatedCscCode,
    cscTampered: false,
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
      A: 2027,
      B: 2028,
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
    case 7:
      return 'Aşırı Soğuk / Sensör Hatası';
    default:
      return 'Bilinmiyor';
  }
}

export function validateImeiLuhn(raw: string): {
  valid: boolean;
  cleaned: string;
  reason?: string;
} {
  const cleaned = (raw || '').replace(/\D/g, '');
  if (cleaned.length === 0) {
    return { valid: true, cleaned: '' };
  }
  if (cleaned.length !== 15) {
    return { valid: false, cleaned, reason: 'IMEI numarası tam 15 rakam olmalıdır.' };
  }
  if (/^(\d)\1{14}$/.test(cleaned)) {
    return { valid: false, cleaned, reason: 'Geçersiz tekrarlı IMEI numarası.' };
  }

  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let digit = parseInt(cleaned[i], 10);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  if (sum % 10 !== 0) {
    return {
      valid: false,
      cleaned,
      reason: 'IMEI kontrol basamağı (Luhn) hatalı — rakamları *#06# ekranından tekrar kontrol edin.',
    };
  }
  return { valid: true, cleaned };
}

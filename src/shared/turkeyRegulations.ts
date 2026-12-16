import { BtkVerificationStatus, OriginClassification, SmartRiskFinding } from './types';

/**
 * 2026 Turkey telecommunications & secondhand device regulation constants (updatable in one place).
 * - IMEI passport registration fee (2026): 54.258 TL
 * - Unregistered usage allowance per IMEI slot per calendar year: 120 days
 * - Registration application deadline from border entry: 365 days
 * - Passport-registered single-TC-identity SIM lock duration: 3 calendar years
 * - Ministry of Trade Refurbished Goods (YUBIS / TS 13906) effective date: 1 August 2026
 */
export const TURKEY_REGULATIONS_2026 = {
  year: 2026,
  imeiRegistrationFeeTl: 54258,
  imeiRegistrationFeeFormatted: '54.258 TL',
  unregisteredUsageDaysPerImei: 120,
  passportRegistrationDeadlineDays: 365,
  passportSimLockCalendarYears: 3,
  yubisEffectiveDateIso: '2026-08-01',
  yubisEffectiveDateLabel: '1 Ağustos 2026',
  samsungTurkeyWarrantyUrl: 'https://www.samsung.com/tr/support/warranty/',
} as const;

export interface TurkeyBtkCrossCheckResult {
  scorePenalty: number;
  findings: SmartRiskFinding[];
}

/**
 * Evaluates 2026 Turkish BTK IMEI rules & CSC cross-checks:
 * 1. Passport-registered devices carry a critical 3-calendar-year single T.C. identity SIM lock.
 * 2. Unregistered devices face 120-day temporary usage, 365-day entry deadline, and 54.258 TL fee.
 * 3. Active CSC = TUR while BTK says passport/unregistered reveals parallel import or SamFw CSC change.
 */
export function evaluateTurkeyBtkCrossCheck(params: {
  btkStatus: BtkVerificationStatus;
  cscCode: string;
  activatedCscCode?: string | null;
  origin: OriginClassification;
}): TurkeyBtkCrossCheckResult {
  const findings: SmartRiskFinding[] = [];
  let scorePenalty = 0;

  const activeCsc = (params.cscCode || '').trim().toUpperCase();
  const reg = TURKEY_REGULATIONS_2026;

  if (params.btkStatus === 'registered_passport') {
    scorePenalty += 12;
    findings.push({
      id: 'btk-passport-3year-lock',
      severity: 'critical',
      title: `Pasaport Kayıtlı Cihaz — ${reg.passportSimLockCalendarYears} Takvim Yılı Tek T.C. Kimlik Hat Kilidi!`,
      description: `${reg.year} BTK mevzuatına göre yolcu beraberi pasaport kayıtlı cihazlar kayıt yılı dahil ${reg.passportSimLockCalendarYears} takvim yılı boyunca YALNIZCA kaydı yapan kişinin T.C. kimliğine kayıtlı GSM hatlarıyla çalışır. Alıcı kendi hattını taktığında şebeke açılmayabilir (2026 IMEI harcı: ${reg.imeiRegistrationFeeFormatted}).`,
    });
  } else if (params.btkStatus === 'unregistered') {
    findings.push({
      id: 'btk-unregistered-2026-cost',
      severity: 'warning',
      title: `Kayıt Dışı Cihaz — ${reg.year} IMEI Kayıt Harcı ${reg.imeiRegistrationFeeFormatted}`,
      description: `Kayıt dışı cihazlar her IMEI yuvası için yılda en fazla ${reg.unregisteredUsageDaysPerImei} gün şebeke alır; yurda girişten itibaren ${reg.passportRegistrationDeadlineDays} gün içinde ${reg.imeiRegistrationFeeFormatted} harç ödenerek pasaport kaydı yapılmazsa kapatılır.`,
    });
  }

  // Cross-check: Active CSC says TUR (Turkey official) but BTK says passport or unregistered!
  if (
    activeCsc === 'TUR' &&
    (params.btkStatus === 'registered_passport' || params.btkStatus === 'unregistered')
  ) {
    scorePenalty += 14;
    findings.push({
      id: 'btk-tur-csc-mismatch',
      severity: 'critical',
      title: 'TUR Bölge Kodu ile BTK Kaydı Uyuşmuyor (Paralel İthalat / CSC Değişimi!)',
      description: `Cihazın aktif yazılım bölge kodu Türkiye (TUR) görünmesine rağmen e-Devlet/BTK sorgusu cihazın "${
        params.btkStatus === 'registered_passport' ? 'Pasaport Kayıtlı' : 'Kayıt Dışı'
      }" olduğunu gösteriyor. Yurtdışı cihaza sonradan Türkiye yazılımı/CSC yüklenmiş olabilir; Resmi Samsung Türkiye garantisi geçerli olmayabilir.`,
    });
  }

  return { scorePenalty, findings };
}

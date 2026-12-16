import {
  DeviceAccounts,
  DevicePrivacyAudit,
  DeviceSecurity,
  DeviceStability,
} from './types';

export interface PreWipeCheckResult {
  readyToWipe: boolean;
  blockers: string[];
  warnings: string[];
  cryptoEncrypted: boolean | null;
  googleAccountsCount: number;
  samsungAccountsCount: number;
  fmmActive: boolean;
  mdmOrKgLocked: boolean;
}

export interface PostWipeVerificationResult {
  verified: boolean;
  methodLabel: string;
  standardReference: string;
  checks: Array<{
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
  summary: string;
}

/**
 * Pre-wipe safety gate (NIST SP 800-88 Rev. 2 / IEEE 2883):
 * Verifies encryption (ro.crypto.state=encrypted) and blocks factory reset if Google FRP,
 * Samsung Account, Samsung Find remote unlock, or MDM/Knox Guard lock is still active.
 */
export function evaluatePreWipeReadiness(params: {
  security: DeviceSecurity;
  accounts?: DeviceAccounts | null;
  privacyAudit?: DevicePrivacyAudit | null;
}): PreWipeCheckResult {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const cryptoRaw = (params.security.cryptoState || '').trim().toLowerCase();
  const cryptoEncrypted =
    cryptoRaw === 'encrypted' ? true : cryptoRaw === 'unencrypted' ? false : null;

  const googleAccountsCount = params.accounts?.googleAccountCount ?? 0;
  const samsungAccountsCount = params.accounts?.samsungAccountCount ?? 0;
  const fmmActive = params.privacyAudit?.fmmUnlockRecovery === true;
  const kgUpper = (params.security.knoxGuardState || '').trim().toUpperCase();
  const mdmOrKgLocked =
    Boolean(params.security.mdmOwnerDetected) ||
    kgUpper === 'LOCKED' ||
    kgUpper === 'PRENORMAL' ||
    kgUpper === 'ACTIVE' ||
    kgUpper === 'BLINKING';

  if (googleAccountsCount > 0) {
    blockers.push(
      `Telefonda ${googleAccountsCount} Google hesabı açık (FRP Kilidi riski!). Önce Ayarlar > Hesaplar bölümünden kaldırın.`
    );
  }
  if (samsungAccountsCount > 0) {
    blockers.push(
      `Telefonda ${samsungAccountsCount} Samsung hesabı açık (Yeniden Etkinleştirme Kilidi riski!). Önce şifreyle çıkış yapın.`
    );
  }
  if (fmmActive) {
    blockers.push(
      'Samsung Bul (Find My Mobile) uzaktan kilit açma/takip ayarı açık. Önce Ayarlar > Güvenlik > Cihazımı Bul altından kapatın.'
    );
  }
  if (mdmOrKgLocked) {
    blockers.push(
      'Kurumsal MDM veya Knox Guard kilidi aktif — fabrika sıfırlaması sonrası cihaz uzaktan tekrar kilitlenebilir!'
    );
  }
  if (cryptoEncrypted === false) {
    warnings.push(
      'Depolama şifrelemesi (ro.crypto.state=encrypted) aktif görünmüyor; kriptografik silme (Purge) garanti edilemez.'
    );
  }
  if (params.accounts && !params.accounts.readOk) {
    warnings.push(
      'Hesap listesi okunamadı — sıfırlamadan önce Ayarlar > Hesaplar ve yedekleme menüsünden hesap kalmadığını gözle doğrulayın.'
    );
  }

  return {
    readyToWipe: blockers.length === 0,
    blockers,
    warnings,
    cryptoEncrypted,
    googleAccountsCount,
    samsungAccountsCount,
    fmmActive,
    mdmOrKgLocked,
  };
}

/**
 * Post-wipe verification (NIST SP 800-88 Rev. 2 Cryptographic Erase / Purge & IEEE 2883):
 * Confirms 0 accounts, 0 third-party user apps (excluding SamCheck companion),
 * hardware-backed encryption active, and boot_count recorded for the PDF Data Wipe Certificate.
 */
export function evaluatePostWipeVerification(params: {
  security: DeviceSecurity;
  accounts?: DeviceAccounts | null;
  privacyAudit?: DevicePrivacyAudit | null;
  stability?: DeviceStability | null;
  thirdPartyAppCount?: number | null;
}): PostWipeVerificationResult {
  const cryptoOk = (params.security.cryptoState || '').trim().toLowerCase() === 'encrypted';
  const accountsZero =
    params.accounts?.readOk === true &&
    params.accounts.googleAccountCount === 0 &&
    params.accounts.samsungAccountCount === 0 &&
    params.accounts.totalAccountCount === 0;
  const appsZero =
    typeof params.thirdPartyAppCount === 'number' && params.thirdPartyAppCount === 0;
  const noExtraUsers = (params.privacyAudit?.secondaryUsers.length ?? 0) === 0;
  const bootRecorded =
    params.stability?.bootCount !== null && params.stability?.bootCount !== undefined;

  const checks = [
    {
      id: 'crypto',
      label: 'Donanım Tabanlı Şifreleme (FBE / Cryptographic Erase)',
      passed: cryptoOk,
      detail: cryptoOk
        ? 'ro.crypto.state = encrypted (Anahtar imhasıyla kriptografik silme destekli)'
        : `Okunan durum: ${params.security.cryptoState || 'Bilinmiyor'}`,
    },
    {
      id: 'accounts',
      label: 'Google (FRP), Samsung ve Diğer Hesaplar',
      passed: accountsZero,
      detail: accountsZero
        ? '0 Hesap (FRP ve Samsung hesabı tamamen temiz)'
        : params.accounts
        ? `Toplam ${params.accounts.totalAccountCount} hesap bulundu (Google: ${params.accounts.googleAccountCount}, Samsung: ${params.accounts.samsungAccountCount})`
        : 'Hesap listesi doğrulanamadı',
    },
    {
      id: 'apps',
      label: 'Kullanıcı 3. Parti Uygulamaları',
      passed: appsZero,
      detail: appsZero
        ? '0 Kullanıcı Uygulaması (Temiz kurulum)'
        : typeof params.thirdPartyAppCount === 'number'
        ? `${params.thirdPartyAppCount} adet 3. parti uygulama kurulu görünüyor`
        : 'Paket listesi henüz okunmadı',
    },
    {
      id: 'users',
      label: 'İkincil Kullanıcı / Gizli Profil',
      passed: noExtraUsers,
      detail: noExtraUsers
        ? 'Ek kullanıcı veya gizli iş profili yok'
        : `Bulunan ek profil: ${params.privacyAudit?.secondaryUsers.join(', ')}`,
    },
    {
      id: 'boot-count',
      label: 'Sıfırlama Sonrası Açılış Sayacı (boot_count)',
      passed: bootRecorded,
      detail: bootRecorded
        ? `Son sıfırlamadan beri ${params.stability?.bootCount} açılış`
        : 'boot_count okunamadı',
    },
  ];

  const verified = cryptoOk && accountsZero && appsZero && noExtraUsers;

  return {
    verified,
    methodLabel: cryptoOk
      ? 'NIST SP 800-88 Rev. 2 Purge (Kriptografik Silme — Fabrika Sıfırlaması)'
      : 'NIST SP 800-88 Rev. 2 Clear (Mantıksal Fabrika Sıfırlaması)',
    standardReference: 'NIST SP 800-88 Rev. 2 / IEEE Std 2883-2022',
    checks,
    summary: verified
      ? 'Cihazda hiçbir Google/Samsung hesabı, ikincil profil veya 3. parti kullanıcı uygulaması bulunmadığı ve donanım şifrelemesinin aktif olduğu doğrulanmıştır.'
      : 'Doğrulama tamamlanamadı — sıfırlama sonrası tüm hesapların ve kullanıcı uygulamalarının temizlendiğinden emin olun.',
  };
}

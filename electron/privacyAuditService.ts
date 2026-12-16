import { DevicePrivacyAudit } from '../src/shared/types';

/**
 * Trusted system + mainstream password managers / accessibility tools that must NOT trigger
 * stalkerware false positives when enabled in Accessibility, Notification Listeners, or Device Admin.
 */
const TRUSTED_PACKAGE_PREFIXES = [
  'com.samsung.',
  'com.sec.',
  'com.google.',
  'com.android.',
  'android',
  'com.microsoft.appmanager',
  'com.microsoft.office',
  'com.bitwarden.',
  'com.x8bit.bitwarden',
  'com.onepassword.',
  'com.agilebits.onepassword',
  'com.dashlane',
  'com.lastpass.',
  'keepass2android.',
  'com.kunzisoft.keepass',
  'com.nordpass.',
  'proton.android.pass',
  'com.whatsapp',
  'org.telegram.',
  'com.samcheck.companion',
];

/** Trusted official app store installer packages for `pm list packages -3 -i` */
const TRUSTED_INSTALLERS = new Set([
  'com.android.vending',
  'com.sec.android.app.samsungapps',
  'com.samsung.android.app.omcagent',
  'com.google.android.packageinstaller', // note: manual APK sideload also reports packageinstaller!
]);

/** Known open-source stalkerware / spyware IoC signatures (Echap / Coalition Against Stalkerware) */
const STALKERWARE_IOC_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bmspy\b|com\.mspy/i, label: 'mSpy' },
  { pattern: /flexispy|com\.vvt\./i, label: 'FlexiSPY' },
  { pattern: /cerberus|com\.lsdroid\.cerberus/i, label: 'Cerberus' },
  { pattern: /hoverwatch|com\.refog\./i, label: 'Hoverwatch' },
  { pattern: /cocospy|spyic|spyzie|minspy/i, label: 'Spyic/Cocospy' },
  { pattern: /kidsguard|clevguard/i, label: 'KidsGuard/ClevGuard' },
  { pattern: /thetruthspy|ispyoo|copy9/i, label: 'TheTruthSpy' },
  { pattern: /mobistealth|stealthgenie/i, label: 'MobiStealth' },
  { pattern: /\beyezy\b|umobix|xnspy/i, label: 'eyeZy/uMobix/XNSPY' },
  { pattern: /com\.trackview|hiddeneye|spyhuman|phonemonitor/i, label: 'Gizli İzleme Aracı' },
];

export function isTrustedSystemOrAllowlistedPkg(pkg: string): boolean {
  const lower = (pkg || '').trim().toLowerCase();
  if (!lower || lower === 'null' || lower === 'none') return true;
  return TRUSTED_PACKAGE_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

function extractPackagesFromComponentList(raw: string): string[] {
  const cleaned = (raw || '').trim();
  if (!cleaned || /^null$/i.test(cleaned)) return [];
  const pkgs = new Set<string>();
  for (const part of cleaned.split(':')) {
    const token = part.trim();
    if (!token) continue;
    const pkg = token.split('/')[0].trim();
    if (pkg && /^[a-zA-Z0-9._-]+$/.test(pkg) && !isTrustedSystemOrAllowlistedPkg(pkg)) {
      pkgs.add(pkg);
    }
  }
  return Array.from(pkgs);
}

/**
 * Parses batched root-free ADB privacy/stalkerware diagnostics:
 * accessibility services, notification listeners, active Device Admins, always-on VPN,
 * secondary users/profiles, sideloaded packages + Echap IoC matches, Wireless ADB, and Samsung Find.
 */
export function parsePrivacyAuditOutput(params: {
  rawAccessibility: string;
  rawNotificationListeners: string;
  rawDevicePolicy: string;
  rawAlwaysOnVpn: string;
  rawUsers: string;
  rawThirdPartyInstallers: string;
  rawAdbWifi: string;
  rawFmmUnlock: string;
  rawFmmCommunity: string;
}): DevicePrivacyAudit {
  const suspiciousAccessibilityServices = extractPackagesFromComponentList(params.rawAccessibility);
  const suspiciousNotificationListeners = extractPackagesFromComponentList(
    params.rawNotificationListeners
  );

  // Active Device Admins in `dumpsys device_policy` (lines containing ComponentInfo{pkg/...})
  const adminPkgs = new Set<string>();
  for (const m of (params.rawDevicePolicy || '').matchAll(/ComponentInfo\{([a-zA-Z0-9._-]+)\//g)) {
    const pkg = m[1];
    if (!isTrustedSystemOrAllowlistedPkg(pkg)) {
      adminPkgs.add(pkg);
    }
  }
  const suspiciousDeviceAdmins = Array.from(adminPkgs);

  // Always-on VPN
  const vpnRaw = (params.rawAlwaysOnVpn || '').trim();
  const alwaysOnVpnApp =
    vpnRaw && !/^(null|none)$/i.test(vpnRaw) && !isTrustedSystemOrAllowlistedPkg(vpnRaw)
      ? vpnRaw
      : null;

  // Secondary users / hidden profiles / Private Space (any UserInfo{id:...} where id != 0)
  const secondaryUsers: string[] = [];
  for (const line of (params.rawUsers || '').replace(/\r/g, '').split('\n')) {
    const um = line.match(/UserInfo\{(\d+):([^:}]+):/i);
    if (um) {
      const uid = parseInt(um[1], 10);
      const name = um[2].trim();
      if (!Number.isNaN(uid) && uid !== 0) {
        secondaryUsers.push(`${name} (u${uid})`);
      }
    }
  }

  // Sideloaded packages (`pm list packages -3 -i` -> `package:com.foo installer=null`) & Stalkerware IoC
  const sideloadedPackages: string[] = [];
  const stalkerwareMatches: string[] = [];
  for (const line of (params.rawThirdPartyInstallers || '').replace(/\r/g, '').split('\n')) {
    const pm = line.trim().match(/^package:([a-zA-Z0-9._-]+)\s+installer=(\S*)/i);
    if (!pm) continue;
    const pkg = pm[1];
    const installer = (pm[2] || '').trim().toLowerCase();
    if (pkg === 'com.samcheck.companion') continue;

    for (const ioc of STALKERWARE_IOC_PATTERNS) {
      if (ioc.pattern.test(pkg)) {
        stalkerwareMatches.push(`${pkg} (${ioc.label})`);
        break;
      }
    }

    // Play Store & Galaxy Store are official; null/empty/manual packageinstaller = sideloaded
    const isOfficialStore =
      installer === 'com.android.vending' ||
      installer === 'com.sec.android.app.samsungapps' ||
      installer === 'com.samsung.android.app.omcagent' ||
      (TRUSTED_INSTALLERS.has(installer) && installer !== 'com.google.android.packageinstaller');
    if (!isOfficialStore && !isTrustedSystemOrAllowlistedPkg(pkg)) {
      sideloadedPackages.push(pkg);
    }
  }

  const wirelessAdbEnabled = (params.rawAdbWifi || '').trim() === '1';

  const parseBoolSetting = (raw: string): boolean | null => {
    const v = (raw || '').trim().toLowerCase();
    if (v === '1' || v === 'true') return true;
    if (v === '0' || v === 'false') return false;
    return null;
  };

  return {
    readOk: true,
    suspiciousAccessibilityServices,
    suspiciousNotificationListeners,
    suspiciousDeviceAdmins,
    alwaysOnVpnApp,
    secondaryUsers,
    sideloadedPackages,
    stalkerwareMatches,
    wirelessAdbEnabled,
    fmmUnlockRecovery: parseBoolSetting(params.rawFmmUnlock),
    fmmCommunityFinding: parseBoolSetting(params.rawFmmCommunity),
  };
}

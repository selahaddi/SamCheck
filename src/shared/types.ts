export type ConnectionStatus =
  | 'disconnected'
  | 'unauthorized'
  | 'connecting'
  | 'connected'
  | 'adb_missing'
  | 'error';

export type OverallVerdict = 'clean' | 'attention' | 'risky';

export type OriginClassification = 'TR_OFFICIAL' | 'FOREIGN' | 'UNKNOWN';

export type RiskSeverity = 'critical' | 'warning' | 'info' | 'good';

export interface SmartRiskFinding {
  id: string;
  severity: RiskSeverity;
  title: string;
  description: string;
  actionLabel?: string;
  actionUrl?: string;
}

export interface DeviceIdentity {
  marketingName: string;
  modelCode: string;
  manufacturer?: string;
  isSamsungDevice?: boolean;
  serialNumber: string;
  manufactureDateLabel: string;
  manufactureYear: number | null;
  manufactureMonth: number | null;
  cscCode: string;
  cscCountryLabel: string;
  activatedCscCode?: string | null;
  cscTampered?: boolean;
  origin: OriginClassification;
  originBadgeText: string;
  originDetailText: string;
  hardwareRegionHint: string | null;
  imei1?: string | null;
  imei2?: string | null;
  basebandVersion?: string | null;
  imeiCertStatus?: string | null;
  /** Motherboard factory RF calibration date (getprop ril.rfcal_date / *#12580*369# equivalent) */
  rfCalDateRaw?: string | null;
  rfCalDateLabel?: string | null;
  rfCalDate2Raw?: string | null;
}

export interface DeviceSecurity {
  knoxTripped: boolean | null;
  knoxRawValue: string;
  bootloaderLocked: boolean | null;
  verifiedBootState: string;
  isRooted: boolean;
  isOfficialRom: boolean;
  selinuxEnforcing: boolean | null;
  knoxGuardState?: string | null;
  mdmOwnerDetected?: boolean;
  vbmetaUnlocked?: boolean | null;
  /** Storage encryption state from ro.crypto.state (e.g. 'encrypted') for NIST SP 800-88 wipe cert */
  cryptoState?: string | null;
  /** Count of user-installed 3rd-party packages (excluding SamCheck companion) */
  thirdPartyAppCount?: number | null;
  /** Hardware-signed boot state from the companion APK (cannot be faked by hidden root) */
  hardwareAttestation?: HardwareAttestationResult | null;
}

export type CosmeticGrade = 'A+' | 'A' | 'B' | 'C' | 'D';

export interface CosmeticAssessment {
  screenGlass: 'mint' | 'light_scratches' | 'deep_scratches' | 'cracked';
  bodyFrame: 'mint' | 'minor_wear' | 'dents_scuffs' | 'cracked_bent';
  cameraGlass: 'mint' | 'light_scratches' | 'cracked';
  simTrayLdi: 'unchecked' | 'white_dry' | 'pink_red_triggered';
  grade: CosmeticGrade;
  gradeSummary: string;
  downgradeReasons: string[];
}

export type ReportTemplateMode = 'standard' | 'yubis' | 'wipe_cert';

export interface YubisComplianceData {
  edevletWhitelistChecked: boolean;
  oneYearNetworkTrafficChecked: boolean;
  activeSimCallTested: boolean;
  replacedPartsDeclaration: string;
  kvkk6698Accepted: boolean;
}

export interface HardwareAttestationResult {
  status: 'verified' | 'untrusted_root' | 'invalid_chain' | 'challenge_mismatch' | 'revoked' | 'parse_error';
  securityLevel: 'Software' | 'TrustedEnvironment' | 'StrongBox' | null;
  deviceLocked: boolean | null;
  verifiedBootState: 'Verified' | 'SelfSigned' | 'Unverified' | 'Failed' | null;
  /** YYYYMM or YYYYMMDD */
  osPatchLevel: number | null;
  rootLabel: string | null;
  revocationChecked: boolean;
  detail?: string;
}

export type BtkVerificationStatus =
  | 'unchecked'
  | 'registered_tr'
  | 'registered_passport'
  | 'unregistered'
  | 'cloned_or_blacklisted';

export type SidebarTabId =
  | 'overview'
  | 'verification'
  | 'battery'
  | 'tests'
  | 'toolbox'
  | 'history';

export type ToolboxActionType =
  | 'open_software_dialer'
  | 'open_battery_settings'
  | 'reboot_normal'
  | 'reboot_recovery'
  | 'reboot_download';

export interface DeviceScreenshotResult {
  ok: boolean;
  dataUrl?: string;
  error?: string;
}

export interface InstalledAppInfo {
  packageName: string;
  suspiciousReason?: string;
  suspiciousLevel?: 'critical' | 'warning';
}

export interface PackageScanResult {
  ok: boolean;
  /** ADB serial of the phone that was scanned (used to drop stale results after a device switch). */
  serial?: string;
  totalCount: number;
  suspiciousApps: InstalledAppInfo[];
  apps: InstalledAppInfo[];
  error?: string;
}

export interface DeviceBattery {
  healthPercent: number | null;
  healthStatusLabel: string;
  /** Which Samsung metric supplied healthPercent (One UI 6.1.1+ prefers BSOH over ASOC). */
  healthSource?: 'bsoh' | 'asoc' | null;
  bsohPercent?: number | null;
  asocPercent?: number | null;
  androidHealthCode?: number | null;
  cycleCount: number | null;
  /** True when mSavedBatteryUsage was reported as an unscaled small integer instead of hundredths. */
  cycleCountIsEstimatedRaw?: boolean;
  currentLevelPercent: number;
  temperatureCelsius: number | null;
  isCharging: boolean;
  chargingSource: string;
  calibrationDateLabel?: string | null;
  calibrationDateRaw?: string | null;
  firstUseDateRaw?: string | null;
  firstUseDateLabel?: string | null;
  manufactureDateRaw?: string | null;
  manufactureDateLabel?: string | null;
  llbCurrentRaw?: string | null;
  llbDiffWeeks?: number | null;
  /** Highest historical battery temperature recorded by Samsung driver (mSavedBatteryMaxTemp / 10) */
  maxTempHistoryCelsius?: number | null;
  /** Cell vendor/type from /sys/class/power_supply/battery/batt_type */
  batteryTypeCode?: string | null;
  /** Model generation rated charge cycle threshold (e.g. 500 for S23 and older, 2000 for S25/Fold7+) */
  ratedCycles?: number | null;
  fakeBatteryFlag?: boolean | null;
  voltageMv?: number | null;
  currentMa?: number | null;
  designCapacityMah?: number | null;
  chargeCounterMah?: number | null;
  technology?: string | null;
}

export interface DeviceStorage {
  marketingCapacityGb: number;
  totalUsableGb: number;
  usedGb: number;
  freeGb: number;
  usedPercent: number;
  readFailed?: boolean;
}

export type FotaVerificationStatus =
  | 'up_to_date'
  | 'official_outdated'
  | 'higher_binary_downgrade_locked'
  | 'unofficial_or_csc_mismatch'
  | 'offline_or_unavailable';

export type SecurityUpdateCadence = 'monthly' | 'quarterly' | 'eol' | 'unknown';

export interface DeviceSoftware {
  androidVersion: string;
  oneUiVersion: string;
  buildNumber: string;
  securityPatchDate: string;
  pdaVersion?: string | null;
  binaryBit?: string | null;
  fotaStatus?: FotaVerificationStatus;
  fotaLatestPda?: string | null;
  fotaSummary?: string | null;
  updateCadence?: SecurityUpdateCadence;
  updateSupportLabel?: string | null;
}

export interface DeviceStability {
  bootReason: string | null;
  /** Boot counter since the last factory reset (NOT lifetime boot count) */
  bootCount: number | null;
  kernelPanicInBootReason: boolean;
  dropboxLastKmsgCount: number;
  dropboxRecent7dCrashCount: number;
  dropboxTombstoneCount: number;
  dropboxRestartCount: number;
  dropboxWatchdogCount: number;
  dropboxReadOk: boolean;
  recentCrashSamples: string[];
}

export type ScreenOriginalityVerdict = 'original_likely' | 'suspicious' | 'basic_verified';

export interface DeviceDisplayHardware {
  screenVerdict: ScreenOriginalityVerdict;
  screenVerdictLabel: string;
  expectedPanelType: string;
  resolution: string;
  densityDpi: number | null;
  reportedMaxHz: number | null;
  expectedMaxHz: number | null;
  hzMismatch: boolean;
  expectedMaxWidthPx?: number | null;
  reportedMaxWidthPx?: number | null;
  resolutionDowngradeSuspected?: boolean;
  touchIcVendor: string | null;
  hasUnderDisplayFpExpected: boolean;
  fpSensorModel: string | null;
  fpUidMatched: boolean | null;
  fpCalibrationOk: boolean | null;
  activeCameraCount: number | null;
  totalSensorCount: number | null;
  hasProximitySensor: boolean;
  hasLightSensor: boolean;
  hasGyroscope: boolean;
  hasBarometer: boolean;
  /** Hardware GPU renderer line from `dumpsys SurfaceFlinger` (cannot be faked by getprop) */
  gpuGlesLine?: string | null;
  /** Touch controller name & multitouch slot capacity from `getevent -lp` */
  kernelTouchControllerName?: string | null;
  kernelMaxTouchSlots?: number | null;
  hasSPenSwitch?: boolean;
  hasLidSwitch?: boolean;
  hasHeadphoneSwitch?: boolean;
}

export interface DevicePrivacyAudit {
  readOk: boolean;
  suspiciousAccessibilityServices: string[];
  suspiciousNotificationListeners: string[];
  suspiciousDeviceAdmins: string[];
  alwaysOnVpnApp: string | null;
  secondaryUsers: string[];
  sideloadedPackages: string[];
  stalkerwareMatches: string[];
  wirelessAdbEnabled: boolean;
  fmmUnlockRecovery: boolean | null;
  fmmCommunityFinding: boolean | null;
}

export interface KernelKeyProgress {
  downCount: number;
  upCount: number;
  pressedOk: boolean;
  stuckDown: boolean;
}

export interface KernelInputSessionState {
  mode: 'idle' | 'keys' | 'ghost_touch';
  running: boolean;
  completed: boolean;
  serial: string | null;
  startedAtMs: number;
  durationMs: number;
  remainingSec: number;
  touchDevicePath: string | null;
  touchControllerName: string | null;
  maxTouchSlots: number | null;
  keys: {
    volumeUp: KernelKeyProgress;
    volumeDown: KernelKeyProgress;
    power: KernelKeyProgress;
  };
  switches: {
    sPenSupported: boolean;
    sPenToggled: boolean;
    lidSupported: boolean;
    lidToggled: boolean;
    headphoneSupported: boolean;
    headphoneToggled: boolean;
  };
  ghostTouchEvents: number;
  /** pass = 0 events, needs_wireless_verify = >=1 events while on USB (rule out cable noise) */
  ghostTouchVerdict: 'pending' | 'pass' | 'needs_wireless_verify' | 'error';
  message: string;
}

/** Signed-in accounts (types only, never names). Google = FRP lock, Samsung = Reactivation Lock. */
export interface DeviceAccounts {
  readOk: boolean;
  totalAccountCount: number;
  googleAccountCount: number;
  samsungAccountCount: number;
}

export interface DeviceConnectivity {
  simSlotCount: number | null;
  simState: string | null;
  simInserted: boolean | null;
  simLocked: boolean;
  /** True specifically when SIM_STATE_NETWORK_LOCKED (carrier lock) is detected */
  simNetworkLocked?: boolean;
  voiceServiceState: string | null;
  dataServiceState: string | null;
  /** 0 (none) – 4 (full bars) */
  signalLevel: number | null;
  networkType: string | null;
  bluetoothEnabled: boolean | null;
  bluetoothState: string | null;
  /** null = Wi-Fi antenna test not run (yet / unsupported) */
  wifiNetworksFound: number | null;
  wifiSaw5Ghz: boolean | null;
  wifiStrongestRssi: number | null;
  /** null = could not be judged (battery full, current unreadable, not on USB power) */
  chargingPortOk: boolean | null;
  chargingCurrentMa: number | null;
  /** True when the phone model supports USB 3.2 SuperSpeed hardware */
  supportsUsb3Expected?: boolean;
  usbConnectionSpeed?: 'usb3' | 'usb2' | 'unknown';
  usbSpeedRaw?: string | null;
  usbSpeedSource?: string | null;
  usbMoistureDetected?: boolean;
  usbMoistureLogCount?: number;
}

export interface DeviceInspectionReport {
  id: string;
  inspectedAtIso: string;
  isDemo: boolean;
  demoScenarioName?: string;
  verdict: OverallVerdict;
  verdictTitle: string;
  verdictSubtitle: string;
  score: number;
  identity: DeviceIdentity;
  software: DeviceSoftware;
  security: DeviceSecurity;
  battery: DeviceBattery;
  storage: DeviceStorage;
  displayHardware: DeviceDisplayHardware;
  connectivity?: DeviceConnectivity;
  accounts?: DeviceAccounts | null;
  stability?: DeviceStability | null;
  privacyAudit?: DevicePrivacyAudit | null;
  findings: SmartRiskFinding[];
}

export type ChecklistStatus = 'unchecked' | 'pass' | 'fail' | 'na';

export type ForcedTestActionType =
  | 'install_and_open_apk'
  | 'uninstall_apk'
  | 'reset_apk_tests'
  | 'apk_amoled_test'
  | 'apk_touch_grid_test'
  | 'apk_sensors_test'
  | 'apk_earpiece_test'
  | 'apk_speaker_test'
  | 'apk_mic_test'
  | 'apk_vibration_test'
  | 'apk_camera_test'
  | 'apk_torch_test'
  | 'apk_barometer_test'
  | 'apk_auto_stress_test'
  | 'apk_ghost_touch_test'
  | 'open_factory_dialer'
  | 'open_imei_dialer';

export interface PhysicalCheckItem {
  id: string;
  category: string;
  label: string;
  hint: string;
  status: ChecklistStatus;
  forcedAction?: ForcedTestActionType;
  forcedActionLabel?: string;
  secondaryAction?: ForcedTestActionType;
  secondaryActionLabel?: string;
  /** Decided by the phone's own measurements (not by a Sağlam/Kusurlu tap) */
  autoVerified?: boolean;
}

export interface CompanionApkTelemetry {
  deviceSerial?: string;
  updatedAtMs: number;
  liveHz: number;
  physicalInches: number;
  xdpi: number;
  ydpi: number;
  isHdrSupported: boolean;
  isWideColorGamut: boolean;
  hasJazzhandMultitouch: boolean;

  completedColorSteps: number;
  amoledPass: boolean | null;

  maxTouchPoints: number;
  edgeCoveragePercent: number;
  touchGridPassed: boolean;
  touchPass: boolean | null;

  proximityPassed: boolean;
  lightPassed: boolean;
  currentLux: number;
  gyroPassed: boolean;
  accelPassed: boolean;
  sensorsPass: boolean | null;

  earpiecePlayed: boolean;
  speakerPlayed: boolean;
  audioPass: boolean | null;

  micPassed: boolean;
  maxMicDb: number;
  micVerdict: boolean | null;

  volumeUpPressed: boolean;
  volumeDownPressed: boolean;
  vibrationTriggered: boolean;
  keysVibPass: boolean | null;

  cameraModuleCount: number;
  hasHardwareOis: boolean;
  torchTested: boolean;
  cameraTorchPass: boolean | null;

  hasBarometer: boolean;
  currentHpa: number;
  maxDeltaHpa: number;
  barometerSealPassed: boolean;
  bodySealPass: boolean | null;

  // v3.0 Deep Hardware Forensics (auto-probed via Android APIs)
  socModel?: string;
  gpuRenderer?: string;
  cpuCores?: number;
  cpuMaxMhz?: number;
  totalRamMb?: number;
  availRamMb?: number;
  supportedDisplayModes?: string;
  maxSupportedModeHz?: number;
  hdrMaxNits?: number;
  hdrMinNits?: number;
  cameraDetailsSummary?: string;
  totalSensorsApk?: number;
  hasNfc?: boolean;
  nfcEnabled?: boolean;
  hasWifi5Ghz?: boolean;
  hasWifi6Ghz?: boolean;
  wifiLinkMbps?: number;
  wifiRssiDbm?: number;
  hasBluetooth?: boolean;
  hasBle5Phy?: boolean;
  hasGps?: boolean;
  biometricHwStatus?: string;

  // v3.0 Automatic Full Stress & Self-Test Diagnostics
  autoStressRunning?: boolean;
  autoStressProgress?: number;
  autoStressStage?: string;
  autoStressCompleted?: boolean;
  cpuStressScore?: number;
  cpuThrottlePercent?: number;
  stressStartTempC?: number;
  stressPeakTempC?: number;
  stressTempDeltaC?: number;
  stressStartVoltMv?: number;
  stressMinVoltMv?: number;
  stressVoltSagMv?: number;
  stressBatteryDropPct?: number;
  storageWriteMbps?: number;
  storageReadMbps?: number;
  storageIntegrityOk?: boolean | null;
  ramBandwidthMbps?: number;
  ramIntegrityOk?: boolean | null;
  acousticLoopbackPassed?: boolean | null;
  acousticToneSnrDb?: number;
  vibrationAutoVerified?: boolean | null;
  /** Earpiece tone heard by a microphone (automatic, no user verdict) */
  earpieceAutoPassed?: boolean | null;
  earpieceToneSnrDb?: number;
  /** Loudspeaker tone heard by the top (camcorder) microphone */
  topMicAutoPassed?: boolean | null;
  topMicToneSnrDb?: number;
  /** Camera service confirmed the rear torch switched on */
  torchAutoVerified?: boolean | null;
  /** Stage 7 (guided keys / sensors / squeeze prompts) finished */
  guidedStageDone?: boolean;
  vibrationAccelPeak?: number;
  cameraLiveOpenPassed?: boolean | null;
  cameraLiveOpenedCount?: number;
  cameraLiveError?: string;

  /** Stage 6 ran with the USB cable unplugged (true) or while charging (false) */
  stressOnBattery?: boolean | null;
  stressPeakDrawMa?: number;
  /** How many times the voltage reading changed during the load stage (0 = stale, not measured) */
  stressVoltChanges?: number;

  /** Android Key Attestation certificate chain (base64 DER, leaf first) */
  attestationChain?: string[];
  attestationChallenge?: string;
  attestationError?: string;

  // v3.3.2 / Faz 2 APK additions
  widevineLevel?: string | null;
  widevineSystemId?: string | null;
  userCaCertCount?: number;
  userCaCertSubjects?: string[];
  wirelessGhostTouchVerified?: boolean | null;
  wirelessGhostTouchEvents?: number;

  // v3.6.0 / Faz 3 APK deep hardware probes
  oledCurrentMeasured?: boolean;
  oledBlackCurrentMa?: number;
  oledWhiteCurrentMa?: number;
  oledDeltaCurrentMa?: number;
  choreographerPeakHz?: number;
  displayRefreshSettingHz?: number;
  physicalCameraTotalCount?: number;
  physicalCameraOpenedCount?: number;
  physicalCameraAfSupportedCount?: number;
  physicalCameraAfPassedCount?: number;
  physicalCameraReport?: string;
  physicalCameraFailedIds?: string;
  frontCameraCount?: number;
  speakerThdPercent?: number;
  stereoLeftDb?: number;
  stereoRightDb?: number;
  stereoBalanceDiffDb?: number;
  builtinMicTotalCount?: number;
  builtinMicPassedCount?: number;
  builtinMicSummary?: string;
  gnssPermissionGranted?: boolean;
  gnssVisibleSatellites?: number;
  gnssUsedSatellites?: number;
  gnssMaxCn0DbHz?: number;
  gnssAvgCn0DbHz?: number;
  nfcTagDetected?: boolean;
  nfcTagUidHex?: string;
  hasMagnetometer?: boolean;
  magneticFieldUt?: number;
  magnetometerPassed?: boolean;
  hasHingeSensor?: boolean;
  hingeAngleDeg?: number;
  hingeMinAngleDeg?: number;
  hingeMaxAngleDeg?: number;
  displayCount?: number;
  wirelessChargingDetected?: boolean;
  storageRand4kIops?: number;
  storageRand4kMbps?: number;
  simStateCode?: number;
  simNetworkLocked?: boolean;

  updatedAtIso: string;
}

export interface ForcedActionResult {
  ok: boolean;
  message: string;
  companionInstalled?: boolean;
}

export interface ConnectedAdbDevice {
  serial: string;
  state: string;
  modelHint?: string;
}

export interface AdbPollState {
  status: ConnectionStatus;
  adbSerial?: string;
  availableDevices?: ConnectedAdbDevice[];
  errorMessage?: string;
  report?: DeviceInspectionReport;
  companionInstalled?: boolean;
  apkTelemetry?: CompanionApkTelemetry | null;
}

export interface SavedInspectionHistoryEntry {
  id: string;
  savedAtIso: string;
  marketingName: string;
  modelCode: string;
  serialNumber: string;
  imei1: string;
  imei2: string;
  btkStatus?: BtkVerificationStatus;
  verdict: OverallVerdict;
  verdictTitle: string;
  score: number;
  report: DeviceInspectionReport;
  physicalChecks: PhysicalCheckItem[];
  expertNote: string;
  apkTelemetry: CompanionApkTelemetry | null;
  cosmeticAssessment?: CosmeticAssessment | null;
}

export interface DemoScenarioSummary {
  id: string;
  label: string;
  badge: string;
  shortDesc: string;
}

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
  serialNumber: string;
  manufactureDateLabel: string;
  manufactureYear: number | null;
  manufactureMonth: number | null;
  cscCode: string;
  cscCountryLabel: string;
  origin: OriginClassification;
  originBadgeText: string;
  originDetailText: string;
  hardwareRegionHint: string | null;
}

export interface DeviceSecurity {
  knoxTripped: boolean | null;
  knoxRawValue: string;
  bootloaderLocked: boolean | null;
  verifiedBootState: string;
  isRooted: boolean;
  isOfficialRom: boolean;
  selinuxEnforcing: boolean | null;
}

export interface DeviceBattery {
  healthPercent: number | null;
  healthStatusLabel: string;
  cycleCount: number | null;
  currentLevelPercent: number;
  temperatureCelsius: number;
  isCharging: boolean;
  chargingSource: string;
  calibrationDateLabel?: string | null;
  fakeBatteryFlag?: boolean | null;
}

export interface DeviceStorage {
  marketingCapacityGb: number;
  totalUsableGb: number;
  usedGb: number;
  freeGb: number;
  usedPercent: number;
}

export interface DeviceSoftware {
  androidVersion: string;
  oneUiVersion: string;
  buildNumber: string;
  securityPatchDate: string;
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
}

export interface CompanionApkTelemetry {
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

  updatedAtIso: string;
}

export interface ForcedActionResult {
  ok: boolean;
  message: string;
  companionInstalled?: boolean;
}

export interface AdbPollState {
  status: ConnectionStatus;
  adbSerial?: string;
  errorMessage?: string;
  report?: DeviceInspectionReport;
  companionInstalled?: boolean;
  apkTelemetry?: CompanionApkTelemetry | null;
}

export interface DemoScenarioSummary {
  id: string;
  label: string;
  badge: string;
  shortDesc: string;
}

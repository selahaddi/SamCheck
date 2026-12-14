import { describe, expect, it } from 'vitest';
import {
  classifyOrigin,
  decodeManufactureDate,
  formatOneUiVersion,
  inferMarketingStorageGb,
  resolveMarketingName,
} from '../shared/samsungDatabase';
import { EDEVLET_IMEI_URL } from '../shared/riskEngine';
import { createDemoReport } from '../shared/demoDevices';
import {
  parseBatteryDumpsys,
  parseDfDataOutput,
  parseDisplayHardwareForensics,
  parseGetpropOutput,
} from '../../electron/adbService';

describe('SamCheck Samsung Database & Serial Decoder', () => {
  it('decodes Samsung 11-character serial numbers into Turkish month and year', () => {
    const s24 = decodeManufactureDate('R5CX614TR9K');
    expect(s24.year).toBe(2024);
    expect(s24.month).toBe(6);
    expect(s24.label).toBe('Haziran 2024');

    const a50 = decodeManufactureDate('R58M41KZL1T');
    expect(a50.year).toBe(2019);
    expect(a50.month).toBe(4);
    expect(a50.label).toBe('Nisan 2019');
  });

  it('classifies official TUR vs foreign CSC and detects CSC-tampered US hardware', () => {
    const tr = classifyOrigin('SM-S928B/DS', 'TUR', 'TR');
    expect(tr.origin).toBe('TR_OFFICIAL');

    const iraq = classifyOrigin('SM-S918B/DS', 'MID', 'IQ');
    expect(iraq.origin).toBe('FOREIGN');

    const tampered = classifyOrigin('SM-S928U', 'TUR', 'TR');
    expect(tampered.origin).toBe('FOREIGN');
    expect(tampered.hardwareRegionHint).toContain('ABD');
  });

  it('formats One UI version numbers and resolves marketing names including Galaxy A50', () => {
    expect(formatOneUiVersion('60100')).toBe('One UI 6.1');
    expect(formatOneUiVersion('', '120100')).toBe('One UI 3.1');
    expect(resolveMarketingName('SM-A505F')).toBe('Samsung Galaxy A50');
    expect(resolveMarketingName('SM-S928B/DS')).toBe('Samsung Galaxy S24 Ultra');
    expect(inferMarketingStorageGb(235.4)).toBe(256);
  });
});

describe('SamCheck ADB Output & Screen Originality Parsers', () => {
  it('parses getprop, Samsung dumpsys battery (ASOC, usage cycles, LLB CAL), and df /data', () => {
    const props = parseGetpropOutput(`
[ro.product.model]: [SM-A505F]
[ro.csc.sales_code]: [TUR]
[ro.boot.warranty_bit]: [0]
`);
    expect(props['ro.product.model']).toBe('SM-A505F');

    const bat = parseBatteryDumpsys(`
Current Battery Service state:
  USB powered: true
  level: 73
  health: 2
  temperature: 306
  USE_FAKE_BATTERY: false
  LLB CAL: 20190406
  mSavedBatteryAsoc: 91
  mSavedBatteryUsage: 261934
`);
    expect(bat.level).toBe(73);
    expect(bat.healthPercent).toBe(91);
    expect(bat.cycleCount).toBe(2619);
    expect(bat.calibrationDateLabel).toBe('6 Nisan 2019');
    expect(bat.fakeBatteryFlag).toBe(false);

    const df = parseDfDataOutput(`
Filesystem       1K-blocks     Used Available Use% Mounted on
/dev/block/dm-53 235412800 98412000 137000800  42% /data
`);
    expect(df.marketingCapacityGb).toBe(256);
    expect(df.usedPercent).toBe(42);

    // Also verify Windows CRLF (\r\n) adb.exe output parses identically
    const crlfProps = parseGetpropOutput(
      '[ro.product.model]: [SM-S928B]\r\n[ro.csc.sales_code]: [TUR]\r\n[ro.boot.warranty_bit]: [0]\r\n'
    );
    expect(crlfProps['ro.product.model']).toBe('SM-S928B');
    expect(crlfProps['ro.csc.sales_code']).toBe('TUR');

    const crlfBat = parseBatteryDumpsys(
      'Current Battery Service state:\r\n  USB powered: true\r\n  level: 88\r\n  temperature: 295\r\n  mSavedBatteryAsoc: 97\r\n  mSavedBatteryUsage: 14210\r\n'
    );
    expect(crlfBat.level).toBe(88);
    expect(crlfBat.healthPercent).toBe(97);
    expect(crlfBat.cycleCount).toBe(142);
  });

  it('verifies original FOD UID match on Galaxy A50 and detects 60Hz fake screen on 120Hz Galaxy S22', () => {
    const a50Display = parseDisplayHardwareForensics({
      modelCode: 'SM-A505F',
      rawDisplay:
        'mBaseDisplayInfo=DisplayInfo{"Yerleşik Ekran", real 1080 x 2340, modes [{id=1, width=1080, height=2340, fps=60.000004}], density 420}',
      rawTouchVendor: 'MELFAS\n',
      rawFingerprint:
        'sensor info : Product ID : ET713, Sensor UID : 04 03 2c 46 50 4e 37 36 39, EFS UID : 04 03 2c 46 50 4e 37 36 39, Module Test : 0, Calibration : 0',
      rawCameras: 'Number of camera devices: 3',
      rawSensors:
        'Total 23 h/w sensors\n0x01) TCS3701 Light | android.sensor.light\n0x02) STK3031 Proximity | com.samsung.sensor.physical_proximity\n0x03) ICM42605M Gyroscope | android.sensor.gyroscope',
    });

    expect(a50Display.screenVerdict).toBe('original_likely');
    expect(a50Display.fpUidMatched).toBe(true);
    expect(a50Display.fpCalibrationOk).toBe(true);
    expect(a50Display.touchIcVendor).toBe('MELFAS');
    expect(a50Display.hzMismatch).toBe(false);

    const fakeS22Display = parseDisplayHardwareForensics({
      modelCode: 'SM-S901E',
      rawDisplay: 'real 1080 x 2340, modes [{id=1, width=1080, height=2340, fps=60.0}], density 420',
      rawTouchVendor: '',
      rawFingerprint:
        'sensor info : Product ID : QBT2000, Sensor UID : 01 02 03 04, EFS UID : 99 88 77 66, Calibration : -1',
      rawCameras: 'Number of camera devices: 4',
      rawSensors: 'Total 25 h/w sensors',
    });

    expect(fakeS22Display.hzMismatch).toBe(true);
    expect(fakeS22Display.fpUidMatched).toBe(false);
    expect(fakeS22Display.screenVerdict).toBe('suspicious');
  });
});

describe('SamCheck Smart Risk Engine & Demo Scenarios', () => {
  it('flags clean TR devices as clean', () => {
    const clean = createDemoReport('clean-tr-s24u');
    expect(clean.verdict).toBe('clean');
  });

  it('flags fake replacement screen scenario with critical Hz and FOD UID warnings', () => {
    const fakeScreen = createDemoReport('fake-screen-s22');
    expect(fakeScreen.verdict).toBe('risky');
    expect(fakeScreen.findings.some((f) => f.id === 'screen-hz-mismatch')).toBe(true);
    expect(fakeScreen.findings.some((f) => f.id === 'fod-uid-mismatch')).toBe(true);
  });

  it('flags foreign Knox-tripped devices with e-Devlet link', () => {
    const risky = createDemoReport('foreign-knox-s23u');
    expect(risky.verdict).toBe('risky');
    const imeiWarning = risky.findings.find((f) => f.id === 'foreign-origin-imei');
    expect(imeiWarning?.actionUrl).toBe(EDEVLET_IMEI_URL);
  });

  it('detects potential battery replacement when old phone has unusually low cycle count', () => {
    const replaced = createDemoReport('battery-replaced-s21');
    const note = replaced.findings.find((f) => f.id === 'battery-replaced-low-cycle');
    expect(note).toBeDefined();
  });
});

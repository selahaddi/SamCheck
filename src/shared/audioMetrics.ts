/**
 * Pure threshold & evaluation helpers for Faz 3 (v3.6.0) companion hardware measurements:
 * - Speaker THD % (<5% clean, 5-10% mild, >10% distortion/blown diaphragm warning)
 * - Stereo L/R dB balance (>12 dB imbalance or silent channel)
 * - On-battery OLED vs Incell/LCD current delta (skipping PLS/TFT LCD models)
 * - Samsung Galaxy S20 / S21 / S21 FE 3rd-party telephoto Camera2 restriction guard
 */

export type ThdVerdict = 'clean' | 'mild' | 'distortion' | 'unknown';

export interface ThdEvaluation {
  verdict: ThdVerdict;
  label: string;
}

export function classifySpeakerThd(thdPercent: number | null | undefined): ThdEvaluation {
  if (thdPercent === null || thdPercent === undefined || Number.isNaN(thdPercent) || thdPercent < 0) {
    return { verdict: 'unknown', label: 'Ölçülemedi' };
  }
  if (thdPercent < 5) {
    return { verdict: 'clean', label: `Temiz (%${thdPercent.toFixed(1)} THD)` };
  }
  if (thdPercent <= 10) {
    return { verdict: 'mild', label: `Hafif Bozulma (%${thdPercent.toFixed(1)} THD)` };
  }
  return { verdict: 'distortion', label: `Cızırtı / Bozulma (%${thdPercent.toFixed(1)} THD)` };
}

export interface StereoBalanceEvaluation {
  status: 'balanced' | 'imbalanced' | 'one_side_silent' | 'unknown';
  diffDb: number | null;
  label: string;
}

export function classifyStereoBalance(
  leftDb: number | null | undefined,
  rightDb: number | null | undefined,
  diffDb?: number | null
): StereoBalanceEvaluation {
  if (
    leftDb === null ||
    leftDb === undefined ||
    rightDb === null ||
    rightDb === undefined ||
    Number.isNaN(leftDb) ||
    Number.isNaN(rightDb)
  ) {
    return { status: 'unknown', diffDb: null, label: 'Ölçülemedi' };
  }
  const computedDiff =
    diffDb !== null && diffDb !== undefined && !Number.isNaN(diffDb) && diffDb >= 0
      ? diffDb
      : Math.round(Math.abs(leftDb - rightDb) * 10) / 10;

  if ((leftDb < 18 && rightDb >= 30) || (rightDb < 18 && leftDb >= 30)) {
    return {
      status: 'one_side_silent',
      diffDb: computedDiff,
      label: `Tek Kanal Sessiz (Sol ${leftDb.toFixed(1)} / Sağ ${rightDb.toFixed(1)} dB)`,
    };
  }
  if (computedDiff > 12) {
    return {
      status: 'imbalanced',
      diffDb: computedDiff,
      label: `Dengesiz Stereo (${computedDiff.toFixed(1)} dB fark)`,
    };
  }
  return {
    status: 'balanced',
    diffDb: computedDiff,
    label: `Dengeli (${computedDiff.toFixed(1)} dB fark)`,
  };
}

export type OledCurrentVerdict = 'oled_confirmed' | 'lcd_suspected' | 'skipped_lcd_model' | 'unmeasured';

export interface OledCurrentEvaluation {
  verdict: OledCurrentVerdict;
  label: string;
}

export function evaluateOledCurrentDelta(params: {
  measured?: boolean;
  blackMa?: number;
  whiteMa?: number;
  deltaMa?: number;
  expectedPanelType?: string;
}): OledCurrentEvaluation {
  const panel = (params.expectedPanelType || '').toUpperCase();
  if (panel.includes('LCD') || panel.includes('TFT') || panel.includes('PLS')) {
    return { verdict: 'skipped_lcd_model', label: 'LCD Model (Test Uygulanmaz)' };
  }
  if (!params.measured || !params.whiteMa || params.whiteMa <= 0) {
    return { verdict: 'unmeasured', label: 'Ölçülemedi' };
  }
  const delta = params.deltaMa ?? params.whiteMa - (params.blackMa ?? 0);
  if (delta < 40) {
    return {
      verdict: 'lcd_suspected',
      label: `Düşük Fark (+${delta} mA — Yan Sanayi Incell/LCD Şüphesi)`,
    };
  }
  if (delta >= 120) {
    return {
      verdict: 'oled_confirmed',
      label: `Orijinal OLED Davranışı (+${delta} mA Siyah→Beyaz)`,
    };
  }
  return {
    verdict: 'unmeasured',
    label: `Orta Fark (+${delta} mA — Görsel Siyah Testiyle Doğrulayın)`,
  };
}

/**
 * Samsung Galaxy S20, S21 and S21 FE models restrict 3rd-party Camera2 access to the telephoto
 * physical sensor on stock firmware. Never flag missing physical telephoto as hardware failure.
 */
export function isSamsungS20S21TelephotoRestricted(modelCode: string | null | undefined): boolean {
  const m = (modelCode || '').trim().toUpperCase();
  return /^SM-G98[01568]|^SM-G99[0168]|^SM-G78[01]/.test(m);
}

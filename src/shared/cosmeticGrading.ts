import { CosmeticAssessment, CosmeticGrade } from './types';

export const DEFAULT_COSMETIC_ASSESSMENT: CosmeticAssessment = {
  screenGlass: 'mint',
  bodyFrame: 'mint',
  cameraGlass: 'mint',
  simTrayLdi: 'unchecked',
  grade: 'A+',
  gradeSummary: 'Sıfıra Yakın (Kusursuz Kozmetik)',
  downgradeReasons: [],
};

export const COSMETIC_GRADE_META: Record<
  CosmeticGrade,
  { label: string; shortDesc: string; tone: 'good' | 'warn' | 'bad' }
> = {
  'A+': {
    label: 'A+ (Sıfıra Yakın / Mükemmel)',
    shortDesc: 'Ekranda, kasada ve kamera camında çizik veya darbe izi yok.',
    tone: 'good',
  },
  A: {
    label: 'A (Çok İyi / Temiz)',
    shortDesc: 'Yalnızca yakından bakıldığında seçilen çok hafif kullanım izi.',
    tone: 'good',
  },
  B: {
    label: 'B (İyi / Normal Kullanım)',
    shortDesc: 'Belirgin kılcal çizikler veya kasada ufak aşınma/darbe izi var.',
    tone: 'warn',
  },
  C: {
    label: 'C (Orta / Yıpranmış)',
    shortDesc: 'Derin çizikler, belirgin kasa ezikleri veya kilit/temizleme gerektiren durum.',
    tone: 'warn',
  },
  D: {
    label: 'D (Hasarlı / Sıvı Teması veya Kırık)',
    shortDesc: 'Kırık ekran/kasa/kamera camı veya tetiklenmiş SIM tepsisi sıvı etiketi (LDI).',
    tone: 'bad',
  },
};

const GRADE_ORDER: CosmeticGrade[] = ['A+', 'A', 'B', 'C', 'D'];

function worseGrade(a: CosmeticGrade, b: CosmeticGrade): CosmeticGrade {
  return GRADE_ORDER.indexOf(a) >= GRADE_ORDER.indexOf(b) ? a : b;
}

/**
 * Computes CTIA Wireless Device Grading Scales V5.1 grade (A+ / A / B / C / D)
 * from user cosmetic selections + SIM tray physical LDI strip + lock state.
 */
export function computeCtiaCosmeticGrade(
  input: Pick<CosmeticAssessment, 'screenGlass' | 'bodyFrame' | 'cameraGlass' | 'simTrayLdi'>,
  opts?: {
    hasFrpOrMdmLock?: boolean;
    hasCriticalHardwareFault?: boolean;
  }
): CosmeticAssessment {
  let grade: CosmeticGrade = 'A+';
  const downgradeReasons: string[] = [];

  // Screen glass
  if (input.screenGlass === 'cracked') {
    grade = worseGrade(grade, 'D');
    downgradeReasons.push('Ekran camı kırık/çatlak');
  } else if (input.screenGlass === 'deep_scratches') {
    grade = worseGrade(grade, 'C');
    downgradeReasons.push('Ekranda derin çizikler var');
  } else if (input.screenGlass === 'light_scratches') {
    grade = worseGrade(grade, 'A');
  }

  // Body & back glass
  if (input.bodyFrame === 'cracked_bent') {
    grade = worseGrade(grade, 'D');
    downgradeReasons.push('Kasa/arka kapak kırık veya eğik');
  } else if (input.bodyFrame === 'dents_scuffs') {
    grade = worseGrade(grade, 'B');
    downgradeReasons.push('Kasada darbe/ezik izleri var');
  } else if (input.bodyFrame === 'minor_wear') {
    grade = worseGrade(grade, 'A');
  }

  // Camera lens glass
  if (input.cameraGlass === 'cracked') {
    grade = worseGrade(grade, 'D');
    downgradeReasons.push('Kamera camı çatlak/kırık');
  } else if (input.cameraGlass === 'light_scratches') {
    grade = worseGrade(grade, 'B');
    downgradeReasons.push('Kamera camında çizik var');
  }

  // Combined light wear on both screen and body -> Grade B
  if (input.screenGlass === 'light_scratches' && input.bodyFrame === 'minor_wear') {
    grade = worseGrade(grade, 'B');
  }

  // Physical SIM tray Liquid Damage Indicator (LDI)
  if (input.simTrayLdi === 'pink_red_triggered') {
    grade = worseGrade(grade, 'D');
    downgradeReasons.push('SIM tepsisi sıvı temas etiketi (LDI) pembe/kırmızı — sıvı teması!');
  }

  // Active Google FRP / Samsung / MDM lock downgrades cosmetic/resale grade per CTIA V5.1
  if (opts?.hasFrpOrMdmLock) {
    grade = worseGrade(grade, 'C');
    downgradeReasons.push('Google FRP / Samsung veya Kurumsal MDM kilidi açık');
  }

  if (opts?.hasCriticalHardwareFault) {
    grade = worseGrade(grade, 'C');
    downgradeReasons.push('Kritik donanım/güvenlik kusuru mevcut');
  }

  return {
    ...input,
    grade,
    gradeSummary: COSMETIC_GRADE_META[grade].label,
    downgradeReasons,
  };
}

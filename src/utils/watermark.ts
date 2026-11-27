import type { AttendanceRecord } from '../types/attendance';

export interface WatermarkedPhotoResult {
  dataUrl: string;
  file: File;
  fileName: string;
}

/**
 * Draws a captured selfie frame (from live front camera <video> or fallback <img>)
 * onto a crisp 960x1200 portrait canvas and permanently burns the server-verified
 * Baghdad time, date, employee identity, attendance type, and verification code.
 */
export async function renderWatermarkedSelfie(params: {
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;
  mirrorHorizontally: boolean;
  record: AttendanceRecord;
  labName: string;
}): Promise<WatermarkedPhotoResult> {
  const { source, mirrorHorizontally, record, labName } = params;

  const targetWidth = 960;
  const targetHeight = 1200;

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تهيئة محرك معالجة الصورة في المتصفح.');
  }

  // Wait briefly for Arabic webfont if ready
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system Arabic font
    }
  }

  // Compute source dimensions
  const srcWidth =
    source instanceof HTMLVideoElement
      ? source.videoWidth || 640
      : source instanceof HTMLImageElement
        ? source.naturalWidth || 640
        : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight || 480
      : source instanceof HTMLImageElement
        ? source.naturalHeight || 480
        : source.height;

  // Fill deep slate background
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  // Center-crop (object-cover) source onto 960x1200 canvas
  const targetRatio = targetWidth / targetHeight;
  const srcRatio = srcWidth / srcHeight;

  let drawSrcX = 0;
  let drawSrcY = 0;
  let drawSrcW = srcWidth;
  let drawSrcH = srcHeight;

  if (srcRatio > targetRatio) {
    drawSrcW = srcHeight * targetRatio;
    drawSrcX = (srcWidth - drawSrcW) / 2;
  } else {
    drawSrcH = srcWidth / targetRatio;
    drawSrcY = (srcHeight - drawSrcH) / 2;
  }

  ctx.save();
  if (mirrorHorizontally) {
    ctx.translate(targetWidth, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(
    source,
    drawSrcX,
    drawSrcY,
    drawSrcW,
    drawSrcH,
    0,
    0,
    targetWidth,
    targetHeight
  );
  ctx.restore();

  const isCheckIn = record.type === 'check_in';
  const accentColor = isCheckIn ? '#10B981' : '#F59E0B';
  const typeLabel = isCheckIn ? 'تسجيل حضور (دخول)' : 'تسجيل انصراف (خروج)';

  // Top clinical header bar scrim
  const topGrad = ctx.createLinearGradient(0, 0, 0, 150);
  topGrad.addColorStop(0, 'rgba(15, 23, 42, 0.90)');
  topGrad.addColorStop(0.75, 'rgba(15, 23, 42, 0.72)');
  topGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, targetWidth, 150);

  // Top border accent line (crisp 4px clinical top bar)
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, targetWidth, 6);

  // Lab title (RTL right-aligned)
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 30px "IBM Plex Sans Arabic", system-ui, sans-serif';
  ctx.fillText(labName, targetWidth - 36, 48);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 20px "IBM Plex Sans Arabic", system-ui, sans-serif';
  ctx.fillText('توثيق سيلفي معتمد بتوقيت بغداد العالمي', targetWidth - 36, 84);

  // Action type block on top-left
  ctx.save();
  ctx.fillStyle = isCheckIn ? 'rgba(16, 185, 129, 0.20)' : 'rgba(245, 158, 11, 0.22)';
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2;
  const badgeW = 248;
  const badgeH = 54;
  const badgeX = 36;
  const badgeY = 30;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '700 22px "IBM Plex Sans Arabic", system-ui, sans-serif';
  ctx.fillText(typeLabel, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
  ctx.restore();

  // Bottom forensic timestamp & identity panel
  const panelHeight = 328;
  const panelY = targetHeight - panelHeight;

  const bottomGrad = ctx.createLinearGradient(0, panelY - 80, 0, targetHeight);
  bottomGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  bottomGrad.addColorStop(0.2, 'rgba(15, 23, 42, 0.88)');
  bottomGrad.addColorStop(1, 'rgba(15, 23, 42, 0.97)');
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, panelY - 80, targetWidth, panelHeight + 80);

  // Hairline divider inside stamp
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(36, panelY + 18);
  ctx.lineTo(targetWidth - 36, panelY + 18);
  ctx.stroke();

  // Primary Baghdad Time (crisp large tabular monospace)
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 64px "IBM Plex Mono", monospace';
  ctx.fillText(record.baghdadTime24, 36, panelY + 78);

  ctx.fillStyle = accentColor;
  ctx.font = '600 25px "IBM Plex Sans Arabic", system-ui, sans-serif';
  ctx.fillText(`UTC+3 · ${record.baghdadTime12}`, 36, panelY + 128);

  // Arabic Baghdad Date on the right
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 32px "IBM Plex Sans Arabic", system-ui, sans-serif';
  ctx.fillText(record.baghdadArabicDate, targetWidth - 36, panelY + 70);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 23px "IBM Plex Mono", monospace';
  ctx.fillText(`${record.baghdadDate}  ·  ASIA/BAGHDAD`, targetWidth - 36, panelY + 120);

  // Second hairline divider separating time from employee details
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.18)';
  ctx.beginPath();
  ctx.moveTo(36, panelY + 162);
  ctx.lineTo(targetWidth - 36, panelY + 162);
  ctx.stroke();

  // Employee identity (right)
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 34px "IBM Plex Sans Arabic", system-ui, sans-serif';
  ctx.fillText(record.employeeName, targetWidth - 36, panelY + 206);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '500 24px "IBM Plex Sans Arabic", system-ui, sans-serif';
  ctx.fillText(
    `${record.employeeRole} · ${record.employeeDepartment} · ${record.employeeCode}`,
    targetWidth - 36,
    panelY + 248
  );

  // Verification code & time source footer row
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 20px "IBM Plex Sans Arabic", system-ui, sans-serif';
  ctx.fillText(`المصدر: ${record.timeSource}`, targetWidth - 36, panelY + 294);

  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.fillText(`ID: ${record.verificationCode}`, 36, panelY + 294);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('تعذر توليد ملف الصورة المختومة.'))),
      'image/jpeg',
      0.88
    );
  });

  const safeTime = record.baghdadTime24.replace(/:/g, '-');
  const fileName = `AlUsra_${record.employeeCode}_${record.type}_${record.baghdadDate}_${safeTime}.jpg`;
  const file = new File([blob], fileName, { type: 'image/jpeg' });

  return { dataUrl, file, fileName };
}

/**
 * Loads an uploaded image File into an HTMLImageElement for watermarking.
 */
export function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('تعذر قراءة ملف الصورة المختار.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('تعذر تحميل ملف الصورة.'));
    reader.readAsDataURL(file);
  });
}

import { MAX_THUMBNAIL_DATA_URL_LENGTH } from '../../shared/validation.ts';

export async function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] ?? '' : result;
      if (!base64) {
        reject(new Error('Failed to read file contents.'));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function prepareDocumentPayload(file: File): Promise<{
  base64Data: string;
  mimeType: string;
  sizeBytes: number;
}> {
  if (file.type === 'application/pdf') {
    const base64Data = await readFileAsBase64(file);
    return {
      base64Data,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
    };
  }

  if (file.type.startsWith('image/')) {
    // If image is already lightweight (<= 600 KB), use directly
    if (
      file.size <= 600 * 1024 &&
      (file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp')
    ) {
      const base64Data = await readFileAsBase64(file);
      return {
        base64Data,
        mimeType: file.type,
        sizeBytes: file.size,
      };
    }

    // Resize larger phone photos progressively so base64 JSON stays safely under Vercel's 4.5 MB limit
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const attempts: Array<{ maxDim: number; quality: number }> = [
          { maxDim: 1600, quality: 0.82 },
          { maxDim: 1280, quality: 0.72 },
          { maxDim: 1024, quality: 0.62 },
        ];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          void readFileAsBase64(file).then((raw) =>
            resolve({ base64Data: raw, mimeType: file.type, sizeBytes: file.size })
          );
          return;
        }

        let bestBase64 = '';
        let bestBytes = 0;
        for (const attempt of attempts) {
          const scale = Math.min(1, attempt.maxDim / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          canvas.width = width;
          canvas.height = height;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
          bestBase64 = dataUrl.split(',')[1] || '';
          bestBytes = Math.round((bestBase64.length * 3) / 4);
          if (bestBytes <= 2.4 * 1024 * 1024) {
            break;
          }
        }

        resolve({
          base64Data: bestBase64,
          mimeType: 'image/jpeg',
          sizeBytes: bestBytes,
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        void readFileAsBase64(file).then((raw) =>
          resolve({ base64Data: raw, mimeType: file.type, sizeBytes: file.size })
        );
      };
      img.src = url;
    });
  }

  const base64Data = await readFileAsBase64(file);
  return {
    base64Data,
    mimeType: file.type,
    sizeBytes: file.size,
  };
}

export async function createCompressedImageThumbnail(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) {
    return null;
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1100;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const quality of [0.78, 0.62, 0.45]) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length <= MAX_THUMBNAIL_DATA_URL_LENGTH) {
          resolve(dataUrl);
          return;
        }
      }
      resolve(null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export type SyntheticSampleKind =
  | 'traffic_challan'
  | 'bank_notice'
  | 'school_fee'
  | 'government_tax'
  | 'blurry_sample'
  | 'unsupported_sample';

export async function generateSyntheticSampleFile(kind: SyntheticSampleKind): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1150;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas not supported.');
  }

  ctx.fillStyle = '#FCFDFB';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, 828, 1078);

  const writeLines = (lines: Array<{ text: string; x: number; y: number; font: string; color?: string }>) => {
    for (const line of lines) {
      ctx.font = line.font;
      ctx.fillStyle = line.color ?? '#0F172A';
      ctx.fillText(line.text, line.x, line.y);
    }
  };

  if (kind === 'traffic_challan') {
    writeLines([
      { text: 'ISLAMABAD TRAFFIC POLICE (ITP)', x: 80, y: 110, font: 'bold 30px sans-serif' },
      { text: 'E-CHALLAN / TRAFFIC VIOLATION NOTICE', x: 80, y: 152, font: 'bold 20px sans-serif', color: '#0F6248' },
      { text: 'Challan Reference No: ITP-2026-884312', x: 80, y: 230, font: '22px monospace' },
      { text: 'Vehicle Registration: LEA-21-4490', x: 80, y: 275, font: '22px sans-serif' },
      { text: 'Violation: Signal Violation at Zero Point Intersection', x: 80, y: 335, font: '22px sans-serif' },
      { text: 'Penalty Amount: PKR 2,000', x: 80, y: 410, font: 'bold 28px sans-serif', color: '#B91C1C' },
      { text: 'Payment Due Date: 2026-12-22 (22 December 2026)', x: 80, y: 470, font: 'bold 24px sans-serif' },
      { text: 'Required Action: Deposit the challan fee at any', x: 80, y: 550, font: '22px sans-serif' },
      { text: 'designated National Bank of Pakistan (NBP) branch', x: 80, y: 585, font: '22px sans-serif' },
      { text: 'or via e-Sahulat before the due date.', x: 80, y: 620, font: '22px sans-serif' },
      { text: 'Bring Original CNIC and Vehicle Registration Book', x: 80, y: 700, font: '21px sans-serif' },
      { text: 'if visiting ITP Facilitation Center, Sector F-8/1.', x: 80, y: 735, font: '21px sans-serif' },
      { text: 'Helpline: 1915  |  Office: ITP HQ Sector F-8, Islamabad', x: 80, y: 840, font: '20px sans-serif', color: '#334155' },
      { text: 'Consequence: Late surcharge or vehicle impoundment', x: 80, y: 920, font: '20px sans-serif', color: '#7F1D1D' },
      { text: 'if unpaid after due date.', x: 80, y: 952, font: '20px sans-serif', color: '#7F1D1D' },
    ]);
  } else if (kind === 'bank_notice') {
    writeLines([
      { text: 'MEEZAN BANK LIMITED — ACCOUNT SERVICES', x: 80, y: 110, font: 'bold 28px sans-serif', color: '#4C1D95' },
      { text: 'OFFICIAL CUSTOMER NOTICE (REPLY REQUIRED)', x: 80, y: 152, font: 'bold 20px sans-serif', color: '#B91C1C' },
      { text: 'Notice Ref: MBL/KHI/KYC-2026-5109', x: 80, y: 230, font: '22px monospace' },
      { text: 'Account No: 0104-XXXXXX-9214', x: 80, y: 275, font: '22px sans-serif' },
      { text: 'Subject: Biometric & CNIC Expiry Verification Notice', x: 80, y: 345, font: 'bold 22px sans-serif' },
      { text: 'Pending Service Charges: PKR 500 (if applicable)', x: 80, y: 415, font: '22px sans-serif' },
      { text: 'Response Deadline: 2026-12-18 (18 December 2026)', x: 80, y: 475, font: 'bold 24px sans-serif' },
      { text: 'Required Action: Please submit a written reply or visit', x: 80, y: 550, font: '22px sans-serif' },
      { text: 'your home branch with renewed original CNIC to avoid', x: 80, y: 585, font: '22px sans-serif' },
      { text: 'temporary debit block on your account.', x: 80, y: 620, font: '22px sans-serif' },
      { text: 'Items to Bring: Original Valid CNIC & Account Cheque Book', x: 80, y: 700, font: '21px sans-serif' },
      { text: 'Branch Office: Gulberg III Branch, Lahore | Tel: 042-111-331-331', x: 80, y: 830, font: '20px sans-serif', color: '#334155' },
    ]);
  } else if (kind === 'school_fee') {
    writeLines([
      { text: 'CRESCENT PUBLIC SCHOOL, RAWALPINDI', x: 80, y: 110, font: 'bold 28px sans-serif', color: '#0F6248' },
      { text: 'QUARTERLY TUITION FEE CHALLAN VOUCHER', x: 80, y: 152, font: 'bold 20px sans-serif' },
      { text: 'Challan ID: CPS-Q4-77412', x: 80, y: 230, font: '22px monospace' },
      { text: 'Student Name: Bilal Ahmed (Class 7-B)', x: 80, y: 275, font: '22px sans-serif' },
      { text: 'Tuition Fee: PKR 14,500', x: 80, y: 350, font: '22px sans-serif' },
      { text: 'Transport & Lab Charges: PKR 3,000', x: 80, y: 390, font: '22px sans-serif' },
      { text: 'Total Payable Amount: PKR 17,500', x: 80, y: 445, font: 'bold 28px sans-serif', color: '#B91C1C' },
      { text: 'Last Date Without Fine: 2026-12-12', x: 80, y: 515, font: 'bold 24px sans-serif' },
      { text: 'Late Fee Note: PKR 500 fine applies after 12 Dec 2026.', x: 80, y: 575, font: '21px sans-serif', color: '#7F1D1D' },
      { text: 'Pay at Allied Bank Satellite Town Branch & submit', x: 80, y: 650, font: '21px sans-serif' },
      { text: 'stamped School Copy to Accounts Office.', x: 80, y: 685, font: '21px sans-serif' },
      { text: 'Accounts Office: 051-4429100 | Satellite Town Block D', x: 80, y: 820, font: '20px sans-serif', color: '#334155' },
    ]);
  } else if (kind === 'government_tax') {
    writeLines([
      { text: 'FEDERAL BOARD OF REVENUE (FBR)', x: 80, y: 110, font: 'bold 28px sans-serif' },
      { text: 'REGIONAL TAX OFFICE — NOTICE UNDER SECTION 114', x: 80, y: 152, font: 'bold 19px sans-serif', color: '#0F6248' },
      { text: 'Notice Barcode: FBR-2026-9034182', x: 80, y: 230, font: '22px monospace' },
      { text: 'Tax Year: 2026  |  NTN: 3421908-1', x: 80, y: 275, font: '22px sans-serif' },
      { text: 'Assessed Tax Payable: PKR 12,400', x: 80, y: 350, font: 'bold 26px sans-serif', color: '#B91C1C' },
      { text: 'Compliance Deadline: 2026-12-28', x: 80, y: 410, font: 'bold 24px sans-serif' },
      { text: 'Action Required: File missing return & deposit tax', x: 80, y: 490, font: '21px sans-serif' },
      { text: 'challan via PSID or submit written explanation to', x: 80, y: 525, font: '21px sans-serif' },
      { text: 'Inland Revenue Officer before 28 December 2026.', x: 80, y: 560, font: '21px sans-serif' },
      { text: 'Bring: CNIC Copy, Bank Profit Certificate, Paid Challan', x: 80, y: 640, font: '21px sans-serif' },
      { text: 'RTO Mauve Area G-9/1 Islamabad | Tel: 051-111-772-772', x: 80, y: 820, font: '20px sans-serif', color: '#334155' },
    ]);
  } else if (kind === 'blurry_sample') {
    ctx.filter = 'blur(9px)';
    writeLines([
      { text: 'TRAFFIC CHALLAN ???', x: 100, y: 200, font: '24px sans-serif' },
      { text: 'Amount: Rs. ????', x: 100, y: 320, font: '24px sans-serif' },
      { text: 'Due: ?? / ?? / 2026', x: 100, y: 420, font: '24px sans-serif' },
    ]);
    ctx.filter = 'none';
  } else {
    writeLines([
      { text: 'LAHORE FRESH MART — GROCERY RECEIPT', x: 80, y: 120, font: 'bold 26px sans-serif' },
      { text: 'Milk 2L ................. PKR 440', x: 80, y: 220, font: '22px monospace' },
      { text: 'Bread ................... PKR 180', x: 80, y: 265, font: '22px monospace' },
      { text: 'Tea Leaves .............. PKR 950', x: 80, y: 310, font: '22px monospace' },
      { text: 'Total Paid Cash: PKR 1,570', x: 80, y: 400, font: 'bold 24px sans-serif' },
      { text: 'Thank you for shopping with us!', x: 80, y: 500, font: '22px sans-serif' },
    ]);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to generate sample file.'));
        return;
      }
      resolve(new File([blob], `${kind}.png`, { type: 'image/png' }));
    }, 'image/png');
  });
}

import type {
  BoundingBox,
  ConfidenceLevel,
  ProcessedDocumentRecord,
  SupportedCategory,
} from '../../shared/types.ts';

export interface BilingualText {
  ur: string;
  en: string;
}

export interface LocalizedSampleField {
  label: BilingualText;
  valueText: BilingualText;
  evidence: BilingualText;
  confidence: Exclude<ConfidenceLevel, 'missing'>;
  boundingBox: BoundingBox;
}

export interface LocalizedSampleDate {
  label: BilingualText;
  isoDate: string;
  rawText: BilingualText;
  description: BilingualText;
  isDeadline: boolean;
  confidence: Exclude<ConfidenceLevel, 'missing'>;
  evidence: BilingualText;
  boundingBox: BoundingBox;
}

export interface LocalizedSampleStep {
  id: string;
  title: BilingualText;
  sourceType: 'explicit' | 'suggested';
  evidence: BilingualText | null;
}

export interface LocalizedSampleItem {
  label: BilingualText;
  evidence: BilingualText;
}

export interface LocalizedSampleDocument {
  id: string;
  category: SupportedCategory;
  selectorTitle: BilingualText;
  fileName: string;
  imageUrl: string;
  issuer: {
    value: BilingualText;
    confidence: ConfidenceLevel;
    evidence: BilingualText;
    boundingBox: BoundingBox;
  };
  referenceNumbers: LocalizedSampleField[];
  amounts: Array<{
    label: BilingualText;
    amountPkr: number;
    formattedAmount: BilingualText;
    confidence: Exclude<ConfidenceLevel, 'missing'>;
    evidence: BilingualText;
    boundingBox: BoundingBox;
  }>;
  dates: LocalizedSampleDate[];
  contactDetails: {
    officeName: BilingualText;
    phone: string;
    address: BilingualText;
    confidence: ConfidenceLevel;
    evidence: BilingualText;
    boundingBox: BoundingBox;
  };
  headline: BilingualText;
  explanation: BilingualText;
  uncertaintyNote: BilingualText | null;
  missingOrUnclearFields: BilingualText[];
  consequencesStated: BilingualText[];
  ttsScriptUrdu: string;
  explicitSteps: LocalizedSampleStep[];
  suggestedSteps: LocalizedSampleStep[];
  itemsToBring: LocalizedSampleItem[];
  replyRequired: {
    required: boolean;
    reason: BilingualText;
    evidence: BilingualText | null;
  };
  replyDraft: {
    urduDraft: string;
    summary: BilingualText;
    placeholdersUsed: string[];
  } | null;
}

export function buildSampleDocumentSvgDataUrl(kind: SupportedCategory): string {
  let svg = '';
  if (kind === 'traffic_challan') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="520" viewBox="0 0 760 520">
      <rect width="760" height="520" fill="#FCFDFB" stroke="#CBD5E1" stroke-width="3"/>
      <text x="48" y="64" font-family="sans-serif" font-size="24" font-weight="bold" fill="#0F172A">ISLAMABAD TRAFFIC POLICE (ITP)</text>
      <text x="48" y="98" font-family="sans-serif" font-size="16" font-weight="bold" fill="#0F6248">E-CHALLAN VIOLATION NOTICE</text>
      <line x1="48" y1="118" x2="712" y2="118" stroke="#E2E8F0" stroke-width="2"/>
      <text x="48" y="165" font-family="monospace" font-size="18" fill="#1E293B">Challan Ref: ITP-2026-884312</text>
      <text x="48" y="205" font-family="sans-serif" font-size="18" fill="#1E293B">Vehicle: LEA-21-4490 | Signal Violation</text>
      <text x="48" y="268" font-family="sans-serif" font-size="24" font-weight="bold" fill="#B91C1C">Fine Amount: PKR 2,000</text>
      <text x="48" y="330" font-family="sans-serif" font-size="20" font-weight="bold" fill="#92400E">Due Date: 22 Dec 2026 (smudged ink)</text>
      <text x="48" y="395" font-family="sans-serif" font-size="17" fill="#334155">Pay at designated NBP branch or e-Sahulat before due date.</text>
      <text x="48" y="455" font-family="sans-serif" font-size="16" fill="#475569">Helpline: 1915 · ITP Sector F-8/1, Islamabad</text>
    </svg>`;
  } else if (kind === 'bank_notice') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="520" viewBox="0 0 760 520">
      <rect width="760" height="520" fill="#FCFDFB" stroke="#CBD5E1" stroke-width="3"/>
      <text x="48" y="64" font-family="sans-serif" font-size="24" font-weight="bold" fill="#0F172A">NATIONAL COMMERCIAL BANK PAKISTAN</text>
      <text x="48" y="98" font-family="sans-serif" font-size="16" font-weight="bold" fill="#0F6248">OVERDUE INSTALLMENT &amp; REPLY NOTICE</text>
      <line x1="48" y1="118" x2="712" y2="118" stroke="#E2E8F0" stroke-width="2"/>
      <text x="48" y="165" font-family="monospace" font-size="18" fill="#1E293B">Account / Ref: NCB-FIN-774910</text>
      <text x="48" y="205" font-family="sans-serif" font-size="18" fill="#1E293B">Branch: Blue Area Branch, Islamabad</text>
      <text x="48" y="268" font-family="sans-serif" font-size="24" font-weight="bold" fill="#B91C1C">Overdue Amount: PKR 18,500</text>
      <text x="48" y="325" font-family="sans-serif" font-size="20" font-weight="bold" fill="#92400E">Reply &amp; Payment Deadline: 28 Dec 2026</text>
      <text x="48" y="385" font-family="sans-serif" font-size="16" fill="#334155">Submit written explanation with CNIC copy if already paid.</text>
      <text x="48" y="420" font-family="sans-serif" font-size="16" fill="#334155">Late surcharge applies if unresolved after due date.</text>
      <text x="48" y="468" font-family="sans-serif" font-size="16" fill="#475569">Helpline: 051-111-622-622 · Manager Credit Recovery</text>
    </svg>`;
  } else if (kind === 'school_fee') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="520" viewBox="0 0 760 520">
      <rect width="760" height="520" fill="#FCFDFB" stroke="#CBD5E1" stroke-width="3"/>
      <text x="48" y="64" font-family="sans-serif" font-size="24" font-weight="bold" fill="#0F172A">MODEL TOWN PUBLIC SCHOOL</text>
      <text x="48" y="98" font-family="sans-serif" font-size="16" font-weight="bold" fill="#0F6248">MONTHLY FEE VOUCHER — DECEMBER 2026</text>
      <line x1="48" y1="118" x2="712" y2="118" stroke="#E2E8F0" stroke-width="2"/>
      <text x="48" y="165" font-family="monospace" font-size="18" fill="#1E293B">Voucher No: MTPS-2026-3094</text>
      <text x="48" y="205" font-family="sans-serif" font-size="18" fill="#1E293B">Student Class: Grade 7-B | Roll No: 14</text>
      <text x="48" y="268" font-family="sans-serif" font-size="24" font-weight="bold" fill="#0F6248">Total Fee Payable: PKR 9,200</text>
      <text x="48" y="325" font-family="sans-serif" font-size="20" font-weight="bold" fill="#92400E">Due Date: 20 Dec 2026 (PKR 500 late fee after)</text>
      <text x="48" y="388" font-family="sans-serif" font-size="16" fill="#334155">Deposit at Allied Bank Gulberg Branch or School Accounts Office.</text>
      <text x="48" y="455" font-family="sans-serif" font-size="16" fill="#475569">School Office: 042-35714490 · Gulberg III, Lahore</text>
    </svg>`;
  } else {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="520" viewBox="0 0 760 520">
      <rect width="760" height="520" fill="#FCFDFB" stroke="#CBD5E1" stroke-width="3"/>
      <text x="48" y="64" font-family="sans-serif" font-size="24" font-weight="bold" fill="#0F172A">FEDERAL BOARD OF REVENUE (FBR)</text>
      <text x="48" y="98" font-family="sans-serif" font-size="16" font-weight="bold" fill="#0F6248">NOTICE FOR TAX VERIFICATION &amp; COMPLIANCE</text>
      <line x1="48" y1="118" x2="712" y2="118" stroke="#E2E8F0" stroke-width="2"/>
      <text x="48" y="165" font-family="monospace" font-size="18" fill="#1E293B">Notice ID: FBR-RTO-2026-55192</text>
      <text x="48" y="205" font-family="sans-serif" font-size="18" fill="#1E293B">Office: Regional Tax Office (RTO), Karachi</text>
      <text x="48" y="268" font-family="sans-serif" font-size="24" font-weight="bold" fill="#B91C1C">Assessed Tax Difference: PKR 14,500</text>
      <text x="48" y="325" font-family="sans-serif" font-size="20" font-weight="bold" fill="#92400E">Response Due Date: 30 Dec 2026</text>
      <text x="48" y="385" font-family="sans-serif" font-size="16" fill="#334155">Submit written clarification or challan receipt with CNIC &amp; NTN.</text>
      <text x="48" y="420" font-family="sans-serif" font-size="16" fill="#334155">Failure to respond may result in penalty proceedings.</text>
      <text x="48" y="468" font-family="sans-serif" font-size="16" fill="#475569">FBR Helpline: 051-111-772-772 · RTO Zone II</text>
    </svg>`;
  }

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildSamplePreviewSvgDataUrl(): string {
  return buildSampleDocumentSvgDataUrl('traffic_challan');
}

export const SAMPLE_DEMO_DOCUMENTS: LocalizedSampleDocument[] = [
  {
    id: 'sample_traffic_challan',
    category: 'traffic_challan',
    selectorTitle: {
      ur: 'ٹریفک چالان (اسلام آباد ٹریفک پولیس)',
      en: 'Traffic Challan (Islamabad Traffic Police)',
    },
    fileName: 'itp_echallan_sample.png',
    imageUrl: buildSampleDocumentSvgDataUrl('traffic_challan'),
    issuer: {
      value: {
        ur: 'اسلام آباد ٹریفک پولیس (ITP)',
        en: 'Islamabad Traffic Police (ITP)',
      },
      confidence: 'high',
      evidence: {
        ur: 'دستاویز کے اوپر درج نام: اسلام آباد ٹریفک پولیس (ITP)',
        en: 'Header text: ISLAMABAD TRAFFIC POLICE (ITP)',
      },
      boundingBox: { ymin: 70, xmin: 60, ymax: 145, xmax: 680 },
    },
    referenceNumbers: [
      {
        label: { ur: 'چالان حوالہ نمبر', en: 'Challan Reference No' },
        valueText: { ur: 'ITP-2026-884312', en: 'ITP-2026-884312' },
        evidence: {
          ur: 'دستاویز پر درج حوالہ نمبر: ITP-2026-884312',
          en: 'Challan Ref: ITP-2026-884312',
        },
        confidence: 'high',
        boundingBox: { ymin: 280, xmin: 60, ymax: 335, xmax: 520 },
      },
    ],
    amounts: [
      {
        label: { ur: 'ٹریفک جرمانہ', en: 'Traffic Fine' },
        amountPkr: 2000,
        formattedAmount: { ur: '2,000 روپے', en: 'PKR 2,000' },
        confidence: 'high',
        evidence: {
          ur: 'دستاویز میں واضح رقم درج ہے: 2,000 روپے جرمانہ',
          en: 'Fine Amount: PKR 2,000',
        },
        boundingBox: { ymin: 465, xmin: 60, ymax: 540, xmax: 490 },
      },
    ],
    dates: [
      {
        label: { ur: 'ادائیگی کی آخری تاریخ', en: 'Payment Due Date' },
        isoDate: '2026-12-22',
        rawText: {
          ur: '22 دسمبر 2026 (دھندلی سیاہی)',
          en: '22 Dec 2026 (smudged ink)',
        },
        description: {
          ur: 'اس چالان کا جرمانہ 22 دسمبر 2026 تک جمع کرانا ہے۔ کاغذ پر تاریخ کا حصہ ہلکا سا دھندلا ہے۔',
          en: 'This traffic fine should be paid by 22 Dec 2026. The printed date is slightly smudged on the paper.',
        },
        isDeadline: true,
        confidence: 'low',
        evidence: {
          ur: 'آخری تاریخ کا حصہ کاغذ پر ہلکا دھندلا ہے: 22 دسمبر 2026 معلوم ہوتا ہے',
          en: 'Due Date: 22 Dec 2026 (smudged ink)',
        },
        boundingBox: { ymin: 590, xmin: 60, ymax: 660, xmax: 610 },
      },
    ],
    contactDetails: {
      officeName: {
        ur: 'آئی ٹی پی دفتر، سیکٹر ایف 8/1، اسلام آباد',
        en: 'ITP Office, Sector F-8/1, Islamabad',
      },
      phone: '1915',
      address: {
        ur: 'سیکٹر ایف 8/1، اسلام آباد',
        en: 'Sector F-8/1, Islamabad',
      },
      confidence: 'high',
      evidence: {
        ur: 'ہیلپ لائن 1915، پتہ سیکٹر ایف 8/1 اسلام آباد درج ہے',
        en: 'Helpline: 1915 · ITP Sector F-8/1, Islamabad',
      },
      boundingBox: { ymin: 840, xmin: 60, ymax: 900, xmax: 610 },
    },
    headline: {
      ur: 'یہ اسلام آباد ٹریفک پولیس کی جانب سے 2,000 روپے کا ٹریفک چالان ہے۔',
      en: 'Traffic fine of PKR 2,000 issued by Islamabad Traffic Police (ITP).',
    },
    explanation: {
      ur: 'اسلام آباد ٹریفک پولیس نے گاڑی نمبر LEA-21-4490 پر سگنل کی خلاف ورزی کی وجہ سے 2,000 روپے کا چالان جاری کیا ہے۔ آپ کو یہ رقم نیشنل بینک کی مقررہ برانچ یا ای سہولت مرکز پر جمع کرانی ہے۔\n\nنوٹس پر آخری تاریخ کا حصہ ہلکا سا دھندلا نظر آ رہا ہے، جو 22 دسمبر 2026 معلوم ہوتا ہے۔ تصدیق کے لیے متعلقہ دفتر یا ہیلپ لائن 1915 پر رابطہ کرنا بہتر رہے گا۔',
      en: 'Islamabad Traffic Police issued an e-challan of PKR 2,000 for vehicle LEA-21-4490 due to a signal violation. You need to pay this amount at a designated National Bank branch or e-Sahulat counter.\n\nThe printed due date appears slightly smudged (looks like 22 Dec 2026). Confirming with the office or helpline 1915 is recommended.',
    },
    uncertaintyNote: {
      ur: 'کاغذ پر آخری تاریخ کی سیاہی دھندلی ہونے کی وجہ سے اس پر کم اعتماد ظاہر کیا گیا ہے—اصل چالان دیکھ کر یا دفتر سے تصدیق ضرور کریں۔',
      en: 'Marked low confidence because the ink over the due date is smudged—please verify directly on the paper or call the office.',
    },
    missingOrUnclearFields: [
      {
        ur: 'ادائیگی کی آخری تاریخ (کاغذ پر سیاہی ہلکی دھندلی ہے)',
        en: 'Payment Due Date (partially smudged ink)',
      },
    ],
    consequencesStated: [],
    ttsScriptUrdu:
      'یہ اسلام آباد ٹریفک پولیس کا چالان ہے۔ گاڑی نمبر ایل ای اے اکیس چوالیس نوے پر دو ہزار روپے جرمانہ عائد کیا گیا ہے۔ آپ یہ رقم نیشنل بینک یا ای سہولت مرکز پر جمع کرا سکتے ہیں۔ آخری تاریخ بائیس دسمبر دو ہزار چھبیس معلوم ہوتی ہے لیکن کاغذ پر تاریخ تھوڑی دھندلی ہے، اس لیے مزید تصدیق کے لیے ہیلپ لائن انیس پندرہ یا متعلقہ دفتر سے رابطہ کریں۔',
    explicitSteps: [
      {
        id: 'tc_exp_1',
        title: {
          ur: 'نیشنل بینک کی مقررہ برانچ یا ای سہولت مرکز پر 2,000 روپے جمع کرائیں',
          en: 'Deposit PKR 2,000 at a designated NBP branch or e-Sahulat center',
        },
        sourceType: 'explicit',
        evidence: {
          ur: 'دستاویز میں واضح درج ہے کہ آخری تاریخ سے پہلے نیشنل بینک یا ای سہولت پر ادائیگی کریں',
          en: 'Document states: Pay at designated NBP branch or e-Sahulat before due date.',
        },
      },
    ],
    suggestedSteps: [
      {
        id: 'tc_sug_1',
        title: {
          ur: 'ادائیگی کے بعد مہر شدہ رسید کی تصویر اپنے پاس محفوظ رکھیں',
          en: 'Keep a clear photo of the stamped payment receipt',
        },
        sourceType: 'suggested',
        evidence: null,
      },
      {
        id: 'tc_sug_2',
        title: {
          ur: 'دھندلی تاریخ کی تصدیق کے لیے ہیلپ لائن 1915 پر کال کر کے چالان نمبر بتائیں',
          en: 'Call helpline 1915 with your challan number to confirm the smudged due date',
        },
        sourceType: 'suggested',
        evidence: null,
      },
    ],
    itemsToBring: [
      {
        label: {
          ur: 'اصل ٹریفک چالان یا اس کا حوالہ نمبر (ITP-2026-884312)',
          en: 'Original traffic challan or reference number (ITP-2026-884312)',
        },
        evidence: {
          ur: 'چالان کا حوالہ نمبر ITP-2026-884312 کاغذ پر درج ہے',
          en: 'Challan Ref: ITP-2026-884312',
        },
      },
    ],
    replyRequired: {
      required: false,
      reason: {
        ur: 'یہ عام ٹریفک جرمانے کا چالان ہے۔ اس میں صرف مقررہ رقم جمع کرانی ہے، کوئی تحریری جوابی خط بھیجنے کی ضرورت نہیں ہے۔',
        en: 'This is a standard traffic fine challan requiring payment only; no written reply letter is needed.',
      },
      evidence: null,
    },
    replyDraft: null,
  },
  {
    id: 'sample_bank_notice',
    category: 'bank_notice',
    selectorTitle: {
      ur: 'بینک نوٹس — قسط اور جوابی خط (نیشنل کمرشل بینک)',
      en: 'Bank Notice — Overdue Installment & Reply (National Commercial Bank)',
    },
    fileName: 'bank_overdue_notice_sample.png',
    imageUrl: buildSampleDocumentSvgDataUrl('bank_notice'),
    issuer: {
      value: {
        ur: 'نیشنل کمرشل بینک پاکستان',
        en: 'National Commercial Bank Pakistan',
      },
      confidence: 'high',
      evidence: {
        ur: 'دستاویز کے اوپر بینک کا نام واضح درج ہے',
        en: 'Header text: NATIONAL COMMERCIAL BANK PAKISTAN',
      },
      boundingBox: { ymin: 70, xmin: 60, ymax: 145, xmax: 690 },
    },
    referenceNumbers: [
      {
        label: { ur: 'اکاؤنٹ / کیس حوالہ نمبر', en: 'Account / Case Reference No' },
        valueText: { ur: 'NCB-FIN-774910', en: 'NCB-FIN-774910' },
        evidence: {
          ur: 'دستاویز پر درج اکاؤنٹ حوالہ نمبر: NCB-FIN-774910',
          en: 'Account / Ref: NCB-FIN-774910',
        },
        confidence: 'high',
        boundingBox: { ymin: 280, xmin: 60, ymax: 335, xmax: 520 },
      },
    ],
    amounts: [
      {
        label: { ur: 'واجب الادا قسط کی رقم', en: 'Overdue Installment Amount' },
        amountPkr: 18500,
        formattedAmount: { ur: '18,500 روپے', en: 'PKR 18,500' },
        confidence: 'high',
        evidence: {
          ur: 'نوٹس پر واجب الادا رقم 18,500 روپے درج ہے',
          en: 'Overdue Amount: PKR 18,500',
        },
        boundingBox: { ymin: 465, xmin: 60, ymax: 540, xmax: 520 },
      },
    ],
    dates: [
      {
        label: { ur: 'جواب اور ادائیگی کی آخری تاریخ', en: 'Reply & Payment Deadline' },
        isoDate: '2026-12-28',
        rawText: { ur: '28 دسمبر 2026', en: '28 Dec 2026' },
        description: {
          ur: 'آپ کو 28 دسمبر 2026 تک بقایا رقم جمع کرانی ہے یا اگر ادائیگی ہو چکی ہے تو تحریری وضاحت برانچ میں دینی ہے۔',
          en: 'You must settle PKR 18,500 or submit a written explanation with payment proof by 28 Dec 2026.',
        },
        isDeadline: true,
        confidence: 'high',
        evidence: {
          ur: 'نوٹس میں واضح آخری تاریخ 28 دسمبر 2026 لکھی ہے',
          en: 'Reply & Payment Deadline: 28 Dec 2026',
        },
        boundingBox: { ymin: 585, xmin: 60, ymax: 655, xmax: 620 },
      },
    ],
    contactDetails: {
      officeName: {
        ur: 'بلیو ایریا برانچ، اسلام آباد (کریڈٹ ریکوری مینیجر)',
        en: 'Blue Area Branch, Islamabad (Credit Recovery Manager)',
      },
      phone: '051-111-622-622',
      address: {
        ur: 'بلیو ایریا برانچ، اسلام آباد',
        en: 'Blue Area Branch, Islamabad',
      },
      confidence: 'high',
      evidence: {
        ur: 'بینک ہیلپ لائن 051-111-622-622 اور برانچ کا نام درج ہے',
        en: 'Helpline: 051-111-622-622 · Blue Area Branch',
      },
      boundingBox: { ymin: 840, xmin: 60, ymax: 910, xmax: 660 },
    },
    headline: {
      ur: 'یہ نیشنل کمرشل بینک کی جانب سے 18,500 روپے کی بقایا قسط اور تحریری جواب کا نوٹس ہے۔',
      en: 'Bank notice regarding PKR 18,500 overdue installment requesting payment or written reply.',
    },
    explanation: {
      ur: 'نیشنل کمرشل بینک کی بلیو ایریا برانچ نے آپ کو مطلع کیا ہے کہ اکاؤنٹ نمبر NCB-FIN-774910 کی 18,500 روپے کی قسط بقایا ہے۔ بینک نے 28 دسمبر 2026 تک ادائیگی کرنے یا اگر آپ پہلے ہی رقم جمع کرا چکے ہیں تو رسید اور شناختی کارڈ (CNIC) کی کاپی کے ساتھ تحریری جواب جمع کرانے کو کہا ہے۔\n\nاگر مقررہ تاریخ تک معاملہ حل نہ ہوا تو اضافی تاخیری فیس لاگو ہو سکتی ہے۔',
      en: 'National Commercial Bank (Blue Area Branch) states that PKR 18,500 is overdue on account NCB-FIN-774910. You are asked to pay by 28 Dec 2026, or submit a written explanation with your CNIC copy and receipt if you have already paid.\n\nIf unresolved after the deadline, a late surcharge may apply.',
    },
    uncertaintyNote: null,
    missingOrUnclearFields: [],
    consequencesStated: [
      {
        ur: 'آخری تاریخ کے بعد معاملہ حل نہ ہونے پر اضافی تاخیری جرمانہ (Late surcharge) لگ سکتا ہے',
        en: 'Late surcharge may apply if the notice remains unresolved after 28 Dec 2026',
      },
    ],
    ttsScriptUrdu:
      'یہ نیشنل کمرشل بینک کا نوٹس ہے۔ آپ کے اکاؤنٹ پر اٹھارہ ہزار پانچ سو روپے کی قسط بقایا بتائی گئی ہے۔ بینک نے اٹھائیس دسمبر دو ہزار چھبیس تک ادائیگی کرنے یا اگر آپ رقم پہلے جمع کرا چکے ہیں تو شناختی کارڈ کی کاپی اور رسید کے ساتھ تحریری جواب دینے کا کہا ہے۔ تاخیر کی صورت میں اضافی فیس لگ سکتی ہے۔',
    explicitSteps: [
      {
        id: 'bn_exp_1',
        title: {
          ur: 'اگر قسط باقی ہے تو 28 دسمبر 2026 سے پہلے 18,500 روپے بینک میں جمع کرائیں',
          en: 'Pay PKR 18,500 before 28 Dec 2026 if the installment is unpaid',
        },
        sourceType: 'explicit',
        evidence: {
          ur: 'نوٹس میں 28 دسمبر 2026 تک ادائیگی یا وضاحت جمع کرانے کی ہدایت ہے',
          en: 'Notice requires payment or written explanation by 28 Dec 2026.',
        },
      },
      {
        id: 'bn_exp_2',
        title: {
          ur: 'اگر ادائیگی ہو چکی ہے تو شناختی کارڈ (CNIC) کی کاپی کے ساتھ تحریری وضاحت برانچ میں جمع کرائیں',
          en: 'If already paid, submit a written explanation with a copy of your CNIC to the branch',
        },
        sourceType: 'explicit',
        evidence: {
          ur: 'دستاویز میں لکھا ہے کہ پہلے سے ادائیگی کی صورت میں تحریری وضاحت اور CNIC کاپی دیں',
          en: 'Submit written explanation with CNIC copy if already paid.',
        },
      },
    ],
    suggestedSteps: [
      {
        id: 'bn_sug_1',
        title: {
          ur: 'برانچ جاتے وقت اپنی جمع کرائی گئی رسید کی نقل اور خط کی وصولی کی مہر ضرور لیں',
          en: 'Bring any previous deposit slip and get a stamped acknowledgment on your reply copy',
        },
        sourceType: 'suggested',
        evidence: null,
      },
    ],
    itemsToBring: [
      {
        label: {
          ur: 'قومی شناختی کارڈ (CNIC) کی کاپی',
          en: 'Copy of CNIC',
        },
        evidence: {
          ur: 'نوٹس میں CNIC کی کاپی ساتھ لانے کی شرط درج ہے',
          en: 'Document states: Submit written explanation with CNIC copy',
        },
      },
      {
        label: {
          ur: 'ادائیگی کی رسید (اگر رقم پہلے جمع کرائی ہو)',
          en: 'Payment receipt (if already paid)',
        },
        evidence: {
          ur: 'پہلے ادائیگی ہونے کی صورت میں ثبوت پیش کرنا ضروری ہے',
          en: 'Required to prove prior payment if disputing overdue status',
        },
      },
    ],
    replyRequired: {
      required: true,
      reason: {
        ur: 'بینک نے واضح طور پر کہا ہے کہ اگر آپ ادائیگی کر چکے ہیں یا مہلت چاہتے ہیں تو برانچ مینیجر کو تحریری جواب جمع کرائیں۔',
        en: 'The bank explicitly asks for a written explanation with CNIC copy if you have already paid or need clarification.',
      },
      evidence: {
        ur: 'تحریری وضاحت مع CNIC کاپی جمع کرانے کی ہدایت درج ہے',
        en: 'Submit written explanation with CNIC copy if already paid.',
      },
    },
    replyDraft: {
      urduDraft: `بخدمت جناب برانچ مینیجر،
نیشنل کمرشل بینک پاکستان، بلیو ایریا برانچ، اسلام آباد

موضوع: اکاؤنٹ نمبر NCB-FIN-774910 کے بقایا قسط نوٹس کا جواب

جناب عالی،
گزارش ہے کہ مجھے آپ کی جانب سے 18,500 روپے کی بقایا قسط کا نوٹس موصول ہوا ہے۔ میں مطلع کرنا چاہتا/چاہتی ہوں کہ [یہ رقم مورخہ ________ کو جمع کرا دی گئی تھی جس کی رسید لف ہے / میں یہ رقم مقررہ تاریخ 28 دسمبر 2026 تک جمع کرا دوں گا]۔

براہ کرم میرے اکاؤنٹ کا ریکارڈ درست فرما لیں اور کسی بھی اضافی تاخیری فیس سے مستثنیٰ قرار دیں۔

فدوی،
نام: [اپنا پورا نام لکھیں]
شناختی کارڈ نمبر (CNIC): [اپنا CNIC نمبر لکھیں]
فون نمبر: [اپنا موبائل نمبر لکھیں]
تاریخ: [آج کی تاریخ لکھیں]`,
      summary: {
        ur: 'یہ شائستہ اردو جوابی خط بلیو ایریا برانچ مینیجر کے نام ہے جس میں آپ ادائیگی کی رسید منسلک کرنے یا 28 دسمبر 2026 تک ادائیگی کی یقین دہانی کرا سکتے ہیں۔',
        en: 'Polite Urdu reply letter addressed to the Blue Area Branch Manager confirming payment receipt attachment or settlement by 28 Dec 2026.',
      },
      placeholdersUsed: [
        '[یہ رقم مورخہ ________ کو جمع کرا دی گئی تھی...]',
        '[اپنا پورا نام لکھیں]',
        '[اپنا CNIC نمبر لکھیں]',
        '[اپنا موبائل نمبر لکھیں]',
        '[آج کی تاریخ لکھیں]',
      ],
    },
  },
  {
    id: 'sample_school_fee',
    category: 'school_fee',
    selectorTitle: {
      ur: 'اسکول فیس واؤچر (ماڈل ٹاؤن پبلک اسکول)',
      en: 'School Fee Notice (Model Town Public School)',
    },
    fileName: 'school_fee_voucher_sample.png',
    imageUrl: buildSampleDocumentSvgDataUrl('school_fee'),
    issuer: {
      value: {
        ur: 'ماڈل ٹاؤن پبلک اسکول، لاہور',
        en: 'Model Town Public School, Lahore',
      },
      confidence: 'high',
      evidence: {
        ur: 'واؤچر کے اوپر اسکول کا نام واضح لکھا ہے',
        en: 'Header text: MODEL TOWN PUBLIC SCHOOL',
      },
      boundingBox: { ymin: 70, xmin: 60, ymax: 145, xmax: 650 },
    },
    referenceNumbers: [
      {
        label: { ur: 'فیس واؤچر نمبر', en: 'Fee Voucher No' },
        valueText: { ur: 'MTPS-2026-3094', en: 'MTPS-2026-3094' },
        evidence: {
          ur: 'واؤچر نمبر MTPS-2026-3094 درج ہے',
          en: 'Voucher No: MTPS-2026-3094',
        },
        confidence: 'high',
        boundingBox: { ymin: 280, xmin: 60, ymax: 335, xmax: 480 },
      },
    ],
    amounts: [
      {
        label: { ur: 'ماہانہ اسکول فیس', en: 'Monthly School Fee' },
        amountPkr: 9200,
        formattedAmount: { ur: '9,200 روپے', en: 'PKR 9,200' },
        confidence: 'high',
        evidence: {
          ur: 'واجب الادا کل فیس 9,200 روپے درج ہے',
          en: 'Total Fee Payable: PKR 9,200',
        },
        boundingBox: { ymin: 465, xmin: 60, ymax: 540, xmax: 500 },
      },
    ],
    dates: [
      {
        label: { ur: 'فیس جمع کرانے کی آخری تاریخ', en: 'Fee Payment Due Date' },
        isoDate: '2026-12-20',
        rawText: { ur: '20 دسمبر 2026', en: '20 Dec 2026' },
        description: {
          ur: 'دسمبر 2026 کی فیس 20 دسمبر 2026 تک جمع کرانا ضروری ہے، ورنہ 500 روپے تاخیری فیس لگے گی۔',
          en: 'December 2026 tuition fee is due by 20 Dec 2026; a PKR 500 late fee applies afterward.',
        },
        isDeadline: true,
        confidence: 'high',
        evidence: {
          ur: 'واؤچر پر آخری تاریخ 20 دسمبر 2026 اور تاخیری فیس 500 روپے لکھی ہے',
          en: 'Due Date: 20 Dec 2026 (PKR 500 late fee after)',
        },
        boundingBox: { ymin: 585, xmin: 60, ymax: 655, xmax: 630 },
      },
    ],
    contactDetails: {
      officeName: {
        ur: 'اسکول اکاؤنٹس آفس، گلبرگ 3، لاہور',
        en: 'School Accounts Office, Gulberg III, Lahore',
      },
      phone: '042-35714490',
      address: {
        ur: 'گلبرگ 3، لاہور',
        en: 'Gulberg III, Lahore',
      },
      confidence: 'high',
      evidence: {
        ur: 'اسکول دفتر کا فون 042-35714490 اور پتہ درج ہے',
        en: 'School Office: 042-35714490 · Gulberg III, Lahore',
      },
      boundingBox: { ymin: 840, xmin: 60, ymax: 905, xmax: 620 },
    },
    headline: {
      ur: 'یہ ماڈل ٹاؤن پبلک اسکول کا دسمبر 2026 کے لیے 9,200 روپے کا فیس واؤچر ہے۔',
      en: 'School fee voucher of PKR 9,200 from Model Town Public School for December 2026.',
    },
    explanation: {
      ur: 'ماڈل ٹاؤن پبلک اسکول نے ساتویں جماعت (Grade 7-B، رول نمبر 14) کے طالب علم کے لیے دسمبر 2026 کی فیس کا واؤچر جاری کیا ہے۔ کل رقم 9,200 روپے ہے جو 20 دسمبر 2026 تک الائیڈ بینک گلبرگ برانچ یا اسکول کے اکاؤنٹس آفس میں جمع کرائی جا سکتی ہے۔\n\nآخری تاریخ گزرنے کے بعد 500 روپے اضافی جرمانہ شامل ہو جائے گا۔',
      en: 'Model Town Public School issued the December 2026 fee voucher for Grade 7-B (Roll No. 14). The payable amount is PKR 9,200, due by 20 Dec 2026 at Allied Bank Gulberg Branch or the School Accounts Office.\n\nA PKR 500 late fee applies after the due date.',
    },
    uncertaintyNote: null,
    missingOrUnclearFields: [],
    consequencesStated: [
      {
        ur: '20 دسمبر 2026 کے بعد فیس جمع کرانے پر 500 روپے اضافی تاخیری فیس لگے گی',
        en: 'PKR 500 late fee applies after 20 Dec 2026',
      },
    ],
    ttsScriptUrdu:
      'یہ ماڈل ٹاؤن پبلک اسکول کا دسمبر دو ہزار چھبیس کا فیس واؤچر ہے۔ کل رقم نو ہزار دو سو روپے ہے جو بیس دسمبر دو ہزار چھبیس تک الائیڈ بینک گلبرگ برانچ یا اسکول کے اکاؤنٹس آفس میں جمع کرانی ہے۔ آخری تاریخ کے بعد پانچ سو روپے تاخیری فیس لگے گی۔',
    explicitSteps: [
      {
        id: 'sf_exp_1',
        title: {
          ur: '20 دسمبر 2026 تک 9,200 روپے الائیڈ بینک گلبرگ برانچ یا اسکول آفس میں جمع کرائیں',
          en: 'Deposit PKR 9,200 at Allied Bank Gulberg Branch or the School Accounts Office by 20 Dec 2026',
        },
        sourceType: 'explicit',
        evidence: {
          ur: 'واؤچر میں الائیڈ بینک گلبرگ برانچ یا اسکول اکاؤنٹس آفس میں ادائیگی کی ہدایت ہے',
          en: 'Deposit at Allied Bank Gulberg Branch or School Accounts Office.',
        },
      },
    ],
    suggestedSteps: [
      {
        id: 'sf_sug_1',
        title: {
          ur: 'بینک میں جمع کرانے کے بعد والدین والی رسید (Parent Copy) سنبھال کر رکھیں',
          en: 'Keep the stamped Parent Copy of the fee voucher safely after payment',
        },
        sourceType: 'suggested',
        evidence: null,
      },
    ],
    itemsToBring: [
      {
        label: {
          ur: 'مکمل فیس واؤچر (نمبر MTPS-2026-3094)',
          en: 'Printed fee voucher (No. MTPS-2026-3094)',
        },
        evidence: {
          ur: 'واؤچر نمبر MTPS-2026-3094 بینک کاؤنٹر پر درکار ہوگا',
          en: 'Voucher No: MTPS-2026-3094',
        },
      },
    ],
    replyRequired: {
      required: false,
      reason: {
        ur: 'یہ اسکول فیس جمع کرانے کا معمول کا واؤچر ہے۔ اس پر کسی تحریری جوابی خط کی ضرورت نہیں ہے۔',
        en: 'This is a standard school fee voucher; only payment is needed and no written reply is required.',
      },
      evidence: null,
    },
    replyDraft: null,
  },
  {
    id: 'sample_government_tax',
    category: 'government_tax',
    selectorTitle: {
      ur: 'سرکاری / ایف بی آر ٹیکس نوٹس (جواب ضروری)',
      en: 'Government / FBR Tax Notice (Reply Required)',
    },
    fileName: 'fbr_tax_notice_sample.png',
    imageUrl: buildSampleDocumentSvgDataUrl('government_tax'),
    issuer: {
      value: {
        ur: 'فیڈرل بورڈ آف ریونیو (FBR) — ریجنل ٹیکس آفس کراچی',
        en: 'Federal Board of Revenue (FBR) — Regional Tax Office Karachi',
      },
      confidence: 'high',
      evidence: {
        ur: 'دستاویز کے اوپر ایف بی آر اور ریجنل ٹیکس آفس کراچی درج ہے',
        en: 'Header text: FEDERAL BOARD OF REVENUE (FBR), RTO Karachi',
      },
      boundingBox: { ymin: 70, xmin: 60, ymax: 145, xmax: 680 },
    },
    referenceNumbers: [
      {
        label: { ur: 'نوٹس شناختی نمبر', en: 'Notice ID' },
        valueText: { ur: 'FBR-RTO-2026-55192', en: 'FBR-RTO-2026-55192' },
        evidence: {
          ur: 'دستاویز پر درج نوٹس نمبر: FBR-RTO-2026-55192',
          en: 'Notice ID: FBR-RTO-2026-55192',
        },
        confidence: 'high',
        boundingBox: { ymin: 280, xmin: 60, ymax: 335, xmax: 530 },
      },
    ],
    amounts: [
      {
        label: { ur: 'تشخیص شدہ ٹیکس فرق', en: 'Assessed Tax Difference' },
        amountPkr: 14500,
        formattedAmount: { ur: '14,500 روپے', en: 'PKR 14,500' },
        confidence: 'medium',
        evidence: {
          ur: 'نوٹس میں 14,500 روپے ٹیکس فرق کی تصدیق طلب کی گئی ہے',
          en: 'Assessed Tax Difference: PKR 14,500',
        },
        boundingBox: { ymin: 465, xmin: 60, ymax: 540, xmax: 580 },
      },
    ],
    dates: [
      {
        label: { ur: 'جواب جمع کرانے کی آخری تاریخ', en: 'Response Due Date' },
        isoDate: '2026-12-30',
        rawText: { ur: '30 دسمبر 2026', en: '30 Dec 2026' },
        description: {
          ur: 'ایف بی آر کو 30 دسمبر 2026 تک تحریری وضاحت یا جمع کرائے گئے ٹیکس چالان کی رسید پیش کرنی ہے۔',
          en: 'Submit written clarification or paid tax challan receipt to FBR by 30 Dec 2026.',
        },
        isDeadline: true,
        confidence: 'high',
        evidence: {
          ur: 'نوٹس میں جواب کی آخری تاریخ 30 دسمبر 2026 مقرر کی گئی ہے',
          en: 'Response Due Date: 30 Dec 2026',
        },
        boundingBox: { ymin: 585, xmin: 60, ymax: 655, xmax: 590 },
      },
    ],
    contactDetails: {
      officeName: {
        ur: 'ریجنل ٹیکس آفس (RTO) زون II، کراچی',
        en: 'Regional Tax Office (RTO) Zone II, Karachi',
      },
      phone: '051-111-772-772',
      address: {
        ur: 'ریجنل ٹیکس آفس، کراچی',
        en: 'Regional Tax Office, Karachi',
      },
      confidence: 'high',
      evidence: {
        ur: 'ایف بی آر ہیلپ لائن 051-111-772-772 اور RTO زون II درج ہے',
        en: 'FBR Helpline: 051-111-772-772 · RTO Zone II',
      },
      boundingBox: { ymin: 840, xmin: 60, ymax: 910, xmax: 630 },
    },
    headline: {
      ur: 'یہ ایف بی آر (FBR) کی طرف سے 14,500 روپے ٹیکس کی تصدیق اور جواب طلبی کا سرکاری نوٹس ہے۔',
      en: 'FBR tax verification notice regarding PKR 14,500 difference requiring response by 30 Dec 2026.',
    },
    explanation: {
      ur: 'ریجنل ٹیکس آفس کراچی (FBR) نے آپ کو نوٹس نمبر FBR-RTO-2026-55192 جاری کیا ہے جس میں 14,500 روپے کے ٹیکس فرق کی وضاحت طلب کی گئی ہے۔ آپ کو 30 دسمبر 2026 تک شناختی کارڈ (CNIC) اور ٹیکس نمبر (NTN) کے ساتھ تحریری جواب یا ادائیگی کی چالان رسید جمع کرانی ہے۔\n\nنوٹس میں خبردار کیا گیا ہے کہ جواب نہ دینے کی صورت میں جرمانے کی کارروائی شروع کی جا سکتی ہے۔',
      en: 'FBR Regional Tax Office Karachi issued notice FBR-RTO-2026-55192 requesting verification of a PKR 14,500 tax difference. You must submit a written clarification or paid challan receipt with your CNIC and NTN by 30 Dec 2026.\n\nFailure to respond may initiate penalty proceedings.',
    },
    uncertaintyNote: {
      ur: 'تشخیص شدہ ٹیکس رقم پر درمیانہ اعتماد اس لیے دکھایا گیا ہے کہ اگر آپ کے پاس پہلے سے کٹے ہوئے ٹیکس کی رسید موجود ہے تو یہ رقم کم یا ختم ہو سکتی ہے۔',
      en: 'Assessed tax difference is marked medium confidence because presenting existing withholding receipts may adjust or clear this balance.',
    },
    missingOrUnclearFields: [],
    consequencesStated: [
      {
        ur: 'مقررہ تاریخ تک جواب نہ دینے کی صورت میں جرمانے کی قانونی کارروائی ہو سکتی ہے',
        en: 'Failure to respond by 30 Dec 2026 may result in penalty proceedings',
      },
    ],
    ttsScriptUrdu:
      'یہ ایف بی آر ریجنل ٹیکس آفس کراچی کا سرکاری نوٹس ہے۔ اس میں چودہ ہزار پانچ سو روپے کے ٹیکس فرق کی وضاحت مانگی گئی ہے۔ آپ کو تیس دسمبر دو ہزار چھبیس تک اپنے شناختی کارڈ اور این ٹی این نمبر کے ساتھ تحریری جواب یا ٹیکس چالان کی رسید جمع کرانی ہے۔ بروقت جواب نہ دینے پر جرمانے کی کارروائی ہو سکتی ہے۔',
    explicitSteps: [
      {
        id: 'gt_exp_1',
        title: {
          ur: '30 دسمبر 2026 سے پہلے ایف بی آر کو تحریری وضاحت یا جمع شدہ ٹیکس چالان کی رسید جمع کرائیں',
          en: 'Submit written clarification or paid tax challan receipt to FBR before 30 Dec 2026',
        },
        sourceType: 'explicit',
        evidence: {
          ur: 'نوٹس میں تحریری وضاحت یا چالان رسید جمع کرانے کی واضح ہدایت ہے',
          en: 'Submit written clarification or challan receipt with CNIC & NTN.',
        },
      },
    ],
    suggestedSteps: [
      {
        id: 'gt_sug_1',
        title: {
          ur: 'جواب جمع کرانے سے پہلے اپنے بینک یا تنخواہ سے کٹے ہوئے ٹیکس کا ریکارڈ چیک کر لیں',
          en: 'Check bank or salary withholding tax certificates before submitting your response',
        },
        sourceType: 'suggested',
        evidence: null,
      },
    ],
    itemsToBring: [
      {
        label: {
          ur: 'قومی شناختی کارڈ (CNIC) اور NTN کی کاپی',
          en: 'Copy of CNIC and NTN',
        },
        evidence: {
          ur: 'دستاویز میں CNIC اور NTN ساتھ لانے کی شرط درج ہے',
          en: 'Document states: with CNIC & NTN',
        },
      },
      {
        label: {
          ur: 'ٹیکس چالان یا ودہولڈنگ ٹیکس کی رسیدیں (اگر موجود ہوں)',
          en: 'Tax challan or withholding receipts (if available)',
        },
        evidence: {
          ur: 'چالان رسید بطور ثبوت پیش کرنے کا ذکر ہے',
          en: 'Submit written clarification or challan receipt',
        },
      },
    ],
    replyRequired: {
      required: true,
      reason: {
        ur: 'ایف بی آر کے اس نوٹس میں مقررہ تاریخ تک تحریری وضاحت اور متعلقہ کاغذات جمع کرانا لازمی قرار دیا گیا ہے۔',
        en: 'FBR requires a formal written response and supporting tax proof before 30 Dec 2026.',
      },
      evidence: {
        ur: 'تحریری وضاحت مع CNIC اور NTN جمع کرانے کی ہدایت درج ہے',
        en: 'Submit written clarification or challan receipt with CNIC & NTN.',
      },
    },
    replyDraft: {
      urduDraft: `بخدمت ان لینڈ ریونیو افسر،
ریجنل ٹیکس آفس (RTO) زون II، فیڈرل بورڈ آف ریونیو (FBR)، کراچی

موضوع: نوٹس نمبر FBR-RTO-2026-55192 کا تحریری جواب اور تصدیق

جناب عالی،
نہایت ادب سے گزارش ہے کہ مجھے 14,500 روپے کے ٹیکس فرق سے متعلق نوٹس نمبر FBR-RTO-2026-55192 موصول ہوا ہے۔ میں اس سلسلے میں اپنا ٹیکس ریکارڈ اور رسیدیں پیش کر رہا/رہی ہوں [یا ٹیکس چالان جمع کرا کر نقل لف کر رہا/رہی ہوں]۔

براہ کرم منسلک دستاویزات کی روشنی میں میرے ٹیکس ریکارڈ کی تصدیق فرما کر اس نوٹس کو نمٹانے کی گزارش ہے۔

فدوی،
نام: [اپنا پورا نام لکھیں]
شناختی کارڈ نمبر (CNIC): [اپنا CNIC نمبر لکھیں]
این ٹی این (NTN): [اپنا NTN نمبر لکھیں]
فون نمبر: [اپنا موبائل نمبر لکھیں]
تاریخ: [آج کی تاریخ لکھیں]`,
      summary: {
        ur: 'یہ شائستہ اردو جواب ریجنل ٹیکس آفس کراچی کے افسر کے نام ہے جس میں آپ اپنی ٹیکس رسیدوں کے مطابق ریکارڈ کی تصدیق کی درخواست کر سکتے ہیں۔',
        en: 'Polite Urdu response addressed to the Inland Revenue Officer (RTO Karachi) submitting tax records or challan proof for notice FBR-RTO-2026-55192.',
      },
      placeholdersUsed: [
        '[یا ٹیکس چالان جمع کرا کر نقل لف کر رہا/رہی ہوں]',
        '[اپنا پورا نام لکھیں]',
        '[اپنا CNIC نمبر لکھیں]',
        '[اپنا NTN نمبر لکھیں]',
        '[اپنا موبائل نمبر لکھیں]',
        '[آج کی تاریخ لکھیں]',
      ],
    },
  },
];

// Preserved legacy export so existing imports continue to compile cleanly
const defaultSample = SAMPLE_DEMO_DOCUMENTS[0];

export const LANDING_SAMPLE_DOCUMENT: ProcessedDocumentRecord = {
  id: defaultSample.id,
  ownerId: 'sample',
  fileName: defaultSample.fileName,
  mimeType: 'image/png',
  fileSizeBytes: 84200,
  thumbnailDataUrl: defaultSample.imageUrl,
  category: defaultSample.category,
  issuer: {
    value: defaultSample.issuer.value.en,
    confidence: defaultSample.issuer.confidence,
    evidence: defaultSample.issuer.evidence.en,
    boundingBox: defaultSample.issuer.boundingBox,
  },
  referenceNumbers: defaultSample.referenceNumbers.map((r) => ({
    label: r.label.en,
    value: r.valueText.en,
    confidence: r.confidence,
    evidence: r.evidence.en,
    boundingBox: r.boundingBox,
  })),
  amounts: defaultSample.amounts.map((a) => ({
    label: a.label.en,
    amount: a.amountPkr,
    currency: 'PKR',
    rawText: a.formattedAmount.en,
    confidence: a.confidence,
    evidence: a.evidence.en,
    boundingBox: a.boundingBox,
  })),
  dates: defaultSample.dates.map((d) => ({
    label: d.label.en,
    isoDate: d.isoDate,
    rawText: d.rawText.en,
    isDeadline: d.isDeadline,
    confidence: d.confidence,
    evidence: d.evidence.en,
    boundingBox: d.boundingBox,
  })),
  contactDetails: {
    officeName: defaultSample.contactDetails.officeName.en,
    phone: defaultSample.contactDetails.phone,
    address: defaultSample.contactDetails.address.en,
    evidence: defaultSample.contactDetails.evidence.en,
    confidence: defaultSample.contactDetails.confidence,
    boundingBox: defaultSample.contactDetails.boundingBox,
  },
  replyRequired: {
    required: defaultSample.replyRequired.required,
    reason: defaultSample.replyRequired.reason.en,
    evidence: defaultSample.replyRequired.evidence?.en || null,
  },
  missingOrUnclearFields: defaultSample.missingOrUnclearFields.map((m) => m.en),
  consequencesStated: defaultSample.consequencesStated.map((c) => c.en),
  urduHeadline: defaultSample.headline.ur,
  urduExplanation: defaultSample.explanation.ur,
  englishHeadline: defaultSample.headline.en,
  englishExplanation: defaultSample.explanation.en,
  uncertaintyNoteUrdu: defaultSample.uncertaintyNote?.ur || null,
  uncertaintyNoteEnglish: defaultSample.uncertaintyNote?.en || null,
  ttsScriptUrdu: defaultSample.ttsScriptUrdu,
  explicitSteps: defaultSample.explicitSteps.map((s) => ({
    id: s.id,
    titleUrdu: s.title.ur,
    titleEnglish: s.title.en,
    sourceType: s.sourceType,
    evidence: s.evidence?.en || null,
    completed: false,
  })),
  suggestedSteps: defaultSample.suggestedSteps.map((s) => ({
    id: s.id,
    titleUrdu: s.title.ur,
    titleEnglish: s.title.en,
    sourceType: s.sourceType,
    evidence: s.evidence?.en || null,
    completed: false,
  })),
  itemsToBring: defaultSample.itemsToBring.map((item) => ({
    labelUrdu: item.label.ur,
    labelEnglish: item.label.en,
    evidence: item.evidence.en,
  })),
  urduReplyDraft: null,
  agentTrace: [],
};

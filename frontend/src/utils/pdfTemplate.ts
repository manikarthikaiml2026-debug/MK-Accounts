import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Image as RNImage, Linking, Platform } from 'react-native';
import type { TupleShareData } from '../components/TupleShareCard';
import type { ExpenseTreatment, FullTransactionPayload, ReportSummaryResponse } from '../types/api';
import { formatDisplayDate, formatINR } from './format';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const APP_LOGO_ASSET = require('../../assets/logo-emblem.png');
let cachedWebLogoImg: HTMLImageElement | null = null;

function getLogoUri(): string {
  try {
    const resolved = RNImage.resolveAssetSource(APP_LOGO_ASSET);
    return resolved?.uri || '';
  } catch {
    return '';
  }
}

async function loadCachedLogoImage(): Promise<HTMLImageElement | null> {
  if (cachedWebLogoImg) return cachedWebLogoImg;
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  const src = getLogoUri();
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cachedWebLogoImg = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Pre-warms the cached APARNA SEAFOODS logo image so WhatsApp Screenshot sharing
 * completes instantly inside the browser's user-gesture window.
 */
export function preloadPdfLogo(): void {
  if (Platform.OS === 'web') {
    void loadCachedLogoImage();
  }
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function expenseFormulaLabel(t: ExpenseTreatment): string {
  if (t === 'deduct') return 'Less: Total Expenses (Deducted)';
  if (t === 'add') return 'Add: Total Expenses (Added)';
  return 'Total Expenses (Shown Separately)';
}

function expenseSignedAmount(paise: number, t: ExpenseTreatment): string {
  if (t === 'deduct') return `−${formatINR(paise)}`;
  if (t === 'add') return `+${formatINR(paise)}`;
  return formatINR(paise);
}

/**
 * Computes consistent bill subtotal/total figures including optional Farmer Cutting.
 */
function getBillBalanceFigures(data: FullTransactionPayload) {
  const { bill, accountSummary } = data;
  const farmerCuttingPaise = Math.max(0, bill.farmerCuttingPaise || 0);
  const todayAmt = accountSummary.billAmountPaise || bill.finalTransactionAmountPaise;
  const subtotalBeforeCutting = todayAmt + farmerCuttingPaise;
  const totalBalance = accountSummary.openingBalancePaise + todayAmt;
  const remainingBalance = totalBalance - accountSummary.paymentsReceivedPaise;
  return {
    farmerCuttingPaise,
    subtotalBeforeCutting,
    todayAmt,
    totalBalance,
    remainingBalance,
  };
}

/**
 * WinAnsi-safe Indian rupee string for pure vector PDF Type1 Helvetica fonts.
 * e.g. 51200000 paise -> "Rs. 5,12,000", -300000 paise -> "-Rs. 3,000"
 */
function formatPdfAmount(paise: number): string {
  const safePaise = Number.isFinite(paise) ? paise : 0;
  const rupees = safePaise / 100;
  const isNeg = rupees < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(Math.abs(rupees)));
  return `${isNeg ? '-' : ''}Rs. ${formatted}`;
}

/**
 * Sanitizes text to printable ASCII / WinAnsi so standard PDF Type1 Helvetica never garbles glyphs.
 */
function pdfSafeText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[−–]/g, '-')
    .replace(/—/g, '-')
    .replace(/×/g, 'x')
    .replace(/·/g, ' | ')
    .replace(/½/g, '1/2')
    .replace(/¼/g, '1/4')
    .replace(/¾/g, '3/4')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pdfEscape(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

// Accurate normalized character widths (per 1000 em) for standard PDF Type1 Helvetica
function estimatePdfTextWidth(text: string, fontSize: number, bold = false): number {
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('ilIj.,:;|! '.includes(ch)) units += 278;
    else if ('frt-()[]{}"\'/\\'.includes(ch)) units += 333;
    else if ('MWm@%'.includes(ch)) units += 833;
    else if (ch === '&') units += 722;
    else if (ch >= 'A' && ch <= 'Z') units += 667;
    else if (ch >= '0' && ch <= '9') units += 556;
    else units += 520;
  }
  return (units / 1000) * fontSize * (bold ? 1.06 : 1.0);
}

function truncatePdfText(text: string, maxWidth: number, fontSize: number, bold = false): string {
  if (estimatePdfTextWidth(text, fontSize, bold) <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && estimatePdfTextWidth(`${s}...`, fontSize, bold) > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}...`;
}

/**
 * Generates a simple, clean, classic A4 printed Bill of Supply HTML (white background,
 * crisp black/gray grid borders, zero card styling) for APARNA SEA FOODS.
 * Used by native Android APK PDF export and browser Print.
 */
export function buildCompleteTransactionHTML(data: FullTransactionPayload): string {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const { farmerCuttingPaise, subtotalBeforeCutting, todayAmt, totalBalance, remainingBalance } =
    getBillBalanceFigures(data);

  const generatedOn = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const itemRowsHtml = items
    .map(
      (it) => `
      <tr>
        <td class="center">${it.serialNumber}</td>
        <td class="bold">${escapeHtml(it.particulars)}</td>
        <td class="center">${escapeHtml(it.count || '—')}</td>
        <td class="right">${it.boxes}</td>
        <td class="right">${it.boxWeight !== undefined && it.boxWeight !== null ? it.boxWeight.toFixed(1) : '—'}</td>
        <td class="right bold">${it.totalWeight.toFixed(1)}</td>
      </tr>`
    )
    .join('');

  const calcRowsHtml = (calculation?.rows ?? [])
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.particulars)}${r.isNetWeightAdjusted ? ' (Adj)' : ''}</td>
        <td class="right">${r.grossWeight.toFixed(1)}</td>
        <td class="right">${r.deductionPercent}%</td>
        <td class="right bold">${r.netWeight.toFixed(1)}</td>
        <td class="right">${formatINR(r.ratePaise)}</td>
        <td class="right bold">${formatINR(r.amountPaise)}</td>
      </tr>`
    )
    .join('');

  const expenseRowsHtml = expenses
    .filter((e) => e.amountPaise > 0)
    .map((e) => {
      const calcText =
        e.quantity && e.ratePaise
          ? `${e.quantity} × ${formatINR(e.ratePaise)}`
          : e.description || 'Manual';
      return `
      <tr>
        <td>${escapeHtml(e.name)}</td>
        <td class="muted">${escapeHtml(calcText)}</td>
        <td class="right bold">${formatINR(e.amountPaise)}</td>
      </tr>`;
    })
    .join('');

  const subMetaHtml = [
    business.businessSubtitle ? escapeHtml(business.businessSubtitle) : '',
    business.businessAddress ? escapeHtml(business.businessAddress) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 11px; margin: 0; line-height: 1.4; background: #FFFFFF; }
  .sheet { border: 1px solid #1F2937; padding: 20px 22px 16px; background: #FFFFFF; }
  .header { padding-bottom: 10px; border-bottom: 3px double #111827; margin-bottom: 14px; }
  .top-meta { display: flex; justify-content: space-between; font-size: 10px; color: #374151; font-weight: 700; margin-bottom: 8px; }
  .brand { text-align: center; }
  .brand h1 { margin: 0; font-size: 22px; color: #111827; letter-spacing: 1px; text-transform: uppercase; font-weight: 800; }
  .brand .sub { font-size: 10px; color: #4B5563; margin-top: 2px; }
  .doc-title { margin-top: 6px; font-size: 10px; font-weight: 700; color: #111827; letter-spacing: 1px; text-transform: uppercase; text-decoration: underline; }
  .section { margin-bottom: 14px; page-break-inside: avoid; }
  .section-title { font-weight: 700; color: #111827; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.7px; margin-bottom: 4px; }
  .info-grid { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  .info-grid td { width: 50%; padding: 6px 9px; border: 1px solid #CBD5E1; vertical-align: top; font-size: 11px; }
  .label { font-size: 8px; color: #6B7280; text-transform: uppercase; font-weight: 700; letter-spacing: 0.4px; }
  .val { font-size: 11.5px; color: #111827; font-weight: 700; margin-top: 1px; }
  table.data { width: 100%; border-collapse: collapse; }
  table.data th { background: #F1F5F9; color: #0F172A; padding: 6px 8px; font-size: 9px; text-transform: uppercase; font-weight: 700; text-align: left; border: 1px solid #94A3B8; }
  table.data td { padding: 5.5px 8px; border: 1px solid #CBD5E1; font-size: 10.5px; color: #111827; }
  .center { text-align: center !important; }
  .right { text-align: right !important; font-variant-numeric: tabular-nums; }
  .bold { font-weight: 700; }
  .muted { color: #4B5563; }
  .subtotal-row td { background: #F8FAFC; font-weight: 700; border-top: 1.5px solid #334155; }
  .today-row td { background: #F1F5F9; font-weight: 700; border-top: 1.5px solid #1E293B; border-bottom: 1px solid #1E293B; }
  .grand-row td { background: #F1F5F9; font-weight: 800; font-size: 12px; padding: 8px 9px; border-top: 2px solid #0F172A; border-bottom: 3px double #0F172A; }
  .remarks { font-size: 10px; color: #374151; margin-top: -4px; margin-bottom: 12px; padding: 6px 8px; border: 1px solid #CBD5E1; }
  .footer-sign { margin-top: 32px; display: flex; justify-content: space-between; align-items: flex-end; page-break-inside: avoid; }
  .sign-box { text-align: center; width: 220px; }
  .sign-line { border-top: 1px solid #111827; margin-top: 36px; padding-top: 5px; font-weight: 700; font-size: 10.5px; color: #111827; }
  .foot-note { margin-top: 14px; font-size: 8.5px; color: #6B7280; text-align: center; border-top: 1px solid #CBD5E1; padding-top: 6px; }
</style>
</head>
<body>
<div class="sheet">
  <div class="header">
    <div class="top-meta">
      <span>GSTIN: ${escapeHtml(business.gstin || '37AQFPM9201L1ZK')}</span>
      <span>${business.contactPhone ? `MOB: ${escapeHtml(business.contactPhone)}` : `DATE: ${escapeHtml(formatDisplayDate(bill.billDate))}`}</span>
    </div>
    <div class="brand">
      <h1>${escapeHtml(business.businessName)}</h1>
      ${subMetaHtml ? `<div class="sub">${subMetaHtml}</div>` : ''}
      <div class="doc-title">Bill of Supply &amp; Account Statement</div>
    </div>
  </div>

  <table class="info-grid">
    <tr>
      <td><div class="label">Bill Number</div><div class="val">#${escapeHtml(bill.billNumber)}</div></td>
      <td><div class="label">Bill Date</div><div class="val">${escapeHtml(formatDisplayDate(bill.billDate))}</div></td>
    </tr>
    <tr>
      <td><div class="label">To (Customer Name)</div><div class="val">${escapeHtml(bill.customerNameSnapshot)}</div></td>
      <td><div class="label">Vehicle Number</div><div class="val">${escapeHtml(bill.vehicleNumber)}</div></td>
    </tr>
    <tr>
      <td><div class="label">Driver Name</div><div class="val">${escapeHtml(bill.driverName || '—')}</div></td>
      <td><div class="label">Driver Mobile</div><div class="val">${escapeHtml(bill.driverMobile || '—')}</div></td>
    </tr>
  </table>

  <div class="section">
    <div class="section-title">1. Particulars</div>
    <table class="data">
      <thead>
        <tr>
          <th class="center" style="width:7%;">Sl</th>
          <th>Particulars</th>
          <th class="center" style="width:12%;">Count</th>
          <th class="right" style="width:12%;">Boxes</th>
          <th class="right" style="width:14%;">Box Wt (kg)</th>
          <th class="right" style="width:16%;">Total Wt (kg)</th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml || '<tr><td colspan="6" class="center muted">No particulars entered</td></tr>'}
        <tr class="subtotal-row">
          <td colspan="3" class="right">TOTAL</td>
          <td class="right">${bill.totalBoxes}</td>
          <td></td>
          <td class="right">${bill.totalGrossWeight.toFixed(1)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">2. Weight &amp; Amount Calculation</div>
    <table class="data">
      <thead>
        <tr>
          <th>Particulars</th>
          <th class="right">Gross (kg)</th>
          <th class="right">Ded %</th>
          <th class="right">Net (kg)</th>
          <th class="right">Rate (₹)</th>
          <th class="right">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${calcRowsHtml || '<tr><td colspan="6" class="center muted">Calculation pending</td></tr>'}
        <tr class="subtotal-row">
          <td>PRODUCT AMOUNT</td>
          <td class="right">${bill.totalGrossWeight.toFixed(1)}</td>
          <td class="right">—</td>
          <td class="right">${bill.totalNetWeight.toFixed(1)}</td>
          <td class="right">—</td>
          <td class="right">${formatINR(bill.productAmountPaise)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">3. Expense Breakdown</div>
    <table class="data">
      <thead>
        <tr>
          <th style="width:34%;">Expense</th>
          <th>Details</th>
          <th class="right" style="width:22%;">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${expenseRowsHtml || '<tr><td colspan="3" class="center muted">No expenses recorded</td></tr>'}
        <tr class="subtotal-row">
          <td colspan="2" class="right">TOTAL EXPENSES</td>
          <td class="right">${formatINR(bill.totalExpensesPaise)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">4. Account &amp; Balance Summary</div>
    <table class="data">
      <tbody>
        <tr><td>Product Amount</td><td class="right bold">${formatINR(bill.productAmountPaise)}</td></tr>
        <tr><td>${escapeHtml(expenseFormulaLabel(bill.expenseTreatment))}</td><td class="right bold">${expenseSignedAmount(bill.totalExpensesPaise, bill.expenseTreatment)}</td></tr>
        ${
          farmerCuttingPaise > 0
            ? `<tr><td>Subtotal (Before Cutting)</td><td class="right bold">${formatINR(subtotalBeforeCutting)}</td></tr>
               <tr><td>Less: Farmer Cutting</td><td class="right bold">−${formatINR(farmerCuttingPaise)}</td></tr>`
            : ''
        }
        <tr class="today-row"><td>TODAY'S TOTAL AMOUNT</td><td class="right">${formatINR(todayAmt)}</td></tr>
        <tr><td>Previous Balance (O.B)</td><td class="right bold">${formatINR(accountSummary.openingBalancePaise)}</td></tr>
        <tr class="subtotal-row"><td>TOTAL BALANCE</td><td class="right">${formatINR(totalBalance)}</td></tr>
        <tr><td>Amount Received Today</td><td class="right bold">−${formatINR(accountSummary.paymentsReceivedPaise)}</td></tr>
        <tr class="today-row"><td>REMAINING BALANCE</td><td class="right">${formatINR(remainingBalance)}</td></tr>
        <tr><td>Additional Interest / Adjustments</td><td class="right bold">+${formatINR(accountSummary.interestAndAdjustmentsPaise)}</td></tr>
        <tr class="grand-row"><td>FINAL BALANCE (CARRY FORWARD)</td><td class="right">${formatINR(accountSummary.closingBalancePaise)}</td></tr>
      </tbody>
    </table>
  </div>

  ${bill.remarks ? `<div class="remarks"><strong>Remarks:</strong> ${escapeHtml(bill.remarks)}</div>` : ''}

  <div class="footer-sign">
    <div class="muted" style="font-size:10px;">
      <div><strong>Bill Date:</strong> ${escapeHtml(formatDisplayDate(bill.billDate))}</div>
      <div><strong>Status:</strong> ${escapeHtml(bill.status.replace('_', ' ').toUpperCase())}</div>
    </div>
    <div class="sign-box">
      <div class="sign-line">For ${escapeHtml(business.businessName)}</div>
      <div class="muted" style="font-size:9px; margin-top:2px;">Authorized Signatory</div>
    </div>
  </div>

  <div class="foot-note">
    This is a computer-generated Bill of Supply &amp; Account Statement · Generated on ${escapeHtml(generatedOn)}
  </div>
</div>
</body>
</html>`;
}

/**
 * ──────────────────────────────────────────────────────────────────────────────
 * PURE VECTOR A4 PDF 1.4 BUILDER (Zero dependencies, infinite zoom sharpness!)
 * Uses real PDF Type1 Helvetica / Helvetica-Bold fonts, vector lines, and
 * filled rects — zero JPEG blur, selectable text, ~5 KB file size, multi-page.
 * ──────────────────────────────────────────────────────────────────────────────
 */
export function buildVectorBillPdfBytes(data: FullTransactionPayload): Uint8Array {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const { farmerCuttingPaise, subtotalBeforeCutting, todayAmt, totalBalance, remainingBalance } =
    getBillBalanceFigures(data);

  const W = 595.28; // A4 pt
  const H = 841.89;
  const frameX = 24;
  const frameY = 22;
  const frameW = W - frameX * 2;
  const frameH = H - frameY * 2;
  const padX = 16;
  const x0 = frameX + padX;
  const tableW = frameW - padX * 2;
  const xEnd = x0 + tableW;
  const minContentBottom = frameY + 26;

  const pageStreams: string[][] = [];
  let cmds: string[] = [];
  let curY = H - frameY - 14; // Top-down cursor in PDF coordinates

  const startPage = (continuation = false) => {
    cmds = [];
    // Crisp white page + clean thin document frame
    cmds.push('1 1 1 rg');
    cmds.push(`0 0 ${W.toFixed(2)} ${H.toFixed(2)} re f`);
    cmds.push('0.12 0.16 0.22 RG 0.8 w');
    cmds.push(`${frameX.toFixed(2)} ${frameY.toFixed(2)} ${frameW.toFixed(2)} ${frameH.toFixed(2)} re S`);
    curY = H - frameY - 14;
    if (continuation) {
      drawText(`${pdfSafeText(business.businessName).toUpperCase()}  -  Bill #${pdfSafeText(bill.billNumber)} (Continued)`, x0, curY - 10, 9, true, [0.22, 0.26, 0.32]);
      curY -= 16;
      drawLine(x0, curY, xEnd, curY, 0.8, [0.12, 0.16, 0.22]);
      curY -= 14;
    }
    pageStreams.push(cmds);
  };

  const ensureSpace = (needed: number) => {
    if (curY - needed < minContentBottom) {
      startPage(true);
    }
  };

  const drawRect = (
    x: number,
    yTop: number,
    w: number,
    h: number,
    fill?: [number, number, number],
    stroke?: [number, number, number],
    lineWidth = 0.55
  ) => {
    const yb = yTop - h;
    if (fill) {
      cmds.push(`${fill[0].toFixed(3)} ${fill[1].toFixed(3)} ${fill[2].toFixed(3)} rg`);
      cmds.push(`${x.toFixed(2)} ${yb.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    }
    if (stroke) {
      cmds.push(`${stroke[0].toFixed(3)} ${stroke[1].toFixed(3)} ${stroke[2].toFixed(3)} RG ${lineWidth.toFixed(2)} w`);
      cmds.push(`${x.toFixed(2)} ${yb.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
    }
  };

  const drawLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    lineWidth = 0.6,
    color: [number, number, number] = [0.2, 0.25, 0.33]
  ) => {
    cmds.push(`${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} RG ${lineWidth.toFixed(2)} w`);
    cmds.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  };

  const drawText = (
    raw: string,
    x: number,
    yBaseline: number,
    size: number,
    bold = false,
    color: [number, number, number] = [0.07, 0.09, 0.15],
    align: 'left' | 'center' | 'right' = 'left',
    maxWidth?: number
  ) => {
    let text = pdfSafeText(raw);
    if (maxWidth !== undefined) text = truncatePdfText(text, maxWidth, size, bold);
    const tw = estimatePdfTextWidth(text, size, bold);
    const drawX = align === 'right' ? x - tw : align === 'center' ? x - tw / 2 : x;
    cmds.push(`${color[0].toFixed(3)} ${color[1].toFixed(3)} ${color[2].toFixed(3)} rg`);
    cmds.push(`BT ${bold ? '/F2' : '/F1'} ${size.toFixed(2)} Tf ${drawX.toFixed(2)} ${yBaseline.toFixed(2)} Td (${pdfEscape(text)}) Tj ET`);
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(32);
    drawText(title.toUpperCase(), x0, curY - 8.5, 8, true, [0.07, 0.09, 0.15]);
    curY -= 12;
  };

  type VecCol = { w: number; label: string; align?: 'left' | 'center' | 'right' };
  const drawTableHeader = (cols: VecCol[]) => {
    const h = 16.5;
    ensureSpace(h + 16);
    let cx = x0;
    cols.forEach((c) => {
      drawRect(cx, curY, c.w, h, [0.945, 0.961, 0.976], [0.58, 0.64, 0.72], 0.55);
      const tx = c.align === 'right' ? cx + c.w - 6 : c.align === 'center' ? cx + c.w / 2 : cx + 6;
      drawText(c.label, tx, curY - 11, 7.1, true, [0.06, 0.09, 0.16], c.align || 'left', c.w - 8);
      cx += c.w;
    });
    curY -= h;
  };

  const drawTableRow = (cols: VecCol[], values: Array<{ text: string; bold?: boolean; color?: [number, number, number] }>) => {
    const h = 16;
    if (curY - h < minContentBottom) {
      startPage(true);
      drawTableHeader(cols);
    }
    let cx = x0;
    cols.forEach((c, i) => {
      drawRect(cx, curY, c.w, h, undefined, [0.80, 0.84, 0.88], 0.45);
      const v = values[i];
      const tx = c.align === 'right' ? cx + c.w - 6 : c.align === 'center' ? cx + c.w / 2 : cx + 6;
      drawText(
        v.text,
        tx,
        curY - 11,
        8.2,
        Boolean(v.bold),
        v.color || [0.07, 0.09, 0.15],
        c.align || 'left',
        c.w - 10
      );
      cx += c.w;
    });
    curY -= h;
  };

  // Start Page 1
  startPage(false);

  // ── Clean Classic Header ──
  const gstin = business.gstin || '37AQFPM9201L1ZK';
  drawText(`GSTIN: ${gstin}`, x0, curY - 8, 7.8, true, [0.22, 0.26, 0.32]);
  drawText(
    business.contactPhone ? `MOB: ${business.contactPhone}` : `DATE: ${formatDisplayDate(bill.billDate)}`,
    xEnd,
    curY - 8,
    7.8,
    true,
    [0.22, 0.26, 0.32],
    'right'
  );
  curY -= 22;

  drawText(business.businessName.toUpperCase(), W / 2, curY, 16.5, true, [0.05, 0.08, 0.14], 'center');
  curY -= 12;

  const subMeta = [business.businessSubtitle || '', business.businessAddress || ''].filter(Boolean).join(' | ');
  if (subMeta) {
    drawText(subMeta, W / 2, curY, 7.8, false, [0.35, 0.40, 0.46], 'center', tableW - 40);
    curY -= 10.5;
  }

  const docTitle = 'BILL OF SUPPLY & ACCOUNT STATEMENT';
  drawText(docTitle, W / 2, curY, 8, true, [0.07, 0.09, 0.15], 'center');
  const titleW = estimatePdfTextWidth(docTitle, 8, true);
  drawLine(W / 2 - titleW / 2, curY - 1.8, W / 2 + titleW / 2, curY - 1.8, 0.6, [0.07, 0.09, 0.15]);
  curY -= 8;

  // Classic double rule
  drawLine(x0, curY, xEnd, curY, 1.1, [0.07, 0.09, 0.15]);
  drawLine(x0, curY - 2.4, xEnd, curY - 2.4, 0.55, [0.07, 0.09, 0.15]);
  curY -= 11;

  // ── Bill Details 2-Column Grid ──
  const halfW = tableW / 2;
  const drawDetailRow = (l1: string, v1: string, l2: string, v2: string) => {
    const h = 24;
    drawRect(x0, curY, halfW, h, [1, 1, 1], [0.78, 0.82, 0.87], 0.55);
    drawRect(x0 + halfW, curY, halfW, h, [1, 1, 1], [0.78, 0.82, 0.87], 0.55);
    drawText(l1.toUpperCase(), x0 + 7, curY - 8.5, 6.4, true, [0.42, 0.46, 0.52]);
    drawText(l2.toUpperCase(), x0 + halfW + 7, curY - 8.5, 6.4, true, [0.42, 0.46, 0.52]);
    drawText(v1, x0 + 7, curY - 19, 9, true, [0.06, 0.09, 0.16], 'left', halfW - 14);
    drawText(v2, x0 + halfW + 7, curY - 19, 9, true, [0.06, 0.09, 0.16], 'left', halfW - 14);
    curY -= h;
  };
  drawDetailRow('Bill Number', `#${bill.billNumber}`, 'Bill Date', formatDisplayDate(bill.billDate));
  drawDetailRow('To (Customer Name)', bill.customerNameSnapshot, 'Vehicle Number', bill.vehicleNumber);
  drawDetailRow('Driver Name', bill.driverName || '-', 'Driver Mobile', bill.driverMobile || '-');
  curY -= 12;

  // ── 1. Particulars ──
  drawSectionHeading('1. Particulars');
  const partCols: VecCol[] = [
    { w: 30, label: 'SL', align: 'center' },
    { w: tableW - 30 - 54 - 52 - 68 - 76, label: 'PARTICULARS' },
    { w: 54, label: 'COUNT', align: 'center' },
    { w: 52, label: 'BOXES', align: 'right' },
    { w: 68, label: 'BOX WT (KG)', align: 'right' },
    { w: 76, label: 'TOTAL WT (KG)', align: 'right' },
  ];
  drawTableHeader(partCols);
  if (items.length === 0) {
    drawRect(x0, curY, tableW, 19, undefined, [0.80, 0.84, 0.88], 0.45);
    drawText('No particulars entered', W / 2, curY - 12.5, 8.2, false, [0.42, 0.46, 0.52], 'center');
    curY -= 19;
  } else {
    items.forEach((it) => {
      drawTableRow(partCols, [
        { text: String(it.serialNumber), color: [0.35, 0.4, 0.46] },
        { text: it.particulars, bold: true },
        { text: it.count || '-' },
        { text: String(it.boxes) },
        { text: it.boxWeight != null ? it.boxWeight.toFixed(1) : '-' },
        { text: it.totalWeight.toFixed(1), bold: true },
      ]);
    });
  }
  {
    const h = 18;
    drawRect(x0, curY, tableW, h, [0.973, 0.980, 0.988], [0.58, 0.64, 0.72], 0.55);
    drawLine(x0, curY, xEnd, curY, 0.95, [0.20, 0.25, 0.33]);
    const labelEnd = x0 + partCols[0].w + partCols[1].w + partCols[2].w - 6;
    drawText('TOTAL', labelEnd, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    drawText(String(bill.totalBoxes), labelEnd + partCols[3].w, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    drawText(bill.totalGrossWeight.toFixed(1), xEnd - 6, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    curY -= h + 12;
  }

  // ── 2. Weight & Amount Calculation ──
  drawSectionHeading('2. Weight & Amount Calculation');
  const calcCols: VecCol[] = [
    { w: tableW - 64 - 44 - 64 - 74 - 88, label: 'PARTICULARS' },
    { w: 64, label: 'GROSS (KG)', align: 'right' },
    { w: 44, label: 'DED %', align: 'right' },
    { w: 64, label: 'NET (KG)', align: 'right' },
    { w: 74, label: 'RATE (RS.)', align: 'right' },
    { w: 88, label: 'AMOUNT (RS.)', align: 'right' },
  ];
  drawTableHeader(calcCols);
  const calcRows = calculation?.rows ?? [];
  if (calcRows.length === 0) {
    drawRect(x0, curY, tableW, 19, undefined, [0.80, 0.84, 0.88], 0.45);
    drawText('Calculation pending', W / 2, curY - 12.5, 8.2, false, [0.42, 0.46, 0.52], 'center');
    curY -= 19;
  } else {
    calcRows.forEach((r) => {
      drawTableRow(calcCols, [
        { text: `${r.particulars}${r.isNetWeightAdjusted ? ' (Adj)' : ''}`, bold: false },
        { text: r.grossWeight.toFixed(1) },
        { text: `${r.deductionPercent}%` },
        { text: r.netWeight.toFixed(1), bold: true },
        { text: formatPdfAmount(r.ratePaise) },
        { text: formatPdfAmount(r.amountPaise), bold: true },
      ]);
    });
  }
  {
    const h = 18;
    drawRect(x0, curY, tableW, h, [0.973, 0.980, 0.988], [0.58, 0.64, 0.72], 0.55);
    drawLine(x0, curY, xEnd, curY, 0.95, [0.20, 0.25, 0.33]);
    drawText('PRODUCT AMOUNT', x0 + 6, curY - 12, 8.2, true, [0.07, 0.09, 0.15]);
    drawText(bill.totalGrossWeight.toFixed(1), x0 + calcCols[0].w + calcCols[1].w - 6, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    drawText('-', x0 + calcCols[0].w + calcCols[1].w + calcCols[2].w - 6, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    drawText(
      bill.totalNetWeight.toFixed(1),
      x0 + calcCols[0].w + calcCols[1].w + calcCols[2].w + calcCols[3].w - 6,
      curY - 12,
      8.2,
      true,
      [0.07, 0.09, 0.15],
      'right'
    );
    drawText('-', xEnd - calcCols[5].w - 6, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    drawText(formatPdfAmount(bill.productAmountPaise), xEnd - 6, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    curY -= h + 12;
  }

  // ── 3. Expense Breakdown ──
  drawSectionHeading('3. Expense Breakdown');
  const expCols: VecCol[] = [
    { w: 155, label: 'EXPENSE' },
    { w: tableW - 155 - 108, label: 'DETAILS' },
    { w: 108, label: 'AMOUNT (RS.)', align: 'right' },
  ];
  drawTableHeader(expCols);
  const visibleExpenses = expenses.filter((e) => e.amountPaise > 0);
  if (visibleExpenses.length === 0) {
    drawRect(x0, curY, tableW, 19, undefined, [0.80, 0.84, 0.88], 0.45);
    drawText('No expenses recorded', W / 2, curY - 12.5, 8.2, false, [0.42, 0.46, 0.52], 'center');
    curY -= 19;
  } else {
    visibleExpenses.forEach((e) => {
      const detail =
        e.quantity && e.ratePaise
          ? `${e.quantity} x ${formatPdfAmount(e.ratePaise)}`
          : e.description || 'Manual';
      drawTableRow(expCols, [
        { text: e.name },
        { text: detail, color: [0.32, 0.37, 0.43] },
        { text: formatPdfAmount(e.amountPaise), bold: true },
      ]);
    });
  }
  {
    const h = 18;
    drawRect(x0, curY, tableW, h, [0.973, 0.980, 0.988], [0.58, 0.64, 0.72], 0.55);
    drawLine(x0, curY, xEnd, curY, 0.95, [0.20, 0.25, 0.33]);
    drawText('TOTAL EXPENSES', xEnd - expCols[2].w - 6, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    drawText(formatPdfAmount(bill.totalExpensesPaise), xEnd - 6, curY - 12, 8.2, true, [0.07, 0.09, 0.15], 'right');
    curY -= h + 12;
  }

  // ── 4. Account & Balance Summary ──
  const sumLines: Array<{ label: string; value: string; kind: 'normal' | 'subtotal' | 'highlight' | 'grand' }> = [
    { label: 'Product Amount', value: formatPdfAmount(bill.productAmountPaise), kind: 'normal' },
    {
      label: expenseFormulaLabel(bill.expenseTreatment),
      value: `${bill.expenseTreatment === 'deduct' ? '-' : bill.expenseTreatment === 'add' ? '+' : ''}${formatPdfAmount(bill.totalExpensesPaise)}`,
      kind: 'normal',
    },
  ];
  if (farmerCuttingPaise > 0) {
    sumLines.push({ label: 'Subtotal (Before Cutting)', value: formatPdfAmount(subtotalBeforeCutting), kind: 'normal' });
    sumLines.push({ label: 'Less: Farmer Cutting', value: `-${formatPdfAmount(farmerCuttingPaise)}`, kind: 'normal' });
  }
  sumLines.push(
    { label: "TODAY'S TOTAL AMOUNT", value: formatPdfAmount(todayAmt), kind: 'highlight' },
    { label: 'Previous Balance (O.B)', value: formatPdfAmount(accountSummary.openingBalancePaise), kind: 'normal' },
    { label: 'TOTAL BALANCE', value: formatPdfAmount(totalBalance), kind: 'subtotal' },
    { label: 'Amount Received Today', value: `-${formatPdfAmount(accountSummary.paymentsReceivedPaise)}`, kind: 'normal' },
    { label: 'REMAINING BALANCE', value: formatPdfAmount(remainingBalance), kind: 'highlight' },
    { label: 'Additional Interest / Adjustments', value: `+${formatPdfAmount(accountSummary.interestAndAdjustmentsPaise)}`, kind: 'normal' },
    { label: 'FINAL BALANCE (CARRY FORWARD)', value: formatPdfAmount(accountSummary.closingBalancePaise), kind: 'grand' }
  );

  ensureSpace(14 + sumLines.length * 17.5 + 56);
  drawSectionHeading('4. Account & Balance Summary');
  sumLines.forEach((line) => {
    const h = line.kind === 'grand' ? 22 : 17;
    const fill: [number, number, number] | undefined =
      line.kind === 'highlight' || line.kind === 'grand'
        ? [0.945, 0.961, 0.976]
        : line.kind === 'subtotal'
        ? [0.973, 0.980, 0.988]
        : undefined;
    drawRect(x0, curY, tableW, h, fill, [0.80, 0.84, 0.88], 0.45);
    if (line.kind === 'subtotal' || line.kind === 'highlight') {
      drawLine(x0, curY, xEnd, curY, 0.85, [0.20, 0.25, 0.33]);
    }
    if (line.kind === 'highlight') {
      drawLine(x0, curY - h, xEnd, curY - h, 0.75, [0.20, 0.25, 0.33]);
    }
    if (line.kind === 'grand') {
      drawLine(x0, curY, xEnd, curY, 1.15, [0.06, 0.09, 0.16]);
      drawLine(x0, curY - h + 2.2, xEnd, curY - h + 2.2, 0.75, [0.06, 0.09, 0.16]);
      drawLine(x0, curY - h, xEnd, curY - h, 1.05, [0.06, 0.09, 0.16]);
    }
    const fontSize = line.kind === 'grand' ? 9.4 : 8.3;
    const isBold = line.kind !== 'normal';
    const textY = curY - (line.kind === 'grand' ? 14.5 : 11.5);
    drawText(line.label, x0 + 8, textY, fontSize, isBold, [0.06, 0.09, 0.16]);
    drawText(line.value, xEnd - 8, textY, line.kind === 'grand' ? 9.8 : 8.5, true, [0.06, 0.09, 0.16], 'right');
    curY -= h;
  });

  if (bill.remarks) {
    curY -= 8;
    ensureSpace(26);
    drawRect(x0, curY, tableW, 20, undefined, [0.78, 0.82, 0.87], 0.5);
    drawText(`REMARKS: ${bill.remarks}`, x0 + 8, curY - 13, 8, false, [0.22, 0.26, 0.32], 'left', tableW - 16);
    curY -= 20;
  }

  // ── Signature Block anchored neatly at bottom of last page ──
  const sigBaseY = frameY + 44;
  if (curY < sigBaseY + 22) {
    startPage(true);
  }
  drawText(`Bill Date: ${formatDisplayDate(bill.billDate)}`, x0, sigBaseY + 12, 8.2, true, [0.28, 0.33, 0.40]);
  drawText(`Status: ${bill.status.replace('_', ' ').toUpperCase()}`, x0, sigBaseY, 8.2, true, [0.28, 0.33, 0.40]);

  const sigW = 165;
  drawLine(xEnd - sigW, sigBaseY + 10, xEnd, sigBaseY + 10, 0.75, [0.07, 0.09, 0.15]);
  drawText(`For ${business.businessName}`, xEnd - sigW / 2, sigBaseY - 2, 8.5, true, [0.07, 0.09, 0.15], 'center');
  drawText('Authorized Signatory', xEnd - sigW / 2, sigBaseY - 12, 7.2, false, [0.42, 0.46, 0.52], 'center');

  // Add uniform footer + Page X of Y on every page
  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const totalPages = pageStreams.length;
  pageStreams.forEach((pCmds, idx) => {
    const fy = frameY + 10;
    pCmds.push('0.78 0.82 0.87 RG 0.5 w');
    pCmds.push(`${x0.toFixed(2)} ${(fy + 11).toFixed(2)} m ${xEnd.toFixed(2)} ${(fy + 11).toFixed(2)} l S`);
    const footText = pdfSafeText(`Computer-generated Bill of Supply & Account Statement  |  Generated: ${generatedAt}`);
    pCmds.push('0.42 0.46 0.52 rg');
    pCmds.push(`BT /F1 6.8 Tf ${x0.toFixed(2)} ${fy.toFixed(2)} Td (${pdfEscape(footText)}) Tj ET`);
    const pgLabel = `Page ${idx + 1} of ${totalPages}`;
    const pgW = estimatePdfTextWidth(pgLabel, 6.8, false);
    pCmds.push(`BT /F1 6.8 Tf ${(xEnd - pgW).toFixed(2)} ${fy.toFixed(2)} Td (${pdfEscape(pgLabel)}) Tj ET`);
  });

  // Assemble valid PDF 1.4 binary with exact xref byte offsets
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;

  const pushAscii = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    bytePos += b.byteLength;
  };
  const startObj = (n: number) => {
    offsets[n] = bytePos;
    pushAscii(`${n} 0 obj\n`);
  };
  const endObj = () => pushAscii('\nendobj\n');

  pushAscii('%PDF-1.4\n');
  chunks.push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  bytePos += 6;

  // 1: Catalog, 2: Pages, 3: Helvetica (/F1), 4: Helvetica-Bold (/F2)
  const pageObjNums = pageStreams.map((_, i) => 5 + i * 2);

  startObj(1);
  pushAscii('<< /Type /Catalog /Pages 2 0 R >>');
  endObj();

  startObj(2);
  pushAscii(`<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageStreams.length} >>`);
  endObj();

  startObj(3);
  pushAscii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  endObj();

  startObj(4);
  pushAscii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  endObj();

  pageStreams.forEach((pCmds, i) => {
    const pObj = 5 + i * 2;
    const cObj = 6 + i * 2;
    const streamStr = pCmds.join('\n');
    const streamBytes = enc.encode(streamStr);

    startObj(pObj);
    pushAscii(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cObj} 0 R >>`
    );
    endObj();

    startObj(cObj);
    pushAscii(`<< /Length ${streamBytes.byteLength} >>\nstream\n`);
    chunks.push(streamBytes);
    bytePos += streamBytes.byteLength;
    pushAscii('\nendstream');
    endObj();
  });

  const totalObjs = 4 + pageStreams.length * 2;
  const xrefOffset = bytePos;
  pushAscii(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= totalObjs; i++) {
    pushAscii(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushAscii(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(bytePos);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.byteLength;
  }
  return out;
}

function triggerWebBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * ──────────────────────────────────────────────────────────────────────────────
 * ULTRA-SHARP 3X RETINA WHATSAPP STATEMENT CARD (2460 px wide PNG)
 * Clean, modern, spacious executive layout built to stay crisp even after
 * WhatsApp compresses the shared image.
 * ──────────────────────────────────────────────────────────────────────────────
 */
async function renderTransactionCanvas(data: FullTransactionPayload): Promise<HTMLCanvasElement> {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const { farmerCuttingPaise, subtotalBeforeCutting, todayAmt, totalBalance, remainingBalance } =
    getBillBalanceFigures(data);

  const width = 820;
  const scale = 3; // 2460 px wide — ultra-crisp on WhatsApp!
  const pad = 34;
  const tableW = width - pad * 2;
  const x0 = pad;
  const xEnd = width - pad;
  const rowH = 34;

  const visibleExpenses = expenses.filter((e) => e.amountPaise > 0);
  const calcRows = calculation?.rows ?? [];
  const cuttingExtraRows = farmerCuttingPaise > 0 ? 2 : 0;

  const totalH =
    136 + // Refined Navy Header
    24 +
    112 + // Bill Details box (2 rows)
    24 +
    28 + 30 + Math.max(1, items.length) * rowH + 36 + // Particulars
    24 +
    28 + 30 + Math.max(1, calcRows.length) * rowH + 36 + // Calculation
    24 +
    28 + 30 + Math.max(1, visibleExpenses.length) * rowH + 36 + // Expenses
    24 +
    28 + (9 + cuttingExtraRows) * 35 + 14 + // Summary (generous spacing)
    62; // Footer

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create image canvas.');
  ctx.scale(scale, scale);

  // Crisp pure white canvas
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, width - 2, totalH - 2);

  // Executive Deep Navy Header (refined, clean, spacious)
  ctx.fillStyle = '#0A2540';
  ctx.fillRect(0, 0, width, 128);
  ctx.fillStyle = '#C59B3B';
  ctx.fillRect(0, 128, width, 4);

  // Top meta bar
  ctx.font = '700 12px Arial, sans-serif';
  ctx.fillStyle = '#E5C97B';
  ctx.textAlign = 'left';
  ctx.fillText(`GSTIN: ${business.gstin || '37AQFPM9201L1ZK'}`, pad, 28);
  ctx.textAlign = 'right';
  ctx.fillText(
    business.contactPhone ? `MOB: ${business.contactPhone}` : `BILL #${bill.billNumber}`,
    xEnd,
    28
  );

  // Circular APARNA SEAFOODS logo (cleanly aligned beside brand name)
  const logoImg = await loadCachedLogoImage();
  const titleCenterX = logoImg ? width / 2 + 26 : width / 2;
  if (logoImg) {
    const cx = pad + 42;
    const cy = 78;
    const r = 34;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(logoImg, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.strokeStyle = '#C59B3B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 31px Arial, sans-serif';
  ctx.fillText(business.businessName.toUpperCase(), titleCenterX, 82);

  ctx.font = '600 12px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText('BILL OF SUPPLY  •  ACCOUNT STATEMENT', titleCenterX, 105);

  let y = 156;

  // ── Clean Bill Details Card ──
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x0, y, tableW, 104);
  ctx.strokeStyle = '#D5DEE8';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x0, y, tableW, 104);
  // Inner dividers
  ctx.beginPath();
  ctx.moveTo(x0, y + 52);
  ctx.lineTo(xEnd, y + 52);
  ctx.moveTo(width / 2, y);
  ctx.lineTo(width / 2, y + 104);
  ctx.stroke();

  const drawMetaCell = (cx: number, cy: number, label: string, val: string) => {
    ctx.textAlign = 'left';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText(label.toUpperCase(), cx + 16, cy + 19);
    ctx.font = '800 15.5px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(val, cx + 16, cy + 40, tableW / 2 - 32);
  };
  drawMetaCell(x0, y, 'Bill Number', `#${bill.billNumber}`);
  drawMetaCell(width / 2, y, 'Bill Date', formatDisplayDate(bill.billDate));
  drawMetaCell(x0, y + 52, 'Customer (To)', bill.customerNameSnapshot);
  drawMetaCell(width / 2, y + 52, 'Vehicle Number', bill.vehicleNumber);
  y += 128;

  const drawSectionHeading = (title: string) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0A2540';
    ctx.fillRect(x0, y + 4, 4, 16);
    ctx.font = '800 12.5px Arial, sans-serif';
    ctx.fillText(title.toUpperCase(), x0 + 12, y + 17);
    y += 28;
  };

  type CardCol = { x: number; text: string; align?: CanvasTextAlign; maxW?: number };
  const drawCardHeader = (cols: CardCol[]) => {
    ctx.fillStyle = '#0F2E4D';
    ctx.fillRect(x0, y, tableW, 30);
    ctx.fillStyle = '#F5E2AC';
    ctx.font = '700 11px Arial, sans-serif';
    cols.forEach((c) => {
      ctx.textAlign = c.align || 'left';
      ctx.fillText(c.text, c.x, y + 19);
    });
    y += 30;
  };

  const drawCardRow = (
    cols: Array<{ x: number; text: string; align?: CanvasTextAlign; bold?: boolean; color?: string; maxW?: number }>,
    alt: boolean
  ) => {
    ctx.fillStyle = alt ? '#F8FAFC' : '#FFFFFF';
    ctx.fillRect(x0, y, tableW, rowH);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y + rowH);
    ctx.lineTo(xEnd, y + rowH);
    ctx.stroke();

    cols.forEach((c) => {
      ctx.font = `${c.bold ? '700' : '500'} 13.5px Arial, sans-serif`;
      ctx.fillStyle = c.color || '#0F172A';
      ctx.textAlign = c.align || 'left';
      ctx.fillText(c.text, c.x, y + 22, c.maxW);
    });
    y += rowH;
  };

  const drawCardSubtotal = (left: string, right: string) => {
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(x0, y, tableW, 36);
    ctx.strokeStyle = '#0A2540';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(xEnd, y);
    ctx.stroke();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y + 36);
    ctx.lineTo(xEnd, y + 36);
    ctx.stroke();

    ctx.font = '800 13.5px Arial, sans-serif';
    ctx.fillStyle = '#0A2540';
    ctx.textAlign = 'left';
    ctx.fillText(left, x0 + 14, y + 23);
    ctx.textAlign = 'right';
    ctx.fillText(right, xEnd - 14, y + 23);
    y += 36;
  };

  // ── 1. Particulars ──
  drawSectionHeading('1. Particulars');
  drawCardHeader([
    { x: x0 + 14, text: 'SL' },
    { x: x0 + 58, text: 'PARTICULARS' },
    { x: x0 + 345, text: 'COUNT', align: 'center' },
    { x: x0 + 462, text: 'BOXES', align: 'right' },
    { x: x0 + 582, text: 'BOX WT', align: 'right' },
    { x: xEnd - 14, text: 'TOTAL WT', align: 'right' },
  ]);
  if (items.length === 0) {
    drawCardRow([{ x: x0 + 14, text: 'No particulars entered', color: '#64748B' }], false);
  } else {
    items.forEach((it, i) => {
      drawCardRow(
        [
          { x: x0 + 14, text: String(it.serialNumber), color: '#64748B' },
          { x: x0 + 58, text: it.particulars, bold: true, maxW: 235 },
          { x: x0 + 345, text: it.count || '—', align: 'center' },
          { x: x0 + 462, text: String(it.boxes), align: 'right' },
          { x: x0 + 582, text: it.boxWeight != null ? it.boxWeight.toFixed(1) : '—', align: 'right' },
          { x: xEnd - 14, text: `${it.totalWeight.toFixed(1)} kg`, align: 'right', bold: true },
        ],
        i % 2 === 1
      );
    });
  }
  drawCardSubtotal(`TOTAL BOXES: ${bill.totalBoxes}`, `${bill.totalGrossWeight.toFixed(1)} kg`);
  y += 24;

  // ── 2. Weight & Amount Calculation ──
  drawSectionHeading('2. Weight & Amount Calculation');
  drawCardHeader([
    { x: x0 + 14, text: 'PARTICULARS' },
    { x: x0 + 290, text: 'GROSS (KG)', align: 'right' },
    { x: x0 + 372, text: 'DED %', align: 'right' },
    { x: x0 + 478, text: 'NET (KG)', align: 'right' },
    { x: x0 + 592, text: 'RATE (₹)', align: 'right' },
    { x: xEnd - 14, text: 'AMOUNT (₹)', align: 'right' },
  ]);
  if (calcRows.length === 0) {
    drawCardRow([{ x: x0 + 14, text: 'Calculation pending', color: '#64748B' }], false);
  } else {
    calcRows.forEach((r, i) => {
      drawCardRow(
        [
          { x: x0 + 14, text: `${r.particulars}${r.isNetWeightAdjusted ? ' (Adj)' : ''}`, bold: true, maxW: 195 },
          { x: x0 + 290, text: r.grossWeight.toFixed(1), align: 'right' },
          { x: x0 + 372, text: `${r.deductionPercent}%`, align: 'right' },
          { x: x0 + 478, text: r.netWeight.toFixed(1), align: 'right', bold: true },
          { x: x0 + 592, text: formatINR(r.ratePaise), align: 'right' },
          { x: xEnd - 14, text: formatINR(r.amountPaise), align: 'right', bold: true, color: '#0A2540' },
        ],
        i % 2 === 1
      );
    });
  }
  drawCardSubtotal('PRODUCT AMOUNT', formatINR(bill.productAmountPaise));
  y += 24;

  // ── 3. Expenses ──
  drawSectionHeading('3. Expense Breakdown');
  drawCardHeader([
    { x: x0 + 14, text: 'EXPENSE' },
    { x: x0 + 265, text: 'DETAILS' },
    { x: xEnd - 14, text: 'AMOUNT (₹)', align: 'right' },
  ]);
  if (visibleExpenses.length === 0) {
    drawCardRow([{ x: x0 + 14, text: 'No expenses recorded', color: '#64748B' }], false);
  } else {
    visibleExpenses.forEach((e, i) => {
      const detail = e.quantity && e.ratePaise ? `${e.quantity} × ${formatINR(e.ratePaise)}` : e.description || 'Manual';
      drawCardRow(
        [
          { x: x0 + 14, text: e.name, bold: true, maxW: 230 },
          { x: x0 + 265, text: detail, color: '#475569', maxW: 280 },
          { x: xEnd - 14, text: formatINR(e.amountPaise), align: 'right', bold: true },
        ],
        i % 2 === 1
      );
    });
  }
  drawCardSubtotal('TOTAL EXPENSES', formatINR(bill.totalExpensesPaise));
  y += 24;

  // ── 4. Account & Balance Summary ──
  drawSectionHeading('4. Bill Total & Account Balance');
  const drawSumLine = (
    label: string,
    value: string,
    opts: { bg?: string; color?: string; valColor?: string; bold?: boolean; borderTop?: string; borderBottom?: string; h?: number; size?: number } = {}
  ) => {
    const h = opts.h ?? 35;
    ctx.fillStyle = opts.bg || '#FFFFFF';
    ctx.fillRect(x0, y, tableW, h);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y, tableW, h);
    if (opts.borderTop) {
      ctx.strokeStyle = opts.borderTop;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(xEnd, y);
      ctx.stroke();
    }
    if (opts.borderBottom) {
      ctx.strokeStyle = opts.borderBottom;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x0, y + h);
      ctx.lineTo(xEnd, y + h);
      ctx.stroke();
    }
    const sz = opts.size ?? 14;
    ctx.font = `${opts.bold ? '800' : '600'} ${sz}px Arial, sans-serif`;
    ctx.fillStyle = opts.color || '#1E293B';
    ctx.textAlign = 'left';
    ctx.fillText(label, x0 + 14, y + h / 2 + sz * 0.35);
    ctx.font = `800 ${sz + 0.5}px Arial, sans-serif`;
    ctx.fillStyle = opts.valColor || opts.color || '#0F172A';
    ctx.textAlign = 'right';
    ctx.fillText(value, xEnd - 14, y + h / 2 + sz * 0.35);
    y += h;
  };

  drawSumLine('Product Amount', formatINR(bill.productAmountPaise), { bold: true });
  drawSumLine(
    expenseFormulaLabel(bill.expenseTreatment),
    expenseSignedAmount(bill.totalExpensesPaise, bill.expenseTreatment),
    { bold: true, valColor: bill.expenseTreatment === 'deduct' ? '#B45309' : '#0F172A' }
  );
  if (farmerCuttingPaise > 0) {
    drawSumLine('Subtotal (Before Cutting)', formatINR(subtotalBeforeCutting), { bold: true });
    drawSumLine('Less: Farmer Cutting', `−${formatINR(farmerCuttingPaise)}`, {
      bold: true,
      valColor: '#B45309',
    });
  }
  drawSumLine("TODAY'S TOTAL AMOUNT", formatINR(todayAmt), {
    bg: '#EEF4FA',
    color: '#0A2540',
    bold: true,
    borderTop: '#0A2540',
    borderBottom: '#0A2540',
    size: 14.5,
  });
  drawSumLine('Previous Balance (O.B)', formatINR(accountSummary.openingBalancePaise), { bold: true });
  drawSumLine('TOTAL BALANCE', formatINR(totalBalance), {
    bg: '#F8FAFC',
    color: '#0A2540',
    bold: true,
    borderTop: '#94A3B8',
  });
  drawSumLine('Amount Received Today', `−${formatINR(accountSummary.paymentsReceivedPaise)}`, {
    bold: true,
    valColor: '#0E7C52',
  });
  drawSumLine('REMAINING BALANCE', formatINR(remainingBalance), {
    bg: '#EEF4FA',
    color: '#0A2540',
    bold: true,
    borderTop: '#0A2540',
    borderBottom: '#0A2540',
    size: 14.5,
  });
  drawSumLine(
    'Additional Interest / Adjustments',
    `+${formatINR(accountSummary.interestAndAdjustmentsPaise)}`,
    { bold: true, valColor: '#B45309' }
  );
  drawSumLine('FINAL BALANCE (CARRY FORWARD)', formatINR(accountSummary.closingBalancePaise), {
    bg: '#0A2540',
    color: '#F5E2AC',
    valColor: '#F5E2AC',
    bold: true,
    borderTop: '#C59B3B',
    borderBottom: '#C59B3B',
    h: 44,
    size: 16,
  });

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '500 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${business.businessName} · GSTIN: ${business.gstin || '37AQFPM9201L1ZK'} · ${new Date().toLocaleString('en-IN')}`,
    width / 2,
    y + 34
  );

  return canvas;
}

async function renderTransactionScreenshotBlob(data: FullTransactionPayload): Promise<Blob> {
  const canvas = await renderTransactionCanvas(data);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate screenshot image.'));
    }, 'image/png');
  });
}

function renderTransactionPdfBlob(data: FullTransactionPayload): Blob {
  const pdfBytes = buildVectorBillPdfBytes(data);
  return new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
}

export async function generateTransactionPdf(data: FullTransactionPayload): Promise<string> {
  const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileName = `AparnaSeaFoods_Bill_${safeNum}.pdf`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const pdfBlob = renderTransactionPdfBlob(data);
    triggerWebBlobDownload(pdfBlob, fileName);
    return fileName;
  }

  const html = buildCompleteTransactionHTML(data);
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const dest = `${FileSystem.cacheDirectory}${fileName}`;
  try {
    await FileSystem.deleteAsync(dest, { idempotent: true });
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  } catch {
    return uri;
  }
}

export async function shareTransactionPdf(
  data: FullTransactionPayload
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileName = `AparnaSeaFoods_Bill_${safeNum}.pdf`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const pdfBlob = renderTransactionPdfBlob(data);
    const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

    const nav = navigator as Navigator & {
      canShare?: (d?: { files?: File[] }) => boolean;
    };

    if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [pdfFile] }))) {
      try {
        await nav.share({
          files: [pdfFile],
          title: `${data.business.businessName} — Bill #${data.bill.billNumber}`,
          text: buildShortTextSummary(data),
        });
        return 'shared';
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
      }
    }

    triggerWebBlobDownload(pdfBlob, fileName);
    return 'downloaded';
  }

  const pdfUri = await generateTransactionPdf(data);
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Native sharing is not available on this device.');
  }
  await Sharing.shareAsync(pdfUri, {
    mimeType: 'application/pdf',
    dialogTitle: `Share Bill #${data.bill.billNumber} PDF`,
    UTI: 'com.adobe.pdf',
  });
  return 'shared';
}

export async function printTransactionPdf(data: FullTransactionPayload): Promise<void> {
  const html = buildCompleteTransactionHTML(data);
  if (Platform.OS === 'web') {
    const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
    const win = window.open('', '_blank', 'width=900,height=1000');
    if (win) {
      win.document.open();
      win.document.write(html.replace('<head>', `<head><title>AparnaSeaFoods_Bill_${escapeHtml(safeNum)}</title>`));
      win.document.close();
      win.focus();
      setTimeout(() => {
        try { win.print(); } catch { /* ignore */ }
      }, 350);
    } else {
      await generateTransactionPdf(data);
    }
    return;
  }
  await Print.printAsync({ html });
}

async function shareOrDownloadWebPngBlob(
  blob: Blob,
  fileName: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], fileName, { type: 'image/png' });
  const nav = navigator as Navigator & {
    canShare?: (d?: { files?: File[] }) => boolean;
  };

  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return 'shared';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  await Linking.openURL('https://web.whatsapp.com/');
  return 'downloaded';
}

export async function shareScreenshotOnWhatsApp(
  data: FullTransactionPayload
): Promise<'shared' | 'downloaded'> {
  const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileName = `AparnaSeaFoods_Bill_${safeNum}.png`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = await renderTransactionScreenshotBlob(data);
    return shareOrDownloadWebPngBlob(
      blob,
      fileName,
      `${data.business.businessName} — Bill #${data.bill.billNumber}`
    );
  }

  throw new Error('Use native card screenshot capture to share the visual card on WhatsApp.');
}

async function renderTupleCanvasBlob(data: TupleShareData): Promise<Blob> {
  const width = 820;
  const scale = 3;
  const pad = 34;
  const tableW = width - pad * 2;
  const x0 = pad;
  const xEnd = width - pad;
  const rowH = 36;
  const hasDriver = Boolean(data.driverName || data.driverMobile);
  const detailH = hasDriver ? 156 : 104;
  const displayDate = data.billDate.includes('/') ? data.billDate : formatDisplayDate(data.billDate);

  const totalH =
    126 +
    24 +
    detailH +
    24 +
    32 +
    Math.max(1, data.items.length) * rowH +
    38 +
    (data.remarks ? 44 : 0) +
    52;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create tuple canvas.');
  ctx.scale(scale, scale);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, width - 2, totalH - 2);

  ctx.fillStyle = '#0A2540';
  ctx.fillRect(0, 0, width, 120);
  ctx.fillStyle = '#C59B3B';
  ctx.fillRect(0, 120, width, 4);

  ctx.font = '700 12px Arial, sans-serif';
  ctx.fillStyle = '#E5C97B';
  ctx.textAlign = 'left';
  ctx.fillText(`GSTIN: ${data.gstin || '37AQFPM9201L1ZK'}`, pad, 26);
  ctx.textAlign = 'right';
  ctx.fillText(
    data.contactPhone ? `MOB: ${data.contactPhone}` : `BILL #${data.billNumber}`,
    xEnd,
    26
  );

  const logoImg = await loadCachedLogoImage();
  const centerX = logoImg ? width / 2 + 24 : width / 2;
  if (logoImg) {
    const cx = pad + 40;
    const cy = 74;
    const r = 32;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(logoImg, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
    ctx.strokeStyle = '#C59B3B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px Arial, sans-serif';
  ctx.fillText(data.businessName.toUpperCase(), centerX, 76);
  ctx.font = '700 11.5px Arial, sans-serif';
  ctx.fillStyle = '#E5C97B';
  ctx.fillText('BILL OF SUPPLY — PARTICULARS', centerX, 98);

  let y = 148;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(x0, y, tableW, detailH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x0, y, tableW, detailH);
  ctx.beginPath();
  ctx.moveTo(x0, y + 52);
  ctx.lineTo(xEnd, y + 52);
  if (hasDriver) {
    ctx.moveTo(x0, y + 104);
    ctx.lineTo(xEnd, y + 104);
  }
  ctx.moveTo(width / 2, y);
  ctx.lineTo(width / 2, y + detailH);
  ctx.stroke();

  const metaCell = (cx: number, cy: number, lbl: string, val: string) => {
    ctx.textAlign = 'left';
    ctx.font = '700 10px Arial, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText(lbl, cx + 14, cy + 19);
    ctx.font = '800 15px Arial, sans-serif';
    ctx.fillStyle = '#0F172A';
    ctx.fillText(val, cx + 14, cy + 40, tableW / 2 - 28);
  };
  metaCell(x0, y, 'BILL NUMBER', `#${data.billNumber || '-'}`);
  metaCell(width / 2, y, 'DATE', displayDate);
  metaCell(x0, y + 52, 'TO (CUSTOMER)', data.customerName);
  metaCell(width / 2, y + 52, 'VEHICLE NUMBER', data.vehicleNumber);
  if (hasDriver) {
    metaCell(x0, y + 104, 'DRIVER NAME', data.driverName || '—');
    metaCell(width / 2, y + 104, 'DRIVER MOBILE', data.driverMobile || '—');
  }
  y += detailH + 24;

  // Particulars table header
  ctx.fillStyle = '#0A2540';
  ctx.fillRect(x0, y, tableW, 32);
  ctx.fillStyle = '#F5E2AC';
  ctx.font = '700 11.5px Arial, sans-serif';
  const cols = [
    { x: x0 + 20, text: 'SL', align: 'center' as CanvasTextAlign },
    { x: x0 + 56, text: 'PARTICULARS', align: 'left' as CanvasTextAlign },
    { x: x0 + 355, text: 'COUNT', align: 'center' as CanvasTextAlign },
    { x: x0 + 470, text: 'BOXES', align: 'right' as CanvasTextAlign },
    { x: x0 + 590, text: 'BOX WT', align: 'right' as CanvasTextAlign },
    { x: xEnd - 14, text: 'TOTAL WT', align: 'right' as CanvasTextAlign },
  ];
  cols.forEach((c) => {
    ctx.textAlign = c.align;
    ctx.fillText(c.text, c.x, y + 20);
  });
  y += 32;

  if (data.items.length === 0) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x0, y, tableW, rowH);
    ctx.font = '500 13px Arial, sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'center';
    ctx.fillText('No particulars entered', width / 2, y + 23);
    y += rowH;
  } else {
    data.items.forEach((it, idx) => {
      ctx.fillStyle = idx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      ctx.fillRect(x0, y, tableW, rowH);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0, y, tableW, rowH);
      const vals = [
        { x: x0 + 20, text: String(idx + 1), align: 'center' as CanvasTextAlign, bold: false, color: '#64748B' },
        { x: x0 + 56, text: it.particulars, align: 'left' as CanvasTextAlign, bold: true, maxW: 235 },
        { x: x0 + 355, text: it.count || '—', align: 'center' as CanvasTextAlign, bold: false },
        { x: x0 + 470, text: it.boxes > 0 ? String(it.boxes) : '—', align: 'right' as CanvasTextAlign, bold: false },
        { x: x0 + 590, text: it.boxWeight != null ? it.boxWeight.toFixed(1) : '—', align: 'right' as CanvasTextAlign, bold: false },
        { x: xEnd - 14, text: `${it.totalWeight.toFixed(1)} kg`, align: 'right' as CanvasTextAlign, bold: true },
      ];
      vals.forEach((v) => {
        ctx.font = `${v.bold ? '700' : '500'} 13.5px Arial, sans-serif`;
        ctx.fillStyle = v.color || '#0F172A';
        ctx.textAlign = v.align;
        ctx.fillText(v.text, v.x, y + 23, v.maxW);
      });
      y += rowH;
    });
  }

  ctx.fillStyle = '#EEF4FA';
  ctx.fillRect(x0, y, tableW, 38);
  ctx.strokeStyle = '#0A2540';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0, y, tableW, 38);
  ctx.font = '800 14px Arial, sans-serif';
  ctx.fillStyle = '#0A2540';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL', x0 + 56, y + 24);
  ctx.textAlign = 'right';
  ctx.fillText(String(data.totalBoxes), x0 + 470, y + 24);
  ctx.fillText(`${data.totalGrossWeight.toFixed(1)} kg`, xEnd - 14, y + 24);
  y += 38;

  if (data.remarks) {
    ctx.font = '500 12.5px Arial, sans-serif';
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'left';
    ctx.fillText(`Remarks: ${data.remarks}`, x0, y + 26, tableW);
    y += 44;
  }

  ctx.font = '500 11px Arial, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'center';
  ctx.fillText(`${data.businessName} · Particulars Sheet`, width / 2, y + 28);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate tuple image.'));
    }, 'image/png');
  });
}

export async function shareTupleOnWhatsApp(
  data: TupleShareData
): Promise<'shared' | 'downloaded'> {
  const safeNum = (data.billNumber || 'tuple').replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileName = `AparnaSeaFoods_Tuple_${safeNum}.png`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = await renderTupleCanvasBlob(data);
    return shareOrDownloadWebPngBlob(
      blob,
      fileName,
      `${data.businessName} — Tuple #${data.billNumber}`
    );
  }

  throw new Error('Use native tuple card capture to share on WhatsApp.');
}

export function buildShortTextSummary(data: FullTransactionPayload): string {
  const { bill, accountSummary, business } = data;
  const { farmerCuttingPaise, subtotalBeforeCutting, todayAmt, totalBalance, remainingBalance } =
    getBillBalanceFigures(data);

  const lines = [
    `*${business.businessName}*`,
    `GSTIN: ${business.gstin || '37AQFPM9201L1ZK'}`,
    `Bill #${bill.billNumber} | ${formatDisplayDate(bill.billDate)}`,
    `To: ${bill.customerNameSnapshot} | Vehicle: ${bill.vehicleNumber}`,
    `Product Amt: ${formatINR(bill.productAmountPaise)}`,
    `${expenseFormulaLabel(bill.expenseTreatment)}: ${expenseSignedAmount(bill.totalExpensesPaise, bill.expenseTreatment)}`,
  ];
  if (farmerCuttingPaise > 0) {
    lines.push(`Subtotal (Before Cutting): ${formatINR(subtotalBeforeCutting)}`);
    lines.push(`Less: Farmer Cutting: −${formatINR(farmerCuttingPaise)}`);
  }
  lines.push(
    `*Today's Total: ${formatINR(todayAmt)}*`,
    `Previous Balance (O.B): ${formatINR(accountSummary.openingBalancePaise)}`,
    `*Total Balance: ${formatINR(totalBalance)}*`,
    `Amount Received Today: −${formatINR(accountSummary.paymentsReceivedPaise)}`,
    `Remaining Balance: ${formatINR(remainingBalance)}`,
    `Additional Interest: +${formatINR(accountSummary.interestAndAdjustmentsPaise)}`,
    `*Final Balance: ${formatINR(accountSummary.closingBalancePaise)}*`
  );
  return lines.join('\n');
}

export async function shareViaWhatsAppText(data: FullTransactionPayload): Promise<void> {
  const text = encodeURIComponent(buildShortTextSummary(data));
  await Linking.openURL(`https://wa.me/?text=${text}`);
}

export async function exportReportCsv(report: ReportSummaryResponse): Promise<string> {
  const headers = [
    'Bill Number',
    'Date',
    'Customer',
    'Vehicle',
    'Gross Weight (kg)',
    'Net Weight (kg)',
    'Product Amount (INR)',
    'Expenses (INR)',
    'Farmer Cutting (INR)',
    'Transaction Amount (INR)',
    'Paid (INR)',
    'Payment Status',
    'Bill Status',
  ];

  const rows = report.bills.map((b) => [
    b.billNumber,
    formatDisplayDate(b.billDate),
    `"${(b.customerNameSnapshot || '').replace(/"/g, '""')}"`,
    b.vehicleNumber,
    b.totalGrossWeight.toFixed(1),
    b.totalNetWeight.toFixed(1),
    Math.round(b.productAmountPaise / 100),
    Math.round(b.totalExpensesPaise / 100),
    Math.round((b.farmerCuttingPaise || 0) / 100),
    Math.round(b.finalTransactionAmountPaise / 100),
    Math.round(b.paidAmountPaise / 100),
    b.paymentStatus,
    b.status,
  ]);

  const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const safeLabel = report.label.replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileUri = `${FileSystem.cacheDirectory}AparnaSeaFoods_Report_${safeLabel}.csv`;
  await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: FileSystem.EncodingType.UTF8 });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType: 'text/csv',
      dialogTitle: `Export Report (${report.label})`,
    });
  }
  return fileUri;
}

export async function exportReportPdf(
  report: ReportSummaryResponse,
  businessName: string
): Promise<void> {
  const billRows = report.bills
    .map(
      (b) => `
      <tr>
        <td>${escapeHtml(b.billNumber)}</td>
        <td>${escapeHtml(formatDisplayDate(b.billDate))}</td>
        <td>${escapeHtml(b.customerNameSnapshot)}</td>
        <td>${escapeHtml(b.vehicleNumber)}</td>
        <td class="right">${b.totalNetWeight.toFixed(1)}</td>
        <td class="right bold">${formatINR(b.finalTransactionAmountPaise)}</td>
        <td class="center">${escapeHtml(b.paymentStatus.toUpperCase())}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>
    @page { size: A4; margin: 14mm; }
    body { font-family: Arial, sans-serif; font-size: 11px; color: #111827; }
    h1 { color: #111827; margin: 0 0 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #F1F5F9; color: #0F172A; padding: 6px; text-align: left; font-size: 10px; border: 1px solid #94A3B8; }
    td { border: 1px solid #CBD5E1; padding: 5px 6px; font-size: 10px; }
    .right { text-align: right; } .center { text-align: center; } .bold { font-weight: 700; }
  </style></head><body>
    <h1>${escapeHtml(businessName)} — ${escapeHtml(report.period.toUpperCase())} REPORT</h1>
    <div><strong>Period:</strong> ${escapeHtml(report.label)}</div>
    <table>
      <thead><tr><th>Bill #</th><th>Date</th><th>Customer</th><th>Vehicle</th><th class="right">Net Wt</th><th class="right">Total Amt</th><th class="center">Status</th></tr></thead>
      <tbody>${billRows || '<tr><td colspan="7" class="center">No bills in this period</td></tr>'}</tbody>
    </table>
  </body></html>`;

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Report PDF (${report.label})` });
  }
}

export async function shareJsonBackup(backupData: Record<string, unknown>): Promise<void> {
  const stamp = new Date().toISOString().slice(0, 10);
  const uri = `${FileSystem.cacheDirectory}AparnaSeaFoods_Backup_${stamp}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(backupData, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      dialogTitle: `Backup Snapshot (${stamp})`,
    });
  }
}

import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Image as RNImage, Linking, Platform } from 'react-native';
import type { ExpenseTreatment, FullTransactionPayload, ReportSummaryResponse } from '../types/api';
import { formatDisplayDate, formatINR } from './format';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const APP_LOGO_ASSET = require('../../assets/logo.jpg');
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
 * Generates a simple, clean, classic A4 printed Bill of Supply HTML (white background,
 * crisp black/gray grid borders, zero card styling) for APARNA SEA FOODS.
 * Used by native Android APK PDF export and browser Print.
 */
export function buildCompleteTransactionHTML(data: FullTransactionPayload): string {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const generatedOn = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const todayAmt = accountSummary.billAmountPaise || bill.finalTransactionAmountPaise;
  const totalBalance = accountSummary.openingBalancePaise + todayAmt;
  const remainingBalance = totalBalance - accountSummary.paymentsReceivedPaise;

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
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 11px; margin: 0; line-height: 1.38; background: #FFFFFF; }
  .sheet { border: 1px solid #334155; padding: 18px 20px 14px; background: #FFFFFF; }
  .header { padding-bottom: 10px; border-bottom: 3px double #111827; margin-bottom: 14px; }
  .top-meta { display: flex; justify-content: space-between; font-size: 10px; color: #374151; font-weight: 700; margin-bottom: 8px; }
  .brand { text-align: center; }
  .brand h1 { margin: 0; font-size: 22px; color: #111827; letter-spacing: 1px; text-transform: uppercase; font-weight: 800; }
  .brand .sub { font-size: 10px; color: #4B5563; margin-top: 2px; }
  .doc-title { margin-top: 6px; font-size: 10.5px; font-weight: 700; color: #111827; letter-spacing: 1px; text-transform: uppercase; text-decoration: underline; }
  .section { margin-bottom: 14px; page-break-inside: avoid; }
  .section-title { font-weight: 700; color: #111827; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.7px; margin-bottom: 4px; }
  .info-grid { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  .info-grid td { width: 50%; padding: 6px 9px; border: 1px solid #CBD5E1; vertical-align: top; font-size: 11px; }
  .label { font-size: 8.5px; color: #6B7280; text-transform: uppercase; font-weight: 700; letter-spacing: 0.3px; }
  .val { font-size: 11.5px; color: #111827; font-weight: 700; margin-top: 1px; }
  table.data { width: 100%; border-collapse: collapse; }
  table.data th { background: #F3F4F6; color: #111827; padding: 6px 8px; font-size: 9.5px; text-transform: uppercase; font-weight: 700; text-align: left; border: 1px solid #94A3B8; }
  table.data td { padding: 5.5px 8px; border: 1px solid #CBD5E1; font-size: 10.5px; color: #111827; }
  .center { text-align: center !important; }
  .right { text-align: right !important; font-variant-numeric: tabular-nums; }
  .bold { font-weight: 700; }
  .muted { color: #4B5563; }
  .subtotal-row td { background: #F9FAFB; font-weight: 700; border-top: 1.5px solid #334155; }
  .today-row td { background: #F3F4F6; font-weight: 700; border-top: 1.5px solid #334155; border-bottom: 1px solid #334155; }
  .grand-row td { background: #F3F4F6; font-weight: 800; font-size: 12px; padding: 8px 9px; border-top: 2px solid #111827; border-bottom: 3px double #111827; }
  .remarks { font-size: 10px; color: #374151; margin-top: -4px; margin-bottom: 12px; padding: 6px 8px; border: 1px solid #CBD5E1; }
  .footer-sign { margin-top: 32px; display: flex; justify-content: space-between; align-items: flex-end; page-break-inside: avoid; }
  .sign-box { text-align: center; width: 220px; }
  .sign-line { border-top: 1px solid #111827; margin-top: 38px; padding-top: 5px; font-weight: 700; font-size: 10.5px; color: #111827; }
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
 * Pre-warms the cached APARNA SEAFOODS logo image so Share PDF / Screenshot
 * completes instantly inside the browser's user-gesture window.
 */
export function preloadPdfLogo(): void {
  if (Platform.OS === 'web') {
    void loadCachedLogoImage();
  }
}

/**
 * Pure zero-dependency PDF 1.4 builder wrapping crisp JPEG page images onto A4 pages
 * (595.28 × 841.89 pt). Works on every mobile/desktop browser, WhatsApp preview,
 * Adobe Acrobat, iOS Quick Look, and Android PDF viewer with exact ₹ Unicode rendering.
 */
function buildPdfBytesFromJpegPages(
  pages: Array<{ bytes: Uint8Array; widthPx: number; heightPx: number }>
): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // index 0 unused; 1-based indirect objects
  let bytePos = 0;

  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    bytePos += b.byteLength;
  };
  const pushAscii = (s: string) => pushBytes(enc.encode(s));

  const startObj = (objNum: number) => {
    offsets[objNum] = bytePos;
    pushAscii(`${objNum} 0 obj\n`);
  };
  const endObj = () => pushAscii('\nendobj\n');

  // PDF 1.4 header + binary marker comment
  pushAscii('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const pageObjNums = pages.map((_, i) => 3 + i * 3);

  // 1: Catalog
  startObj(1);
  pushAscii('<< /Type /Catalog /Pages 2 0 R >>');
  endObj();

  // 2: Pages
  startObj(2);
  pushAscii(`<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  endObj();

  const a4W = 595.28;
  const a4H = 841.89;
  const margin = 18;
  const maxW = a4W - margin * 2;
  const maxH = a4H - margin * 2;

  pages.forEach((p, i) => {
    const pageObjNum = 3 + i * 3;
    const imgObjNum = 4 + i * 3;
    const contentObjNum = 5 + i * 3;

    const scale = Math.min(maxW / p.widthPx, maxH / p.heightPx);
    const drawW = p.widthPx * scale;
    const drawH = p.heightPx * scale;
    const drawX = (a4W - drawW) / 2;
    const drawY = a4H - margin - drawH; // Top-aligned on A4 page

    startObj(pageObjNum);
    pushAscii(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${a4W} ${a4H}] /Resources << /XObject << /Im${i} ${imgObjNum} 0 R >> >> /Contents ${contentObjNum} 0 R >>`
    );
    endObj();

    startObj(imgObjNum);
    pushAscii(
      `<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.byteLength} >>\nstream\n`
    );
    pushBytes(p.bytes);
    pushAscii('\nendstream');
    endObj();

    const stream = enc.encode(
      `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im${i} Do\nQ\n`
    );
    startObj(contentObjNum);
    pushAscii(`<< /Length ${stream.byteLength} >>\nstream\n`);
    pushBytes(stream);
    pushAscii('\nendstream');
    endObj();
  });

  const totalObjs = 2 + pages.length * 3;
  const xrefOffset = bytePos;
  pushAscii(`xref\n0 ${totalObjs + 1}\n`);
  pushAscii('0000000000 65535 f \n');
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

async function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.94): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to render PDF page image.'))),
      'image/jpeg',
      quality
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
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
 * Generates a royal, high-resolution (2x) structured canvas for both WhatsApp PNG
 * and real A4 binary PDF export. Every table has aligned columns and explicit math.
 */
async function renderTransactionCanvas(data: FullTransactionPayload): Promise<HTMLCanvasElement> {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const width = 820;
  const pad = 28;
  const tableW = width - pad * 2;
  const rowH = 29;

  const visibleExpenses = expenses.filter((e) => e.amountPaise > 0);
  const calcRows = calculation?.rows ?? [];

  const todayAmt = accountSummary.billAmountPaise || bill.finalTransactionAmountPaise;
  const totalBalance = accountSummary.openingBalancePaise + todayAmt;
  const remainingBalance = totalBalance - accountSummary.paymentsReceivedPaise;

  // Accurate dynamic canvas height
  const totalH =
    144 + // Royal header
    118 + // Bill details 2-col card
    64 + Math.max(1, items.length) * rowH + 34 + // Particulars table
    64 + Math.max(1, calcRows.length) * rowH + 34 + // Calculation table
    64 + Math.max(1, visibleExpenses.length) * rowH + 34 + // Expenses table
    346 + // Financial + Account summary (explicit Less/Add line!)
    64; // Footer

  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = width * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create image canvas.');
  ctx.scale(scale, scale);

  // Clean pearl background + subtle royal outer border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalH);
  ctx.strokeStyle = '#C59B3B';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, width - 16, totalH - 16);

  // Deep Royal Maritime Navy Header (harmonized with APARNA SEAFOODS logo)
  ctx.fillStyle = '#081F35';
  ctx.fillRect(9, 9, width - 18, 122);
  // Teal + Gold dual accent strip
  ctx.fillStyle = '#1B8A9E';
  ctx.fillRect(9, 128, width - 18, 3);
  ctx.fillStyle = '#C59B3B';
  ctx.fillRect(9, 131, width - 18, 4);

  ctx.font = '700 12px Arial, sans-serif';
  ctx.fillStyle = '#E3C572';
  ctx.textAlign = 'left';
  ctx.fillText(`GSTIN: ${business.gstin || '37AQFPM9201L1ZK'}`, pad, 30);
  ctx.textAlign = 'right';
  ctx.fillText(
    business.contactPhone ? `MOB: ${business.contactPhone}` : `BILL #${bill.billNumber}`,
    width - pad,
    30
  );

  // Draw real circular APARNA SEAFOODS logo if loaded (cached in memory for instant share!)
  const logoImg = await loadCachedLogoImage();
  if (logoImg) {
    const cx = width / 2 - 178;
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

  // Brand Name (clean, balanced, royal)
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '800 30px Arial, sans-serif';
  ctx.fillText(business.businessName.toUpperCase(), width / 2 + (logoImg ? 18 : 0), 78);

  // Subtle subtitle pill
  const pillX = width / 2 + (logoImg ? 18 : 0) - 138;
  ctx.fillStyle = 'rgba(27, 138, 158, 0.28)';
  ctx.fillRect(pillX, 90, 276, 22);
  ctx.fillStyle = '#F5E2AC';
  ctx.font = '700 10.5px Arial, sans-serif';
  ctx.fillText('BILL OF SUPPLY & ACCOUNT STATEMENT', pillX + 138, 105);

  let y = 160;

  const drawSectionTitle = (title: string) => {
    ctx.fillStyle = '#F4F7FB';
    ctx.fillRect(pad, y, tableW, 26);
    ctx.fillStyle = '#C59B3B';
    ctx.fillRect(pad, y, 4, 26);
    ctx.fillStyle = '#0A2540';
    ctx.font = '800 11.5px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title.toUpperCase(), pad + 12, y + 17);
    y += 32;
  };

  const drawTableHeader = (cols: Array<{ text: string; x: number; align?: CanvasTextAlign }>) => {
    ctx.fillStyle = '#0A2540';
    ctx.fillRect(pad, y, tableW, 26);
    ctx.fillStyle = '#F5E2AC';
    ctx.font = '700 10.5px Arial, sans-serif';
    cols.forEach((c) => {
      ctx.textAlign = c.align || 'left';
      ctx.fillText(c.text, c.x, y + 17);
    });
    y += 26;
  };

  const drawTableRow = (
    cols: Array<{ text: string; x: number; align?: CanvasTextAlign; bold?: boolean; color?: string }>,
    alt: boolean
  ) => {
    ctx.fillStyle = alt ? '#FAFBFD' : '#FFFFFF';
    ctx.fillRect(pad, y, tableW, rowH);
    ctx.strokeStyle = '#E4EAF2';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad, y, tableW, rowH);
    cols.forEach((c) => {
      ctx.font = `${c.bold ? '700' : '500'} 12px Arial, sans-serif`;
      ctx.fillStyle = c.color || '#0C1E33';
      ctx.textAlign = c.align || 'left';
      ctx.fillText(c.text, c.x, y + 19);
    });
    y += rowH;
  };

  const drawSubtotalRow = (left: string, right: string, opts: { bg?: string; color?: string; border?: string; boldSize?: number } = {}) => {
    ctx.fillStyle = opts.bg || '#FBF5E6';
    ctx.fillRect(pad, y, tableW, 32);
    ctx.strokeStyle = opts.border || '#C59B3B';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(pad, y, tableW, 32);
    ctx.font = `800 ${opts.boldSize ?? 12.5}px Arial, sans-serif`;
    ctx.fillStyle = opts.color || '#0A2540';
    ctx.textAlign = 'left';
    ctx.fillText(left, pad + 12, y + 21);
    ctx.textAlign = 'right';
    ctx.fillText(right, width - pad - 12, y + 21);
    y += 32;
  };

  // 1. Bill Details Grid
  drawSectionTitle('1. Bill Details');
  const halfW = tableW / 2;
  const drawDetailPair = (l1: string, v1: string, l2: string, v2: string) => {
    ctx.strokeStyle = '#E2E8F2';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad, y, halfW, 36);
    ctx.strokeRect(pad + halfW, y, halfW, 36);
    ctx.textAlign = 'left';
    ctx.font = '700 9px Arial, sans-serif';
    ctx.fillStyle = '#647990';
    ctx.fillText(l1.toUpperCase(), pad + 10, y + 13);
    ctx.fillText(l2.toUpperCase(), pad + halfW + 10, y + 13);
    ctx.font = '700 13px Arial, sans-serif';
    ctx.fillStyle = '#0A2540';
    ctx.fillText(v1, pad + 10, y + 29);
    ctx.fillText(v2, pad + halfW + 10, y + 29);
    y += 36;
  };
  drawDetailPair('Bill Number', `#${bill.billNumber}`, 'Bill Date', formatDisplayDate(bill.billDate));
  drawDetailPair('Customer (To)', bill.customerNameSnapshot, 'Vehicle Number', bill.vehicleNumber);
  y += 14;

  // 2. Particulars Table
  drawSectionTitle('2. Particulars');
  drawTableHeader([
    { text: 'SL', x: pad + 12 },
    { text: 'PARTICULARS', x: pad + 54 },
    { text: 'COUNT', x: pad + 350, align: 'center' },
    { text: 'BOXES', x: pad + 470, align: 'right' },
    { text: 'BOX WT', x: pad + 590, align: 'right' },
    { text: 'TOTAL WT', x: width - pad - 12, align: 'right' },
  ]);
  if (items.length === 0) {
    drawTableRow([{ text: 'No particulars entered', x: pad + 12, color: '#647990' }], false);
  } else {
    items.forEach((it, i) => {
      drawTableRow(
        [
          { text: String(it.serialNumber), x: pad + 12, color: '#647990' },
          { text: it.particulars, x: pad + 54, bold: true },
          { text: it.count || '—', x: pad + 350, align: 'center' },
          { text: String(it.boxes), x: pad + 470, align: 'right' },
          { text: it.boxWeight != null ? it.boxWeight.toFixed(1) : '—', x: pad + 590, align: 'right' },
          { text: `${it.totalWeight.toFixed(1)} kg`, x: width - pad - 12, align: 'right', bold: true },
        ],
        i % 2 === 1
      );
    });
  }
  drawSubtotalRow(`TOTAL BOXES: ${bill.totalBoxes}`, `${bill.totalGrossWeight.toFixed(1)} kg`);
  y += 14;

  // 3. Weight & Amount Calculation Table
  drawSectionTitle('3. Weight & Amount Calculation');
  drawTableHeader([
    { text: 'PARTICULARS', x: pad + 12 },
    { text: 'GROSS (KG)', x: pad + 310, align: 'right' },
    { text: 'DED %', x: pad + 395, align: 'right' },
    { text: 'NET (KG)', x: pad + 505, align: 'right' },
    { text: 'RATE (₹)', x: pad + 610, align: 'right' },
    { text: 'AMOUNT (₹)', x: width - pad - 12, align: 'right' },
  ]);
  if (calcRows.length === 0) {
    drawTableRow([{ text: 'Calculation pending', x: pad + 12, color: '#647990' }], false);
  } else {
    calcRows.forEach((r, i) => {
      drawTableRow(
        [
          { text: r.particulars, x: pad + 12, bold: true },
          { text: r.grossWeight.toFixed(1), x: pad + 310, align: 'right' },
          { text: `${r.deductionPercent}%`, x: pad + 395, align: 'right' },
          { text: r.netWeight.toFixed(1), x: pad + 505, align: 'right', bold: true },
          { text: formatINR(r.ratePaise), x: pad + 610, align: 'right' },
          { text: formatINR(r.amountPaise), x: width - pad - 12, align: 'right', bold: true, color: '#0A2540' },
        ],
        i % 2 === 1
      );
    });
  }
  drawSubtotalRow('PRODUCT AMOUNT', formatINR(bill.productAmountPaise));
  y += 14;

  // 4. Expenses Table
  drawSectionTitle('4. Expenses');
  drawTableHeader([
    { text: 'EXPENSE', x: pad + 12 },
    { text: 'DETAILS', x: pad + 260 },
    { text: 'AMOUNT (₹)', x: width - pad - 12, align: 'right' },
  ]);
  if (visibleExpenses.length === 0) {
    drawTableRow([{ text: 'No expenses recorded', x: pad + 12, color: '#647990' }], false);
  } else {
    visibleExpenses.forEach((e, i) => {
      const detail = e.quantity && e.ratePaise ? `${e.quantity} × ${formatINR(e.ratePaise)}` : e.description || 'Manual';
      drawTableRow(
        [
          { text: e.name, x: pad + 12, bold: true },
          { text: detail, x: pad + 260, color: '#5B7086' },
          { text: formatINR(e.amountPaise), x: width - pad - 12, align: 'right', bold: true },
        ],
        i % 2 === 1
      );
    });
  }
  drawSubtotalRow('TOTAL EXPENSES', formatINR(bill.totalExpensesPaise));
  y += 14;

  // 5. Explicit Financial & Account Balance Summary
  drawSectionTitle('5. Bill Total & Account Balance');
  const drawSummaryLine = (label: string, value: string, opts: { bold?: boolean; color?: string; bg?: string } = {}) => {
    ctx.fillStyle = opts.bg || '#FFFFFF';
    ctx.fillRect(pad, y, tableW, 31);
    ctx.strokeStyle = '#E2E8F2';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad, y, tableW, 31);
    ctx.font = `${opts.bold ? '800' : '600'} 12.5px Arial, sans-serif`;
    ctx.fillStyle = opts.color || '#0C1E33';
    ctx.textAlign = 'left';
    ctx.fillText(label, pad + 12, y + 20);
    ctx.textAlign = 'right';
    ctx.fillText(value, width - pad - 12, y + 20);
    y += 31;
  };

  drawSummaryLine('Product Amount', formatINR(bill.productAmountPaise), { bold: true });
  drawSummaryLine(
    expenseFormulaLabel(bill.expenseTreatment),
    expenseSignedAmount(bill.totalExpensesPaise, bill.expenseTreatment),
    { bold: true, color: bill.expenseTreatment === 'deduct' ? '#B26B0B' : '#0C1E33' }
  );
  drawSubtotalRow("TODAY'S TOTAL AMOUNT", formatINR(todayAmt), {
    bg: '#EBF2FA',
    color: '#0A2540',
    border: '#0A2540',
    boldSize: 13.5,
  });
  drawSummaryLine('Previous Balance (O.B)', formatINR(accountSummary.openingBalancePaise), { bold: true });
  drawSubtotalRow('TOTAL BALANCE', formatINR(totalBalance));
  drawSummaryLine('Amount Received Today', `−${formatINR(accountSummary.paymentsReceivedPaise)}`, {
    bold: true,
    color: '#0E7C52',
  });
  drawSubtotalRow('REMAINING BALANCE', formatINR(remainingBalance), {
    bg: '#EBF2FA',
    color: '#0A2540',
    border: '#0A2540',
    boldSize: 13,
  });
  drawSummaryLine('Additional Interest / Adjustments', `+${formatINR(accountSummary.interestAndAdjustmentsPaise)}`, {
    bold: true,
    color: '#B26B0B',
  });
  drawSubtotalRow('FINAL BALANCE (CARRY FORWARD)', formatINR(accountSummary.closingBalancePaise), {
    bg: '#0A2540',
    color: '#F5E2AC',
    border: '#C59B3B',
    boldSize: 15,
  });

  // Footer
  ctx.fillStyle = '#647990';
  ctx.font = '500 10.5px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${business.businessName} · GSTIN: ${business.gstin || '37AQFPM9201L1ZK'} · ${new Date().toLocaleString('en-IN')}`,
    width / 2,
    y + 26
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

/**
 * Renders a simple, classic, print-ready A4 business invoice on pure white paper
 * (clean grid tables, subtle gray table headers, double-ruled accounting totals,
 * signature block — NO dark card header or graphic styling).
 * Used for Share PDF and Download PDF on web.
 */
function renderCleanInvoiceCanvas(data: FullTransactionPayload): HTMLCanvasElement {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const width = 820; // Logical A4 width; rendered at 2x = 1640px for razor-sharp PDF print
  const scale = 2;
  const outerPad = 22;
  const innerPad = 22;
  const x0 = outerPad + innerPad;
  const tableW = width - (outerPad + innerPad) * 2;
  const xEnd = x0 + tableW;
  const rowH = 24;

  const visibleExpenses = expenses.filter((e) => e.amountPaise > 0);
  const calcRows = calculation?.rows ?? [];
  const todayAmt = accountSummary.billAmountPaise || bill.finalTransactionAmountPaise;
  const totalBalance = accountSummary.openingBalancePaise + todayAmt;
  const remainingBalance = totalBalance - accountSummary.paymentsReceivedPaise;

  const subMeta = [
    business.businessSubtitle || '',
    business.businessAddress || '',
  ]
    .filter(Boolean)
    .join(' · ');

  // Exact height math so typical 1–6 item bills sit beautifully on ONE crisp A4 page
  const headerH = subMeta ? 98 : 84;
  const detailsH = 3 * 35 + 14;
  const partH = 18 + 23 + Math.max(1, items.length) * rowH + 25 + 14;
  const calcH = 18 + 23 + Math.max(1, calcRows.length) * rowH + 25 + 14;
  const expH = 18 + 23 + Math.max(1, visibleExpenses.length) * rowH + 25 + 14;
  const sumH = 18 + 8 * 25 + 32 + 14;
  const remarksH = bill.remarks ? 40 : 0;
  const footerH = 112;

  const naturalH =
    outerPad + innerPad + headerH + detailsH + partH + calcH + expH + sumH + remarksH + footerH + outerPad;
  const minA4H = Math.round((width * 841.89) / 595.28); // 1160
  const totalH = Math.max(minA4H, naturalH);

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create PDF invoice canvas.');
  ctx.scale(scale, scale);

  // Pure white A4 sheet
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalH);

  // Crisp single-line invoice outer frame
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.strokeRect(outerPad, outerPad, width - outerPad * 2, totalH - outerPad * 2);

  let y = outerPad + innerPad;

  // ── Classic Printed Header (white background, zero banner box) ──
  ctx.font = '700 10.5px Arial, sans-serif';
  ctx.fillStyle = '#374151';
  ctx.textAlign = 'left';
  ctx.fillText(`GSTIN: ${business.gstin || '37AQFPM9201L1ZK'}`, x0, y + 10);
  ctx.textAlign = 'right';
  ctx.fillText(
    business.contactPhone
      ? `MOB: ${business.contactPhone}`
      : `DATE: ${formatDisplayDate(bill.billDate)}`,
    xEnd,
    y + 10
  );

  ctx.textAlign = 'center';
  ctx.fillStyle = '#111827';
  ctx.font = '800 24px Arial, sans-serif';
  ctx.fillText(business.businessName.toUpperCase(), width / 2, y + 40);

  let docTitleY = y + 60;
  if (subMeta) {
    ctx.font = '400 10.5px Arial, sans-serif';
    ctx.fillStyle = '#4B5563';
    ctx.fillText(subMeta, width / 2, y + 57, tableW - 40);
    docTitleY = y + 76;
  }

  ctx.font = '700 10.5px Arial, sans-serif';
  ctx.fillStyle = '#111827';
  const docLabel = 'BILL OF SUPPLY & ACCOUNT STATEMENT';
  ctx.fillText(docLabel, width / 2, docTitleY);
  const labelW = ctx.measureText(docLabel).width;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(width / 2 - labelW / 2, docTitleY + 3);
  ctx.lineTo(width / 2 + labelW / 2, docTitleY + 3);
  ctx.stroke();

  // Classic double horizontal rule under header
  const ruleY = y + headerH - 12;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x0, ruleY);
  ctx.lineTo(xEnd, ruleY);
  ctx.stroke();
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x0, ruleY + 3.5);
  ctx.lineTo(xEnd, ruleY + 3.5);
  ctx.stroke();

  y += headerH;

  // ── Clean 2-Column Bill Details Table ──
  const halfW = tableW / 2;
  const drawDetailPair = (l1: string, v1: string, l2: string, v2: string) => {
    const h = 35;
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x0, y, halfW, h);
    ctx.strokeRect(x0 + halfW, y, halfW, h);

    ctx.textAlign = 'left';
    ctx.font = '700 8.5px Arial, sans-serif';
    ctx.fillStyle = '#6B7280';
    ctx.fillText(l1.toUpperCase(), x0 + 9, y + 12);
    ctx.fillText(l2.toUpperCase(), x0 + halfW + 9, y + 12);

    ctx.font = '700 11.5px Arial, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.fillText(v1, x0 + 9, y + 27, halfW - 18);
    ctx.fillText(v2, x0 + halfW + 9, y + 27, halfW - 18);
    y += h;
  };
  drawDetailPair('Bill Number', `#${bill.billNumber}`, 'Bill Date', formatDisplayDate(bill.billDate));
  drawDetailPair('To (Customer Name)', bill.customerNameSnapshot, 'Vehicle Number', bill.vehicleNumber);
  drawDetailPair('Driver Name', bill.driverName || '—', 'Driver Mobile', bill.driverMobile || '—');
  y += 14;

  // Helper: Plain uppercase section heading (no colored card strip)
  const drawSectionLabel = (text: string) => {
    ctx.textAlign = 'left';
    ctx.font = '700 9.5px Arial, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.fillText(text.toUpperCase(), x0, y + 12);
    y += 18;
  };

  // Helper: Full-grid table header & rows
  type ColDef = { w: number; label: string; align?: CanvasTextAlign };
  const drawGridHeader = (cols: ColDef[]) => {
    const h = 23;
    ctx.fillStyle = '#F3F4F6';
    ctx.fillRect(x0, y, tableW, h);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 0.9;
    let cx = x0;
    cols.forEach((c) => {
      ctx.strokeRect(cx, y, c.w, h);
      ctx.font = '700 9.2px Arial, sans-serif';
      ctx.fillStyle = '#111827';
      ctx.textAlign = c.align || 'left';
      const tx = c.align === 'right' ? cx + c.w - 8 : c.align === 'center' ? cx + c.w / 2 : cx + 8;
      ctx.fillText(c.label, tx, y + 15);
      cx += c.w;
    });
    y += h;
  };

  const drawGridRow = (
    cols: ColDef[],
    values: Array<{ text: string; bold?: boolean; color?: string }>
  ) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x0, y, tableW, rowH);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 0.8;
    let cx = x0;
    cols.forEach((c, i) => {
      ctx.strokeRect(cx, y, c.w, rowH);
      const val = values[i];
      ctx.font = `${val.bold ? '700' : '400'} 10.6px Arial, sans-serif`;
      ctx.fillStyle = val.color || '#111827';
      ctx.textAlign = c.align || 'left';
      const tx = c.align === 'right' ? cx + c.w - 8 : c.align === 'center' ? cx + c.w / 2 : cx + 8;
      ctx.fillText(val.text, tx, y + 16, c.w - 14);
      cx += c.w;
    });
    y += rowH;
  };

  // ── 1. Particulars Table ──
  drawSectionLabel('1. Particulars');
  const partCols: ColDef[] = [
    { w: 46, label: 'SL', align: 'center' },
    { w: tableW - 46 - 78 - 78 - 94 - 110, label: 'PARTICULARS' },
    { w: 78, label: 'COUNT', align: 'center' },
    { w: 78, label: 'BOXES', align: 'right' },
    { w: 94, label: 'BOX WT (KG)', align: 'right' },
    { w: 110, label: 'TOTAL WT (KG)', align: 'right' },
  ];
  drawGridHeader(partCols);
  if (items.length === 0) {
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(x0, y, tableW, rowH);
    ctx.font = '400 10.5px Arial, sans-serif';
    ctx.fillStyle = '#6B7280';
    ctx.textAlign = 'center';
    ctx.fillText('No particulars entered', width / 2, y + 17.5);
    y += rowH;
  } else {
    items.forEach((it) => {
      drawGridRow(partCols, [
        { text: String(it.serialNumber), color: '#4B5563' },
        { text: it.particulars, bold: true },
        { text: it.count || '—' },
        { text: String(it.boxes) },
        { text: it.boxWeight != null ? it.boxWeight.toFixed(1) : '—' },
        { text: it.totalWeight.toFixed(1), bold: true },
      ]);
    });
  }
  // Particulars TOTAL row
  {
    const h = 28;
    ctx.fillStyle = '#F9FAFB';
    ctx.fillRect(x0, y, tableW, h);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x0, y, tableW, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(xEnd, y);
    ctx.stroke();

    ctx.font = '700 10.8px Arial, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'right';
    const labelEndX = x0 + partCols[0].w + partCols[1].w + partCols[2].w - 8;
    ctx.fillText('TOTAL', labelEndX, y + 18);
    ctx.fillText(String(bill.totalBoxes), labelEndX + partCols[3].w, y + 18);
    ctx.fillText(bill.totalGrossWeight.toFixed(1), xEnd - 8, y + 18);
    y += h + 18;
  }

  // ── 2. Weight & Amount Calculation Table ──
  drawSectionLabel('2. Weight & Amount Calculation');
  const calcCols: ColDef[] = [
    { w: tableW - 94 - 66 - 94 - 96 - 122, label: 'PARTICULARS' },
    { w: 94, label: 'GROSS (KG)', align: 'right' },
    { w: 66, label: 'DED %', align: 'right' },
    { w: 94, label: 'NET (KG)', align: 'right' },
    { w: 96, label: 'RATE (₹)', align: 'right' },
    { w: 122, label: 'AMOUNT (₹)', align: 'right' },
  ];
  drawGridHeader(calcCols);
  if (calcRows.length === 0) {
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(x0, y, tableW, rowH);
    ctx.font = '400 10.5px Arial, sans-serif';
    ctx.fillStyle = '#6B7280';
    ctx.textAlign = 'center';
    ctx.fillText('Calculation pending', width / 2, y + 17.5);
    y += rowH;
  } else {
    calcRows.forEach((r) => {
      drawGridRow(calcCols, [
        { text: `${r.particulars}${r.isNetWeightAdjusted ? ' (Adj)' : ''}` },
        { text: r.grossWeight.toFixed(1) },
        { text: `${r.deductionPercent}%` },
        { text: r.netWeight.toFixed(1), bold: true },
        { text: formatINR(r.ratePaise) },
        { text: formatINR(r.amountPaise), bold: true },
      ]);
    });
  }
  // Product Amount subtotal row
  {
    const h = 28;
    ctx.fillStyle = '#F9FAFB';
    ctx.fillRect(x0, y, tableW, h);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x0, y, tableW, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(xEnd, y);
    ctx.stroke();

    ctx.font = '700 10.8px Arial, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'left';
    ctx.fillText('PRODUCT AMOUNT', x0 + 8, y + 18);
    ctx.textAlign = 'right';
    ctx.fillText(bill.totalGrossWeight.toFixed(1), x0 + calcCols[0].w + calcCols[1].w - 8, y + 18);
    ctx.fillText('—', x0 + calcCols[0].w + calcCols[1].w + calcCols[2].w - 8, y + 18);
    ctx.fillText(
      bill.totalNetWeight.toFixed(1),
      x0 + calcCols[0].w + calcCols[1].w + calcCols[2].w + calcCols[3].w - 8,
      y + 18
    );
    ctx.fillText('—', xEnd - calcCols[5].w - 8, y + 18);
    ctx.fillText(formatINR(bill.productAmountPaise), xEnd - 8, y + 18);
    y += h + 18;
  }

  // ── 3. Expense Breakdown Table ──
  drawSectionLabel('3. Expense Breakdown');
  const expCols: ColDef[] = [
    { w: 230, label: 'EXPENSE' },
    { w: tableW - 230 - 150, label: 'DETAILS' },
    { w: 150, label: 'AMOUNT (₹)', align: 'right' },
  ];
  drawGridHeader(expCols);
  if (visibleExpenses.length === 0) {
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(x0, y, tableW, rowH);
    ctx.font = '400 10.5px Arial, sans-serif';
    ctx.fillStyle = '#6B7280';
    ctx.textAlign = 'center';
    ctx.fillText('No expenses recorded', width / 2, y + 17.5);
    y += rowH;
  } else {
    visibleExpenses.forEach((e) => {
      const detail =
        e.quantity && e.ratePaise
          ? `${e.quantity} × ${formatINR(e.ratePaise)}`
          : e.description || 'Manual';
      drawGridRow(expCols, [
        { text: e.name },
        { text: detail, color: '#4B5563' },
        { text: formatINR(e.amountPaise), bold: true },
      ]);
    });
  }
  // Total Expenses row
  {
    const h = 28;
    ctx.fillStyle = '#F9FAFB';
    ctx.fillRect(x0, y, tableW, h);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x0, y, tableW, h);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(xEnd, y);
    ctx.stroke();

    ctx.font = '700 10.8px Arial, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'right';
    ctx.fillText('TOTAL EXPENSES', xEnd - expCols[2].w - 8, y + 18);
    ctx.fillText(formatINR(bill.totalExpensesPaise), xEnd - 8, y + 18);
    y += h + 18;
  }

  // ── 4. Account & Balance Summary Table (clean classic accounting rules) ──
  drawSectionLabel('4. Account & Balance Summary');
  const drawAcctLine = (
    label: string,
    value: string,
    style: 'normal' | 'subtotal' | 'highlight' | 'grand' = 'normal'
  ) => {
    const h = style === 'grand' ? 32 : 25;
    ctx.fillStyle =
      style === 'highlight' || style === 'grand'
        ? '#F3F4F6'
        : style === 'subtotal'
        ? '#F9FAFB'
        : '#FFFFFF';
    ctx.fillRect(x0, y, tableW, h);

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x0, y, tableW, h);

    if (style === 'subtotal' || style === 'highlight') {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(xEnd, y);
      ctx.stroke();
    }
    if (style === 'highlight') {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x0, y + h);
      ctx.lineTo(xEnd, y + h);
      ctx.stroke();
    }
    if (style === 'grand') {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(xEnd, y);
      ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x0, y + h - 3);
      ctx.lineTo(xEnd, y + h - 3);
      ctx.moveTo(x0, y + h);
      ctx.lineTo(xEnd, y + h);
      ctx.stroke();
    }

    ctx.font =
      style === 'grand'
        ? '800 12px Arial, sans-serif'
        : style === 'normal'
        ? '400 10.6px Arial, sans-serif'
        : '700 10.6px Arial, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'left';
    ctx.fillText(label, x0 + 10, y + (style === 'grand' ? 20 : 16.5));
    ctx.font =
      style === 'grand' ? '800 12.5px Arial, sans-serif' : '700 10.6px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, xEnd - 10, y + (style === 'grand' ? 20 : 16.5));
    y += h;
  };

  drawAcctLine('Product Amount', formatINR(bill.productAmountPaise), 'normal');
  drawAcctLine(
    expenseFormulaLabel(bill.expenseTreatment),
    expenseSignedAmount(bill.totalExpensesPaise, bill.expenseTreatment),
    'normal'
  );
  drawAcctLine("TODAY'S TOTAL AMOUNT", formatINR(todayAmt), 'highlight');
  drawAcctLine('Previous Balance (O.B)', formatINR(accountSummary.openingBalancePaise), 'normal');
  drawAcctLine('TOTAL BALANCE', formatINR(totalBalance), 'subtotal');
  drawAcctLine('Amount Received Today', `−${formatINR(accountSummary.paymentsReceivedPaise)}`, 'normal');
  drawAcctLine('REMAINING BALANCE', formatINR(remainingBalance), 'highlight');
  drawAcctLine(
    'Additional Interest / Adjustments',
    `+${formatINR(accountSummary.interestAndAdjustmentsPaise)}`,
    'normal'
  );
  drawAcctLine('FINAL BALANCE (CARRY FORWARD)', formatINR(accountSummary.closingBalancePaise), 'grand');
  y += 16;

  // Optional Remarks
  if (bill.remarks) {
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x0, y, tableW, 34);
    ctx.font = '700 9.5px Arial, sans-serif';
    ctx.fillStyle = '#374151';
    ctx.textAlign = 'left';
    ctx.fillText(`REMARKS: ${bill.remarks}`, x0 + 9, y + 21, tableW - 18);
    y += 44;
  }

  // ── Classic Bottom Signature Block (anchored cleanly near bottom of single A4 page) ──
  const footerStartY = Math.max(y + 18, totalH - outerPad - 118);

  ctx.textAlign = 'left';
  ctx.font = '700 10px Arial, sans-serif';
  ctx.fillStyle = '#374151';
  ctx.fillText(`Bill Date: ${formatDisplayDate(bill.billDate)}`, x0, footerStartY + 34);
  ctx.fillText(
    `Status: ${bill.status.replace('_', ' ').toUpperCase()}`,
    x0,
    footerStartY + 50
  );

  // Authorized Signatory on right
  const sigW = 210;
  const sigLineY = footerStartY + 46;
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(xEnd - sigW, sigLineY);
  ctx.lineTo(xEnd, sigLineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = '700 10.5px Arial, sans-serif';
  ctx.fillStyle = '#111827';
  ctx.fillText(`For ${business.businessName}`, xEnd - sigW / 2, sigLineY + 15);
  ctx.font = '400 9px Arial, sans-serif';
  ctx.fillStyle = '#6B7280';
  ctx.fillText('Authorized Signatory', xEnd - sigW / 2, sigLineY + 28);

  // Fine footer note
  const footNoteY = totalH - outerPad - 18;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x0, footNoteY - 14);
  ctx.lineTo(xEnd, footNoteY - 14);
  ctx.stroke();

  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.textAlign = 'center';
  ctx.font = '400 8.8px Arial, sans-serif';
  ctx.fillStyle = '#6B7280';
  ctx.fillText(
    `This is a computer-generated Bill of Supply & Account Statement · Generated on ${generatedAt}`,
    width / 2,
    footNoteY
  );

  return canvas;
}

async function renderTransactionPdfBlob(data: FullTransactionPayload): Promise<Blob> {
  const canvas = renderCleanInvoiceCanvas(data);
  // Slice across multiple A4 pages automatically if the bill has many items
  const pageAspectH = Math.round((canvas.width * (841.89 - 36)) / (595.28 - 36));
  const pages: Array<{ bytes: Uint8Array; widthPx: number; heightPx: number }> = [];

  if (canvas.height <= pageAspectH * 1.12) {
    pages.push({
      bytes: await canvasToJpegBytes(canvas, 0.95),
      widthPx: canvas.width,
      heightPx: canvas.height,
    });
  } else {
    for (let offsetY = 0; offsetY < canvas.height; offsetY += pageAspectH) {
      const sliceH = Math.min(pageAspectH, canvas.height - offsetY);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = sliceH;
      const sctx = sliceCanvas.getContext('2d');
      if (!sctx) throw new Error('Could not create PDF page canvas.');
      sctx.fillStyle = '#FFFFFF';
      sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      sctx.drawImage(
        canvas,
        0,
        offsetY,
        canvas.width,
        sliceH,
        0,
        0,
        canvas.width,
        sliceH
      );
      pages.push({
        bytes: await canvasToJpegBytes(sliceCanvas, 0.94),
        widthPx: sliceCanvas.width,
        heightPx: sliceCanvas.height,
      });
    }
  }

  const pdfBytes = buildPdfBytesFromJpegPages(pages);
  return new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
}

export async function generateTransactionPdf(data: FullTransactionPayload): Promise<string> {
  const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileName = `AparnaSeaFoods_Bill_${safeNum}.pdf`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const pdfBlob = await renderTransactionPdfBlob(data);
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
    const pdfBlob = await renderTransactionPdfBlob(data);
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
        // Fallback smoothly to direct PDF download if browser rejects share gesture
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
    const html = buildCompleteTransactionHTML(data);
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

export async function shareScreenshotOnWhatsApp(
  data: FullTransactionPayload
): Promise<'shared' | 'downloaded' | 'pdf_shared'> {
  const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
  const fileName = `AparnaSeaFoods_Bill_${safeNum}.png`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = await renderTransactionScreenshotBlob(data);
    const file = new File([blob], fileName, { type: 'image/png' });

    const nav = navigator as Navigator & {
      canShare?: (d?: { files?: File[] }) => boolean;
    };

    if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      try {
        await nav.share({
          files: [file],
          title: `${data.business.businessName} — Bill #${data.bill.billNumber}`,
        });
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

  await shareTransactionPdf(data);
  return 'pdf_shared';
}

export function buildShortTextSummary(data: FullTransactionPayload): string {
  const { bill, accountSummary, business } = data;
  const todayAmt = accountSummary.billAmountPaise || bill.finalTransactionAmountPaise;
  const totalBalance = accountSummary.openingBalancePaise + todayAmt;
  const remainingBalance = totalBalance - accountSummary.paymentsReceivedPaise;
  return [
    `*${business.businessName}*`,
    `GSTIN: ${business.gstin || '37AQFPM9201L1ZK'}`,
    `Bill #${bill.billNumber} | ${formatDisplayDate(bill.billDate)}`,
    `To: ${bill.customerNameSnapshot} | Vehicle: ${bill.vehicleNumber}`,
    `Product Amt: ${formatINR(bill.productAmountPaise)}`,
    `${expenseFormulaLabel(bill.expenseTreatment)}: ${expenseSignedAmount(bill.totalExpensesPaise, bill.expenseTreatment)}`,
    `*Today's Total: ${formatINR(todayAmt)}*`,
    `Previous Balance (O.B): ${formatINR(accountSummary.openingBalancePaise)}`,
    `*Total Balance: ${formatINR(totalBalance)}*`,
    `Amount Received Today: −${formatINR(accountSummary.paymentsReceivedPaise)}`,
    `Remaining Balance: ${formatINR(remainingBalance)}`,
    `Additional Interest: +${formatINR(accountSummary.interestAndAdjustmentsPaise)}`,
    `*Final Balance: ${formatINR(accountSummary.closingBalancePaise)}*`,
  ].join('\n');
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
    body { font-family: Arial, sans-serif; font-size: 11px; color: #0C1E33; }
    h1 { color: #0A2540; margin: 0 0 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #0A2540; color: #F5E2AC; padding: 6px; text-align: left; font-size: 10px; }
    td { border: 1px solid #E2E8F2; padding: 5px 6px; font-size: 10px; }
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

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
 * Generates a royal, executive-grade A4 business statement HTML for APARNA SEA FOODS.
 * All 6 sections clearly structured with explicit expense deduction/addition breakdown.
 */
export function buildCompleteTransactionHTML(data: FullTransactionPayload): string {
  const { bill, items, calculation, expenses, accountSummary, business } = data;
  const generatedOn = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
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
        <td class="center muted">${it.serialNumber}</td>
        <td class="bold">${escapeHtml(it.particulars)}</td>
        <td class="center">${escapeHtml(it.count || '—')}</td>
        <td class="right">${it.boxes}</td>
        <td class="right">${it.boxWeight !== undefined && it.boxWeight !== null ? it.boxWeight.toFixed(1) : '—'}</td>
        <td class="right bold">${it.totalWeight.toFixed(1)} kg</td>
      </tr>`
    )
    .join('');

  const calcRowsHtml = (calculation?.rows ?? [])
    .map(
      (r) => `
      <tr>
        <td class="bold">${escapeHtml(r.particulars)}${r.isNetWeightAdjusted ? ' <span class="badge">Adj</span>' : ''}</td>
        <td class="right">${r.grossWeight.toFixed(1)}</td>
        <td class="right">${r.deductionPercent}%</td>
        <td class="right bold">${r.netWeight.toFixed(1)}</td>
        <td class="right">${formatINR(r.ratePaise)}</td>
        <td class="right bold navy">${formatINR(r.amountPaise)}</td>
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
        <td class="bold">${escapeHtml(e.name)}</td>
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
  @page { size: A4; margin: 12mm 11mm 14mm 11mm; }
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; color: #0C1E33; font-size: 11px; margin: 0; line-height: 1.4; background: #FFFFFF; }
  .sheet { border: 1.5px solid #D8C391; border-radius: 8px; overflow: hidden; }
  .header { background: #0A2540; color: #FFFFFF; padding: 14px 20px 16px; border-bottom: 4px solid #C59B3B; }
  .top-meta { display: flex; justify-content: space-between; font-size: 10px; color: #E3C572; font-weight: 700; letter-spacing: 0.4px; margin-bottom: 6px; }
  .brand { text-align: center; }
  .crest { display: inline-block; width: 30px; height: 30px; line-height: 28px; border: 1.5px solid #C59B3B; border-radius: 8px; color: #E3C572; font-size: 15px; margin-bottom: 4px; background: rgba(197,155,59,0.14); }
  .brand h1 { margin: 2px 0; font-size: 24px; color: #FFFFFF; letter-spacing: 1.6px; text-transform: uppercase; font-weight: 800; }
  .brand .sub { font-size: 10.5px; color: rgba(255,255,255,0.82); margin-top: 2px; }
  .doc-pill { display: inline-block; margin-top: 8px; padding: 3px 16px; border: 1px solid #C59B3B; background: rgba(197,155,59,0.18); color: #F5E2AC; font-size: 9.5px; font-weight: 800; border-radius: 14px; letter-spacing: 1.2px; }
  .body { padding: 14px 18px 18px; }
  .section { margin-bottom: 13px; page-break-inside: avoid; }
  .section-title { font-weight: 800; color: #0A2540; font-size: 10px; text-transform: uppercase; letter-spacing: 1px; border-left: 3.5px solid #C59B3B; background: #F5F7FB; padding: 5px 10px; margin-bottom: 6px; }
  .info-grid { width: 100%; border-collapse: collapse; }
  .info-grid td { width: 50%; padding: 6px 10px; border: 1px solid #E2E8F2; vertical-align: top; }
  .label { font-size: 8.5px; color: #647990; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px; }
  .val { font-size: 12px; color: #0A2540; font-weight: 700; margin-top: 1px; }
  table.data { width: 100%; border-collapse: collapse; }
  table.data th { background: #0A2540; color: #F5E2AC; padding: 6px 8px; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.4px; text-align: left; border: 1px solid #0A2540; }
  table.data td { padding: 6px 8px; border: 1px solid #E2E8F2; font-size: 10.5px; }
  table.data tr:nth-child(even) td { background: #FAFBFD; }
  .center { text-align: center !important; }
  .right { text-align: right !important; font-variant-numeric: tabular-nums; }
  .bold { font-weight: 700; }
  .navy { color: #0A2540; }
  .muted { color: #5B7086; }
  .green { color: #0E7C52; }
  .amber { color: #B26B0B; }
  .subtotal-row td { background: #FBF5E6 !important; font-weight: 800; color: #0A2540; border-top: 1.5px solid #C59B3B; }
  .today-row td { background: #EBF2FA !important; font-weight: 800; color: #0A2540; font-size: 11.5px; border-top: 1.5px solid #0A2540; }
  .grand-row td { background: #0A2540 !important; color: #F5E2AC !important; font-weight: 800; font-size: 12.5px; padding: 8px 10px; border: 1px solid #C59B3B; }
  .badge { font-size: 8px; padding: 1px 5px; background: #FEF4E4; color: #B26B0B; border: 1px solid #B26B0B; border-radius: 3px; font-weight: 700; }
  .footer-sign { margin-top: 22px; display: flex; justify-content: space-between; align-items: flex-end; page-break-inside: avoid; }
  .sign-box { text-align: center; width: 210px; }
  .sign-line { border-top: 1.5px solid #0A2540; margin-top: 34px; padding-top: 5px; font-weight: 800; font-size: 10px; color: #0A2540; }
  .foot-note { margin-top: 12px; font-size: 9px; color: #6B7F94; text-align: center; border-top: 1px dashed #D8C391; padding-top: 7px; }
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
      <div class="crest">♛</div>
      <h1>${escapeHtml(business.businessName)}</h1>
      ${subMetaHtml ? `<div class="sub">${subMetaHtml}</div>` : ''}
      <div class="doc-pill">BILL OF SUPPLY &amp; ACCOUNT STATEMENT</div>
    </div>
  </div>

  <div class="body">
    <div class="section">
      <div class="section-title">1. Bill Details</div>
      <table class="info-grid">
        <tr>
          <td><div class="label">Bill Number</div><div class="val">#${escapeHtml(bill.billNumber)}</div></td>
          <td><div class="label">Bill Date</div><div class="val">${escapeHtml(formatDisplayDate(bill.billDate))}</div></td>
        </tr>
        <tr>
          <td><div class="label">Customer Name (To)</div><div class="val">${escapeHtml(bill.customerNameSnapshot)}</div></td>
          <td><div class="label">Vehicle Number</div><div class="val">${escapeHtml(bill.vehicleNumber)}</div></td>
        </tr>
        <tr>
          <td><div class="label">Driver Name</div><div class="val">${escapeHtml(bill.driverName || '—')}</div></td>
          <td><div class="label">Driver Mobile</div><div class="val">${escapeHtml(bill.driverMobile || '—')}</div></td>
        </tr>
      </table>
    </div>

    <div class="section">
      <div class="section-title">2. Particulars</div>
      <table class="data">
        <thead>
          <tr>
            <th class="center" style="width:7%;">Sl</th>
            <th>Particulars</th>
            <th class="center" style="width:12%;">Count</th>
            <th class="right" style="width:12%;">Boxes</th>
            <th class="right" style="width:14%;">Box Wt</th>
            <th class="right" style="width:16%;">Total Wt</th>
          </tr>
        </thead>
        <tbody>
          ${itemRowsHtml || '<tr><td colspan="6" class="center muted">No particulars entered</td></tr>'}
          <tr class="subtotal-row">
            <td colspan="3" class="right">TOTAL</td>
            <td class="right">${bill.totalBoxes}</td>
            <td></td>
            <td class="right">${bill.totalGrossWeight.toFixed(1)} kg</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="section">
      <div class="section-title">3. Weight &amp; Amount Calculation</div>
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
      <div class="section-title">4. Expense Breakdown</div>
      <table class="data">
        <thead>
          <tr>
            <th style="width:32%;">Expense</th>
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
      <div class="section-title">5. Bill Total &amp; Account Balance</div>
      <table class="data">
        <tbody>
          <tr><td>Product Amount</td><td class="right bold">${formatINR(bill.productAmountPaise)}</td></tr>
          <tr><td>${escapeHtml(expenseFormulaLabel(bill.expenseTreatment))}</td><td class="right bold ${bill.expenseTreatment === 'deduct' ? 'amber' : ''}">${expenseSignedAmount(bill.totalExpensesPaise, bill.expenseTreatment)}</td></tr>
          <tr class="today-row"><td>TODAY'S TOTAL AMOUNT</td><td class="right">${formatINR(todayAmt)}</td></tr>
          <tr><td>Previous Balance (O.B)</td><td class="right bold">${formatINR(accountSummary.openingBalancePaise)}</td></tr>
          <tr class="subtotal-row"><td>TOTAL BALANCE</td><td class="right">${formatINR(totalBalance)}</td></tr>
          <tr><td>Amount Received Today</td><td class="right bold green">−${formatINR(accountSummary.paymentsReceivedPaise)}</td></tr>
          <tr class="today-row"><td>REMAINING BALANCE</td><td class="right">${formatINR(remainingBalance)}</td></tr>
          <tr><td>Additional Interest / Adjustments</td><td class="right bold amber">+${formatINR(accountSummary.interestAndAdjustmentsPaise)}</td></tr>
          <tr class="grand-row"><td>FINAL BALANCE (CARRY FORWARD)</td><td class="right">${formatINR(accountSummary.closingBalancePaise)}</td></tr>
        </tbody>
      </table>
    </div>

    <div class="footer-sign">
      <div class="muted" style="font-size:9.5px;">
        <div><strong>Bill Date:</strong> ${escapeHtml(formatDisplayDate(bill.billDate))}</div>
        <div><strong>Status:</strong> ${escapeHtml(bill.status.replace('_', ' ').toUpperCase())}</div>
      </div>
      <div class="sign-box">
        <div class="sign-line">For ${escapeHtml(business.businessName)}</div>
        <div class="muted" style="font-size:8.5px;">Authorized Signatory</div>
      </div>
    </div>

    <div class="foot-note">
      ${escapeHtml(business.businessName)} · GSTIN: ${escapeHtml(business.gstin || '37AQFPM9201L1ZK')} · Generated on ${escapeHtml(generatedOn)}
    </div>
  </div>
</div>
</body>
</html>`;
}

function openWebPrintWindow(html: string, title: string): void {
  if (typeof window === 'undefined') return;
  const win = window.open('', '_blank', 'width=900,height=1000');
  if (!win) {
    throw new Error('Please allow pop-ups in your browser to download/print the PDF.');
  }
  const withTitle = html.replace('<head>', `<head><title>${escapeHtml(title)}</title>`);
  win.document.open();
  win.document.write(withTitle);
  win.document.close();
  win.focus();
  setTimeout(() => {
    try {
      win.print();
    } catch {
      // User can still save as PDF manually
    }
  }, 350);
}

/**
 * Generates a royal, high-resolution (2x) structured PNG statement sheet for WhatsApp sharing.
 * Every table has aligned columns, crisp gold/navy styling, and explicit deduction/addition math.
 */
async function renderTransactionScreenshotBlob(data: FullTransactionPayload): Promise<Blob> {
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

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate screenshot image.'));
    }, 'image/png');
  });
}

export async function generateTransactionPdf(data: FullTransactionPayload): Promise<string> {
  const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
  const html = buildCompleteTransactionHTML(data);

  if (Platform.OS === 'web') {
    openWebPrintWindow(html, `AparnaSeaFoods_Bill_${safeNum}`);
    return `AparnaSeaFoods_Bill_${safeNum}.pdf`;
  }

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const dest = `${FileSystem.cacheDirectory}AparnaSeaFoods_Bill_${safeNum}.pdf`;
  try {
    await FileSystem.deleteAsync(dest, { idempotent: true });
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  } catch {
    return uri;
  }
}

export async function shareTransactionPdf(data: FullTransactionPayload): Promise<string> {
  const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
  if (Platform.OS === 'web') {
    openWebPrintWindow(buildCompleteTransactionHTML(data), `AparnaSeaFoods_Bill_${safeNum}`);
    return `AparnaSeaFoods_Bill_${safeNum}.pdf`;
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
  return pdfUri;
}

export async function printTransactionPdf(data: FullTransactionPayload): Promise<void> {
  const html = buildCompleteTransactionHTML(data);
  if (Platform.OS === 'web') {
    const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
    openWebPrintWindow(html, `AparnaSeaFoods_Bill_${safeNum}`);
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

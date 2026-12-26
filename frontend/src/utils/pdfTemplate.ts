import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Linking } from 'react-native';
import type { FullTransactionPayload, ReportSummaryResponse } from '../types/api';
import { formatDisplayDate, formatINR } from './format';

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function treatmentLabel(t: string): string {
  if (t === 'add') return 'Added to Product Amount';
  if (t === 'deduct') return 'Deducted from Product Amount';
  return 'Shown Separately (Not Added)';
}

/**
 * Generates a single complete A4 business PDF containing ALL 6 sections:
 * 1. Bill Details, 2. Particulars, 3. Weight & Amount Calculation,
 * 4. Expense Breakdown, 5. Financial Summary, 6. Account Details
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

  const itemRowsHtml = items
    .map(
      (it) => `
      <tr>
        <td class="center">${it.serialNumber}</td>
        <td>${escapeHtml(it.particulars)}</td>
        <td class="center">${escapeHtml(it.count || '-')}</td>
        <td class="right">${it.boxes}</td>
        <td class="right">${it.boxWeight !== undefined && it.boxWeight !== null ? it.boxWeight.toFixed(1) : '-'}</td>
        <td class="right bold">${it.totalWeight.toFixed(1)}</td>
      </tr>`
    )
    .join('');

  const calcRowsHtml = (calculation?.rows ?? [])
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.particulars)}${r.isNetWeightAdjusted ? ' <span class="badge">Adj</span>' : ''}</td>
        <td class="right">${r.grossWeight.toFixed(1)}</td>
        <td class="right">${r.deductionPercent}%</td>
        <td class="right">${r.deductionWeight.toFixed(1)}</td>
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
        <td>${escapeHtml(calcText)}</td>
        <td class="right bold">${formatINR(e.amountPaise)}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  @page { size: A4; margin: 14mm 12mm 16mm 12mm; }
  body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #10243B; font-size: 11px; margin: 0; line-height: 1.38; }
  .header { border-bottom: 3px solid #0F4C81; padding-bottom: 10px; margin-bottom: 14px; }
  .top-meta { display: flex; justify-content: space-between; font-size: 10px; color: #36506C; margin-bottom: 4px; font-weight: 600; }
  .brand { text-align: center; }
  .brand h1 { margin: 2px 0; font-size: 22px; color: #0F4C81; letter-spacing: 0.6px; text-transform: uppercase; }
  .brand .sub { font-size: 11px; color: #36506C; font-weight: 600; }
  .brand .addr { font-size: 11px; color: #10243B; font-weight: 700; margin-top: 2px; }
  .doc-pill { display: inline-block; margin-top: 6px; padding: 3px 14px; background: #0F4C81; color: #FFFFFF; font-size: 10px; font-weight: 700; border-radius: 12px; letter-spacing: 0.8px; }
  .section { margin-bottom: 12px; page-break-inside: avoid; }
  .section-title { background: #EBF2FA; border-left: 4px solid #0F4C81; padding: 5px 10px; font-weight: 700; color: #0F4C81; font-size: 11px; text-transform: uppercase; margin-bottom: 6px; }
  .grid-2 { display: table; width: 100%; border-collapse: collapse; }
  .grid-2 .cell { display: table-cell; width: 50%; padding: 3px 8px; vertical-align: top; border: 1px solid #D8E3EE; }
  .label { font-size: 9px; color: #5A7089; text-transform: uppercase; font-weight: 700; }
  .val { font-size: 11.5px; color: #10243B; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #0F4C81; color: #FFFFFF; padding: 6px 6px; font-size: 10px; text-align: left; border: 1px solid #0F4C81; }
  td { padding: 5px 6px; border: 1px solid #D8E3EE; font-size: 10.5px; }
  tr:nth-child(even) td { background: #F8FBFF; }
  .center { text-align: center; }
  .right { text-align: right; }
  .bold { font-weight: 700; }
  .total-row td { background: #EBF2FA !important; font-weight: 700; border-top: 2px solid #0F4C81; }
  .grand-row td { background: #0F4C81 !important; color: #FFFFFF !important; font-weight: 700; font-size: 12px; }
  .badge { font-size: 8px; padding: 1px 4px; background: #FEF3E2; color: #B4690E; border: 1px solid #B4690E; border-radius: 3px; font-weight: 700; }
  .footer-sign { margin-top: 24px; display: flex; justify-content: space-between; align-items: flex-end; page-break-inside: avoid; }
  .sign-box { text-align: center; width: 200px; }
  .sign-line { border-top: 1px solid #10243B; margin-top: 38px; padding-top: 4px; font-weight: 700; font-size: 10px; }
  .foot-note { margin-top: 14px; font-size: 9px; color: #6B7F94; text-align: center; border-top: 1px dashed #C7D6E6; padding-top: 6px; }
</style>
</head>
<body>
  <div class="header">
    <div class="top-meta">
      <span>GSTIN: ${escapeHtml(business.gstin || '-')}</span>
      <span>Mob: ${escapeHtml(business.contactPhone || '-')}</span>
    </div>
    <div class="brand">
      <h1>${escapeHtml(business.businessName)}</h1>
      <div class="sub">(${escapeHtml(business.businessSubtitle)})</div>
      <div class="addr">${escapeHtml(business.businessAddress)}</div>
      <div class="doc-pill">COMPLETE TRANSACTION STATEMENT &amp; BILL OF SUPPLY</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Section 1 — Bill Details</div>
    <div class="grid-2">
      <div class="cell"><div class="label">Bill Number</div><div class="val">${escapeHtml(bill.billNumber)}</div></div>
      <div class="cell"><div class="label">Bill Date</div><div class="val">${escapeHtml(formatDisplayDate(bill.billDate))}</div></div>
    </div>
    <div class="grid-2">
      <div class="cell"><div class="label">Customer Name (To)</div><div class="val">${escapeHtml(bill.customerNameSnapshot)}</div></div>
      <div class="cell"><div class="label">Vehicle Number</div><div class="val">${escapeHtml(bill.vehicleNumber)}</div></div>
    </div>
    <div class="grid-2">
      <div class="cell"><div class="label">Driver Name</div><div class="val">${escapeHtml(bill.driverName || '-')}</div></div>
      <div class="cell"><div class="label">Driver Mobile</div><div class="val">${escapeHtml(bill.driverMobile || '-')}</div></div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">Section 2 — Particulars</div>
    <table>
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
        ${itemRowsHtml || '<tr><td colspan="6" class="center">No particulars entered</td></tr>'}
        <tr class="total-row">
          <td colspan="3" class="right">TOTAL</td>
          <td class="right">${bill.totalBoxes}</td>
          <td></td>
          <td class="right">${bill.totalGrossWeight.toFixed(1)} kg</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Section 3 — Weight &amp; Amount Calculation</div>
    <table>
      <thead>
        <tr>
          <th>Particulars</th>
          <th class="right">Gross Wt</th>
          <th class="right">Ded %</th>
          <th class="right">Ded Wt</th>
          <th class="right">Net Wt</th>
          <th class="right">Rate</th>
          <th class="right">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${calcRowsHtml || '<tr><td colspan="7" class="center">Calculation pending</td></tr>'}
        <tr class="total-row">
          <td>TOTAL</td>
          <td class="right">${bill.totalGrossWeight.toFixed(1)} kg</td>
          <td></td>
          <td class="right">${bill.totalDeductionWeight.toFixed(1)} kg</td>
          <td class="right">${bill.totalNetWeight.toFixed(1)} kg</td>
          <td></td>
          <td class="right">${formatINR(bill.productAmountPaise)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Section 4 — Expense Breakdown</div>
    <table>
      <thead>
        <tr>
          <th style="width:32%;">Expense</th>
          <th>Calculation / Notes</th>
          <th class="right" style="width:22%;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${expenseRowsHtml || '<tr><td colspan="3" class="center">No expenses recorded</td></tr>'}
        <tr class="total-row">
          <td colspan="2" class="right">TOTAL EXPENSES</td>
          <td class="right">${formatINR(bill.totalExpensesPaise)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Section 5 — Financial Summary</div>
    <table>
      <tbody>
        <tr><td>Total Gross Weight</td><td class="right bold">${bill.totalGrossWeight.toFixed(1)} kg</td></tr>
        <tr><td>Total Deduction Weight</td><td class="right bold">${bill.totalDeductionWeight.toFixed(1)} kg</td></tr>
        <tr><td>Total Net Weight</td><td class="right bold">${bill.totalNetWeight.toFixed(1)} kg</td></tr>
        <tr><td>Product Amount</td><td class="right bold">${formatINR(bill.productAmountPaise)}</td></tr>
        <tr><td>Total Expenses (${escapeHtml(treatmentLabel(bill.expenseTreatment))})</td><td class="right bold">${formatINR(bill.totalExpensesPaise)}</td></tr>
        <tr class="grand-row"><td>TOTAL TRANSACTION AMOUNT</td><td class="right">${formatINR(bill.finalTransactionAmountPaise)}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Section 6 — Account Details</div>
    <table>
      <tbody>
        <tr><td>Today's Total Amount</td><td class="right bold">${formatINR(accountSummary.billAmountPaise || bill.finalTransactionAmountPaise)}</td></tr>
        <tr><td>Previous Balance (O.B)</td><td class="right bold">${formatINR(accountSummary.openingBalancePaise)}</td></tr>
        <tr class="total-row"><td>TOTAL BALANCE</td><td class="right">${formatINR(accountSummary.openingBalancePaise + (accountSummary.billAmountPaise || bill.finalTransactionAmountPaise))}</td></tr>
        <tr><td>Amount Received Today</td><td class="right bold">${formatINR(accountSummary.paymentsReceivedPaise)}</td></tr>
        <tr><td><strong>Remaining Balance</strong></td><td class="right bold">${formatINR(accountSummary.openingBalancePaise + (accountSummary.billAmountPaise || bill.finalTransactionAmountPaise) - accountSummary.paymentsReceivedPaise)}</td></tr>
        <tr><td>Additional Interest / Adjustments</td><td class="right bold">${formatINR(accountSummary.interestAndAdjustmentsPaise)}</td></tr>
        <tr class="grand-row"><td>FINAL BALANCE (CARRY FORWARD)</td><td class="right" style="font-size:12px;">${formatINR(accountSummary.closingBalancePaise)}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="footer-sign">
    <div>
      <div><strong>Bill Date:</strong> ${escapeHtml(formatDisplayDate(bill.billDate))}</div>
      <div><strong>Status:</strong> ${escapeHtml(bill.status.replace('_', ' ').toUpperCase())}</div>
    </div>
    <div class="sign-box">
      <div class="sign-line">For ${escapeHtml(business.businessName)}</div>
      <div style="font-size:9px; color:#5A7089;">Authorized Signatory</div>
    </div>
  </div>

  <div class="foot-note">
    Generated by ${escapeHtml(business.appName)} on ${escapeHtml(generatedOn)} · Computer generated statement
  </div>
</body>
</html>`;
}

export async function generateTransactionPdf(data: FullTransactionPayload): Promise<string> {
  const html = buildCompleteTransactionHTML(data);
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  const safeNum = data.bill.billNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
  const dest = `${FileSystem.cacheDirectory}MKFisheries_Bill_${safeNum}.pdf`;
  try {
    await FileSystem.deleteAsync(dest, { idempotent: true });
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  } catch {
    return uri;
  }
}

export async function shareTransactionPdf(data: FullTransactionPayload): Promise<string> {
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
  await Print.printAsync({ html });
}

export function buildShortTextSummary(data: FullTransactionPayload): string {
  const { bill, accountSummary, business } = data;
  return [
    `*${business.businessName}*`,
    `Bill #${bill.billNumber} | ${formatDisplayDate(bill.billDate)}`,
    `To: ${bill.customerNameSnapshot}`,
    `Vehicle: ${bill.vehicleNumber}`,
    `Gross Wt: ${bill.totalGrossWeight.toFixed(1)} kg | Net Wt: ${bill.totalNetWeight.toFixed(1)} kg`,
    `Product Amt: ${formatINR(bill.productAmountPaise)}`,
    `Expenses: ${formatINR(bill.totalExpensesPaise)}`,
    `Today's Total: ${formatINR(accountSummary.billAmountPaise || bill.finalTransactionAmountPaise)}`,
    `Previous Balance (O.B): ${formatINR(accountSummary.openingBalancePaise)}`,
    `*Total Balance: ${formatINR(accountSummary.openingBalancePaise + (accountSummary.billAmountPaise || bill.finalTransactionAmountPaise))}*`,
    `Amount Received Today: ${formatINR(accountSummary.paymentsReceivedPaise)}`,
    `Remaining Balance: ${formatINR(accountSummary.openingBalancePaise + (accountSummary.billAmountPaise || bill.finalTransactionAmountPaise) - accountSummary.paymentsReceivedPaise)}`,
    `Additional Interest: ${formatINR(accountSummary.interestAndAdjustmentsPaise)}`,
    `*Final Balance: ${formatINR(accountSummary.closingBalancePaise)}*`,
  ].join('\n');
}

export async function shareViaWhatsAppText(data: FullTransactionPayload): Promise<void> {
  const text = encodeURIComponent(buildShortTextSummary(data));
  const url = `https://wa.me/?text=${text}`;
  await Linking.openURL(url);
}

/**
 * Generates an Excel-friendly CSV (UTF-8 with BOM so ₹ renders properly in Excel) and shares it.
 */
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
  const fileUri = `${FileSystem.cacheDirectory}MKFisheries_Report_${safeLabel}.csv`;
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
    body { font-family: Arial, sans-serif; font-size: 11px; color: #10243B; }
    h1 { color: #0F4C81; margin: 0 0 4px 0; }
    .cards { display: flex; justify-content: space-between; margin: 14px 0; }
    .card { border: 1px solid #D8E3EE; border-radius: 8px; padding: 8px 12px; width: 22%; background: #F8FBFF; }
    .lbl { font-size: 9px; color: #5A7089; text-transform: uppercase; font-weight: 700; }
    .val { font-size: 14px; font-weight: 700; color: #0F4C81; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th { background: #0F4C81; color: #fff; padding: 6px; text-align: left; font-size: 10px; }
    td { border: 1px solid #D8E3EE; padding: 5px 6px; font-size: 10px; }
    .right { text-align: right; } .center { text-align: center; } .bold { font-weight: 700; }
  </style></head><body>
    <h1>${escapeHtml(businessName)} — ${escapeHtml(report.period.toUpperCase())} REPORT</h1>
    <div><strong>Period:</strong> ${escapeHtml(report.label)}</div>
    <div class="cards">
      <div class="card"><div class="lbl">Bills</div><div class="val">${report.totals.billCount}</div></div>
      <div class="card"><div class="lbl">Net Weight</div><div class="val">${report.totals.totalNetWeight.toFixed(1)} kg</div></div>
      <div class="card"><div class="lbl">Transaction Amt</div><div class="val">${formatINR(report.totals.transactionAmountPaise)}</div></div>
      <div class="card"><div class="lbl">Payments Recd</div><div class="val">${formatINR(report.totals.paymentsReceivedPaise)}</div></div>
    </div>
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
  const uri = `${FileSystem.cacheDirectory}MKFisheries_Backup_${stamp}.json`;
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

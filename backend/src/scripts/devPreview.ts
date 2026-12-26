import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { AccountLedger, Bill, BillItem, Calculation, Customer, Expense, Payment, User } from '../models';
import { getOrCreateSettings } from '../services/settingsService';
import { calculateBillRow, applyExpenseTreatment } from '../utils/calculation';
import { toPaise } from '../utils/currency';
import { rebuildCustomerLedger } from '../services/ledgerService';

/**
 * Local preview runner ONLY (uses mongodb-memory-server when no external MongoDB is installed).
 * Data resets when this process stops. For persistent data, configure MONGODB_URI and run `npm run dev`.
 */
async function startPreview() {
  console.log('Starting temporary in-memory MongoDB for local testing...');
  const mongod = await MongoMemoryServer.create({
    binary: {
      arch: process.arch === 'arm64' && process.platform === 'win32' ? 'x64' : process.arch,
      version: '7.0.14',
    },
  });
  const uri = mongod.getUri();

  await connectDB(uri);
  const settings = await getOrCreateSettings();

  // Seed admin user (never hardcoded in app logic)
  const adminPasswordHash = await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 10);
  const admin = await User.create({
    name: 'M.K. Admin',
    email: env.SEED_ADMIN_EMAIL.toLowerCase(),
    phone: env.SEED_ADMIN_PHONE,
    passwordHash: adminPasswordHash,
    role: 'admin',
    isActive: true,
  });

  // Seed one sample customer & finalized bill using the user's test sheet values so Dashboard/Ledger/PDF can be inspected immediately
  const sampleCustomer = await Customer.create({
    name: 'Sam (Sample Test)',
    phone: '9876543210',
    address: 'Karwar',
    openingBalancePaise: toPaise(5905073),
    openingBalanceDate: new Date('2026-12-01'),
    currentBalancePaise: toPaise(5905073),
    createdBy: admin._id,
  });

  await AccountLedger.create({
    customerId: sampleCustomer._id,
    entryDate: new Date('2026-12-01'),
    entryType: 'opening',
    description: 'Opening Balance',
    debitPaise: toPaise(5905073),
    creditPaise: 0,
    balanceAfterPaise: toPaise(5905073),
    sequence: 1,
    createdBy: admin._id,
  });

  const billDate = new Date();
  const sampleBill = await Bill.create({
    billNumber: '34',
    billDate,
    customerId: sampleCustomer._id,
    customerNameSnapshot: sampleCustomer.name,
    vehicleNumber: 'KA30A7214',
    driverName: 'Sample Driver',
    driverMobile: '9000000001',
    totalBoxes: 80,
    totalGrossWeight: 3571.0,
    expenseTreatment: 'add',
    status: 'finalized',
    finalizedAt: billDate,
    finalizedBy: admin._id,
    createdBy: admin._id,
    updatedBy: admin._id,
  });

  const items = await BillItem.insertMany([
    { billId: sampleBill._id, serialNumber: 1, particulars: '3-5 kg', boxes: 73, totalWeight: 3256.4, isManualTotalWeight: true },
    { billId: sampleBill._id, serialNumber: 2, particulars: '1 kg', boxes: 6, totalWeight: 289.1, isManualTotalWeight: true },
    { billId: sampleBill._id, serialNumber: 3, particulars: '½ kg', boxes: 1, totalWeight: 25.5, isManualTotalWeight: true },
  ]);

  const calcInputs = [
    { item: items[0], rate: 525 },
    { item: items[1], rate: 475 },
    { item: items[2], rate: 350 },
  ];

  const calcRows = calcInputs.map(({ item, rate }, idx) => {
    const c = calculateBillRow({
      grossWeight: item.totalWeight,
      deductionPercent: 5,
      ratePaise: toPaise(rate),
      weightPrecision: 1,
      weightRoundingMode: 'ceil',
      amountRoundingMode: 'floor',
    });
    return { billItemId: item._id, serialNumber: idx + 1, particulars: item.particulars, ...c };
  });

  const productAmountPaise = calcRows.reduce((s, r) => s + r.amountPaise, 0);
  const totalDed = Number(calcRows.reduce((s, r) => s + r.deductionWeight, 0).toFixed(1));
  const totalNet = Number(calcRows.reduce((s, r) => s + r.netWeight, 0).toFixed(1));

  await Calculation.create({
    billId: sampleBill._id,
    defaultDeductionPercent: 5,
    weightPrecision: 1,
    weightRoundingMode: 'ceil',
    amountRoundingMode: 'floor',
    rows: calcRows,
    totalGrossWeight: 3571.0,
    totalDeductionWeight: totalDed,
    totalNetWeight: totalNet,
    totalProductAmountPaise: productAmountPaise,
    updatedBy: admin._id,
  });

  await Expense.insertMany([
    { billId: sampleBill._id, category: 'ice', name: 'Ice', quantity: 100, ratePaise: toPaise(80), amountPaise: toPaise(8000), isFixed: true, sortOrder: 1 },
    { billId: sampleBill._id, category: 'packing_boys', name: 'Packing Boys', quantity: 7, ratePaise: toPaise(1100), amountPaise: toPaise(7700), isFixed: true, sortOrder: 2 },
    { billId: sampleBill._id, category: 'gumasta', name: 'Gumasta', amountPaise: toPaise(1500), description: 'Manual', isFixed: true, sortOrder: 3 },
    { billId: sampleBill._id, category: 'vehicle', name: 'Vehicle', amountPaise: 0, description: 'Manual', isFixed: true, sortOrder: 4 },
  ]);

  const totalExpensesPaise = toPaise(17200);
  const finalTxnPaise = applyExpenseTreatment(productAmountPaise, totalExpensesPaise, 'add');

  sampleBill.totalDeductionWeight = totalDed;
  sampleBill.totalNetWeight = totalNet;
  sampleBill.productAmountPaise = productAmountPaise;
  sampleBill.totalExpensesPaise = totalExpensesPaise;
  sampleBill.finalTransactionAmountPaise = finalTxnPaise;
  await sampleBill.save();

  await AccountLedger.create({
    customerId: sampleCustomer._id,
    entryDate: billDate,
    entryType: 'bill',
    billId: sampleBill._id,
    description: `Bill #${sampleBill.billNumber}`,
    debitPaise: finalTxnPaise,
    creditPaise: 0,
    balanceAfterPaise: 0,
    sequence: 2,
    createdBy: admin._id,
  });

  const samplePayment = await Payment.create({
    customerId: sampleCustomer._id,
    billId: sampleBill._id,
    paymentDate: billDate,
    amountPaise: toPaise(4300000),
    method: 'bank_transfer',
    referenceNumber: 'SBI + M.F A/c',
    description: 'Sample payment (25L SBI + 18L M.F)',
    recordedBy: admin._id,
  });

  await AccountLedger.create({
    customerId: sampleCustomer._id,
    entryDate: billDate,
    entryType: 'payment',
    paymentId: samplePayment._id,
    billId: sampleBill._id,
    description: 'Payment (BANK TRANSFER) · SBI + M.F A/c',
    debitPaise: 0,
    creditPaise: toPaise(4300000),
    balanceAfterPaise: 0,
    sequence: 3,
    createdBy: admin._id,
  });

  await AccountLedger.create({
    customerId: sampleCustomer._id,
    entryDate: billDate,
    entryType: 'interest',
    description: 'November month OD Interest',
    reason: 'Sample interest entry',
    debitPaise: toPaise(35000),
    creditPaise: 0,
    balanceAfterPaise: 0,
    sequence: 4,
    createdBy: admin._id,
  });

  sampleBill.paidAmountPaise = toPaise(4300000);
  sampleBill.paymentStatus = 'paid';
  await sampleBill.save();

  await rebuildCustomerLedger(sampleCustomer._id);

  settings.nextBillSequence = 35;
  await settings.save();

  const app = createApp();
  const server = app.listen(env.PORT, '0.0.0.0', () => {
    console.log('');
    console.log(`✅ PREVIEW BACKEND READY: http://localhost:${env.PORT}/api`);
    console.log(`🩺 Health check:         http://localhost:${env.PORT}/api/health`);
    console.log(`🔐 Test Login:           ${env.SEED_ADMIN_EMAIL}  (or ${env.SEED_ADMIN_PHONE})`);
    console.log(`🔑 Test Password:        ${env.SEED_ADMIN_PASSWORD}`);
    console.log('⚠️  In-memory DB resets when stopped.');
    console.log('');
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDB();
      await mongod.stop();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

startPreview().catch((err) => {
  console.error('❌ Preview server failed:', err);
  process.exit(1);
});

import assert from 'node:assert/strict';
import {
  applyExpenseTreatment,
  calculateBillRow,
  calculateClosingBalance,
} from '../utils/calculation';
import { formatINRFromPaise, toPaise } from '../utils/currency';

/**
 * Verifies the calculation & ledger engine against real business test cases:
 * - Standard 5% deduction
 * - APARNA SEA FOODS Bill #4 (expenses DEDUCTED from product amount!)
 * - Handwritten ledger flow (Previous Balance, Amount Received, Interest, Carry Forward)
 */
function runTests() {
  console.log('Running APARNA SEA FOODS accounting verification...\n');

  // Test 1: Pure math check (1000 kg, 5%, ₹500)
  const basic = calculateBillRow({
    grossWeight: 1000,
    deductionPercent: 5,
    ratePaise: toPaise(500),
    weightPrecision: 1,
    weightRoundingMode: 'round',
    amountRoundingMode: 'floor',
  });
  assert.equal(basic.deductionWeight, 50);
  assert.equal(basic.netWeight, 950);
  assert.equal(basic.amountPaise, toPaise(475000));
  console.log('✅ Test 1 (1000 kg, 5%, ₹500):', formatINRFromPaise(basic.amountPaise));

  // Test 2: APARNA SEA FOODS Bill #4 — exact uploaded screenshot values with DEDUCT mode
  const aparnaRow = calculateBillRow({
    grossWeight: 25000,
    deductionPercent: 5,
    ratePaise: toPaise(525),
    weightPrecision: 1,
    weightRoundingMode: 'round',
    amountRoundingMode: 'floor',
  });
  assert.equal(aparnaRow.netWeight, 23750);
  assert.equal(aparnaRow.amountPaise, toPaise(12468750));

  const bill4Expenses = toPaise(8000 + 1100 + 1500 + 1000); // Ice + Packing Boys + Gumasta + Diesel
  assert.equal(bill4Expenses, toPaise(11600));

  const bill4FinalDeduct = applyExpenseTreatment(aparnaRow.amountPaise, bill4Expenses, 'deduct');
  assert.equal(bill4FinalDeduct, toPaise(12457150));

  const totalBalance = toPaise(-2596850) + bill4FinalDeduct;
  assert.equal(totalBalance, toPaise(9860300));

  const remainingBalance = totalBalance - toPaise(98000000);
  assert.equal(remainingBalance, toPaise(-88139700));
  console.log(
    '✅ Test 2 (Bill #4 DEDUCT expenses): Product',
    formatINRFromPaise(aparnaRow.amountPaise),
    '− Expenses',
    formatINRFromPaise(bill4Expenses),
    '=',
    formatINRFromPaise(bill4FinalDeduct),
    '| Final Balance:',
    formatINRFromPaise(remainingBalance)
  );

  // Test 3: Add & Separate modes still work cleanly when user chooses them
  const p1 = calculateBillRow({
    grossWeight: 3256.4,
    deductionPercent: 5,
    ratePaise: toPaise(525),
    weightPrecision: 1,
    weightRoundingMode: 'ceil',
    amountRoundingMode: 'floor',
  });
  const p2 = calculateBillRow({
    grossWeight: 289.1,
    deductionPercent: 5,
    ratePaise: toPaise(475),
    weightPrecision: 1,
    weightRoundingMode: 'ceil',
    amountRoundingMode: 'floor',
  });
  const p3 = calculateBillRow({
    grossWeight: 25.5,
    deductionPercent: 5,
    ratePaise: toPaise(350),
    weightPrecision: 1,
    weightRoundingMode: 'ceil',
    amountRoundingMode: 'floor',
  });
  const productTotalPaise = p1.amountPaise + p2.amountPaise + p3.amountPaise;
  assert.equal(productTotalPaise, toPaise(1763127));
  const totalExpensesPaise = toPaise(8000 + 7700 + 1500);
  assert.equal(applyExpenseTreatment(productTotalPaise, totalExpensesPaise, 'add'), toPaise(1780327));
  assert.equal(applyExpenseTreatment(productTotalPaise, totalExpensesPaise, 'deduct'), toPaise(1745927));
  assert.equal(applyExpenseTreatment(productTotalPaise, totalExpensesPaise, 'separate'), toPaise(1763127));
  console.log('✅ Test 3 (Add / Deduct / Separate modes all verified)');

  // Test 4: Customer Ledger Closing Balance + Additional Interest
  const beforeInterest = calculateClosingBalance({
    openingBalancePaise: toPaise(5905073),
    transactionAmountPaise: toPaise(1780327),
    interestAndAdjustmentsPaise: 0,
    paymentsReceivedPaise: toPaise(4300000),
  });
  assert.equal(beforeInterest, toPaise(3385400));

  const afterInterest = calculateClosingBalance({
    openingBalancePaise: beforeInterest,
    transactionAmountPaise: 0,
    interestAndAdjustmentsPaise: toPaise(35000),
    paymentsReceivedPaise: 0,
  });
  assert.equal(afterInterest, toPaise(3420400));
  console.log(
    '✅ Test 4 (Ledger balance + interest):',
    formatINRFromPaise(beforeInterest),
    '->',
    formatINRFromPaise(afterInterest)
  );

  // Test 5: Manual net weight override flag
  const adjusted = calculateBillRow({
    grossWeight: 289.1,
    deductionPercent: 5,
    ratePaise: toPaise(475),
    manualNetWeight: 274.7,
    weightPrecision: 1,
    weightRoundingMode: 'round',
    amountRoundingMode: 'floor',
  });
  assert.equal(adjusted.isNetWeightAdjusted, true);
  assert.equal(adjusted.netWeight, 274.7);
  console.log('✅ Test 5 (Manual net weight override verified)');

  console.log('\n🎉 All accounting, deduction & ledger tests passed!');
}

runTests();

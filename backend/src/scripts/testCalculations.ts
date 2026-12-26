import assert from 'node:assert/strict';
import {
  applyExpenseTreatment,
  calculateBillRow,
  calculateClosingBalance,
} from '../utils/calculation';
import { formatINRFromPaise, toPaise } from '../utils/currency';

/**
 * Verifies the calculation & ledger engine against the exact sample handwritten
 * M.K. Fisheries sheet provided during requirements (without hardcoding these values anywhere in app logic).
 */
function runTests() {
  console.log('Running M.K. Fisheries calculation engine verification...\n');

  // Test 1: Pure math example from specification (1000 kg, 5%, ₹500)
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

  // Test 2: Handwritten Sheet 2 products (ceil net weight to 1 decimal + floor rupee amount matches exact sheet!)
  const p1 = calculateBillRow({
    grossWeight: 3256.4,
    deductionPercent: 5,
    ratePaise: toPaise(525),
    weightPrecision: 1,
    weightRoundingMode: 'ceil',
    amountRoundingMode: 'floor',
  });
  assert.equal(p1.netWeight, 3093.6);
  assert.equal(p1.amountPaise, toPaise(1624140));

  const p2 = calculateBillRow({
    grossWeight: 289.1,
    deductionPercent: 5,
    ratePaise: toPaise(475),
    weightPrecision: 1,
    weightRoundingMode: 'ceil',
    amountRoundingMode: 'floor',
  });
  assert.equal(p2.netWeight, 274.7);
  assert.equal(p2.amountPaise, toPaise(130482));

  const p3 = calculateBillRow({
    grossWeight: 25.5,
    deductionPercent: 5,
    ratePaise: toPaise(350),
    weightPrecision: 1,
    weightRoundingMode: 'ceil',
    amountRoundingMode: 'floor',
  });
  assert.equal(p3.netWeight, 24.3);
  assert.equal(p3.amountPaise, toPaise(8505));

  const productTotalPaise = p1.amountPaise + p2.amountPaise + p3.amountPaise;
  assert.equal(productTotalPaise, toPaise(1763127));
  console.log('✅ Test 2 (Products subtotal):', formatINRFromPaise(productTotalPaise));

  // Test 3: Manual net weight adjustment flag
  const adjusted = calculateBillRow({
    grossWeight: 289.1,
    deductionPercent: 5,
    ratePaise: toPaise(475),
    manualNetWeight: 274.7,
    weightPrecision: 1,
    weightRoundingMode: 'round',
    amountRoundingMode: 'floor',
  });
  assert.equal(adjusted.autoNetWeight, 274.6);
  assert.equal(adjusted.netWeight, 274.7);
  assert.equal(adjusted.isNetWeightAdjusted, true);
  assert.equal(adjusted.amountPaise, toPaise(130482));
  console.log('✅ Test 3 (Manual net weight override flag verified)');

  // Test 4: Expenses + Treatment modes
  const icePaise = toPaise(100 * 80);
  const packingPaise = toPaise(7 * 1100);
  const gumastaPaise = toPaise(1500);
  const totalExpensesPaise = icePaise + packingPaise + gumastaPaise;
  assert.equal(totalExpensesPaise, toPaise(17200));

  const txnAdd = applyExpenseTreatment(productTotalPaise, totalExpensesPaise, 'add');
  const txnDeduct = applyExpenseTreatment(productTotalPaise, totalExpensesPaise, 'deduct');
  const txnSeparate = applyExpenseTreatment(productTotalPaise, totalExpensesPaise, 'separate');
  assert.equal(txnAdd, toPaise(1780327));
  assert.equal(txnDeduct, toPaise(1745927));
  assert.equal(txnSeparate, toPaise(1763127));
  console.log('✅ Test 4 (Expense treatment ADD -> exact sheet total):', formatINRFromPaise(txnAdd));

  // Test 5: Customer Ledger Closing Balance + OD Interest
  const beforeInterest = calculateClosingBalance({
    openingBalancePaise: toPaise(5905073),
    transactionAmountPaise: txnAdd,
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
  console.log('✅ Test 5 (Ledger balance before/after interest):', formatINRFromPaise(beforeInterest), '->', formatINRFromPaise(afterInterest));

  console.log('\n🎉 All calculation & ledger checks passed!');
}

runTests();

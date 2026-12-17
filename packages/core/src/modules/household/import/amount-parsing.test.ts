// ------------------------------
// amount-parsing.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { MAX_MONEY_CENTS, money, moneyToDecimalString } from '../../../domain/money.js';
import { applyMoneyOutSign, debitCreditAmount, parseAmountCell } from './amount-parsing.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';
import { MONEY_OUT_SIGN } from './provider-profile.js';

describe('parseAmountCell', () => {
  describe('plainDecimal', () => {
    it('returnsCents', () => {
      expect(parseAmountCell('-12.5')).toEqual({ ok: true, value: -1250 });
    });
  });

  describe('dollarSignAndThousands', () => {
    it('returnsCents', () => {
      expect(parseAmountCell(' $1,234,567.89 ')).toEqual({ ok: true, value: 123456789 });
    });
  });

  describe('signBeforeDollarSign', () => {
    it('returnsNegative', () => {
      expect(parseAmountCell('-$3.00')).toEqual({ ok: true, value: -300 });
    });
  });

  describe('signAfterDollarSign', () => {
    it('returnsNegative', () => {
      expect(parseAmountCell('$-3.00')).toEqual({ ok: true, value: -300 });
    });
  });

  describe('brackets', () => {
    it('returnsNegative', () => {
      expect(parseAmountCell('($7.25)')).toEqual({ ok: true, value: -725 });
    });
  });

  describe('emptyInput', () => {
    it('returnsNull', () => {
      expect(parseAmountCell('  ')).toEqual({ ok: true, value: null });
    });
  });

  describe('threeDecimals', () => {
    it('returnsTooManyDecimals', () => {
      expect(parseAmountCell('1.005')).toEqual({
        ok: false,
        error: IMPORT_FAILURE_CODE.tooManyDecimals,
      });
    });
  });

  describe('misplacedThousandsComma', () => {
    it('returnsBadAmount', () => {
      expect(parseAmountCell('12,34.00')).toEqual({
        ok: false,
        error: IMPORT_FAILURE_CODE.badAmount,
      });
    });
  });

  describe('decimalComma', () => {
    it('returnsBadAmount', () => {
      expect(parseAmountCell('4,50')).toEqual({ ok: false, error: IMPORT_FAILURE_CODE.badAmount });
    });
  });

  describe('signInsideBrackets', () => {
    it('returnsBadAmount', () => {
      expect(parseAmountCell('(-5.00)')).toEqual({
        ok: false,
        error: IMPORT_FAILURE_CODE.badAmount,
      });
    });
  });

  describe('doubleSign', () => {
    it('returnsBadAmount', () => {
      expect(parseAmountCell('--5')).toEqual({ ok: false, error: IMPORT_FAILURE_CODE.badAmount });
    });
  });

  describe('text', () => {
    it('returnsBadAmount', () => {
      expect(parseAmountCell('n/a')).toEqual({ ok: false, error: IMPORT_FAILURE_CODE.badAmount });
    });
  });

  describe('anyAmount', () => {
    it('roundTripsFromItsDecimalText', () => {
      fc.assert(
        fc.property(fc.integer({ min: -MAX_MONEY_CENTS, max: MAX_MONEY_CENTS }), (cents) => {
          const value = money(cents);
          expect(parseAmountCell(moneyToDecimalString(value))).toEqual({ ok: true, value });
        }),
      );
    });
  });
});

describe('applyMoneyOutSign', () => {
  describe('negativeMeansOut', () => {
    it('keepsTheSign', () => {
      expect(applyMoneyOutSign(money(-450), MONEY_OUT_SIGN.negative)).toBe(-450);
    });
  });

  describe('positiveMeansOut', () => {
    it('flipsTheSign', () => {
      expect(applyMoneyOutSign(money(450), MONEY_OUT_SIGN.positive)).toBe(-450);
    });
  });
});

describe('debitCreditAmount', () => {
  describe('debitOnly', () => {
    it('returnsMoneyOutAsNegative', () => {
      expect(debitCreditAmount(money(2510), null)).toBe(-2510);
    });
  });

  describe('creditOnly', () => {
    it('returnsMoneyInAsPositive', () => {
      expect(debitCreditAmount(null, money(500))).toBe(500);
    });
  });

  describe('debitWrittenNegative', () => {
    it('ignoresTheWrittenSign', () => {
      expect(debitCreditAmount(money(-2510), null)).toBe(-2510);
    });
  });

  describe('bothEmpty', () => {
    it('returnsNull', () => {
      expect(debitCreditAmount(null, null)).toBeNull();
    });
  });
});

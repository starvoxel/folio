# Plan: Numbers beyond cents

| Field       | Value              |
| ----------- | ------------------ |
| Status      | Approved           |
| Approved by | Jeremy, 2026-12-18 |
| Created     | 2026-12-18         |

## Goal

Give the Investments and Retirement modules (PRD "Later") the numeric types they need without weakening `Money`. `Money` (AD-7) is a safe integer count of cents with add, subtract, negate and sum only. Investments need sub-cent unit prices, fractional units and money multiplied by a rate or a quantity; the retirement calculator needs percentages, decimals and powers with non-integer exponents. None of these fits integer cents, and without a plan each module would invent its own float arithmetic, which AD-7 and risk R8 exist to prevent.

## What the current model can and cannot do

| Need                                              | Today                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------- |
| Balances, transactions, entry values at close     | Exact; nothing changes. No file migration is needed                       |
| Unit price with more than two decimals            | No type; `parseMoney` rejects more than two decimals                      |
| Fractional units held                             | No type                                                                   |
| Amount × rate, amount × quantity, amount ÷ n      | No helper. `money()` throws on a fraction, and nothing names how to round |
| Splitting an amount so the parts sum to the whole | No helper                                                                 |
| Rates (return, inflation, fees, withdrawal rate)  | No type; a typed `0.045` stored as a JSON number is not exact             |
| `(1 + r) ** n`, periodic from annual rates        | Cannot be exact in any decimal type when `n` is not an integer            |
| Guard against float arithmetic on `Money`         | Lint bans `parseFloat` and `Date` only; `money * 1.05` compiles           |

## Scope

- In: a decimal library wrapped in one module we own; `Rate`, `Quantity` and `UnitPrice` built on it; multiply, divide and allocate for `Money` with a named rounding rule; projection maths (powers, `exp`, `ln`) with one rounding boundary back to `Money`; lint and boundary guards; AD-7, the currency constraint and R8 updated.
- Out: the Investments and Retirement modules themselves (each gets its own PRD and plan); tax rules (TFSA, RRSP and FHSA room); more than one currency (Not planned); changing how `Money` is stored.

## Approach

`Money` stays whole cents; everything beyond cents uses a decimal library (Decisions 1). The comparison is in [decimal-library-comparison.md](../knowledge/research/decimal-library-comparison.md). Affected arc42 sections: 02 (currency constraint, dependencies), 09_01 (AD-7), 09_08 (module boundaries), 11 (R8, R9).

1. _One wrapper module owns the library._ `packages/core/src/domain/decimal.ts` is the only file that imports it. It builds a private configured instance (decimal.js: `Decimal.clone`, never the global `Decimal.set`), so no other code or dependency can change precision or rounding underneath us. Nothing outside the wrapper sees the library's type.
2. _Branded types on top._ `Rate`, `Quantity` and `UnitPrice` are branded wrapper values with parse, format and schemas. Inputs are strings only, never JS numbers, using the same strict grammar as `parseMoney`.
3. _Stored as decimal strings_ (`"0.045"`, `"12.345678"`), written with fixed notation, never exponent form. A string is exact, readable in the file, and lets a scale grow later without a migration. `Money` keeps its integer form.
4. _Every way back to `Money` names its rounding mode._ `multiplyMoney`, `divideMoney` and the projection-to-money conversion take the mode as an argument; no helper hides a default.
5. _Allocation is a primitive._ `allocateMoney(total, weights)` splits by largest remainder so the parts always sum to the total. A holdings total is each holding's `quantity × price` rounded once, then summed, so a total always equals its displayed rows.
6. _Projections are estimates and are never stored._ Compounding with non-integer exponents is approximate even in a decimal library, just to more digits. Projection results are a branded `Estimate`; inputs are stored and outputs recomputed, as transfer suggestions already are. The only way from an `Estimate` to `Money` is `estimateToMoney(value, mode)`.
7. _Rate conventions are named, not assumed._ Annual-to-periodic conversion, nominal versus effective, and real versus nominal (inflation) are named helpers, never inline formulas.
8. _Guards._ A dependency-cruiser rule allows the library to be imported only by the wrapper. A type-aware rule in the `folio` lint plugin rejects `+ - * / ** %` on any branded numeric type outside its helper file, which also closes today's `money * 1.05` gap. Each rule gets a fixture violation, per AD-14.

## Milestones

Depends on nothing outstanding; it must finish before the Investments or Retirement plan starts. All milestones are pure `core` code.

### 1. Library, wrapper and exact types

- Does: the dependency added and its licence recorded; the wrapper with a private configured instance; `Rate`, `Quantity`, `UnitPrice` with parse, format and schemas; `multiplyMoney`, `divideMoney`, `allocateMoney`; AD-7 rewritten.
- Acceptance criteria: no JS number reaches the library; parse then format round-trips at every scale; allocation always sums to the total and differs from an exact share by under a cent; overflow back into `Money` throws as `Money` does; changing the library's global config in a test does not change any wrapper result; a percent typed as `4.5` is stored as the rate `0.045`.
- Verified by: unit tests and fast-check properties.

### 2. Guards

- Does: the import boundary on the library, the lint rule on branded arithmetic, a fixture violation for each.
- Acceptance criteria: each fixture fails its rule; the current codebase passes with no exceptions added.
- Verified by: the architecture tests in CI.

### 3. Projections

- Does: `Estimate`, `estimateToMoney`, compound growth, annual-to-periodic rate conversion, future value of a series of contributions, inflation adjustment.
- Acceptance criteria: results match the closed-form annuity formulas and a set of worked examples to the cent over 50 years of monthly steps; a 50-year monthly projection runs within a stated time budget; a failure inside `exp` or `ln` leaves the wrapper's precision and rounding unchanged.
- Verified by: unit tests and fast-check properties against the closed forms.

## Requirements

- Security: the parsers bound input length before calling the library, so a hostile CSV cell cannot cost unbounded time or memory, and reject exponent notation, separators and symbols as `parseMoney` does. The dependency goes through the existing supply-chain checks (licence list, minimum release age, no install scripts).
- Logging: none of these helpers log. Callers keep the existing rule: logs carry counts and outcomes, never amounts, rates or quantities.

## Risks

- decimal.js has one maintainer and no release since July 2025. Mitigation: the wrapper is the only importer, so a swap touches one file; its behaviour is pinned by our own tests.
- decimal.js changes its instance's settings during `ln` and `exp` without restoring them on error (an open upstream issue). Mitigation: the wrapper restores the settings itself, and milestone 3 tests it.
- Size for a later web build: decimal.js is 12.8 KB gzipped against 5.5 KB for decimal.js-light (measured). Accepted: the 7 KB difference is small beside the UI bundle, and light truncates `+ - * /` instead of rounding and has had no release since 2020. If the web size check finds it matters, light is a one-file swap in the wrapper.

## Decisions

1. `Money` stays whole cents; a decimal library handles everything beyond cents, after research (Jeremy, 2026-12-18).
2. The library is decimal.js, over decimal.js-light: maintained, rounds every operation, and rounds `exp` and `ln` correctly; the 7 KB gzipped difference was judged small for the web build (Jeremy, 2026-12-18). It is installed in milestone 1.
3. Rounding to cents is half-up, ties away from zero (decimal.js `ROUND_HALF_UP`), at every boundary back to `Money`. It matches CRA's GST/HST rounding and spreadsheet `ROUND`; half-even's benefit is small when each value is rounded once, and projection results almost never land on a tie. Jeremy asked for what planning software usually does; the evidence is in [rounding-and-decimal-scales.md](../knowledge/research/rounding-and-decimal-scales.md) (2026-12-18). The helpers still take the mode as an argument.
4. Scales: `Quantity` 6 decimals, `UnitPrice` 6, `Rate` 8 (stored as a fraction, so 4.125% is `0.04125`). These are the most decimals accepted; values are stored as strings, so a scale can grow later without a migration. Taken from the same brief at Jeremy's request for the usual standards; a real statement can still raise them before milestone 1.
5. `Estimate` lives in the shared core's `domain/`, beside the other numeric types (Jeremy, 2026-12-18).

## Open questions

None.

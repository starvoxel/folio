# Plan: Numbers beyond cents

| Field       | Value      |
| ----------- | ---------- |
| Status      | Draft      |
| Approved by | Pending    |
| Created     | 2026-12-18 |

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

- In: exact fixed-point types for rates, quantities and unit prices; multiply, divide and allocate for `Money` with a named rounding rule; a separate approximate type for projections with one rounding boundary back to `Money`; lint and boundary guards; AD-7 and R8 updated.
- Out: the Investments and Retirement modules themselves (each gets its own PRD and plan); tax rules (TFSA, RRSP and FHSA room); more than one currency (Not planned); changing how `Money` is stored.

## Approach

Two tiers, kept apart by type and by import boundary. Affected arc42 sections: 02 (currency constraint), 09_01 (AD-7), 09_08 (module boundaries), 11 (R8).

1. _Ledger tier: exact._ Anything recorded, stored or summed into a locked month. `Money` stays as it is. New branded types beside it in `packages/core/src/domain/`: `Rate`, `Quantity` and `UnitPrice`, each a fixed-scale decimal. Arithmetic runs on `bigint` internally so intermediate products never pass a safe integer, and only the result is checked back into range. Every operation that can produce a fraction of a cent takes a rounding mode argument; there is no default hidden in a helper.
2. _New types are stored as decimal strings_ (`"0.045"`, `"12.345678"`), parsed by the same strict grammar as `parseMoney` with a per-type scale. A string is exact, readable in the file, and lets a scale grow later without a migration. `Money` keeps its integer form.
3. _Allocation is a primitive._ `allocateMoney(total, weights)` splits by largest remainder so the parts always sum to the total. Holdings value is each holding's `quantity × price` rounded once, then summed, so a total always equals its displayed rows.
4. _Projection tier: approximate, on purpose._ Compounding with non-integer exponents is not exact in any decimal representation, and a 40-year monthly projection is an estimate whose error (about 1e-13 relative in a double) is far below a cent. So projections use a branded `Estimate` (a `number` of cents) with plain `**`, `Math.exp` and `Math.log`. `Money` and `Rate` convert into `Estimate` freely; the only way back is `estimateToMoney(value, mode)`. An `Estimate` is never stored: inputs are stored, outputs are recomputed, as transfer suggestions already are.
5. _Guards._ A type-aware rule in the `folio` lint plugin rejects `+ - * / ** %` on any branded numeric type outside its own helper file. Ledger code may not use `**` or `Math.pow`. A dependency-cruiser rule stops ledger code importing the projection helpers. Each rule gets a fixture violation, per AD-14.
6. _Rate conventions are named, not assumed._ Annual-to-periodic conversion, nominal versus effective, and real versus nominal (inflation) are explicit helper names in the projection tier, never inline formulas.

## Milestones

Depends on nothing outstanding; it must finish before the Investments or Retirement plan starts. All milestones are pure `core` code.

### 1. Exact decimal types

- Does: the internal fixed-point helper; `Rate`, `Quantity`, `UnitPrice` with parse, format and schemas; `multiplyMoney`, `divideMoney`, `allocateMoney`; the rounding modes; AD-7 rewritten for both tiers.
- Acceptance criteria: no helper goes through a float; parse then format round-trips at every scale; allocation always sums to the total and differs from an exact share by under a cent; overflow throws as `Money` does; a percent typed as `4.5` is stored as the rate `0.045` with no float in between.
- Verified by: unit tests and fast-check properties.

### 2. Guards

- Does: the lint rule on branded arithmetic, the `**` ban in ledger code, the dependency-cruiser boundary, a fixture violation for each.
- Acceptance criteria: each fixture fails its rule; the current codebase passes with no exceptions added.
- Verified by: the architecture tests in CI.

### 3. Projection tier

- Does: `Estimate`, `estimateToMoney`, compound growth, annual-to-periodic rate conversion, future value of a series of contributions, inflation adjustment.
- Acceptance criteria: results match the closed-form annuity formulas and a set of worked examples to within a cent over 50 years of monthly steps; the same inputs give the same output on every run.
- Verified by: unit tests and fast-check properties against the closed forms.

## Requirements

- Security: the decimal parsers bound input length before `bigint` conversion, so a hostile CSV cell cannot cost unbounded time or memory; they reject exponent notation, separators and symbols as `parseMoney` does.
- Logging: none of these helpers log. Callers keep the existing rule: logs carry counts and outcomes, never amounts, rates or quantities.

## Open questions

1. Projection tier on `number` (recommended: no new dependency, exact enough for an estimate) or a decimal library such as decimal.js everywhere (one arithmetic, but a new dependency, slower, and still approximate for powers). A library choice needs a researcher brief and Jeremy's decision.
2. Default rounding mode at each boundary: half-even (no drift over many roundings) or half-up (what statements usually show). Jeremy decides; the helpers take it as an argument either way.
3. Scales for `Rate`, `Quantity` and `UnitPrice`: settle against real statements Jeremy supplies before milestone 1. Six decimals is the working assumption, not a verified figure (a rate like 4.125% already needs five).
4. Whether `Estimate` lives in the shared core's `domain/` (Investments estimates too) or in the Retirement module and is promoted later. Recommended: `domain/`, since it means something without any module.

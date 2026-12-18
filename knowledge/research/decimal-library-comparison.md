# Decimal library for numbers beyond cents: decimal.js vs big.js vs bignumber.js (and others)

Date: 2026-12-18. Status: decision brief; the recommendation is my opinion and not binding. Context: `plans/numbers-beyond-cents.md` (Draft), AD-7.

## Question
Which arbitrary-precision decimal library should handle rates, fractional quantities, sub-cent prices, Money x rate/quantity with explicit rounding, allocation, and retirement projections needing non-integer powers, `exp` and `ln`, under Folio's constraints (MIT/Apache-2.0/ISC/BSD/0BSD, no install scripts, 7-day min release age, strict TS, ESM, Electron now and maybe web later)?

## Network note
`mikemcl.github.io` (API docs), `api.npmjs.org` (download counts), `tc39.es` and `www.npmjs.com` did not resolve or returned 403 in this session. API facts below come from the same docs read from GitHub raw (`doc/API.html`) and the source; download counts come from undated socket.dev snapshots and are UNVERIFIED. Bundle sizes are npm `unpackedSize` (all files, not minified+gzipped); bundlephobia was not read. For the decimal.js-light addition, `bundlephobia.com` and `data.jsdelivr.com` did not resolve, and the sizes were then measured locally instead (2026-12-18): both packages installed with `npm install --ignore-scripts` outside the repo, each `decimal.mjs` minified with the repo's esbuild and compressed with `gzip -9`.

## Options

### 1. decimal.js 10.6.0
- Licence MIT; no dependencies; only a `test` script, no install scripts. Published 2025-07-06; previous 10.5.0 2025-01-23, 10.4.3 2022-12-04. Sole maintainer `mikemcl`. Source: https://registry.npmjs.org/decimal.js
- ESM + types: `exports` maps `import` to `decimal.mjs`, `require` to `decimal.js`, types `decimal.d.ts` (bundled). Named export `Decimal` and default export. Sources: https://registry.npmjs.org/decimal.js, https://raw.githubusercontent.com/MikeMcl/decimal.js/master/decimal.mjs
- Size: unpacked 284,347 bytes, 6 files (https://registry.npmjs.org/decimal.js/latest). README calls it "significantly larger" than bignumber.js and big.js and points to decimal.js-light for a smaller build without trig (https://raw.githubusercontent.com/MikeMcl/decimal.js/master/README.md).
- Functions: non-integer `pow`, `exp`, `ln`, `log`, `sqrt`, trig (README; `decimal.d.ts` at https://raw.githubusercontent.com/MikeMcl/decimal.js/master/decimal.d.ts).
- Correct rounding: `exp` and `ln` are correctly rounded; `pow` with non-integer exponents is computed as exp(y·ln x) and is "almost always" correctly rounded, at most 1 ulp off, with stated probability of a wrong rounding under 1 in 2.5e14; performance of `pow`, `exp`, `ln` "degrades exponentially with increasing digits". `ln` is accurate to 1000 digits with the shipped LN10 constant. Source: https://raw.githubusercontent.com/MikeMcl/decimal.js/master/doc/API.html
- Precision model: significant digits (default 20, range 1 to 1e9), applied to every operation, like Python's `decimal` (README; API.html).
- Config: `Decimal.set()` mutates the settings of that constructor; `Decimal.clone(config)` returns an independent constructor (API.html). So global mutation is avoidable by owning a private clone and never calling `set` on the shared export.
- Config caveat: several methods (`ln`, `exp`, trig, hyperbolic) temporarily write `Ctor.precision`/`Ctor.rounding` and restore them by hand without try/finally, so an exception mid-calculation can leave the constructor's settings changed (source read of https://raw.githubusercontent.com/MikeMcl/decimal.js/master/decimal.mjs). This is open issue "Exception-safety of methods that temporarily mutate settings", opened 2018-04-27 (https://github.com/MikeMcl/decimal.js/issues).
- Rounding modes: UP, DOWN, CEIL, FLOOR, HALF_UP (4, default), HALF_DOWN, HALF_EVEN (6), HALF_CEIL, HALF_FLOOR (API.html). Per-call mode on `toDecimalPlaces(dp, rm)`, `toFixed(dp, rm)`, `toSignificantDigits(sd, rm)` (`decimal.d.ts`).
- Immutability: "not changed by its methods" (API.html).
- Serialization: `toString` uses exponent notation at exponent >= `toExpPos` (default 20) or <= `toExpNeg` (default -7); `valueOf` keeps the sign of zero; `toFixed` never uses exponent notation (API.html). Inference: `toString` round-trips through the constructor, but a stored decimal string grammar that rejects exponents (the plan's parser rule) means serialising with `toFixed`, not `toString`.
- Issue health: 4 open issues, 2 open PRs; newest open issue 2026-12-16 (https://github.com/MikeMcl/decimal.js/issues). No release since 2025-07.
- Downloads: about 25M/week (socket.dev, undated; https://socket.dev/npm/package/decimal.js). UNVERIFIED.

### 2. big.js 7.0.1
- Licence MIT; no dependencies; no install scripts; published 2025-04-21; sole maintainer `mikemcl` (https://registry.npmjs.org/big.js).
- ESM: `exports` with `import` -> `big.mjs`. Types not bundled: `@types/big.js` 7.0.0 from DefinitelyTyped (MIT, no deps) (https://registry.npmjs.org/big.js, https://registry.npmjs.org/@types/big.js/latest, README at https://raw.githubusercontent.com/MikeMcl/big.js/master/README.md).
- Size: ~6 KB minified per README; unpacked 58,948 bytes (https://registry.npmjs.org/big.js/latest).
- Functions: `pow` only with an integer exponent up to ±1e6 (guard throws "Invalid exponent"); `sqrt`; no `exp`, `ln` (https://raw.githubusercontent.com/MikeMcl/big.js/master/big.mjs).
- Config: `Big.DP` (default 20) and `Big.RM` (default 1) are mutable properties of the constructor; `Big()` with no args returns a fresh independent constructor. Rounding modes: 0 down, 1 half-up, 2 half-even, 3 up. Optional `Big.strict` rejects number input (big.mjs).
- Immutable (README). `toJSON` = `toString`, exponent notation at exponent <= -7 or >= 21 (big.mjs).
- Issues: 7 open; newest 2025-06-03 (https://github.com/MikeMcl/big.js/issues).
- Downloads: about 16M/week (socket.dev, undated; https://socket.dev/npm/package/big.js). UNVERIFIED.
- Fit: fails the non-integer power, `exp`, `ln` requirement.

### 3. bignumber.js 11.1.5
- Licence MIT; no dependencies; scripts `test`, `build`, `clean`, `typecheck*` only, no install hooks. 11.1.5 published 2026-07-05; 10.0.0 2026-02-23, 11.0.0 2026-04-14; sole maintainer `mikemcl` (https://registry.npmjs.org/bignumber.js, https://registry.npmjs.org/bignumber.js/latest).
- ESM + types: separate ESM/CJS/browser builds with `.d.mts`/`.d.cts`/`.d.ts` since 10.0.0 (registry; https://raw.githubusercontent.com/MikeMcl/bignumber.js/main/CHANGELOG.md).
- Size: unpacked 500,493 bytes, 9 files (includes multiple builds) (registry).
- Functions: `exponentiatedBy` "Throws if n is not an integer"; `sqrt` exists; `exp`/`ln` not documented (https://raw.githubusercontent.com/MikeMcl/bignumber.js/main/doc/API.html).
- Precision model: decimal places (default 20), and only division-type results are rounded (README of decimal.js contrasts this; API.html).
- Config: `config`/`set` per constructor, `clone` for independent constructors; same 9 rounding modes as decimal.js, default HALF_UP; `STRICT` default true throws on invalid input (11.0.0) (API.html; CHANGELOG).
- Immutable (API.html). `toJSON` = `valueOf`, exponent notation at [-7, 21] (API.html).
- Issues: 9 open, newest 2026-12-16; most active of the three (https://github.com/MikeMcl/bignumber.js/issues).
- Downloads: about 8.9M/week from an old-version socket.dev page; likely stale (https://socket.dev/npm/package/bignumber.js/overview/2.1.2). UNVERIFIED.
- Fit: fails the non-integer power, `exp`, `ln` requirement.

### 4. dinero.js 2.0.2
- Licence MIT; no runtime dependencies; ESM only (`type: module` from 2.0.1), bundled types, `bigint` entry point; 2.0.0 published 2026-03-02, 2.0.2 2026-03-13; sole maintainer `sarahdayan` (https://registry.npmjs.org/dinero.js).
- A money type (immutable, pluggable `number`/`bigint` precision), not a general decimal (https://raw.githubusercontent.com/dinerojs/dinero.js/main/README.md). The README does not mention `pow`, `exp`, `ln` or rounding mode names; UNVERIFIED whether they exist (API docs not read).
- Fit (inference): it would be a second money type next to AD-7's `Money`, and does not cover projections. Not a candidate for this need.

### 5. TC39 Decimal proposal
- Stage 1; v1 has basic arithmetic only, with `exp`/`ln` listed as future work; rounding modes are the five IEEE 754 modes incl. ties-to-even and ties-away-from-zero; no official polyfill (the README asks for volunteers and points to the `decimal128` package as a variant). Companion proposal Amount is at Stage 2. Source: https://github.com/tc39/proposal-decimal
- Fit: not usable now; no basis to design around it.

### 6. decimal.js-light 2.5.1
Added 2026-12-18 at Jeremy's request, because the later web build makes size matter. Sources: registry https://registry.npmjs.org/decimal.js-light; README https://raw.githubusercontent.com/MikeMcl/decimal.js-light/master/README.md; API https://raw.githubusercontent.com/MikeMcl/decimal.js-light/master/doc/API.html; source https://raw.githubusercontent.com/MikeMcl/decimal.js-light/master/decimal.mjs; types https://raw.githubusercontent.com/MikeMcl/decimal.js-light/master/decimal.d.ts.

- Licence MIT; no dependencies in any version; scripts `test` and `build` (uglifyjs) only, no install hooks. Sole maintainer `mikemcl` (registry).
- Maintenance: 2.5.1 published 2020-09-30; 2.5.0 2018-10-16; nothing since, so six years without a release. 5 open issues, 1 open PR; newest open issue 2024-12-04 ("Plugins and named exports: can make less bundle size at client"), no visible maintainer replies (registry; https://github.com/MikeMcl/decimal.js-light/issues). The 7-day release age is trivially met.
- ESM + types: `main` `decimal` (UMD/CJS), `module` `decimal.mjs`, `browser` `decimal.js`, `types` `decimal.d.ts` (bundled); no `exports` field (registry). The `.d.ts` declares `export declare class Decimal` and `export default Decimal`, with `clone`, `config`/`set` and the `ROUND_*` constants as statics (decimal.d.ts). Inference, UNVERIFIED: with no `exports` map, TypeScript's `node16`/`nodenext` resolution pairs ESM-style types with the CJS `main` file, a known source of default-import mismatches; needs a check against Folio's tsconfig before adoption.
- Size: unpacked 218,255 bytes, 10 files (registry). README: 12.7 KB minified versus 32.1 KB for decimal.js; no gzipped figure. Inference: the decimal.js figure predates 10.6.0 and is likely low today. Measured 2026-12-18 (see the network note): decimal.js 10.6.0 is 32,263 bytes minified and 12,829 gzipped; decimal.js-light 2.5.1 is 12,813 minified and 5,482 gzipped.
- Functions: `toPower` accepts "integer or non-integer" exponents, computed as exp(y·ln x); `naturalExponential`, `naturalLogarithm`, `logarithm`, `squareRoot` exist (API.html, decimal.d.ts). A negative base with a non-integer exponent throws `[DecimalError] NaN` (decimal.mjs).
- Accuracy vs decimal.js: for `exp`, `log` and `pow` the API says "The maximum error will be 1 ulp"; it claims no correct rounding (only base-2 and base-10 logs "will always be correct"). Results are truncated to `precision` significant digits. Default `LN10` (115 digits) caps `exp`/`ln`/`log`/`pow` at about 100 digits; beyond that they throw "LN10 precision limit exceeded" (API.html). decimal.js, by contrast, rounds `exp` and `ln` correctly (option 1).
- Arithmetic truncates: `plus`, `minus`, `times`, `dividedBy`, `modulo` results are "truncated to precision significant digits", not rounded; the `rounding` setting only applies in `toDecimalPlaces`, `toFixed`, `toPrecision`, `toExponential`, `toSignificantDigits` (API.html; README shows 2/3 as `...666` where decimal.js gives `...667`).
- Rounding modes: same nine as decimal.js (UP 0 ... HALF_UP 4 default, HALF_EVEN 6 ... HALF_FLOOR 8). Per-call mode via `toDecimalPlaces(dp, rm)`, `toFixed(dp, rm)`, `toSignificantDigits(sd, rm)`; default from config (API.html).
- Config: `config`/`set` mutate a constructor; `clone(config)` returns an independent constructor that copies the parent's `precision`, `rounding`, `toExpNeg`, `toExpPos`, `LN10` and shares the prototype (API.html; decimal.mjs).
- Settings mutation mid-call: same pattern as decimal.js. `exp` and `ln` set `Ctor.precision = wpr` and restore it only on the normal return path; there is no try/finally in the file. Every one of `exp`, `ln`, `log`, `pow` also sets a module-level `external = false`, shared by all clones, and restores it on return. The explicit throws are clean: `ln` of a non-positive value and `exp` exponent out of range throw before any change, and `getLn10` resets `external` and precision before throwing (decimal.mjs). Inference: an unexpected exception mid-calculation would leave both the clone's precision and the shared `external` flag changed; the wrapper can reset precision but cannot reach `external`. decimal.js also declares `external` at module level (https://raw.githubusercontent.com/MikeMcl/decimal.js/master/decimal.mjs), so this residual risk is the same for both and was missing from option 1. Effect of a stuck `external = false` not verified.
- Dropped vs decimal.js: `NaN`, `Infinity` and `-0` values; bases other than 10; trig and hyperbolic functions; rounding of arithmetic results (README; API.html method list). Invalid input, including `NaN`/`Infinity` numbers, throws `[DecimalError] Invalid argument` (decimal.mjs).
- Serialisation: `toFixed(dp, rm)` "will always return normal notation"; with no `dp` it returns the value unrounded (API.html). `toString` switches to exponent notation at `toExpNeg` -7 / `toExpPos` 20. The constructor accepts exponent strings and rejects a leading `+` (decimal.mjs); Folio's parser rejects exponents before the library anyway.

Fit against Folio's needs (inference unless cited):

| Need | Effect of what decimal.js-light drops or changes |
|---|---|
| Parse/format round-trip, fixed notation | None. `toFixed` never uses exponents; losing `NaN`/`Infinity`/`-0` removes values Folio would reject anyway. |
| Money × rate/quantity, explicit rounding | Exact when the product's digits fit `precision` (cents up to 2^53 is 16 digits, plus the rate's or quantity's digits); then `toDecimalPlaces(0, rm)` rounds once. If the product overflows `precision`, truncation can turn a value just above a half into an exact half, and half-even/half-up then round the wrong way. So `precision` must be set above the largest possible product, which the bounded parsers make possible. |
| `divideMoney` | Inexact quotients are truncated before rounding, with the same false-tie risk; decimal.js has the mirror problem (round at `precision`, then round again). For either library the exact route is integer quotient plus remainder (`dividedToIntegerBy`, `modulo`). |
| Allocation | None. Largest remainder works on integer cents and remainders. |
| 50 years monthly compounding | Works: non-integer `pow` for periodic rates, 600 multiplications. Truncation biases each step down by under 1 ulp; at 20+ significant digits the total over 600 steps is far below a cent for any realistic balance. `pow` is at most 1 ulp off, as with decimal.js, but `exp`/`ln` lose decimal.js's correct-rounding guarantee, which weakens the cross-engine determinism argument below (UNVERIFIED by test). |
| Trig | Not needed. |

## Determinism across JS engines
- `Math.exp`, `Math.log` and `**`/`Math.pow` are implementation-approximated in ECMAScript, so results may differ between engines; e.g. `Math.pow(10, n)` diverges from the literal `1eN` at different `n` in Chrome, Firefox and Safari. Sources: https://bugzilla.mozilla.org/show_bug.cgi?id=1775254, https://bugs.webkit.org/show_bug.cgi?id=150403, https://zenn.dev/uhyo/articles/javascript-math-accuracy?locale=en. The spec text itself (tc39.es) was not read.
- decimal.js stores digits as integers in base 1e7 and uses `Math.*` floats only for initial estimates, exponent bounds and guard-digit counts, then corrects in its own arithmetic (decimal.mjs). Inference: `+ - * /`, `exp` and `ln` results are therefore identical on every engine, because a correctly rounded result does not depend on the estimate. Non-integer `pow` is not guaranteed correctly rounded, so a 1-ulp difference between engines is theoretically possible if an engine-dependent guard-digit count changes the working precision; at 20+ significant digits this is far below a cent. UNVERIFIED by test.
- Inference: Electron ships one V8, so a desktop-only app is deterministic with plain `number` per Electron version; the cross-engine question matters for the later web build.

## Comparison
| Criterion | decimal.js | decimal.js-light | big.js | bignumber.js | dinero.js |
|---|---|---|---|---|---|
| Licence / deps / install scripts | MIT / 0 / none | MIT / 0 / none | MIT / 0 / none | MIT / 0 / none | MIT / 0 / none |
| Latest release | 10.6.0, 2025-07-06 | 2.5.1, 2020-09-30 | 7.0.1, 2025-04-21 | 11.1.5, 2026-07-05 | 2.0.2, 2026-03-13 |
| Maintainers | 1 | 1 (same) | 1 (same) | 1 (same) | 1 |
| Weekly downloads (undated) | ~25M | not read | ~16M | ~9M (stale) | not found |
| ESM + bundled types | Yes (`exports`) | `module` field, bundled types, no `exports` | ESM; `@types/big.js` | Yes | Yes |
| Unpacked size | 284 KB | 218 KB | 59 KB | 500 KB | not read |
| Minified / gzipped (measured) | 32.3 KB / 12.8 KB | 12.8 KB / 5.5 KB | ~6 KB minified (README) | not read | not read |
| Non-integer pow / exp / ln | Yes / Yes / Yes | Yes / Yes / Yes | No / No / No | No / No / No | not documented |
| exp / ln accuracy | correctly rounded | max 1 ulp, truncated | n/a | n/a | n/a |
| Precision unit | significant digits, every op, rounded | significant digits, every op, truncated | decimal places, div/sqrt | decimal places, div | money scale |
| Half-even / half-up | Yes / Yes, per call | Yes / Yes, per call (rounding methods only) | Yes / Yes, via `RM` | Yes / Yes, per call | not read |
| Isolated config | `clone()`; methods mutate it temporarily | `clone()`; same mutation | `Big()` factory | `clone()` | n/a |
| NaN / Infinity / -0 | Yes | No (throws) | not read | not read | n/a |
| Immutable | Yes | Yes | Yes | Yes | Yes |

## Recommendation (my opinion)
decimal.js and decimal.js-light both meet the hard requirement (non-integer `pow`, `exp`, `ln`) with the same clean supply-chain profile (MIT, no dependencies, no install scripts) and the same rounding modes per call. Choose decimal.js: it is maintained (last release 2025-07 versus 2020-09 for light), ships an `exports` map with ESM and bundled types where light has only a `module` field, rounds every operation instead of truncating, and rounds `exp`/`ln` correctly where light promises only 1 ulp. Light's saving is about 7 KB gzipped (measured: 12.8 KB versus 5.5 KB), small beside the React and Fluent UI bundle a web build already carries, and it removes nothing Folio needs; but its truncating arithmetic adds a rule the wrapper must enforce (precision above the largest product) and its config-mutation risk is identical. Because the wrapper is the only importer, switching to light later is a one-file change; revisit it only if the web-build size check finds the 7 KB matters.

Use it through one owned module: a private `Decimal.clone({ precision, rounding })` constructor, never `Decimal.set`, string-only input, explicit rounding on every conversion back to `Money` or a stored scale, and `toFixed` for serialisation.

Risks:
- Bus factor of one; last release 2025-07 (all three Mike McLaughlin libraries share this).
- Settings are temporarily mutated inside `ln`/`exp`/trig without try/finally (open since 2018); harmless if each calculation runs on the private clone and an exception discards the result, but a thrown error could leave that clone mis-set. Inference: re-create or reset the clone on error. The module-level `external` flag is also toggled and is shared by all clones, so the wrapper cannot reset it; the explicit throw paths reset it themselves (read in decimal.js-light's source, same pattern in decimal.js), so only an unexpected exception is exposed. The plan's milestone 3 test should cover a thrown `ln`/`exp` followed by a normal calculation.
- Bundle weight matters only for the later web build; decimal.js-light is the fallback (option 6), at the cost of truncating arithmetic and no release since 2020.
- Inexact division then rounding to cents can double-round in any of these libraries; `divideMoney` should decide rounding from an integer quotient and remainder (inference).
- Non-integer `pow` is slow at high precision and not guaranteed correctly rounded; keep precision modest (inference: ~20-34 digits is ample for 600 monthly periods).
- Significant-digit precision differs from the plan's fixed-scale ledger types; ledger values must still be quantized to their scale explicitly.
- New dependency: needs Jeremy's approval, an exact pin, and the 7-day release age (10.6.0 clears it).

## Outcome
Pending Jeremy's decision.

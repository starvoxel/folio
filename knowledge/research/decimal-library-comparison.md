# Decimal library for numbers beyond cents: decimal.js vs big.js vs bignumber.js (and others)

Date: 2026-12-18. Status: decision brief; the recommendation is my opinion and not binding. Context: `plans/numbers-beyond-cents.md` (Draft), AD-7.

## Question
Which arbitrary-precision decimal library should handle rates, fractional quantities, sub-cent prices, Money x rate/quantity with explicit rounding, allocation, and retirement projections needing non-integer powers, `exp` and `ln`, under Folio's constraints (MIT/Apache-2.0/ISC/BSD/0BSD, no install scripts, 7-day min release age, strict TS, ESM, Electron now and maybe web later)?

## Network note
`mikemcl.github.io` (API docs), `api.npmjs.org` (download counts), `tc39.es` and `www.npmjs.com` did not resolve or returned 403 in this session. API facts below come from the same docs read from GitHub raw (`doc/API.html`) and the source; download counts come from undated socket.dev snapshots and are UNVERIFIED. Bundle sizes are npm `unpackedSize` (all files, not minified+gzipped); bundlephobia was not read.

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

### Not covered
decimal.js-light (a smaller decimal.js variant) is mentioned in the decimal.js README; its maintenance and whether it keeps non-integer `pow` were not checked.

## Determinism across JS engines
- `Math.exp`, `Math.log` and `**`/`Math.pow` are implementation-approximated in ECMAScript, so results may differ between engines; e.g. `Math.pow(10, n)` diverges from the literal `1eN` at different `n` in Chrome, Firefox and Safari. Sources: https://bugzilla.mozilla.org/show_bug.cgi?id=1775254, https://bugs.webkit.org/show_bug.cgi?id=150403, https://zenn.dev/uhyo/articles/javascript-math-accuracy?locale=en. The spec text itself (tc39.es) was not read.
- decimal.js stores digits as integers in base 1e7 and uses `Math.*` floats only for initial estimates, exponent bounds and guard-digit counts, then corrects in its own arithmetic (decimal.mjs). Inference: `+ - * /`, `exp` and `ln` results are therefore identical on every engine, because a correctly rounded result does not depend on the estimate. Non-integer `pow` is not guaranteed correctly rounded, so a 1-ulp difference between engines is theoretically possible if an engine-dependent guard-digit count changes the working precision; at 20+ significant digits this is far below a cent. UNVERIFIED by test.
- Inference: Electron ships one V8, so a desktop-only app is deterministic with plain `number` per Electron version; the cross-engine question matters for the later web build.

## Comparison
| Criterion | decimal.js | big.js | bignumber.js | dinero.js |
|---|---|---|---|---|
| Licence / deps / install scripts | MIT / 0 / none | MIT / 0 / none | MIT / 0 / none | MIT / 0 / none |
| Latest release | 10.6.0, 2025-07-06 | 7.0.1, 2025-04-21 | 11.1.5, 2026-07-05 | 2.0.2, 2026-03-13 |
| Maintainers | 1 | 1 (same) | 1 (same) | 1 |
| Weekly downloads (undated) | ~25M | ~16M | ~9M (stale) | not found |
| ESM + bundled types | Yes | ESM; `@types/big.js` | Yes | Yes |
| Unpacked size | 284 KB | 59 KB | 500 KB | not read |
| Non-integer pow / exp / ln | Yes / Yes / Yes | No / No / No | No / No / No | not documented |
| Precision unit | significant digits, every op | decimal places, div/sqrt | decimal places, div | money scale |
| Half-even / half-up | Yes / Yes, per call | Yes / Yes, via `RM` | Yes / Yes, per call | not read |
| Isolated config | `clone()`; methods mutate it temporarily | `Big()` factory | `clone()` | n/a |
| Immutable | Yes | Yes | Yes | Yes |

## Recommendation (my opinion)
decimal.js is the only candidate here that meets the hard requirement (non-integer `pow`, `exp`, `ln`), with a clean supply-chain profile (MIT, no dependencies, no install scripts), bundled ESM types, all needed rounding modes per call, and correctly rounded `exp`/`ln`.

Use it through one owned module: a private `Decimal.clone({ precision, rounding })` constructor, never `Decimal.set`, string-only input, explicit rounding on every conversion back to `Money` or a stored scale, and `toFixed` for serialisation.

Risks:
- Bus factor of one; last release 2025-07 (all three Mike McLaughlin libraries share this).
- Settings are temporarily mutated inside `ln`/`exp`/trig without try/finally (open since 2018); harmless if each calculation runs on the private clone and an exception discards the result, but a thrown error could leave that clone mis-set. Inference: re-create or reset the clone on error.
- Bundle weight (largest functional option) matters only for the later web build; decimal.js-light was not evaluated.
- Non-integer `pow` is slow at high precision and not guaranteed correctly rounded; keep precision modest (inference: ~20-34 digits is ample for 600 monthly periods).
- Significant-digit precision differs from the plan's fixed-scale ledger types; ledger values must still be quantized to their scale explicitly.
- New dependency: needs Jeremy's approval, an exact pin, and the 7-day release age (10.6.0 clears it).

## Outcome
Pending Jeremy's decision.

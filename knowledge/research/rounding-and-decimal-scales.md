# Rounding mode and decimal scales for numbers beyond cents

Date: 2026-12-18. Status: decision brief; the recommendations are my opinion and not binding. Context: `plans/numbers-beyond-cents.md` (Draft), open questions 1 and 2; `knowledge/research/decimal-library-comparison.md`.

## Questions
1. Which rounding mode, half-even or half-up, should Folio default to when rounding to cents for (a) money × rate or × quantity in recorded values (holdings market value, fees) and (b) projection results shown to the user?
2. What decimal scales do real statements use for unit quantities, unit prices (NAVPU) and rates, and what scale should `Quantity`, `UnitPrice` and `Rate` use?

## Network note
Direct fetches failed to resolve for support.microsoft.com, docs.python.org, docs.oracle.com, eur-lex.europa.eu, en.wikipedia.org, www.canada.ca, laws-lois.justice.gc.ca, www.questrade.com, help.wealthsimple.com and cffim-fcmfi.ca; only raw.githubusercontent.com resolved. Most evidence below therefore comes from web-search result summaries of the cited pages, not from reading the pages. Each item is marked "(search summary)" when that is the case; treat those as likely but not read first-hand. These hosts need to be allowed in the session's network settings to upgrade them to verified. Python's `decimal` default context and the euro-conversion rule (Regulation 1103/97 Article 5) could not be confirmed at all and are left out.

## Q1: rounding mode

### Evidence for half-up (ties away from zero)
- CRA GST/HST: round to the nearest cent; under half a cent may round down, half a cent or more rounds up; tax on several items at one rate may be totalled and rounded once. Source is a blog quoting CRA guidance, not the CRA page (search summary; https://ruk.ca/comment/28843). The same thread shows accounting software producing $156.48 where the rule gives $156.49 for $156.4875. UNVERIFIED against RC4022.
- Income Tax Act s. 117.1 (indexation): the adjustment factor and the CPI average are rounded to the nearest one-thousandth, and indexed amounts to the nearest dollar, with an equidistant value going to the higher one (search summary; https://laws-lois.justice.gc.ca/eng/acts/I-3.3/section-117.1-20260618.html, https://laws.justice.gc.ca/eng/acts/I-3.3/section-117.1-20200101.html).
- Income Tax Regulations s. 4301 (prescribed interest rate): the average T-bill yield is rounded up to the next whole percentage point, i.e. a ceiling, not a nearest rule (search summary; https://laws-lois.justice.gc.ca/eng/regulations/C.R.C.,_c._945/section-4301.html).
- Excel `ROUND`: Microsoft's page does not name the tie rule, but its examples round exact midpoints away from zero: `ROUND(2.15, 1)` gives 2.2 and `ROUND(-1.475, 2)` gives -1.48 (search summary; https://support.microsoft.com/en-us/Excel/functions/round-function). Inference: what a user checking Folio in a spreadsheet will expect.
- decimal.js: `ROUND_HALF_UP` (4) "If equidistant, rounds away from zero" and is the library default; `ROUND_HALF_EVEN` (6) rounds ties to the even neighbour (read; https://raw.githubusercontent.com/MikeMcl/decimal.js/master/doc/API.html). So decimal.js "half-up" is symmetric for negatives, matching Excel.
- Canadian fixed-income conventions: principal and accrued interest are rounded "to the nearest penny"; the tie rule was not in the summary (search summary; https://cffim-fcmfi.ca/wp-content/uploads/Canadian-Conventions-in-FI-Markets.pdf).

### Evidence for half-even (ties to even, "banker's")
- IEEE 754-2008's default rounding attribute is roundTiesToEven; a decimal implementation must also offer roundTiesToAway as a selectable attribute (search summary relaying the standard text via an IEEE 1788 list post; https://grouper.ieee.org/groups/1788/email/msg05695.html). The standard itself was not read. This default governs float arithmetic, not money presentation.
- Java `RoundingMode.HALF_EVEN`: "statistically minimizes cumulative error when applied repeatedly over a sequence of calculations", "sometimes known as Banker's rounding", "chiefly used in the USA" (search summary of the Android mirror of the Java docs; https://developer.android.com/reference/java/math/RoundingMode).

### No stated rule found
- Accounting standards: IAS 1 requires disclosing the level of rounding (thousands, millions) but no method was found in it (search summary of secondary notes; https://www.bdo.com.au/en-au/blogs/corporate-reporting/new-rounding-legislative-instrument-for-30-june-2026-financial-statements). The IFRS text was not read; no GAAP statement on tie rules was found.
- Brokerage statements: no published brokerage or regulator rule for quantity × price. User reports show firms differ: one Quicken user says Schwab rounds where Quicken truncates (https://community.quicken.com/discussion/7882632/holdings-window-is-truncating-rather-than-rounding-fractional-pennies); a KMyMoney developer reports one broker always rounding down and another rounding to nearest (https://phabricator.kde.org/D5187). Both search summaries; anecdotal.
- Planning tools: no planning tool documenting its rounding mode was found (search; https://www.investmentnews.com/retirement-planning/your-retirement-calculator-might-not-be-accurate/68157 is representative of what came back).

### Analysis (inference)
- Half-even's benefit is removing bias when exact ties are rounded many times. In the plan, each holding's `quantity × price` is rounded once and then summed (Approach 5), and allocation uses largest remainder, so most paths round once per value. An exact tie needs the third decimal to be 5 and every later digit zero; with a 4-decimal quantity and a 4-decimal price (8 decimals in the product) that is roughly one product in 10^6 for arbitrary digits, so drift from half-up is negligible.
- Half-up matches what Canadian users reconcile against: CRA's GST/HST rule and indexation rules, Excel, and decimal.js's default. A one-cent mismatch against a statement or spreadsheet costs trust; a sub-cent statistical bias does not.
- Projection results come from `exp`/`ln`/`pow` at 20+ significant digits, so an exact tie at the cent is practically impossible; the mode does not change any displayed result. One rule for the whole app is simpler to state and test. Precision shown matters more than mode: a 30-year estimate shown to the cent implies false accuracy; whole dollars is a display choice for the Retirement PRD, not this plan.
- Where half-even would matter: a loop that rounds to cents every period (simulating monthly interest posted to cents). The plan avoids this by rounding projections once; if a future feature mirrors a bank's per-period posting, it should use that bank's stated rule, passed explicitly.

## Q2: decimal scales

### Quantities (units, shares)
- Questrade records fractional share quantities to four decimal places; entitlements below 0.0001 are not supported or distributed (search summary quoting the disclosure; https://questrade.com/disclosure/legal-notice-and-disclosures/questrade-fractional-shares-disclosure).
- Wealthsimple: no published decimal limit found; orders must be at least $1.00 and fractional orders are market only (search summary; https://help.wealthsimple.com/hc/en-ca/articles/4413542937627). UNVERIFIED.
- Interactive Brokers Canada: Canadian fractional orders are entered as cash amounts; no quantity precision found (search summary; https://www.interactivebrokers.ca/en/general/about/mediaRelations/8-1-23.php).
- US fund industry (ICI): floating-NAV funds other than money market funds use three-decimal share positions (e.g. 2.543 shares); many systems compute with four to nine or more decimals and round or truncate for display (search summary; https://ici.org/node/849681).
- Canadian mutual funds: no Canadian prospectus, NI 81-106 text or Fundserv specification stating unit decimals was found. Forum users report three decimals at brokerages (https://lists.gnucash.org/pipermail/gnucash-user/2002-June/003951.html; anecdotal). UNVERIFIED for Canada.
- Crypto (if Investments ever covers it) needs more decimals than securities; no source was read in this session, so the figure is left open.

### Unit prices (NAVPU, share prices)
- No Canadian source stating NAVPU decimals was found. Aggregators show RBC Select Balanced Series F at three decimals (35.624) on Investing.com and other RBC funds at two on YCharts (search summary; https://uk.investing.com/funds/rbc-sel-bal-port-sr-f-cad-historical-data, https://ycharts.com/mutual_funds/M:RBF253.TO/net_asset_value). These are display choices of third parties.
- US floating-NAV money market funds price to four decimals ($1.0000) (search summary; https://www.ici.org/node/849666).
- Canadian fixed income: money market prices rounded to three decimals; bond dollar prices accurate to seven decimals and rounded to six, then principal to the cent (search summary; https://cffim-fcmfi.ca/wp-content/uploads/Canadian-Conventions-in-FI-Markets.pdf).
- GnuCash caps a security's fraction at 1/1,000,000 (six decimals) and users report bugs when using it (search summary; https://bugzilla.gnome.org/show_bug.cgi?id=648829, https://lists.gnucash.org/pipermail/gnucash-user/2014-August/055878.html).

### Rates
| Rate | Published precision | As a stored fraction | Source |
|---|---|---|---|
| FP Canada 2026 projection assumptions (inflation 2.1%, returns 2.4% to 7.5%) | 1 decimal of a percent | 3 decimals | search summary; https://www.fpcanada.ca/newsdetail/fp-canada--and-the-institute-of-financial-planning-jointly-publish-the-2026-projection-assumption-guidelines-for-financial-planners |
| ETF management fee and MER (e.g. VCN, XIC: 0.05% / 0.06%) | 2 decimals of a percent | 4 decimals | search summary; https://www.moneysense.ca/save/investing/best-canadian-etfs-for-2020/ |
| GIC rates (e.g. 4.10%, 4.00%) | 2 decimals of a percent | 4 decimals | search summary; https://www.ratehub.ca/gics/gic-rates/registered/8-year |
| CPI 12-month change (e.g. 0.8%); index 1 decimal | 1 decimal of a percent | 3 decimals | search summary; https://www150.statcan.gc.ca/n1/daily-quotidien/130125/dq130125a-eng.pdf |
| ITA s. 117.1 indexation factor | nearest 0.001 | 3 decimals | search summary; see Q1 |
| A coupon or rate in eighths (4.125%) | 3 decimals of a percent | 5 decimals | arithmetic; no Canadian instance found by search |

No source showing a MER with four decimals of a percent (such as 0.0525%) was found. Fund Facts takes the MER from the latest management report of fund performance (search summary; https://osc.ca/sites/default/files/2025-03/ni_20250303_81-101F3_unofficial-consolidation.pdf); the form's precision rule was not found.

### Analysis (inference)
- Users copy numbers from statements, so the scale must accept the most digits any statement shows; the evidence tops out at four decimals for quantities (Questrade), three to four for unit prices (fund aggregators, US money market funds) with six for bond prices, and five for rates as fractions (4.125%).
- Because values are stored as decimal strings, raising a scale later needs no migration, but lowering one would invalidate stored values. That argues for a modest start with clear headroom rather than a large guess.
- Rates derived in code (a monthly rate from an annual one) are intermediates at the wrapper's working precision, never stored, so the `Rate` scale only needs to fit typed or imported rates.

## Recommendations (my opinion)

| Boundary | Default mode | Confidence |
|---|---|---|
| (a) Recorded values: holding market value, fees, `multiplyMoney`, `divideMoney` | Half-up, ties away from zero (decimal.js `ROUND_HALF_UP`) | Medium: matches CRA, ITA, Excel and the library default, but the CRA and statute wording were read only via search summaries and no brokerage publishes its rule |
| (b) Projection results to `Money` (`estimateToMoney`) | Half-up, same as (a) | High that the choice is immaterial (ties practically never occur); one rule is simpler |

Keep the mode an explicit argument as the plan says; a feature that copies a specific institution's posting rule passes that rule.

| Type | Scale (max decimals accepted) | Covers | Confidence |
|---|---|---|---|
| `Quantity` | 6 | Questrade's 4, ICI's 3 for display, with 2 digits of headroom | Medium: no Canadian mutual fund or Wealthsimple figure found; crypto would need more |
| `UnitPrice` | 6 | NAVPU at 2 to 4, bond prices at 6 | Medium: no primary Canadian NAVPU source |
| `Rate` (stored as a fraction, 4.125% = 0.04125) | 8 | 6 decimals of a percent; every observed rate needs 5 or fewer | Medium-high: published rates are 1 to 3 decimals of a percent |

Before milestone 1, check these against the real statements Jeremy supplies (open question 2); any statement exceeding a scale raises it, which needs no migration.

## Outcome
Pending Jeremy's decision.

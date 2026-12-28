# Running `npm run fixtures` (TypeScript + workspace `@folio/core`): Vite runner vs tsx

Date: 2026-12-16. Status: decision brief; no recommendation is binding.

## Question
How should `npm run fixtures` execute a TS script that imports `@folio/core` (exports -> `./src/index.ts`, relative imports end in `.js` but files are `.ts`)? Plain `node file.ts` fails on the `.js`->`.ts` specifiers.

## Network note
`tsx.is`, `vite.dev`, `tsx.hirok.io` did not resolve in this session (not in allowed domains). Their docs were not read; claims below rest on npm registry metadata, GitHub raw files, nodejs.org, and the locally installed Vite typings.

## Option 1: Vite `runnerImport`
- Exists in installed Vite 8.3.8 and is typed `@experimental`: "Import any file using the default Vite environment", returns `{ module, dependencies }`. Source: `/home/user/folio/node_modules/vite/dist/node/index.d.ts` (line ~3816-3824).
- Not documented on the Vite JS API guide page (it lists createServer, build, loadConfigFromFile etc., not `runnerImport`). Source: https://raw.githubusercontent.com/vitejs/vite/main/docs/guide/api-javascript.md
- Introduction version: UNVERIFIED. Changelog 6.1.0 (2025-02-05) has "use module runner to import the config", which is related but does not name `runnerImport` (https://raw.githubusercontent.com/vitejs/vite/main/packages/vite/CHANGELOG.md). Inference: it was added as the config-loading primitive around 6.1.
- Stability: the Environment API (module runner) is a release candidate; stability is promised between majors, but some APIs stay experimental with possible breaking changes in a future major (https://raw.githubusercontent.com/vitejs/vite/main/docs/guide/api-environment-runtimes.md). Docs say the runner is decoupled from `server.ssrLoadModule`; no `ssrLoadModule` deprecation is stated there. Typings in 8.3.8 show no `@deprecated` near `ssrLoadModule` (local `index.d.ts`, ~line 2506).
- Related: Vite 8.4.0 (2026-11-26) stabilizes `--configLoader` and deprecates `--configLoader=runner` (changelog link above). Inference: the runner-based config loader is being de-emphasized; this does not touch `runnerImport` itself. Our installed version is 8.3.8, so this applies on upgrade.
- `.js`->`.ts` and TS `exports` resolution: UNVERIFIED for `runnerImport` specifically. Inference: Vite's resolver is built for TS projects and rewrites `.js` imports to `.ts` for importers that are TS (a long-standing Vite behavior), and Vite normally inlines linked workspace packages rather than externalizing them. Needs a 5-minute local spike before relying on it.
- Pitfalls outside a dev server: UNVERIFIED. Inference: it loads the project's Vite config unless told otherwise (pass `configFile: false` in the inline config), and the API being experimental means it can change in a minor.
- Cost: no new dependency, no licence or install-script question. A wrapper script of ~10 lines is a thing we own and maintain.

## Option 2: `tsx` dev dependency
- Current version 4.23.16, MIT, one dependency (`esbuild` ~0.28.0), optional `fsevents`, engines Node >=18, tsx itself defines no install/postinstall scripts. Source: https://registry.npmjs.org/tsx/latest
- esbuild 0.28.2: MIT, has a `postinstall` (`node install.js`), 26 optional platform `@esbuild/*` packages. Source: https://registry.npmjs.org/esbuild/latest. Inference: under npm 12 an `allowScripts` entry for `esbuild` would be needed; whether esbuild works with the script blocked (via the optional platform binary) is UNVERIFIED. The repo currently has no esbuild in node_modules, so this adds a postinstall package plus ~26 optional packages to the lockfile.
- tsx's own description: "the easiest way to run TypeScript in Node.js"; usable as `node --import=tsx file.ts` per Node's docs. Sources: https://raw.githubusercontent.com/privatenumber/tsx/master/README.md, https://nodejs.org/api/typescript.html
- It transforms with esbuild and does not type check; run `tsc` separately. Source: https://raw.githubusercontent.com/privatenumber/tsx/master/docs/typescript.md
- `.js`->`.ts` mapping, workspace TS `exports`, and Node 26: NOT confirmed from any doc I could read (docs hosts blocked; the fetched tsx pages do not cover it; the tsx compat page 404'd on GitHub raw). Widely reported as supported (inference from general knowledge, unverified here). Node 26 is outside any tested range I could confirm; `engines` says only >=18.
- Maintenance: latest dist-tag is 4.23.16; publish date and deprecation status could not be read (registry page truncated). Repo: https://github.com/privatenumber/tsx
- Process cost: new dependency = human decision, exact pin, `min-release-age=7` applies, `allowScripts` entry likely needed for esbuild.

## Option 3 (other): Node native
- Type stripping is stable (Stability 2) and on by default; `.ts` extensions are mandatory in imports; the docs do not describe mapping `.js` specifiers to `.ts`. `--experimental-transform-types` was removed in Node 26.0.0. Node refuses `.ts` under `node_modules` unless `--experimental-strip-private-modules` is set, which targets `"private": true` packages such as workspace packages (local dev only). Source: https://nodejs.org/api/typescript.html
- So native Node needs core's imports changed to `.ts` (with `rewriteRelativeImportExtensions` in tsconfig, which the page recommends) or a custom resolve hook. A `module.register` hook that retries `.js` as `.ts` is feasible (inference; Node's hooks page not fetched, so API stability on Node 26 UNVERIFIED). It is a small file we own, no dependency, but it is custom resolution code. Changing core's specifiers touches many files and the build setup, so it is out of scope for a script runner.

## Comparison
| Criterion | Vite `runnerImport` | tsx | Node hook |
|---|---|---|---|
| New dependency | No | Yes (+ esbuild, postinstall) | No |
| API stability | `@experimental`, undocumented | Mature tool, 4.x | Hooks API: unverified |
| `.js`->`.ts` | Likely, unverified | Likely, unverified | Via our own code |
| Workspace TS exports | Likely, unverified | Likely, unverified | Needs private-modules flag or realpath |
| Node 26 | Vite 8 targets it; unverified | Unverified | Native |
| npm 12 / policy friction | None | `allowScripts`, pin, human approval | None |

## Recommendation (my opinion)
Spike option 1 first: it adds nothing to the supply chain and the repo already runs everything else through Vite. Accept that `runnerImport` is experimental and wrap it in one small file so a swap is cheap. If the spike shows resolution gaps, or the experimental status is unacceptable, take tsx as the fallback, and treat the esbuild `allowScripts` question as the thing to test first. The user's stated lean ("if tsx is the norm, for a reason") is reasonable on convention, but the evidence I could read does not establish that tsx works on Node 26 here, so either choice needs the same local spike.

## Outcome
Jeremy chose `tsx` because `runnerImport` is experimental. It runs `@folio/core` with `esbuild`'s install script denied in `allowScripts`, checked in the fixtures PR.

Since 2026-12-28 the script also loads `tests/support/glob-outside-vite.ts`, because core finds the built-in bank formats with Vite's `import.meta.glob`. It uses Node's `registerHooks`, which the installed Node types mark experimental; `tsx` itself uses it too.

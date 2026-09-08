# Huanga

**Use it: https://samselwyn85.github.io/huanga-app/**

**Guide for the team: https://samselwyn85.github.io/huanga-app/guide.html**

**The words, explained: https://samselwyn85.github.io/huanga-app/terms.html**

Work out what a project is worth, in dollars anyone can check.

Plain questions on the surface — how many jobs, how many homes, how many hectares — matched underneath to the Treasury's published CBAx impact values. No login, no server, nothing you type leaves the device.

The whole tool is one HTML file. Email it, open it in any browser, use it on a plane.

## What it does

Three screens: name the project and the money going in, tick what it changes, read what it is worth.

Underneath, every answer is pinned to one of 269 published Treasury values, with the four SROI filters applied so the claim is what the project caused rather than everything that happened. Nobody has to open a spreadsheet, learn the word "deadweight", or pick a discount rate.

It also argues with you, which is the point. If the return climbs above the range Treasury calls robust, or a change is assumed to last longer than Treasury's rule of thumb, or the same value gets claimed twice, it says so — in plain words, with the citation attached. A big number an assessor can pull apart is worth less than a smaller one they cannot.

Things that genuinely cannot be priced — marae resilience, provenance, mana — are named separately and never enter the ratio. The report says what they would have to be worth for the case to stand on its own.

## Running it

```bash
npm install
npm run dev
```

To produce the file you actually hand out:

```bash
npm run build      # -> dist/index.html, self-contained
```

## Where the numbers come from

Every dollar figure is copied from the Treasury's [CBAx Spreadsheet Model](https://www.treasury.govt.nz/publications/guide/cbax-spreadsheet-model) — 269 published impact values in 2026 dollars, licensed CC BY 4.0. Nothing is invented, adjusted or interpolated.

When Treasury releases a new model, drop the `.xlsx` into `data/` and re-run the generator:

```bash
npm run data
```

It rebuilds `src/data/cbax.json` stamped with the model name, price year, licence and a SHA-256 of the source file, so a report can always say which vintage it used.

## How the calculation works

For each change a project creates, in each year it applies:

```
value = quantity × Treasury unit value
      × (1 − would have happened anyway)
      × (1 − taken from someone else)
      × (share of the credit that is ours)
      × (1 − fade)^years since it started
      ÷ discount factor
```

Discounting follows Treasury's term structure — 2% to year 30, 1.5% to year 100, 1% beyond — using the mid-year convention, and every proposal is automatically re-run at the alternate rate because Treasury requires that test.

Timing covers all three of Treasury's dimensions: a lag before the change starts, how long it lasts per person, and recurrence across successive intakes.

## What it checks

Treasury names three ways proposals end up overstated — a length of impact that runs too long, the same group counted twice, and an over-optimistic view of the counterfactual. Huanga checks all three and says so in plain words with the citation attached, alongside a reverse analysis: what would have to be true for this to break even.

## Layout

```
tools/build_cbax.py    turns the Treasury workbook into the data layer
tools/build_fonts.py   embeds the typefaces so the file works offline
src/engine/            the model — pure TypeScript, no React, 30 tests
src/packs.ts           plain questions mapped to CBAx rows
src/screens/           the three screens, plus the working and the report
src/styles/tokens.css  the design system
```

```bash
npm test         # the engine
npm run typecheck
```

## Licence

Code MIT. Impact values © The Treasury, CC BY 4.0. Poppins and Roboto Slab under the SIL Open Font License 1.1.

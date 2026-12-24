# Outbreak Response

A browser simulator for learning how measures against an outbreak work. Build a town, choose measures on a limited budget and watch a fictional disease spread from person to person. As in real life, you do not see the outbreak itself, only test results that arrive late and miss cases.

- Set up a town of 500 to 3,000 people, a fictional disease and two plans with testing, contact tracing, isolation, masks, vaccine, closures and extra beds.
- Play the outbreak day by day, go back, and change a measure to start a new branch.
- Run both plans against the same hundreds of outbreaks and compare cases, deaths, hospital use and cost with their ranges.
- Read a report of the infection chain, the turning points and what each measure contributed.
- Share a scenario with a link or a JSON file.

The results are for education. They do not predict real outbreaks and are not medical advice. The app shows the source of every published number it uses and marks the rest as assumptions.

It is available in English and Turkish, works without a server and stores everything in your browser.

## Tech stack

- Next.js 16 (static export) and React 19 with the React Compiler
- TypeScript
- Tailwind CSS 4
- Zustand for state, Zod for validation, use-intl for translations
- Web Workers for the simulations, Canvas and SVG for the map and charts
- Vitest and ESLint

## Install and run

Needs Node.js 22.12 or newer.

```
npm ci
npm run dev
```

Open http://localhost:3000. For a static build:

```
npm run build
npm start
```

The site is written to `out/` and can be served from any static host.

## Test

```
npm run check
```

This runs the linter, the type checker, the tests and the build.

## Screenshots

Play the outbreak day by day:

![Outbreak screen on day 45 with infections on the map, the bulletin and the timeline](docs/screenshots/outbreak.png)

Compare both plans over 500 outbreaks:

![Analysis screen with the range of cases, deaths, beds and budget for each plan](docs/screenshots/analysis.png)

## License

[MIT](LICENSE)

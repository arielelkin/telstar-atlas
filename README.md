# Telstar Atlas

An interactive atlas of the source catalogue of 1,812 non-isomorphic
fullerene graphs on 60 vertices—the complete family obtained when the familiar
Telstar panel pattern is allowed to have adjacent pentagons.

Every structure is a cubic planar graph with 60 vertices, 90 edges, twelve
pentagonal faces, and twenty hexagonal faces. Ball 1 is the unique member that
satisfies the isolated-pentagon rule, giving the standard Telstar pattern.

## Run locally

Node 24 or newer is required.

```sh
npm install
npm run dev
```

The development server prints the local URL. The dataset must be served over
HTTP; opening `index.html` directly does not allow the application to fetch it.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

There is intentionally no CI configuration. The same commands are suitable
for local verification or a future deployment workflow.

## Explore

Each paginated result is a consistently projected volumetric panel model, so
shape changes can be compared directly across the catalogue. The selected
detail also includes a scatterplot of all 1,812 records by pentagon adjacency
and modeled roundness.

Use the controls to:

- search by stable ball number;
- filter by adjacent-pentagon count, cluster signature, point group,
  isolated-pentagon status, chirality, roundness, and stitching status;
- sort by mathematically meaningful measures;
- open a ball in panel, primal-graph, or dual-graph form;
- rotate, zoom, change projection, reset, smooth, and export the selected ball
  as SVG;
- pin two to four balls for direct comparison, with synchronized or independent
  camera states;
- share the current state through the URL.

All interactive controls are keyboard reachable. Reduced-motion preferences
are respected, and status is never communicated by color alone.

## Mathematical language

The count 1,812 is up to graph isomorphism, not up to a particular geometric
embedding. It consists of 92 achiral graph classes and 1,720 chiral classes.
Counting both enantiomers of every chiral class gives 3,532 physical handed
realizations. This atlas intentionally includes one representative per graph,
so mirror partners are not separate records.

The source census and geometric modeling method are documented in Thomas
Fernique, [*Telstar Balls Gone Wild*](https://arxiv.org/abs/2606.28415)
(2026). Completeness and pairwise non-isomorphism are source provenance; the
application validates each encoded fullerene locally but does not rerun the
enumeration algorithm.

The **pentagon adjacency graph** has one node for each pentagonal face. Two
nodes are joined when their panels share a fullerene edge. It exposes:

- the number of pentagon–pentagon edges;
- connected pentagon clusters and the largest cluster;
- the isolated-pentagon rule;
- distances between pentagons.

The **dual graph** has one vertex per panel and one edge per shared panel edge.
Its pentagon vertices have degree five and its hexagon vertices degree six.

Roundness uses the source modeled-volume estimate after a force embedding and
three Catmull–Clark subdivisions. Under the equal-panel-area premise, its
relative squared-volume score is the relative isoperimetric quotient. See
[DATA.md](./DATA.md) for the exact definition, validation rules, provenance,
and licensing boundary.

## Project structure

```text
src/
  data/        loading, decompression, schema validation, derived metadata
  domain/      shared TypeScript types
  math/        fullerene topology and mathematical helpers
  rendering/   canvas, projection, smoothing, adjacency graph, SVG export
  ui/          atlas, URL state, inspector, filters, comparison, accessibility
tests/         Vitest unit and integration tests
```

The application is static and deploys from `dist/` after `npm run build`.

## License

Application code is MIT licensed. Dataset rights and upstream provenance are
documented separately in [DATA.md](./DATA.md).

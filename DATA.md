# Dataset notes

`public/balls.json.gz` contains the 1,812 records used by the atlas. The copy
at the repository root is retained as the source artifact; Vite serves the
schema-versioned copy in `public/`, generated deterministically by
`npm run prepare:data`. The catalogue and modeling method are described in Thomas
Fernique, [*Telstar Balls Gone Wild*](https://arxiv.org/abs/2606.28415)
(2026).

Each record currently contains:

- `vertices`: 60 three-dimensional coordinates;
- `faces`: 32 consistently wound polygonal faces;
- `vol`: the source dataset's volume-derived value;
- `sym`: a point-group label;
- `Psign`: a twelve-pentagon cluster signature;
- `status`: physical stitching availability;
- `valve`: the face selected for the valve.

The application derives edges, graph invariants, pentagon adjacency,
connected components, dual topology, distances, and display roundness at load
time. These values are deliberately not duplicated in the source file.

## Validation

The loader verifies the encoded cellulation of every record before showing it.
In particular, it checks:

- 60 vertices, 90 edges, and 32 faces;
- Euler characteristic 2;
- twelve pentagonal and twenty hexagonal faces;
- two incident faces per edge;
- consistent face winding;
- a signature accounting for twelve pentagons.

It does not rerun the source enumeration or prove that the 1,812 records are
pairwise non-isomorphic and complete. Those are provenance claims supplied by
the cited catalogue.

## Roundness

The source first constructs a force-directed embedding, then estimates volume
after three Catmull–Clark subdivisions by decomposing the resulting surface
into tetrahedra. The `vol` field is that modeled-volume estimate; it is not the
volume of the raw 60-coordinate mesh stored alongside it.

The displayed score is:

```text
roundness(ball) = 100 × (vol(ball) / vol(reference))²
```

The reference is ball 1, the maximum-`vol` structure in this dataset. Because
every ball uses the same twelve pentagonal and twenty hexagonal pieces, the
source treats their surface areas as equal; under that premise the score is
the relative isoperimetric quotient `q/qref`. It is not an absolute quotient.
Changing display smoothing does not change the source score.

## Handedness

The 1,812 records comprise 92 achiral classes and 1,720 chiral classes.
Counting both physical mirror realizations for every chiral class gives
`92 + 2 × 1,720 = 3,532` balls. This atlas stores one representative per
graph/enantiomeric pair.

## Provenance and rights

- Thomas Fernique, *Telstar Balls Gone Wild*, arXiv:2606.28415, 2026.
- Original interactive model:
  `https://lipn.univ-paris13.fr/~fernique/gallery/animball.html`.

The repository snapshot does not include the enumeration/generation program
or a separate license statement for `balls.json.gz`. The MIT license in
`LICENSE` applies to the application code and does not assert ownership of the
dataset.

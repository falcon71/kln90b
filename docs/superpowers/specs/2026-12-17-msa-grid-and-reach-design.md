# MSA grid from open data (#196) and the reach of the MSA and the ESA (#597)

## Why

The old grid ended at 56° S and held terrain without obstacles. The maintainer generated a new one from Copernicus
terrain and OpenStreetMap obstacles (`msa-generator`). Separately, both units read only the cell under the aircraft,
while the KLN 89 trainer reads every cell within about 5 NM. Near a higher cell ours can be thousands of feet low.

## What the trainer does

Read from the trainer's program and confirmed on CAL 1 with ten trips out of ten (2026-12-17):

- **MSA:** the highest cell that reaches into a box around the position: ±0.083183° of latitude (4.99 NM), and that
  divided by the cosine of the latitude in longitude.
- **ESA of a leg:** the highest of that boxed MSA at sample points: both ends, every crossing of a whole-degree parallel
  or meridian, and after each crossing a point moved toward the next cell corner. A long leg is first cut into pieces
  along its great circle, about one per 5° of latitude plus longitude.
- **The slip:** where latitude (or longitude) falls along the walk, the corner is taken one degree too far. The sample can
  then lie beyond the end of the leg (OBK to GRB reads 3500 instead of 3200), or miss a higher cell beside it (58C to
  61C reads 2800 instead of 3400).

## Approaches

1. **Clean rule:** the highest boxed MSA anywhere along the leg. Matches the definition in the guides (KLN 90B 3-33,
   KLN 89 3-59), but differs from the trainer on about 5 % of short trips.
2. **Copy the trainer's routine, slip included.** Matches the trainer exactly, also where it reads too low.
   **Chosen by the maintainer, 2026-12-17.**
3. **MSA only, ESA unchanged:** the ESA could be lower than the MSA at the aircraft's own position. Dropped.

## Design

**Commit 1, #196: the grid**

- `klncore/assets/msa.json` becomes the new file, byte for byte, header included.
- `MSA.init` keeps the parsed file. The lookup takes `south`, `north`, `west` and `rows` from it, and multiplies by 100.
- The MSA is dashed south of 60° S and from 74° N. The old grid's row 74° to 75° N goes; KLN 90B 3-1 ends there too.
- The license is ODbL 1.0. The attribution, the liability notice and the flight-simulation-only warning go into the root
  README and both units' READMEs. The packages carry them in the file's header.

**Commit 2, #597: the reach**

- `getMSA` applies the box. Rows outside the grid are skipped; a position outside it stays dashed.
- `getMSAFromTo` becomes the trainer's walk. `getMSAForRoute` stays the maximum over the legs.
- One comment in the code says that the slip is deliberate, with the trips that show it.
- `legLatitudeRange` is removed if nothing else uses it.
- The trainer check goes into `docs/kln89-trainer-record.md`, and the architecture documents follow.

**Calls made here, to be corrected if wrong**

- **Both units get the routine,** as core code. The slip is proven for the KLN 89 only; the maintainer expects the
  KLN 90B to behave the same.
- **The date line is not copied.** The trainer's comparison there would read a whole row around the earth. Ours wraps.
- **A leg without length** keeps the MSA of its point (#8). The trainer dashes it on CAL 1.
- **Dashes:** an ESA is dashed when an end or a crossing lies outside the grid. A corner sample outside it is ignored,
  because the slip can put it beyond the leg.

## Tests

- The file: its bounds, its size, its unit, and the cells of Everest and Aconcagua.
- The MSA: the positions of #597's table on a small synthetic grid, the date line, both edges of the coverage.
- The ESA: the geometry of the trainer's trips on a synthetic grid, with expected values worked out outside the code
  under test. No decoded trainer data enters the repository.
- Page tests that hold values of the old grid get the new values.
- The tick cost of a full flight plan is measured against today's code.

## Not included

The released KLN 90B on `master`, and the notice on the download page, which the maintainer updates.

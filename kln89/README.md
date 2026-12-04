# KLN 89B

A simulation of the Bendix/King KLN 89B GPS (software ORS 02) for Microsoft Flight Simulator 2024.

**It is in early development and not usable yet.** At the moment it powers on with its power knob and shows the frame
of its screen: the status column with fixed values, the page bar and the page id. The knobs walk through the page
types and their pages, and every page is a placeholder that names the roadmap session that builds it; CRSR puts the
cursor on its one field, and CLR steps that field. [docs/architecture.md](docs/architecture.md) describes the code,
[docs/font.md](docs/font.md) the display and its font, and [docs/roadmap.md](docs/roadmap.md) is the plan from here
to the first release.

## Building and testing

From the repository root, after `npm install`:

```bash
npm run build -w kln89       # → build/falcon71-kln89, or <communityDir>/falcon71-kln89
npm test -w kln89
npm run typecheck -w kln89
```

## Trying it in the sim

There is no aircraft with a KLN 89 yet, so the unit borrows the file names and the events of the KLN 90B and loads
in any aircraft that has the [KLN 90B](../kln90b/README.md):

1. Remove `falcon71-kln90b` from your Community folder. The two units cannot be installed together for now.
2. Build with `communityDir` set to your Community folder.
3. Load an aircraft with the KLN 90B. The KLN 89B's display is wider and lower than the KLN 90B's screen, so it
   shows in the middle of that screen with black above and below.

The OBS button is on the KLN 90B's left outer knob turned left, and the NRST button on the same knob turned right.
The KLN 90B's right knobs and right cursor button are the KLN 89B's knobs and CRSR button.
[HEvents.ts](src/HEvents.ts) has the full list.

Code shared with the KLN 90B is in [klncore](../klncore/README.md).

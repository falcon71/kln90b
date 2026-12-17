# KLN 89B

This is a simulation of the Bendix/King KLN 89B GPS (software ORS 02) for Microsoft Flight Simulator 2024.

**It is in development and not released yet.** The unit is built: it starts up as the real one does, runs a simulated
GPS receiver, shows every page of the real unit, navigates by Direct To and by flight plan, and flies SIDs, STARs and
non-precision approaches. No aircraft carries it yet, so for now it borrows the names of the
[KLN 90B](../kln90b/README.md) and loads in an aircraft built for that unit.

## Pilots

There is no download yet. The [home page](https://falcon71.github.io/kln90b/) of the KLN 90B will announce the KLN 89B
when it is released.

You can join our Discord community here:

[![Discord](https://discordapp.com/api/guilds/1203664270282334248/widget.png?style=banner2)](https://discord.gg/ZdQ6htedtT)

The unit follows the *KLN 89/89B Pilot's Guide* (006-08786-0000). What it leaves out: the search for a waypoint by its
name, the take-home mode, and the data base update, which stops where a real unit waits for its data loader. Beyond
the real unit it takes the PC keyboard, a route from the EFB, and it can be swapped in and out of an aircraft in
flight.

## Aircraft developers

Until the unit has names of its own, it is installed as the KLN 90B is. Include the following entry in your panel.cfg:

```
[VcockpitXX]
size_mm = 860,388
pixel_size = 860,388
texture=$KLN90B_Screen
htmlgauge00=NavSystems/GPS/KLN90B/KLN90B.html, 0, 0, 860,388
```

The KLN 89B's display is wider and lower than the KLN 90B's screen, so it shows in the middle of that panel with black
above and below.

Configure the unit with a `panel.xml`: [cfg/panel.xml](cfg/panel.xml) is a sample with every key. The instrument is
named `KLN89` there; the unit does not read the keys of an instrument named `KLN90B`.

Aircraft should only interact with the KLN 89B via H Events, which are listed in [HEvents.ts](src/HEvents.ts). The
KLN 89B has one pair of knobs and fewer buttons than the KLN 90B: its knobs and its CRSR button are the KLN 90B's right
ones, its OBS button is the KLN 90B's left outer knob turned left, and its NRST button the same knob turned right. A
few [LVars](src/LVars.ts) are available for animations and annunciators.

Both units read two `panel.xml` keys that let an aircraft address them the same way, for example when the GPS is an
attachment: `LVarPrefix`, the prefix of every LVar of the unit (`KLN90B_` by default in both units, for now), and
`FlightPlannerId`, the id of the Working Title flight planner that mirrors the active flight plan (`kln89` by
default).

[docs/aircraft-interface.md](docs/aircraft-interface.md) describes every H event, LVar, SimVar and `panel.xml` key.
**None of this is stable yet:** names and keys may change until the first release.

If you want to include the KLN 89B in your aircraft, write me a message.

## Building

This is one project of a monorepo; the [README of the repository root](../README.md) lists the others. You need
Node 22.18 or newer. From the repository root:

```bash
npm install                  # once
npm run build -w kln89       # → build/falcon71-kln89, or <communityDir>/falcon71-kln89
npm test -w kln89
npm run typecheck -w kln89
```

Set the environment variable `communityDir` to your sim's Community folder to build straight into it. Code shared
with the KLN 90B is in [klncore](../klncore/README.md).

## Trying it in the sim

1. Remove `falcon71-kln90b` from your Community folder. The two units have the same file names for now and cannot be
   installed together.
2. Build with `communityDir` set to your Community folder.
3. Load an aircraft that has the KLN 90B.

## Contributors

Feel free to open issues or send pull requests.

The entry class is [KLN89BCore.ts](src/KLN89BCore.ts). Other interesting classes are
[MainPage.tsx](src/pages/MainPage.tsx) and [PageTreeController.ts](src/pages/PageTreeController.ts).
[docs/architecture.md](docs/architecture.md) describes the code, [docs/font.md](docs/font.md) the display and its
font.

Numbers in the comments in the format 3-12 reference a page in the *KLN 89/89B Pilot's Guide* that contains further
information.

## License

This project is licensed under The GNU Lesser General Public License v3.0.

### Minimum safe altitude data

The minimum safe altitudes ([msa.json](../klncore/assets/msa.json)) are **for flight simulation only, not for real-world navigation**. They are
derived from open elevation and obstacle data by the [MSA generator](https://github.com/falcon71/msa-generator) and are
not validated aeronautical data. The file is not under the LGPL but under the
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Its notices:

- © OpenStreetMap contributors (ODbL 1.0)
- produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
- produced using Copernicus WorldDEM™-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
- The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30
- The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM™-90

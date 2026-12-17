# KLN 90B

This is a simulation of the Bendix/King KLN 90B GPS for the Microsoft Flight Simulator.

## Pilots

Please see the [home page](https://falcon71.github.io/kln90b/) for downloads and documentation.

You can join our Discord community here:

[![Discord](https://discordapp.com/api/guilds/1203664270282334248/widget.png?style=banner2)](https://discord.gg/ZdQ6htedtT)

## Aircraft developers

Include the following entry in your panel.cfg:

```
[VcockpitXX]
size_mm = 860,388
pixel_size = 860,388
texture=$KLN90B_Screen
htmlgauge00=NavSystems/GPS/KLN90B/KLN90B.html, 0, 0, 860,388
```

It is also advisable to use a [panel.xml](https://github.com/falcon71/kln90b/wiki/panel.xml-customization) for
configuration.

Aircraft should only interact with the KLN 90B via H Events. The events are listed
in [HEvents.ts](https://github.com/falcon71/kln90b/blob/main/kln90b/HEvents.ts). A
few [LVars](https://github.com/falcon71/kln90b/blob/main/kln90b/LVars.ts) are available for animations.

The [Wiki](https://github.com/falcon71/kln90b/wiki)  contains further useful information, such
as [Hot Swapping/Package detection
](https://github.com/falcon71/kln90b/wiki/Hot-Swapping-and-Package-Detection) and [External Annunciators
](https://github.com/falcon71/kln90b/wiki/External-Annunciators).

You are free to include the KLN 90B into your aircraft. If you do, write me a message. so I can include it in the list of aircraft that use the KLN 90B. If your aircraft is a payware aircraft, I would be happy to receive a copy.

## Building

This is one project of a monorepo; the [README of the repository root](../README.md) lists the others. You need
Node 22.18 or newer. From the repository root:

```bash
npm install                  # once
npm run build -w kln90b      # → build/falcon71-kln90b, or <communityDir>/falcon71-kln90b
npm test -w kln90b
npm run typecheck -w kln90b
```

Set the environment variable `communityDir` to your sim's Community folder to build straight into it. Code shared
with the KLN 89B is in [klncore](../klncore/README.md). The tests are described in [test/README.md](test/README.md).

## Contributors

Feel free to open issues or send pull requests.

The entry class is [KLN90B.tsx](https://github.com/falcon71/kln90b/blob/main/kln90b/KLN90B.tsx). Other interesting
classes are [MainPage.tsx](https://github.com/falcon71/kln90b/blob/main/kln90b/pages/MainPage.tsx)
and [PageTreeController.tsx](https://github.com/falcon71/kln90b/blob/main/kln90b/pages/PageTreeController.ts).

Numbers in the comments in the format 1-12 reference a page in
the [manual](https://www.bendixking.com/content/dam/bendixking/en/documents/document-lists/downloads-and-manuals/006-08773-0000-KLN-90B-Pilots-Guide.pdf)
that contains further information and reference.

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

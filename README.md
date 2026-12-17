# KLN 90B and KLN 89B

Simulations of the Bendix/King KLN 90B and KLN 89B GPS units for Microsoft Flight Simulator 2024.

**Pilots:** downloads and documentation for the KLN 90B are on the [home page](https://falcon71.github.io/kln90b/).
The KLN 89B is in development and not released yet.

## Projects

| Project | What it is |
|---|---|
| [kln90b](kln90b/README.md) | The KLN 90B. Released; aircraft developers find their information here. |
| [kln89](kln89/README.md) | The KLN 89B (ORS 02). In development. |
| [klncore](klncore/README.md) | Code that both units share. |

## Building

You need Node 22.18 or newer.

```bash
npm install          # once
npm run build        # both units → build/falcon71-kln90b and build/falcon71-kln89
npm test             # all tests
npm run typecheck    # the TypeScript check
```

Add `-w kln90b`, `-w kln89` or `-w klncore` to run a command for one project only, or run it inside the project's
folder.

To build straight into the sim, set the environment variable `communityDir` to your Community folder and build
**one unit** (`npm run build -w kln90b`). Install only one of the two units at a time for now: the KLN 89B still
uses the file names of the KLN 90B, so building both into the Community folder makes them overwrite each other in
the sim.

## Contributing

Feel free to open issues or send pull requests. KLN 89 work happens on the branch `kln89`.

## License

This project is licensed under The GNU Lesser General Public License v3.0.

### Minimum safe altitude data

The minimum safe altitudes ([msa.json](klncore/assets/msa.json)) are **for flight simulation only, not for real-world navigation**. They are
derived from open elevation and obstacle data by the [MSA generator](https://github.com/falcon71/msa-generator) and are
not validated aeronautical data. The file is not under the LGPL but under the
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Its notices:

- © OpenStreetMap contributors (ODbL 1.0)
- produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
- produced using Copernicus WorldDEM™-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
- The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30
- The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM™-90

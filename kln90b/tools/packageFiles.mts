// Loaded by the unit's rollup config through Node's type stripping: erasable syntax only, no project imports.

/**
 * Where the build writes the generated ephemeris file (gps_ephemeris.json) inside the package. Aircraft and the
 * hot-swap bridge page look for the file at this path, so a test pins the literal (test/unit/tools/packageFiles.test.ts).
 */
export const EPHEMERIS_ASSETS_DIR = 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/Assets';

// Loaded by the unit's rollup config through Node's type stripping: erasable syntax only, no project imports.

/**
 * TEMPORARY: the folder of the instrument inside the package. It is the folder of the KLN 90B, so that an aircraft
 * built for the KLN 90B loads the unit (kln89/CLAUDE.md).
 */
export const INSTRUMENT_DIR = 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B';

/** TEMPORARY: the name of the bundle, which the template file and the bridge page of an aircraft load */
export const BUNDLE_FILE = 'KLN90B.js';

/** TEMPORARY: the name of the stylesheet, which the template file and the bridge page of an aircraft link */
export const STYLESHEET_FILE = 'KLN90B.css';

/** The folder of the font files, below the folder of the instrument */
export const ASSETS_DIR = 'Assets';

/**
 * Where the build writes the generated ephemeris file (gps_ephemeris.json) inside the package: the Assets folder of the
 * instrument, which the bridge page of an aircraft probes (a test pins the literal).
 */
export const EPHEMERIS_ASSETS_DIR = `${INSTRUMENT_DIR}/${ASSETS_DIR}`;

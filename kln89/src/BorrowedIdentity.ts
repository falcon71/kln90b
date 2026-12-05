/**
 * TEMPORARY: the names under which an aircraft built for the KLN 90B finds the instrument. Such an aircraft either
 * names the template file in its panel.cfg, or it brings a bridge page of its own (the KLN 90B wiki, "Hot Swapping and
 * Package Detection"). The bridge page holds the template itself and only loads the bundle, so the bundle must
 * register the element and use the template id that the bridge page expects.
 *
 * Once there is a KLN 89 aircraft, these become the KLN 89B's own names ("kln-89b", "KLN89B"), together with the event
 * strings in HEvents.ts and the file names in resources/.
 */

/** The custom element the bundle registers */
export const ELEMENT_NAME = 'kln-90b';

/** The id of the template script, in resources/…/KLN90B.html and in the bridge page of an aircraft */
export const TEMPLATE_ID = 'KLN90B';

/**
 * The folder of the instrument in the package, which coui:// URLs name: the receiver loads its ephemeris and the emptied
 * gps_sbas.json from its Assets folder. The KLN 90B's folder, as tools/packageFiles.mts builds it (INSTRUMENT_DIR); a
 * test holds the two equal
 */
export const INSTRUMENT_PATH = 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B';

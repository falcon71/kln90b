import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {KnobSelect} from "../controls/selects/KnobSelect";
import {AltitudeUnit, BaroUnit, DistanceUnit} from "../data/UnitFormat";
import {UNIT_KPH} from "../Screen";

/** The choices of a unit in the order of the knob, the setting's value with its text; the default first */
type Choices<T> = readonly (readonly [T, string])[];

/** `"` is padded to the two cells of the field (the trainer) */
const BARO_UNITS: Choices<BaroUnit> = [['inHg', '" '], ['mB', 'mB'], ['hP', 'hP']];
/** `m` is padded to the two cells of the field (the trainer) */
const ALTITUDE_UNITS: Choices<AltitudeUnit> = [['ft', 'ft'], ['m', 'm ']];
/** The speed unit follows the distance unit; `k/h` is a glyph of two cells (the trainer) */
const DISTANCE_UNITS: Choices<DistanceUnit> = [['nm', 'nm-kt'], ['km', `km-${UNIT_KPH}`]];

type Set8Children = {
    baro: KnobSelect,
    altitude: KnobSelect,
    distance: KnobSelect,
};

/**
 * SET 8, the units (3-58, ORS 02; spec of session 2, section 10; the KLN 89 trainer, 2026-12-05,
 * docs/kln89-trainer-data/2026-12-05/report-startup-pages.md, section 5; the SET video). Rev 4's figure with the
 * barometer unit alone shows ORS 01 (spec, section 3). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |   SET UNITS:   |   3-12
 * row 1  |Baro    : "     |   `:` 8, the field 10-11
 * row 2  |Alt-APT : ft    |   `:` 8, the field 10-11
 * row 3  |Dist-Vel: nm-kt |   `:` 8, the field 10-14
 * ```
 *
 * - Three selects (KnobSelect): the inner knob changes the unit at once, without ENT, and every display of the unit
 *   follows from the next tick (UnitFormat). ENT and CLR do nothing.
 * - CRSR puts the cursor on Baro. Counter-clockwise from Baro the outer knob goes on to the mode field `Leg` of the
 *   status column and stops there (the trainer; design of session 13, section 8.3). It stops at Dist-Vel.
 * - The units are the user settings baroUnit, altitudeUnit and distanceUnit; a stored value outside the lists shows as
 *   the default, as UnitFormat reads it.
 */
export class Set8Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 8;
    readonly children: UIElementChildren<Set8Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const settings = props.userSettings;
        this.children = new UIElementChildren<Set8Children>({
            baro: Set8Page.select(BARO_UNITS, () => settings.getSetting('baroUnit').get(), unit => settings.getSetting('baroUnit').set(unit)),
            altitude: Set8Page.select(ALTITUDE_UNITS, () => settings.getSetting('altitudeUnit').get(), unit => settings.getSetting('altitudeUnit').set(unit)),
            distance: Set8Page.select(DISTANCE_UNITS, () => settings.getSetting('distanceUnit').get(), unit => settings.getSetting('distanceUnit').set(unit)),
        });
        this.cursorController = new CursorController(this.children);
    }

    /** A select over the choices of one setting */
    private static select<T>(choices: Choices<T>, get: () => T, set: (value: T) => void): KnobSelect {
        return new KnobSelect(
            choices.map(([, text]) => text),
            () => Math.max(0, choices.findIndex(([value]) => value === get())),
            index => set(choices[index][0]),
        );
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'   SET UNITS:   \nBaro    : '}{c.get('baro').render()}{'    \nAlt-APT : '}{c.get('altitude').render()}
                {'    \nDist-Vel: '}{c.get('distance').render()}{' '}
            </pre>
        );
    }
}

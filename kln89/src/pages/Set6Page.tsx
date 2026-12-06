import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {KnobSelect} from "../controls/selects/KnobSelect";
import {LengthSelect} from "../controls/selects/LengthSelect";
import {shownLength, stepLength} from "../data/NearestCriteria";
import {AltitudeUnit} from "../data/UnitFormat";
import {SURFACE_HRD, SURFACE_HRD_SFT} from "@klncore/data/navdata/NearestSurfaces";

type Set6Children = {
    length: LengthSelect,
    surface: KnobSelect,
};

const SURFACES = ['HRD', 'ANY'];

const unitOf = (props: PageProps): AltitudeUnit => props.unitFormat.altitudeUnit() === 'm' ? 'm' : 'ft';

/**
 * SET 6, the criteria of the nearest airports (KLN 89 3-28; the KLN 89 trainer, 2026-12-06). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  | NEAREST APT    |
 * row 1  |   CRITERIA     |
 * row 2  |Length:  1000ft |   the field in cells 9-14
 * row 3  |Surface: ANY    |   the field in cells 9-11
 * ```
 *
 * - Two fields, the length and the surface. The inner knob changes the field at once, without ENT; ENT and CLR do
 *   nothing and the cursor stays. Every change saves the setting and has the nearest airport list filter again
 *   (updateAirportFilters), so that the list follows at the next calculation tick.
 * - The length is 1000 to 5000 ft in steps of 100, or 300 to 1500 m with SET 8 in meters, wrapping at the ends
 *   (NearestCriteria). It is kept in feet; a change of the unit shows the length converted.
 * - The surface is HRD (hard only) or ANY (hard and soft).
 */
export class Set6Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 6;
    readonly children: UIElementChildren<Set6Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const lengthSetting = props.userSettings.getSetting('nearestAptMinRunwayLength');
        const surfaceSetting = props.userSettings.getSetting('nearestAptSurface');
        this.children = new UIElementChildren<Set6Children>({
            length: new LengthSelect(
                () => {
                    const unit = unitOf(props);
                    return `${String(shownLength(lengthSetting.get(), unit)).padStart(4, '0')}${unit === 'm' ? 'm ' : 'ft'}`;
                },
                direction => {
                    lengthSetting.set(stepLength(lengthSetting.get(), unitOf(props), direction));
                    props.nearestLists.updateAirportFilters();
                },
            ),
            surface: new KnobSelect(
                SURFACES,
                () => surfaceSetting.get() === SURFACE_HRD ? 0 : 1,
                index => {
                    surfaceSetting.set(index === 0 ? SURFACE_HRD : SURFACE_HRD_SFT);
                    props.nearestLists.updateAirportFilters();
                },
            ),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        return (
            <pre>
                {' NEAREST APT    \n   CRITERIA     \nLength:  '}{this.children.get('length').render()}{' \nSurface: '}{this.children.get('surface').render()}{'    '}
            </pre>
        );
    }
}

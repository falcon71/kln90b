import {UnitType} from "@microsoft/msfs-sdk";
import {digits, Editor} from "./Editor";
import {PageProps} from "../../pages/Page";
import {formatDistance4} from "../../data/Format";

/**
 * A distance in the unit of SET 8, seven cells: `  3.7nm` (3-56, 3-57; spec of session 6, section 6.4; the KLN 89
 * trainer, 2026-11-26). The parts: the hundreds, the tens, the ones and the tenth of the unit, 0.0 to 999.9 (the trainer
 * took 400.0 and 999.9, #288); the unit stands in the last two cells. The value is in NM, the unit only of the display
 * and the entry: an entry in km is handed on in NM.
 *
 * Closed, a value shows as the distances of INT 2: one decimal below 100, none from 100 on, right aligned in five cells.
 * Without a value it shows `___._nm`, the R/D form of a creation (the trainer), or `-----nm` when its owner says that a
 * missing value is dashed (a stored waypoint without a reference, #286).
 *
 * The unit of an open entry is the one of the editor's construction; SET 8 cannot change while the entry is open,
 * because it is another page.
 */
export class DistanceEditor extends Editor<number> {

    /**
     * @param props the services: the unit of SET 8
     * @param value the distance in NM; null for none
     * @param onEnter called with the entered distance in NM; false refuses it, and the cursor stays (Editor)
     * @param dashed whether a missing value shows dashes rather than underscores
     */
    constructor(private readonly props: PageProps, private readonly value: () => number | null, onEnter: (nm: number) => boolean | void,
                private readonly dashed: () => boolean = () => false) {
        super([{values: digits(9)}, {values: digits(9)}, {values: digits(9)}, '.', {values: digits(9)}, props.unitFormat.distanceUnit()], onEnter);
    }

    protected closedText(): string {
        const unitFormat = this.props.unitFormat;
        const unit = unitFormat.distanceUnit();
        const value = this.value();
        if (value === null) {
            return this.dashed() ? `-----${unit}` : `___._${unit}`;
        }
        return `${formatDistance4(unitFormat.distance(value)).padStart(5, ' ')}${unit}`;
    }

    protected partsToValue([hundreds, tens, ones, tenths]: number[]): number {
        const value = (hundreds * 1000 + tens * 100 + ones * 10 + tenths) / 10;
        return this.props.unitFormat.distanceUnit() === 'km' ? UnitType.KILOMETER.convertTo(value, UnitType.NMILE) : value;
    }
}

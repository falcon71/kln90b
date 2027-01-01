import {SelectField} from "./SelectField";
import {
    EventBus,
    Facility,
    FacilityClient,
    FacilitySearchType,
    FacilityType,
    FSComponent,
    ICAO,
    IcaoValue,
    Publisher,
    VNode,
} from "@microsoft/msfs-sdk";
import {UiElement, UIElementChildren} from "../../pages/Page";
import {StatusLineMessageEvents} from "../StatusLine";


export type WaypointFieldsetTypes = {
    ident0: SelectField;
    ident1: SelectField;
    ident2: SelectField;
    ident3: SelectField;
    ident4: SelectField;
}

const CHARSET = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ' ', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];

/**
 * The first cell of an ident offers no blank on the knob or the keyboard (#374, checked in the KLN 89 trainer,
 * 2026-10-15): the wheel runs A to Z and 0 to 9 and round again. The charset keeps the blank, so a cell that holds one
 * (an empty ident, or one the page was left with) still shows it and the indices stay the shared ones
 */
class FirstCellSelectField extends SelectField {

    private step(direction: 1 | -1): void {
        const length = this.valueSet.length;
        do {
            this.value = (this.value + direction + length) % length;
        } while (this.valueSet[this.value] === ' ');
        this.changedCallback(this.value);
    }

    override innerLeft(): boolean {
        this.step(-1);
        return true;
    }

    override innerRight(): boolean {
        this.step(1);
        return true;
    }

    public override keyboard(key: string): boolean {
        return key !== ' ' && super.keyboard(key);
    }
}

export abstract class WaypointSelector<T extends Facility> implements UiElement {


    readonly children: UIElementChildren<WaypointFieldsetTypes>;
    private readonly facilityType: FacilityType;
    private statusLineMessagePublisher: Publisher<StatusLineMessageEvents>;
    /** Counts the look-ups and the cancels, so that the answer of an older look-up than the latest is dropped (#726) */
    private searchCount = 0;

    protected constructor(bus: EventBus,
                          private ident: string,
                          private facilityLoader: FacilityClient,
                          private readonly length: number,
                          private readonly facilitySearchType: FacilitySearchType,
                          private readonly changedCallback: (facility: T | string) => void) {
        const childMap: { [key: string]: SelectField } = {};

        for (let i = 0; i < length; i++) {
            const fieldClass = i === 0 ? FirstCellSelectField : SelectField;
            childMap[`ident${i}`] = new fieldClass(CHARSET, CHARSET.indexOf(ident.padEnd(length, " ").substring(i, i + 1)), idx => this.saveChar.bind(this)(idx, i));
        }

        this.children = new UIElementChildren<WaypointFieldsetTypes>(childMap);

        switch (facilitySearchType) {
            case FacilitySearchType.Airport:
                this.facilityType = FacilityType.Airport;
                break;
            case FacilitySearchType.Vor:
                this.facilityType = FacilityType.VOR;
                break;
            case FacilitySearchType.Ndb:
                this.facilityType = FacilityType.NDB;
                break;
            case FacilitySearchType.Intersection:
                this.facilityType = FacilityType.Intersection;
                break;
            case FacilitySearchType.User:
                this.facilityType = FacilityType.USR;
                break;
            default:
                throw new Error(`Facility not supported: ${this.facilitySearchType}`);
        }

        this.statusLineMessagePublisher = bus.getPublisher<StatusLineMessageEvents>();
    }

    render(): VNode {
        return (<span>
            {...this.children.getall().map(c => c.render())}
        </span>);
    }

    tick(blink: boolean): void {
    }

    public setValue(ident: string): void {
        if (this.ident === ident) {
            return;
        }
        this.ident = ident;
        this.applyIdentToFields();
    }

    /** The page is left: an answer still to come changes nothing any more (#726) */
    public cancel(): void {
        this.searchCount++;
    }

    public setReadonly(readonly: boolean): void {
        for (let i = 0; i < this.length; i++) {
            this.children.get(`ident${i}` as any).isReadonly = readonly;
        }
    }

    protected isValidResult(facility: T): boolean {
        return true;
    }

    private saveChar(charIdx: number, idx: number): void {
        //#343: a character after a blank cell keeps the gap, checked in the KLN 89 trainer (2026-10-15)
        let enteredIdent = this.ident.padEnd(idx, " ").substring(0, idx) + CHARSET[charIdx];
        this.ident = enteredIdent;
        const search = ++this.searchCount;

        //console.log("searching for", enteredIdent);
        this.facilityLoader.searchByIdentWithIcaoStructs(this.facilitySearchType, enteredIdent, 100).then(async icaos => {
            icaos = icaos.sort(this.listSortFunction);

            if (this.ident !== enteredIdent || search !== this.searchCount) {
                console.log("cancelled searchByIdent", this.ident, enteredIdent); //The user changed the value quicker than we could search for facilities. Another search will already be underway
                return;
            }

            let resultFound = 0;
            for (const icao of icaos) {
                const facility = await this.facilityLoader.getFacility(this.facilityType, icao) as unknown as T;
                if (this.ident !== enteredIdent || search !== this.searchCount) {
                    console.log("cancelled getFacility", this.ident, enteredIdent); //The user changed the value quicker than we could search for facilities. Another search will already be underway
                    return;
                }
                if (this.isValidResult(facility)) {
                    if (resultFound == 0) {
                        //console.log("set ident for unique entry", facility.icao, this.ident, enteredIdent);
                        this.ident = facility.icaoStruct.ident;
                        enteredIdent = this.ident;
                        this.changedCallback(facility);
                    } else if (resultFound == 1) {
                        if (this.ident === facility.icaoStruct.ident) {
                            this.statusLineMessagePublisher.pub("statusLineMessage", "DUP IDENT");
                        }
                        break;
                    }
                    resultFound++;
                }
            }
            if (resultFound === 0) {
                //console.log("set ident nothing found", enteredIdent);
                this.changedCallback(enteredIdent);
            }

            this.applyIdentToFields();
        });
    }

    private listSortFunction(aIcao: IcaoValue, bIcao: IcaoValue): number {
        if (aIcao.ident === bIcao.ident) {
            return ICAO.valueToStringV2(aIcao).localeCompare(ICAO.valueToStringV2(bIcao));
        }

        return aIcao.ident.localeCompare(bIcao.ident);
    }

    private applyIdentToFields(): void {
        const ident = this.ident.padEnd(this.length, " ");

        for (let i = 0; i < this.length; i++) {
            this.children.get(`ident${i}` as any).value = CHARSET.indexOf(ident.substring(i, i + 1));
        }
    }


}
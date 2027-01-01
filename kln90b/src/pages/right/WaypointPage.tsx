import {Facility, FacilityClient, ICAO, IcaoValue} from "@microsoft/msfs-sdk";
import {PageProps} from "../Page";
import {SixLineHalfPage} from "../FiveSegmentPage";
import {WaypointPageState} from "../../data/VolatileMemory";
import {MAX_SCROLL_SPEED, Scanlist} from "@klncore/data/navdata/Scanlist";
import {AirportNearestList, isNearestWpt, NdbNearestList, NearestWpt, unpackFacility, VorNearestList} from "@klncore/data/navdata/NearestList";
export {isNearestWpt, unpackFacility} from "@klncore/data/navdata/NearestList";
import {NearestSelector} from "../../controls/selects/NearestSelector";
import {WaypointSelector} from "../../controls/selects/WaypointSelector";
import {buildIcaoStructIdentOnly} from "@klncore/data/navdata/IcaoBuilder";

type ScrollDirection = -1 | 1;

const SPEEDSTEP = 350;
const SPEEDSTEP_SIZE = 1.5;

/**
 * 3-21
 * The faster the know is rotated, the faster the rate of scanning. We only receive single events, so we base the speed
 * on the rate of events in a timeframe. In other words, the speed increases, the longer the knob is held.
 */
class ScanHandler {

    public isSearchRunning: boolean = false;
    //todo we could use InputAcceleration from the sdk for this
    private lastScrollTime: number = 0;
    private lastScrollSpeed: number = 1;
    private lastScrollDirection: ScrollDirection = 1;

    constructor(private scanList: Scanlist, private facilityLoader: FacilityClient) {
    }

    public async scanLeft(lastIcao: IcaoValue): Promise<Facility | null> {
        return this.scan(lastIcao, -1);
    }

    public async scanRight(lastIcao: IcaoValue): Promise<Facility | null> {
        return this.scan(lastIcao, 1);
    }

    private getScrollSpeed(direction: ScrollDirection): number {
        let speed: number = 1;
        const now = Date.now();
        if (this.lastScrollDirection === direction && now - this.lastScrollTime <= SPEEDSTEP) {
            speed = this.lastScrollSpeed * SPEEDSTEP_SIZE;
        }

        console.log("Scroll: ", now - this.lastScrollTime, speed);

        this.lastScrollDirection = direction;
        this.lastScrollTime = now;
        this.lastScrollSpeed = Math.min(speed, MAX_SCROLL_SPEED);
        return Math.min(Math.floor(speed), MAX_SCROLL_SPEED) * direction;
    }

    private async scan(lastIcao: IcaoValue, direction: ScrollDirection): Promise<Facility | null> {
        const scrollSpeed = this.getScrollSpeed(direction); //We always want to execute this, so we still have the correct speed
        if (this.isSearchRunning) {
            throw new Error("I'm already scanning, you are calling me too fast!");
        }
        this.isSearchRunning = true;
        try {
            const nextIcao = await this.scanList.getNext(lastIcao, scrollSpeed);

            if (nextIcao === null) {
                return null
            }
            return await this.facilityLoader.getFacility(ICAO.getFacilityTypeFromValue(nextIcao), nextIcao) as any;
        } finally {
            this.isSearchRunning = false; //#429: also after a step whose waypoint does not load, or the scan stops for good
        }
    }
}

export abstract class WaypointPage<T extends Facility> extends SixLineHalfPage {
    public facility: T | NearestWpt<T> | null;
    protected ident: string;
    //-1 if this is not an ACT page
    protected activeIdx: number;
    private scanHandler: ScanHandler;
    //#268: the rank the cursor is parked on (3-24), null while the cursor is elsewhere. The cursor does not survive a
    //new page, so neither does the rank
    private parkedRank: number | null = null;
    /**
     * #487: whether the page shows the waypoint of its memory, which a deletion can clear under it. A confirmation page
     * and an ACT page show the waypoint they were given
     */
    private readonly followsMemory: boolean;

    protected constructor(props: PageProps) {
        super(props);

        if (isWaypointPageProps<T>(props)) {
            if (isNearestWpt(props.facility)) {
                //3-23 This branch can only occur, when the nearest emergency airport is shown. In this case we must update the memory location
                this.facility = props.facility;
                this.getMemory().facility = props.facility;
                const facility = unpackFacility(this.facility);
                this.ident = facility.icaoStruct.ident;
                this.getMemory().ident = this.ident;
                this.getScanlist().sync(facility.icaoStruct);
                this.followsMemory = true;
            } else { //This branch occurs, when the page is shown temporarily for confirmation or in the ACT page. We do not want to set the memory location
                this.facility = props.facility;
                if (this.facility === null) {
                    this.ident = "";
                } else {
                    this.ident = props.facility.icaoStruct.ident;
                }
                this.followsMemory = false;
            }
            if (isActiveWaypointPageProps(props)) {
                this.activeIdx = props.idx;
            } else {
                this.activeIdx = -1;
            }
        } else {
            this.facility = this.getMemory().facility;
            const facility = unpackFacility(this.facility);
            if (facility) {
                this.ident = facility.icaoStruct.ident;
                this.getScanlist().sync(facility.icaoStruct);
            } else {
                this.ident = this.getMemory().ident;
            }

            this.activeIdx = -1;
            this.followsMemory = true;
        }
        this.scanHandler = new ScanHandler(this.getScanlist(), this.props.facilityLoader);
    }

    public abstract getScanlist(): Scanlist;

    override tick(blink: boolean) {
        if (this.followsMemory && this.facility !== null && this.getMemory().facility === null) {
            //#487: the waypoint was removed (VolatileMemory.onFacilityRemoved), and the page goes to its empty state, as
            //the USR page of the KLN 89 trainer did (2026-11-26). Each page updates its fields in changeFacility
            this.changeFacility(this.getMemory().ident);
        }
        super.tick(blink);
        const nearestSelector = this.children.get("nearestSelector");
        if (isNearestWpt(this.facility) && nearestSelector && (nearestSelector as NearestSelector).isFocused) {
            //3-24 the waypoint will be continuously updated: the page shows whatever waypoint holds the parked rank (#268)
            if (this.parkedRank === null) {
                this.parkedRank = this.facility.index;
            }
            const nearestList: NearestWpt<T>[] = this.getNearestList()!.getNearestList() as any;
            const idx = Math.min(this.parkedRank, nearestList.length - 1);
            if (idx > -1) {
                const newFacility = nearestList[idx];
                if (newFacility != this.facility) {
                    this.followNearest(newFacility);
                }
            }
        } else {
            this.parkedRank = null;
        }
    }

    /**
     * 3-24: the parked nearest rank is now held by another waypoint (#268). A nested page whose parent must know about
     * the change overrides this (#535)
     */
    protected followNearest(fac: NearestWpt<T>): void {
        this.changeFacility(fac);
    }

    override scanLeft(): boolean {
        if (this.scanHandler.isSearchRunning) {
            return true;
        }
        const position = this.getScanPosition();
        if (isNearestWpt(position) && position.index > -1) {
            if (position.index === 0 && this.facility !== null) {
                return true; //left end, nothing to do
            }
            const nearestListGenerator = this.getNearestList()!;
            const nearestlist = nearestListGenerator.getNearestList();
            if (nearestlist.length > 0) {
                const newIndex = Math.min(nearestlist.length - 1, Math.max(position.index - 1, 0)); //#714: nr 1 itself from a last match that is nr 1
                this.changeFacility(nearestlist[newIndex] as any);
            }
        } else {
            this.scanHandler.scanLeft(this.getScanStart()).then(nextFacility => {
                if (nextFacility === null) { //End of waypointlist, move to the nearestlist if avaiable
                    const nearestlist = this.getNearestList()?.getNearestList() ?? [];
                    if (nearestlist.length > 0) {
                        this.changeFacility(nearestlist[nearestlist.length - 1] as any);
                    } else {
                        this.showLastMatch();
                    }
                } else {
                    this.changeFacility(nextFacility as any);
                }
            });
        }
        return true;
    }

    override scanRight(): boolean {
        if (this.scanHandler.isSearchRunning) {
            return true;
        }
        const position = this.getScanPosition();
        if (isNearestWpt(position) && position.index > -1) {
            const nearestListGenerator = this.getNearestList()!;
            const nearestlist = nearestListGenerator.getNearestList();
            const newIndex = position.index + 1;
            if (newIndex >= nearestlist.length) { //End of nearest list, move to the beginning of the scanlist
                const startIcao = this.getScanlist().start();
                if (startIcao === null) {
                    this.changeFacility("0    "); //No database??
                } else {
                    this.props.facilityLoader.getFacility(ICAO.getFacilityTypeFromValue(startIcao), startIcao)
                        .then((nextFacility) => this.changeFacility(nextFacility as any));
                }
            } else {
                this.changeFacility(nearestlist[newIndex] as any);
            }
        } else {
            this.scanHandler.scanRight(this.getScanStart()).then(nextFacility => {
                if (nextFacility !== null) {
                    this.changeFacility(nextFacility as any);
                } else {
                    this.showLastMatch();
                }
            });
        }
        return true;

    }

    /**
     * Makes the waypoint of a page shown for approval the current one of its type, which a new page of the type then shows
     * (WaypointConfirmPage; #694)
     */
    public makeCurrent(): void {
        const memory = this.getMemory();
        memory.facility = this.facility;
        memory.ident = this.ident;
    }

    /**
     * #720: gives an ident without a match up. The pages of an approval and of ACT show no memory, so they leave it alone. A
     * look-up that has not answered yet is canceled, as on the KLN 89: its answer would bring the typed ident back (#726)
     */
    public override left(): void {
        this.cancelLookUps();
        if (this.followsMemory) {
            this.getMemory().showLastMatch();
        }
    }

    /** Cancels the look-up of the ident selector, here or on a page within this one (#726) */
    public cancelLookUps(): void {
        this.children.walk(child => {
            if (child instanceof WaypointSelector) {
                child.cancel();
            }
        });
    }

    protected abstract getMemory(): WaypointPageState<T>;

    /**
     * Where the scan stands: the waypoint shown, else the last match (#202). A last match that is a nearest waypoint is
     * the list's own entry, whose index follows the list, so that the scan goes on in the nearest list (the KLN 89
     * trainer, 2026-12-31, #714; 3-21 to 3-23 do not describe the case). Null for a typed ident without either
     */
    private getScanPosition(): T | NearestWpt<T> | null {
        return this.facility ?? this.getMemory().lastMatch;
    }

    /**
     * The waypoint a scan of the complete list starts from: the one shown, else the last one the ident entry matched (#202, 3-21, KLN 89
     * trainer 2026-10-07), else the typed ident
     */
    private getScanStart(): IcaoValue {
        const position = unpackFacility(this.getScanPosition());
        return position === null ? buildIcaoStructIdentOnly(this.ident.padEnd(5, " ")) : position.icaoStruct;
    }

    /**
     * #642: a scan step that finds no neighbor arrives where it started. From a typed ident without a match that is the
     * last match, which is not on the page yet (the KLN 89 trainer, 2026-12-31; 3-21 does not describe the case).
     * Nothing happens at the end of the list with a waypoint shown
     */
    private showLastMatch(): void {
        const lastMatch = unpackFacility(this.getMemory().lastMatch);
        if (this.facility === null && lastMatch !== null) {
            this.changeFacility(lastMatch);
        }
    }

    protected abstract getNearestList(): AirportNearestList | VorNearestList | NdbNearestList | null;

    /**
     * 4-10, #294: the index in FPL 0 of the waypoint an ACT page shows, null on the other pages and for a Direct To outside the plan
     */
    protected getActiveArrowFplIdx(): number | null {
        return this.activeIdx > 0 ? this.activeIdx - 1 : null;
    }

    /**
     * 4-10, the KLN 89 trainer, 2026-11-29 (#546): the ACT pages are for viewing, so no field that belongs to the waypoint
     * (position, frequency, magnetic variation, Ref, Rad, Dis, elevation, runway) takes the cursor there, for every
     * waypoint type, also for a Direct To outside FPL 0. The remarks and the procedure lists of ACT 7 and ACT 8 stay usable.
     * The waypoint's own pages keep all their fields.
     */
    protected isActPage(): boolean {
        return this.activeIdx !== -1;
    }

    protected getActiveIdxText(): string {
        if (this.activeIdx === -1) { //Not the act page
            return "";
        } else if (this.activeIdx === 0) { //Direct to
            return "   ";
        }
        return (this.activeIdx).toString().padStart(2, " ") + " ";
    }

    protected changeFacility(fac: T | NearestWpt<T> | string) {
        if (fac === undefined) {
            console.error("Somehow the facility got undefined, ignoring...");
            return;
        }

        if (typeof fac === "string") {
            //#202: a typed ident that matches nothing replaces the last match. Nested pages call this again with the memory
            //already cleared, so the memory decides
            const memoryFacility = this.getMemory().facility;
            if (memoryFacility !== null) {
                this.getMemory().lastMatch = memoryFacility;
            }
            this.facility = null;
            this.ident = fac;
        } else {
            this.facility = fac;
            const facility = unpackFacility(this.facility);
            this.ident = facility.icaoStruct.ident;
            this.getScanlist().sync(facility.icaoStruct);
        }

        this.getMemory().facility = this.facility;
        this.getMemory().ident = this.ident;
        this.requiresRedraw = true;
    }

}

export interface WaypointPageProps<T extends Facility> extends PageProps {
    facility: T | NearestWpt<T>;
}

export function isWaypointPageProps<T extends Facility>(props: PageProps): props is WaypointPageProps<T> {
    return "facility" in props;
}

export interface ActiveWaypointPageProps<T extends Facility> extends PageProps {
    facility: T | null;
    idx: number,
}

export function isActiveWaypointPageProps<T extends Facility>(props: PageProps): props is ActiveWaypointPageProps<T> {
    return "idx" in props;
}

export function isWapointPage(page: any): page is WaypointPage<Facility> {
    return "facility" in page;
}
import {EventBus, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN, UiElement} from "../../pages/Page";
import {Hardware} from "../../Hardware";
import {Flightplan, KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {getWptSuffix} from "../../data/navdata/ProcedureTexts";
import {Sensors} from "../../Sensors";
import {canMoveArcEntry, moveArcEntry} from "@klncore/data/flightplan/ArcEntryMove";
import {StatusLineMessageEvents} from "../StatusLine";
import type {FlightPlanWaypint} from "../FlightplanList";

export class SuperNav5DirectToSelector implements UiElement {

    public readonly children = NO_CHILDREN;
    protected readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private legs: KLNFlightplanLeg[];
    private isInitialized: boolean = false;
    private idx: number = 0;

    private isMovingArc = false;


    /**
     * @param isWindowShown #394: the knob is pulled and the page's menu is closed (SuperNav5Page.isScanWindowShown)
     */
    constructor(private readonly bus: EventBus, private readonly hardware: Hardware, private readonly flightplan: Flightplan, private readonly activeWpt: ActiveWaypoint, private readonly sensors: Sensors, private readonly isWindowShown: () => boolean) {
        this.legs = flightplan.getLegs();
    }

    public render(): VNode | null {
        return (
            <span ref={this.ref} class="super-nav5-directto-window d-none inverted">    </span>);
    }

    public tick(blink: boolean): void {
        if (this.hardware.isScanPulled) {
            this.start();
            //#394: the open menu takes the place of the scan window; the window keeps its waypoint
            if (this.isWindowShown()) {
                this.ref.instance.classList.remove("d-none");
            } else {
                this.ref.instance.classList.add("d-none");
            }
            if (this.legs.length === 0) {
                this.ref.instance.textContent = "      ";
            } else if (this.isMovingArc) {
                this.ref.instance.textContent = "MOVE ?";
            } else {
                const leg = this.legs[this.idx];
                this.ref.instance.textContent = (leg.wpt.icaoStruct.ident + getWptSuffix(leg.fixType)).padEnd(6, " ");
            }

        } else {
            this.restart();
            this.ref.instance.classList.add("d-none");
        }
    }

    /**
     * Puts the window on the active waypoint once after every pull: in the display tick, or before a knob or D-> that comes
     * before that tick acts on it (#721)
     */
    private start(): void {
        if (this.isInitialized) {
            return;
        }
        this.legs = this.flightplan.getLegs();
        this.idx = this.activeWpt.getActiveFplIdx();
        if (this.idx === -1 && this.legs.length > 0) {
            this.idx = 0;
        }
        this.isInitialized = true;
    }

    /** The knob was pulled or pushed: the window starts on the active waypoint the next time it is needed */
    public restart(): void {
        this.isInitialized = false;
        this.isMovingArc = false;
    }

    public scanRight(): boolean {
        this.start();
        this.isMovingArc = false;
        this.idx = Math.min(this.idx + 1, this.legs.length - 1);
        return true;
    }

    public scanLeft(): boolean {
        this.start();
        this.isMovingArc = false;
        this.idx = Math.max(this.idx - 1, 0);
        return true;
    }

    /**
     * #493: the waypoint with its index in FPL 0, so that a D-> activates the copy shown of a waypoint that FPL 0 holds
     * twice (the rule of the KLN 89 trainer check of 2026-11-27 for the ACT pages)
     */
    public getDirectToTarget(): FlightPlanWaypint | null {
        //#394: a window hidden by the menu offers no waypoint
        if (!this.isWindowShown()) {
            return null;
        }
        this.start();
        if (this.legs.length > 0) {
            return {wpt: this.legs[this.idx].wpt, index: this.idx};
        } else {
            return null;
        }
    }

    /**
     * 6-17: CLR on the start of a DME arc that begins an approach or a STAR asks MOVE ?, and answers NO INTRCEPT at once at
     * 30 kt or below or without a track; a second CLR withdraws the question. On any other waypoint, the other fixes of an
     * arc included, the CLR is the page's (the KLN 89 trainer, 2026-12-15, docs/kln89-trainer-record.md, #603)
     */
    public clear(): boolean {
        if (this.isMovingArc) {
            this.isMovingArc = false;
            return true;
        }
        if (this.legs.length === 0 || this.legs[this.idx].arcData?.movable !== true) {
            return false;
        }

        if (canMoveArcEntry(this.sensors.in.gps)) {
            this.isMovingArc = true;
        } else {
            this.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO INTRCEPT");
        }
        return true;
    }

    public enter(): boolean {
        if (!this.isMovingArc) {
            return false;
        }

        if (moveArcEntry(this.flightplan, this.idx, this.activeWpt, this.sensors.in.gps) === 'noIntercept') {
            this.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO INTRCEPT");
        }
        this.isMovingArc = false;

        return true;
    }

}
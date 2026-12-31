import {EventBus, Facility, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN, UiElement} from "../../pages/Page";
import {Hardware} from "../../Hardware";
import {Flightplan, KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {getWptSuffix} from "../../data/navdata/ProcedureTexts";
import {Sensors} from "../../Sensors";
import {canMoveArcEntry, moveArcEntry} from "@klncore/data/flightplan/ArcEntryMove";
import {StatusLineMessageEvents} from "../StatusLine";
import type {FlightPlanWaypint} from "../FlightplanList";

/** Not a place in FPL 0: the window shows the active waypoint, which is outside the plan (ActiveWaypoint.getActiveFplIdx) */
const OFF_PLAN = -1;

export class SuperNav5DirectToSelector implements UiElement {

    public readonly children = NO_CHILDREN;
    protected readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private legs: KLNFlightplanLeg[];
    private isInitialized: boolean = false;
    /** The place in FPL 0 of the waypoint shown, or OFF_PLAN for the active waypoint outside FPL 0 */
    private idx: number = 0;

    private isMovingArc = false;


    /** The window shows while the right inner knob is pulled (3-38); the menu is never open then (SuperNav5Page.menuPressed) */
    constructor(private readonly bus: EventBus, private readonly hardware: Hardware, private readonly flightplan: Flightplan, private readonly activeWpt: ActiveWaypoint, private readonly sensors: Sensors) {
        this.legs = flightplan.getLegs();
    }

    public render(): VNode | null {
        return (
            <span ref={this.ref} class="super-nav5-directto-window d-none inverted">    </span>);
    }

    public tick(blink: boolean): void {
        if (this.hardware.isScanPulled) {
            this.start();
            this.ref.instance.classList.remove("d-none");
            const text = this.getText(); //First: a leg FPL 0 has lost takes its question with it
            this.ref.instance.textContent = this.isMovingArc ? "MOVE ?" : text.padEnd(6, " ");

        } else {
            this.restart();
            this.ref.instance.classList.add("d-none");
        }
    }

    /**
     * Puts the window on the active waypoint once after every pull: in the display tick, or before a knob, CLR or D-> that
     * comes before that tick acts on it (#721)
     */
    private start(): void {
        if (this.isInitialized) {
            return;
        }
        this.legs = this.flightplan.getLegs();
        this.idx = this.activeWpt.getActiveFplIdx();
        if (this.idx === OFF_PLAN && this.activeWpt.getActiveWpt() === null && this.legs.length > 0) {
            this.idx = 0; //Nothing is active
        }
        this.isInitialized = true;
    }

    /**
     * The leg of FPL 0 shown; null for a waypoint outside the plan. A leg FPL 0 has lost gives way to the active waypoint, and
     * the active waypoint that an edit has put into FPL 0 takes its place there
     */
    private getLeg(): KLNFlightplanLeg | null {
        if (this.idx === OFF_PLAN ? this.activeWpt.getActiveFplIdx() !== -1 : this.legs[this.idx] === undefined) {
            this.restart();
            this.start();
        }
        return this.legs[this.idx] ?? null;
    }

    private getText(): string {
        const leg = this.getLeg();
        return leg === null ? this.activeWpt.getActiveWpt()?.icaoStruct.ident ?? "" : leg.wpt.icaoStruct.ident + getWptSuffix(leg.fixType);
    }

    /** The knob was pulled or pushed: the window starts on the active waypoint the next time it is needed */
    public restart(): void {
        this.isInitialized = false;
        this.isMovingArc = false;
    }

    public scanRight(): boolean {
        return this.scan(1);
    }

    public scanLeft(): boolean {
        return this.scan(-1);
    }

    /**
     * 3-38: steps through FPL 0 and wraps, with the active waypoint outside the plan between the last and the first one, as the
     * KLN 89 trainer does on its NAV 4 in both directions (2026-12-08 and 2027-01-01, #736; the maintainer, 2027-01-01).
     * 3-38 lets the scan end at both ends of the plan, but so does the KLN 89 guide in the same words
     */
    private scan(direction: 1 | -1): boolean {
        this.start();
        this.isMovingArc = false;
        const leg = this.getLeg();
        const isOffPlanActive = this.activeWpt.getActiveFplIdx() === -1 && this.activeWpt.getActiveWpt() !== null;
        const steps = this.legs.length + (isOffPlanActive ? 1 : 0);
        if (steps > 0) {
            const at = leg === null ? this.legs.length : this.idx;
            const next = (at + direction + steps) % steps;
            this.idx = next === this.legs.length ? OFF_PLAN : next;
        }
        return true;
    }

    /**
     * #493: the waypoint with its index in FPL 0, so that a D-> activates the copy shown of a waypoint that FPL 0 holds
     * twice (the rule of the KLN 89 trainer check of 2026-11-27 for the ACT pages); the active waypoint outside the plan
     * without one (#733)
     */
    public getDirectToTarget(): FlightPlanWaypint | Facility | null {
        if (!this.hardware.isScanPulled) {
            return null;
        }
        this.start();
        const leg = this.getLeg();
        return leg === null ? this.activeWpt.getActiveWpt() : {wpt: leg.wpt, index: this.idx};
    }

    /**
     * 6-17: CLR on the start of a DME arc that begins an approach or a STAR asks MOVE ?, and answers NO INTRCEPT at once at
     * 30 kt or below or without a track; a second CLR withdraws the question. On any other waypoint, the other fixes of an
     * arc included, the CLR is the page's (the KLN 89 trainer, 2026-12-15, docs/kln89-trainer-record.md, #603)
     */
    public clear(): boolean {
        this.start();
        if (this.isMovingArc) {
            this.isMovingArc = false;
            return true;
        }
        if (this.getLeg()?.arcData?.movable !== true) {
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
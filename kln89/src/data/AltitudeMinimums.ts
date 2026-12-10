import {LatLonInterface} from "@microsoft/msfs-sdk";
import {CalcTickable} from "@klncore/TickController";
import {Feet} from "@klncore/data/Units";
import {NavState} from "@klncore/data/NavState";
import {Flightplan, KLNFixType} from "@klncore/data/flightplan/Flightplan";
import {MSA} from "@klncore/services/MSA";
import {ModeController} from "@klncore/services/ModeController";

/** How many calculation ticks after ALT 1's last look the values are still computed: 2 s */
const ASKED_TICKS = 2;

/**
 * The MSA and the ESA of ALT 1 (3-59, figure 3-172; design of session 14, section 8.2), computed in the calculation tick
 * and only while ALT 1 asks for them: the ESA walks every leg of a plan of up to 35 legs. ALT 1's display tick asks
 * (msa(), esa()) and gets the values of the last calculation tick; a look marks them wanted for ASKED_TICKS more ticks,
 * after which they are dropped, so that ALT 1 shown again shows dashes until the next tick computes them, not the values
 * of an earlier showing (the KLN 89 trainer, 2026-12-09, section B: the ESA lags behind a cancelled Direct To).
 *
 * - **MSA** is the core's grid at the present position while the receiver has a fix, else dashes (null).
 * - **ESA** is the KLN 90B's rule of its NAV 3 (#502), copied: dashes without a fix or an active waypoint; the highest MSA
 *   from the present position to the active waypoint in OBS mode and on a Direct To off the plan; in Leg mode on FPL 0
 *   the same, raised by the highest MSA along FPL 0 from the active waypoint to its last waypoint, or to the missed
 *   approach point of an approach (design of session 18, section 10).
 * - Both are dashes outside the grid (3-59) and until the grid has loaded (onMsaLoaded): the grid loads in the background
 *   at the boot, and an MSA without it throws.
 */
export class AltitudeMinimums implements CalcTickable {
    private loaded = false;
    private ticks = 0;
    private askedAt = -Infinity;
    private msaValue: Feet | null = null;
    private esaValue: Feet | null = null;
    private readonly route: LatLonInterface[] = [];

    /**
     * @param grid the core's MSA grid
     * @param gps the receiver: its position and whether it has a fix
     * @param nav the engine's state: the active waypoint
     * @param modeController OBS mode
     * @param fpl0 the plan the unit flies
     */
    constructor(private readonly grid: MSA,
                private readonly gps: { readonly coords: LatLonInterface, isValid(): boolean },
                private readonly nav: NavState,
                private readonly modeController: ModeController,
                private readonly fpl0: Flightplan) {
    }

    /** The grid has loaded (MSA.init) */
    public onMsaLoaded(): void {
        this.loaded = true;
    }

    /** ALT 1's display tick: the MSA of the last calculation tick, null for dashes; asks for the next ones */
    public msa(): Feet | null {
        this.askedAt = this.ticks;
        return this.msaValue;
    }

    /** ALT 1's display tick: the ESA of the last calculation tick, null for dashes; asks for the next ones */
    public esa(): Feet | null {
        this.askedAt = this.ticks;
        return this.esaValue;
    }

    public tick(): void {
        this.ticks++;
        if (this.ticks - this.askedAt > ASKED_TICKS || !this.loaded || !this.gps.isValid()) {
            this.msaValue = null;
            this.esaValue = null;
            return;
        }
        this.msaValue = this.grid.getMSA(this.gps.coords);
        this.esaValue = this.calculateEsa();
    }

    /** The KLN 90B's Nav3Page.calculateESA (#502), along FPL 0 to its last waypoint or its MAP */
    private calculateEsa(): Feet | null {
        const activeWaypoint = this.nav.activeWaypoint;
        const active = activeWaypoint.getActiveWpt();
        if (active === null) {
            return null;
        }
        //3-59: the ESA starts at the present position (#502)
        const esa = this.grid.getMSAFromTo(this.gps.coords, active);
        const activeIdx = activeWaypoint.getActiveFplIdx();
        if (activeIdx === -1 || esa === null || this.modeController.isObsModeActive()) {
            return esa;
        }
        const legs = this.fpl0.getLegs();
        this.route.length = 0;
        for (let i = activeIdx; i < legs.length; i++) {
            this.route.push(legs[i].wpt);
            //To the missed approach point and no further, as the KLN 90B's NAV 3 (ActiveWaypoint.getFutureLegs; design of
            //session 18, section 10)
            if (legs[i].fixType === KLNFixType.MAP) {
                break;
            }
        }
        const alongRoute = this.grid.getMSAForRoute(this.route);
        //0 is a value: on the last leg the rest of the route is the last waypoint alone
        return alongRoute !== null ? Math.max(esa, alongRoute) : null;
    }
}

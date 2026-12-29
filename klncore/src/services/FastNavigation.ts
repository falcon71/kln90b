import {CalcTickable, TICK_TIME_FAST} from "../TickController";
import {NavState} from "../data/NavState";
import {NavOutputs} from "../data/navdata/NavSensors";
import {Seconds} from "../data/Units";

const RUN_TIME: Seconds = TICK_TIME_FAST / 1000;

/**
 * The fast task of the navigation (#643): between two calculations it carries the cross track forward and moves the changes of the CDI scale
 * on, and sends both to the outputs. As in the KLN 89's program it does not measure the cross track. It adds the speed the last calculation
 * worked out times the 0.1 s of a run (read and flown in the trainer, 2026-12-29, docs/kln89-trainer-record.md; for the KLN 90B see
 * TickController). So a new leg or course shows with the next calculation, and the turns, the sequencing and the alert read the calculated value.
 *
 * The step is fixed. TickController makes up for a timer that comes late, so there are ten runs in a second of the clock. Under time acceleration
 * the value falls short until the next calculation.
 */
export class FastNavigation implements CalcTickable {

    constructor(private readonly navState: NavState, private readonly outputs: Pick<NavOutputs, 'setCarriedXtk'>) {
    }

    public tick(): void {
        const nav = this.navState;
        if (nav.isSelfTestActive) {
            return; //The calculation sends the fixed values
        }
        nav.cdiScale.advance(RUN_TIME); //Also behind a flag
        if (nav.xtkAwaitsCalculation) {
            return;
        }
        if (nav.xtkCarried !== null) {
            nav.xtkCarried += nav.xtkSpeed * RUN_TIME;
        }
        this.outputs.setCarriedXtk(nav.xtkCarried, nav.xtkScale);
    }
}

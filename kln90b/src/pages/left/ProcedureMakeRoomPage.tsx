import {PageProps} from "../Page";
import {MainPage} from "../MainPage";
import {MakeRoomPage} from "./MakeRoomPage";

/**
 * #222: asks once per waypoint that a procedure load must delete from FPL 0, each by its number there (#740);
 * nothing is deleted before ENT on the last question, which calls `onContinue` of the load. CLR or CRSR on any of them
 * cancels (#385). Pushed on the left with the APT page as its parent.
 */
export class ProcedureMakeRoomPage extends MakeRoomPage {
    private asked = 0;

    /** @param waypointNumbers the numbers in FPL 0 of the waypoints that go, one or more */
    constructor(props: PageProps, private readonly waypointNumbers: readonly number[], private readonly continueLoad: () => void) {
        super(props, waypointNumbers[0]);
    }

    protected onContinue(): void {
        if (this.asked < this.waypointNumbers.length - 1) {
            this.asked++;
            this.setWaypointNumber(this.waypointNumbers[this.asked]);
            return;
        }
        (this.props.pageManager.getCurrentPage() as MainPage).popLeftPage();
        this.continueLoad();
    }

    protected onCancel(): void {
        (this.props.pageManager.getCurrentPage() as MainPage).popLeftPage();
    }
}

import {PageProps} from "../Page";
import {MainPage} from "../MainPage";
import {MakeRoomPage} from "./MakeRoomPage";

/**
 * #507: asked when the REF page (5-21) would add its reference waypoint to a full FPL 0, before the waypoint is made and
 * its approval shows. ENT deletes the waypoint it names, the first en-route one (#740), and hands back to the REF page,
 * which works out the reference waypoint on the shorter plan; CLR or CRSR cancels (#385). Pushed on the left over the
 * FPL 0 page (a context of its own, maintainer)
 */
export class RefMakeRoomPage extends MakeRoomPage {
    /** @param waypointNumber the number in FPL 0 of the waypoint that goes */
    constructor(props: PageProps, waypointNumber: number, private readonly deleteAndContinue: () => void, private readonly cancel: () => void) {
        super(props, waypointNumber);
    }

    protected onContinue(): void {
        (this.props.pageManager.getCurrentPage() as MainPage).popLeftPage();
        this.deleteAndContinue();
    }

    protected onCancel(): void {
        (this.props.pageManager.getCurrentPage() as MainPage).popLeftPage();
        this.cancel();
    }
}

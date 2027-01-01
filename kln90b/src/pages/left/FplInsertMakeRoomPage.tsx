import {PageProps} from "../Page";
import {MainPage} from "../MainPage";
import {MakeRoomPage} from "./MakeRoomPage";

/**
 * #380: asked by the inner-knob click that would add a waypoint to a full FPL 0, before the insert row opens. ENT deletes
 * the waypoint it names, the first en-route one (#740), and hands back to the FPL page, which asks again or opens the row;
 * CLR or CRSR cancels (#385). Pushed on the left over the FPL 0 page (a context of its own, maintainer)
 */
export class FplInsertMakeRoomPage extends MakeRoomPage {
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

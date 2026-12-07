import {CalcTickable} from "@klncore/TickController";
import {NavPageState} from "../data/VolatileMemory";
import {MessageHandler, OneTimeMessage} from "@klncore/data/MessageHandler";
import {PageManager} from "../pages/PageManager";
import {MainPage} from "../pages/MainPage";
import {Nav4LeftPage, Nav4RightPage} from "../pages/left/Nav4Page";
import {Vnav, VnavState} from "./Vnav";

/**
 * VNV ALERT: about 90 s before the start of the descent the message prompt flashes and the MSG page holds the message,
 * but not with NAV 4 in view (5-8, B-4). The Pilot's Guide gives no more than that.
 *
 * The maintainer's reading (#517): only the moment the alert falls due counts. It falls due once per arming. If NAV 4 is
 * on screen then, nothing is posted, also after NAV 4 is left. Otherwise the message is a one-time message that stays
 * until it is read, whatever pages the pilot browses afterwards and also after the descent has started. A new arming
 * (VNAV inactive in between) brings a new alert; a new angle on an armed VNAV does not (#418).
 *
 * The KLN 89 trainer's VNAV is broken, so it gives no evidence for any of this.
 */
export class VnavAlert implements CalcTickable {

    constructor(private readonly vnav: Vnav, private readonly navState: NavPageState, private readonly pageManager: PageManager, private readonly messageHandler: MessageHandler) {
    }

    public tick(): void {
        if (this.vnav.state === VnavState.Inactive) {
            this.navState.vnavAlertDone = false;
            return;
        }

        //A null time (the navigation is flagged, #514) is not 0: null <= 90 would be true
        if (this.navState.vnavAlertDone || this.vnav.state !== VnavState.Armed || this.vnav.timeToVnav === null || this.vnav.timeToVnav > 90) {
            return;
        }

        this.navState.vnavAlertDone = true;
        if (!this.isNav4Shown()) {
            this.messageHandler.addMessage(new OneTimeMessage(["VNV ALERT"]));
        }
    }

    private isNav4Shown(): boolean {
        const mainPage = this.pageManager.getCurrentPage();
        return mainPage instanceof MainPage && (mainPage.getLeftPage() instanceof Nav4LeftPage || mainPage.getRightPage() instanceof Nav4RightPage);
    }
}

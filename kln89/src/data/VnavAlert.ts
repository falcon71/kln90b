import {CalcTickable} from "@klncore/TickController";
import {MessageHandler, OneTimeMessage} from "@klncore/data/MessageHandler";
import {PageManager} from "../pages/PageManager";
import {Alt2Page} from "../pages/AltPage";
import {Vnav, VnavMemory, VnavState} from "./Vnav";

/** The alert falls due when the time to the start is this or less, in seconds (4-19 step 7) */
const ALERT_SECONDS = 90;

/**
 * `Vnv Alert`: about 90 s before the start of the descent the message prompt flashes and the message page holds the
 * message, but not while ALT 2 is up (4-19 step 7, B-6; design of session 14, section 10). A copy of the KLN 90B's
 * VnavAlert, whose page rule is NAV 4 there and ALT 2 here, and which keeps its flag in the VnavMemory.
 *
 * The KLN 90B's reading (#517) holds: only the moment the alert falls due counts. It falls due once per arming. If ALT 2
 * shows then, nothing is posted, also after ALT 2 is left. Otherwise the message is a one-time message that stays
 * until it is read. A new arming (VNAV inactive in between) brings a new alert; a new vertical speed on an armed path
 * does not (#418). A message page or a start-up page over ALT 2 is not "ALT 2 shows" (a call). The KLN 89 trainer's
 * VNAV is broken, so it gives no evidence for the rest.
 */
export class VnavAlert implements CalcTickable {

    constructor(private readonly vnav: Vnav, private readonly memory: VnavMemory, private readonly pageManager: PageManager, private readonly messageHandler: MessageHandler) {
    }

    public tick(): void {
        if (this.memory.state === VnavState.Inactive) {
            this.memory.alertDone = false;
            return;
        }

        //A null time (the navigation is flagged, #514) is not 0: null <= 90 would be true. The state test is redundant:
        //Vnav computes a time only while armed, so the time is null while VNAV is active and the alert never falls due
        //there; it states the rule (the alert is for an armed path) and no test can tell it from the null time
        const time = this.vnav.timeToStart;
        if (this.memory.alertDone || this.memory.state !== VnavState.Armed || time === null || time > ALERT_SECONDS) {
            return;
        }

        this.memory.alertDone = true;
        if (!this.isAlt2Shown()) {
            this.messageHandler.addMessage(new OneTimeMessage(['Vnv Alert']));
        }
    }

    /** ALT 2 is the page in the page area and nothing covers it: no full-screen page, the message page included, no prompt */
    private isAlt2Shown(): boolean {
        const mainPage = this.pageManager.getMainPage();
        return mainPage !== null && !mainPage.isCovered() && mainPage.getPage() instanceof Alt2Page;
    }
}

import {EventBus, Facility, FacilityClient, FlightPlanRouteManager, ReadonlyFlightPlanRoute} from "@microsoft/msfs-sdk";
import {Flightplan} from "@klncore/data/flightplan/Flightplan";
import {KLN90B_FLIGHTPLAN_SIZES} from "../data/flightplan/KLN90BFlightplanSizes";
import {MessageHandler} from "@klncore/data/MessageHandler";
import {postDeletedMessages} from "@klncore/data/flightplan/FlightplanStore";
import {KLN90B_DELETED_MESSAGES} from "../settings/KLN90BUserFlightplans";
import {MainPage} from "../pages/MainPage";
import {Fpl0Page} from "../pages/left/FplPage";
import {PageManager} from "../pages/PageManager";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {Interconnect} from "../Interconnect";
import {Hardware} from "../Hardware";
import {EfbRouteResolver} from "@klncore/services/EfbRouteResolver";
import {StatusLineMessageEvents} from "../controls/StatusLine";
import {fitEfbRoute} from "@klncore/services/EfbRouteFit";
import {findUsageInFlightplans} from "@klncore/data/flightplan/FlightplanEdit";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {ModeController} from "@klncore/services/ModeController";

/**
 * Imports routes from the EFB into the KLN. The route is resolved first (EfbRouteResolver), then fitted into the
 * limits of FPL 0 in one step (fitEfbRoute, #195). FPL 0 gets the SID, STAR and approach of the route where APT 7/8
 * would have let the pilot load them (#378): the approach only in an installation that has APT 8 (#479)
 */
export class KlnEfbLoader {

    private readonly resolver: EfbRouteResolver;
    private readonly fpl0: Flightplan;
    /** Counts the imports, so that one overtaken by a newer route can tell */
    private loadOpId = 0;

    constructor(private readonly bus: EventBus, facilityLoader: FacilityClient, private readonly messageHandler: MessageHandler, private readonly flightPlanRouteManager: FlightPlanRouteManager, private readonly flightplans: Flightplan[], private readonly pageManager: PageManager, private readonly facilityRepository: KLNFacilityRepository, private readonly hardware: Hardware, sidstar: SidStar, private readonly interconnect: Interconnect, approachesInstalled: boolean, private readonly modeController: ModeController) {
        this.fpl0 = flightplans[0];
        this.resolver = new EfbRouteResolver(facilityLoader, facilityRepository, sidstar, approachesInstalled,
            () => bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "USR DB FULL"));
        this.flightPlanRouteManager.syncedAvionicsRoute.sub(this.loadRoute.bind(this));
    }

    private async loadRoute(route: ReadonlyFlightPlanRoute | null): Promise<void> {
        if (this.hardware.isDisabled) { //#188. The state SimVarSync keeps, not the LVar (#353)
            //A route that is synced for the GPS that replaced the KLN must not change the FPL 0 of the suspended KLN. The route is dropped, not loaded on resume
            console.log("Ignoring route, because the unit is disabled for hot swapping");
            return;
        }

        if (!this.interconnect.navData.isTransmitting) {
            //#458: a failed nav data port is ignored in both directions. The port itself, not the gps() gate: the
            //loader loads whatever Output.WriteGPSSimVars says
            console.log("Ignoring route, because the nav data port is failed");
            return;
        }

        const opId = ++this.loadOpId;
        console.log("Loading route", route);

        if (route === null) {
            this.fpl0.load(new Flightplan(0, [], this.bus, KLN90B_FLIGHTPLAN_SIZES));
            this.showFpl0();
            return;
        }

        const resolved = await this.resolver.resolve(route);
        if (opId !== this.loadOpId) {
            //Design §6: the newest route wins. This one neither loads FPL 0 nor reports anything
            console.log("Route overtaken by a newer one", route);
            return;
        }

        const fit = fitEfbRoute(resolved, KLN90B_FLIGHTPLAN_SIZES);
        console.log("Route loaded", fit.legs);
        this.fpl0.loadLegs(fit.legs); //#378: with the procedures
        //#503: a synced route replaces FPL 0 as USE? does (the maintainer, 2026-11-26). A cleared route (null, above) only
        //empties FPL 0, which keeps a Direct To (checked in the KLN 89 trainer, 2026-11-25)
        this.modeController.onFpl0Replaced();

        this.removeUnusedWaypoints(resolved.createdWaypoints);
        postDeletedMessages(this.messageHandler, fit.deleted, KLN90B_DELETED_MESSAGES);
        this.showFpl0();
    }

    private showFpl0(): void {
        const currentPage = this.pageManager.getCurrentPage();
        if (currentPage instanceof MainPage) { //We might still be on the self-test page
            currentPage.replaceLeftBasePage(new Fpl0Page(currentPage.props));
        }
    }

    /**
     * Design §6: removes the waypoints this import created that no flight plan uses, the temporary waypoints of legs
     * the fit cut, so that OTH 3 does not list them. A DME arc entry is no part of this: it is a terminal intersection
     * outside the user database (#542). Nothing
     * else in the repository is touched: a waypoint that was there before, or that the pilot creates while the route
     * resolves, stays (the power-on cleanup, 5-22, takes the unused temporary ones)
     */
    private removeUnusedWaypoints(created: Facility[]): void {
        for (const fac of created) {
            if (findUsageInFlightplans(fac.icaoStruct, this.flightplans) === null) {
                console.log("Removing the temporary waypoint of a cut leg", fac);
                this.facilityRepository.remove(fac);
            }
        }
    }
}

import {EventBus, Facility, FacilityClient, FlightPlanRouteManager, ReadonlyFlightPlanRoute} from "@microsoft/msfs-sdk";
import {Flightplan, FlightplanSizes} from "@klncore/data/flightplan/Flightplan";
import {MessageHandler} from "@klncore/data/MessageHandler";
import {DeletedWaypointMessages, postDeletedMessages} from "@klncore/data/flightplan/FlightplanStore";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {EfbRouteResolver} from "@klncore/services/EfbRouteResolver";
import {fitEfbRoute} from "@klncore/services/EfbRouteFit";
import {findUsageInFlightplans} from "@klncore/data/flightplan/FlightplanEdit";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {ModeController} from "@klncore/services/ModeController";

/** What a unit passes to the import of an EFB route: its parts, its limits and its differences */
export interface EfbLoaderOptions {
    readonly bus: EventBus;
    readonly facilityLoader: FacilityClient;
    readonly messageHandler: MessageHandler;
    readonly routeManager: FlightPlanRouteManager;
    readonly flightplans: Flightplan[];
    readonly facilityRepository: KLNFacilityRepository;
    readonly sidstar: SidStar;
    readonly modeController: ModeController;
    readonly sizes: FlightplanSizes;
    readonly deletedMessages: DeletedWaypointMessages;
    /** Whether the installation has the page that loads an approach (KLN 90B 3-49 APT 8 with the arm switch, #479; KLN 89 APT 8 on an approach approval) */
    readonly approachesInstalled: boolean;
    /** False drops the route; the unit logs why */
    accepts(): boolean;
    /** Shows FPL 0 after a load, where the unit's pages allow it */
    showFpl0(): void;
    onUserDatabaseFull(): void;
}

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

    constructor(private readonly options: EfbLoaderOptions) {
        this.fpl0 = options.flightplans[0];
        this.resolver = new EfbRouteResolver(options.facilityLoader, options.facilityRepository, options.sidstar, options.approachesInstalled,
            () => options.onUserDatabaseFull());
        options.routeManager.syncedAvionicsRoute.sub(this.loadRoute.bind(this));
    }

    private async loadRoute(route: ReadonlyFlightPlanRoute | null): Promise<void> {
        if (!this.options.accepts()) {
            return;
        }

        const opId = ++this.loadOpId;
        console.log("Loading route", route);

        if (route === null) {
            this.fpl0.load(new Flightplan(0, [], this.options.bus, this.options.sizes));
            this.options.showFpl0();
            return;
        }

        const resolved = await this.resolver.resolve(route);
        if (opId !== this.loadOpId) {
            //Design §6: the newest route wins. This one neither loads FPL 0 nor reports anything
            console.log("Route overtaken by a newer one", route);
            return;
        }

        const fit = fitEfbRoute(resolved, this.options.sizes);
        console.log("Route loaded", fit.legs);
        this.fpl0.loadLegs(fit.legs); //#378: with the procedures
        //#503: a synced route replaces FPL 0 as USE? does (the maintainer, 2026-11-26). A cleared route (null, above) only
        //empties FPL 0, which keeps a Direct To (checked in the KLN 89 trainer, 2026-11-25)
        this.options.modeController.onFpl0Replaced();

        this.removeUnusedWaypoints(resolved.createdWaypoints);
        postDeletedMessages(this.options.messageHandler, fit.deleted, this.options.deletedMessages);
        this.options.showFpl0();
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
            if (findUsageInFlightplans(fac.icaoStruct, this.options.flightplans) === null) {
                console.log("Removing the temporary waypoint of a cut leg", fac);
                this.options.facilityRepository.remove(fac);
            }
        }
    }
}

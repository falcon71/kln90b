import {KLNFacilityRepository} from "../data/navdata/KLNFacilityRepository";
import {EventBus, FacilityType, UserFacility} from "@microsoft/msfs-sdk";
import {PowerEvent} from "../PowerEvent";
import {Flightplan} from "../data/flightplan/Flightplan";
import {TEMPORARY_WAYPOINT} from "../data/navdata/IcaoBuilder";
import {findUsageInFlightplans} from "../data/flightplan/FlightplanEdit";
import {ActiveWaypoint} from "../data/flightplan/ActiveWaypoint";
import {sameWaypoint} from "../data/navdata/WaypointIdentity";

export class TemporaryWaypointDeleter {

    constructor(private readonly repo: KLNFacilityRepository, bus: EventBus, private readonly flightplans: Flightplan[], private readonly activeWaypoint: ActiveWaypoint) {
        bus.getSubscriber<PowerEvent>().on("powerEvent").handle(this.deleteUnusedTemporaryWaypoints.bind(this));
    }

    /**
     * KLN 90B 5-22, 5-26. The active waypoint is spared, as OTH 3 refuses to delete it (ACTIVE WPT, C-1): a Direct To survives a short
     * power-off (#193, #422)
     * @private
     */
    private deleteUnusedTemporaryWaypoints() {
        console.log("Deleting unused waypoints");
        //getActiveWpt resolves a plan leg whose procedure the power-on just removed. With the GPS SimVars WTFlightplanSync has
        //already done so on the flightplanChanged of that removal; without them only this lookup does
        const active = this.activeWaypoint.getActiveWpt();
        this.repo.forEach(fac => {
            const userFac = fac as UserFacility;
            //Region XY marks this as temporary. isTemporary can't be used, because that is not persisted
            if (userFac.icaoStruct.region === TEMPORARY_WAYPOINT && findUsageInFlightplans(userFac.icaoStruct, this.flightplans) === null
                && (active === null || !sameWaypoint(active.icaoStruct, userFac.icaoStruct))) {
                console.log("Deleting unused waypoint:", userFac);
                this.repo.remove(userFac);
            }
        }, [FacilityType.USR]);
    }

}
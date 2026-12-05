import {
    AirportFacility,
    AirportPrivateType,
    AirportRunway,
    DefaultUserSettingManager,
    EventBus,
    Facility,
    FacilityFrequencyType,
    FacilityType,
    GpsBoolean,
    ICAO,
    IntersectionFacility,
    IntersectionType,
    LandingSystemCategory,
    NdbFacility,
    NdbType,
    RunwayLightingType,
    RunwaySurfaceType,
    UnitType,
    UserFacility,
    UserFacilityType,
    VorClass,
    VorFacility,
    VorType,
} from "@microsoft/msfs-sdk";
import {KLN90BUserWaypointsSettings, KLN90BUserWaypointsTypes, MAX_USER_WAYPOINTS} from "./KLN90BUserWaypoints";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {UserWaypointLoader} from "./UserWaypointPersistor";

export class UserWaypointLoaderV2 implements UserWaypointLoader {
    private manager: DefaultUserSettingManager<KLN90BUserWaypointsTypes>;

    constructor(bus: EventBus, private repo: KLNFacilityRepository) {
        this.manager = KLN90BUserWaypointsSettings.getManager(bus);
    }

    public restoreWaypoints() {
        const wpts = this.deserializeAllWpts();
        for (const wpt of wpts) {
            this.repo.add(wpt);
        }
    }

    private deserializeAllWpts(): Facility[] {
        const wpts: Facility[] = [];
        for (let i = 0; i < MAX_USER_WAYPOINTS; i++) {
            const setting = this.manager.getSetting(`wpt${i}`);
            const serialized = setting.get();
            if (serialized !== "") {
                wpts.push(this.deserializeFacility(serialized));
            }
        }
        console.log("Restored user waypoints", wpts);

        return wpts;
    }

    private deserializeFacility(str: string): Facility {
        console.log("restoring", str);
        switch (ICAO.getFacilityTypeFromStringV2(str)) {
            case FacilityType.Airport:
                return this.deserializeAirport(str);
            case FacilityType.VOR:
                return this.deserializeVor(str);
            case FacilityType.NDB:
                return this.deserializeNdb(str);
            case FacilityType.Intersection:
                return this.deserializeIntersection(str);
            case FacilityType.USR:
                return this.deserializeSupplementary(str);
            default:
                throw new Error(`Unsupported facility type: ${str}`);
        }
    }


    private deserializeAirport(str: string): AirportFacility {
        const icao = this.deserializeIcao(str);
        const icaoStruct = ICAO.stringV2ToValue(icao);
        // noinspection JSDeprecatedSymbols
        return {
            icao: icao,
            icaoStruct: icaoStruct,
            name: "",
            lat: this.deserializeLat(str),
            lon: this.deserializeLon(str),
            region: icaoStruct.region,
            city: "",
            magvar: 0,
            airportPrivateType: AirportPrivateType.Uknown,
            fuel1: "",
            fuel2: "",
            bestApproach: "",
            radarCoverage: GpsBoolean.Unknown,
            airspaceType: 0,
            airportClass: 0,
            towered: false,
            frequencies: [],
            runways: [this.deserializeRunway(str)],
            departures: [],
            approaches: [],
            arrivals: [],
            altitude: this.deserializeElevation(str),
            loadedDataFlags: 0,
            holdingPatterns: [],
            transitionAlt: 0,
            transitionLevel: 0,
            iata: "",
        };
    }

    private deserializeRunway(str: string): AirportRunway {
        // noinspection JSDeprecatedSymbols
        return {
            latitude: this.deserializeLat(str),
            longitude: this.deserializeLon(str),
            elevation: 0,
            direction: 0,
            designation: "18-36",
            length: UnitType.FOOT.convertTo(Number(str.substring(42, 48)), UnitType.METER),
            width: 0,
            surface: this.deserializeSurface(str),
            lighting: RunwayLightingType.Unknown,
            designatorCharPrimary: RunwayDesignator.RUNWAY_DESIGNATOR_NONE,
            designatorCharSecondary: RunwayDesignator.RUNWAY_DESIGNATOR_NONE,
            primaryBlastpadLength: 0,
            primaryOverrunLength: 0,
            secondaryOverrunLength: 0,
            secondaryBlastpadLength: 0,
            primaryILSFrequency: {
                icao: "",
                icaoStruct: ICAO.emptyValue(),
                name: "",
                freqMHz: 0,
                freqBCD16: 0,
                type: FacilityFrequencyType.None,
                hasGlideslope: false,
                glideslopeAngle: 0,
                localizerCourse: 0,
                magvar: 0,
                hasBackcourse: false,
                glideslopeAlt: 0,
                glideslopeLat: 0,
                glideslopeLon: 0,
                lsCategory: LandingSystemCategory.None,
                localizerWidth: 0,
            },
            secondaryILSFrequency: {
                icao: "",
                icaoStruct: ICAO.emptyValue(),
                name: "",
                freqMHz: 0,
                freqBCD16: 0,
                type: FacilityFrequencyType.None,
                hasGlideslope: false,
                glideslopeAngle: 0,
                localizerCourse: 0,
                magvar: 0,
                hasBackcourse: false,
                glideslopeAlt: 0,
                glideslopeLat: 0,
                glideslopeLon: 0,
                lsCategory: LandingSystemCategory.None,
                localizerWidth: 0,
            },
            primaryElevation: 0,
            primaryThresholdLength: 0,
            secondaryElevation: 0,
            secondaryThresholdLength: 0,
        }
    }

    private deserializeVor(str: string): VorFacility {
        const icao = this.deserializeIcao(str);
        const icaoStruct = ICAO.stringV2ToValue(icao);
        // noinspection JSDeprecatedSymbols
        return {
            icao: icao,
            icaoStruct: icaoStruct,
            name: "",
            lat: this.deserializeLat(str),
            lon: this.deserializeLon(str),
            region: icaoStruct.region,
            city: "",
            magvar: 0,
            freqMHz: this.deserializeFrequency(str),
            freqBCD16: 0,
            magneticVariation: Number(str.substring(43, 46)),
            type: VorType.Unknown,
            vorClass: VorClass.Unknown,
            navRange: 0,
            dme: null,
            ils: null,
            tacan: null,
            trueReferenced: false,
            alt: 0,
        };
    }

    private deserializeNdb(str: string): NdbFacility {
        const icao = this.deserializeIcao(str);
        const icaoStruct = ICAO.stringV2ToValue(icao);
        // noinspection JSDeprecatedSymbols
        return {
            icao: icao,
            icaoStruct: icaoStruct,
            name: "",
            lat: this.deserializeLat(str),
            lon: this.deserializeLon(str),
            region: icaoStruct.region,
            city: "",
            magvar: 0,
            freqMHz: this.deserializeFrequency(str),
            type: NdbType.H,
            range: 0,
            bfoRequired: false,
            alt: 0,
        };
    }

    private deserializeIntersection(str: string): IntersectionFacility {
        const icao = this.deserializeIcao(str);
        const icaoStruct = ICAO.stringV2ToValue(icao);
        // noinspection JSDeprecatedSymbols
        return {
            icao: icao,
            icaoStruct: icaoStruct,
            name: "",
            lat: this.deserializeLat(str),
            lon: this.deserializeLon(str),
            region: icaoStruct.region,
            city: "",
            routes: [],
            nearestVorICAO: "",
            nearestVorICAOStruct: ICAO.emptyValue(),
            nearestVorType: VorType.Unknown,
            nearestVorFrequencyBCD16: 0,
            nearestVorFrequencyMHz: 0,
            nearestVorTrueRadial: 0,
            nearestVorMagneticRadial: 0,
            nearestVorDistance: 0,
            type: IntersectionType.Named,
        };
    }

    private deserializeSupplementary(str: string): UserFacility {
        const icao = this.deserializeIcao(str);
        const icaoStruct = ICAO.stringV2ToValue(icao);
        // noinspection JSDeprecatedSymbols
        return {
            icao: icao,
            icaoStruct: icaoStruct,
            name: "",
            lat: this.deserializeLat(str),
            lon: this.deserializeLon(str),
            region: icaoStruct.region,
            city: "",
            isTemporary: false,
            userFacilityType: UserFacilityType.LAT_LONG,
        };
    }

    private deserializeIcao(str: string): string {
        return str.substring(0, 19);
    }

    private deserializeLat(str: string): number {
        const sign = str.substring(19, 20) == '-' ? -1 : 1;
        const degrees = Number(str.substring(20, 22)); //Without the sign, which is applied below
        const minutes = Number(str.substring(22, 27)) / 60;

        return sign * (degrees + minutes);
    }

    private deserializeLon(str: string): number {
        const sign = str.substring(27, 28) == '-' ? -1 : 1;
        const degrees = Number(str.substring(28, 31));
        const minutes = Number(str.substring(31, 36)) / 60;

        return sign * (degrees + minutes);
    }

    private deserializeFrequency(str: string): number {
        return Number(str.substring(36, 43));
    }

    /**
     * In meters. The feet after the surface take precedence over the whole meters before the runway (#449); a slot
     * saved before the feet were added, or with an unknown elevation, has only the meters
     */
    private deserializeElevation(str: string): number {
        if (str.length > 49) {
            return UnitType.FOOT.convertTo(Number(str.substring(49, 55)), UnitType.METER);
        }
        return Number(str.substring(36, 42));
    }

    private deserializeSurface(str: string): RunwaySurfaceType {
        switch (str.substring(48, 49)) {
            case "-":
                return RunwaySurfaceType.WrightFlyerTrack;
            case "H":
                return RunwaySurfaceType.Asphalt;
            case "S":
                return RunwaySurfaceType.Grass;
            default:
                throw new Error(`Unexpected runwaySurface:${str.substring(48, 49)}`);
        }

    }
}
import {BitFlags, FacilitySearchType, VorClass, VorFacility, VorType} from "@microsoft/msfs-sdk";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {NearestVorSearch} from "@klncore/data/navdata/NearestVorSearch";

/**
 * How far the nearest VOR may be, in NM: the KLN 89 trainer shows the nearest VOR as the reference up to 1000 NM
 * (2026-10-16, #207)
 */
const RADIUS_NM = 1000;

/**
 * The nearest VOR to a position, the reference of INT 2 and of the user waypoints: a VOR, VOR-DME or VORTAC of any
 * class, a user VOR included, so that no DME-only station and no localizer or TACAN becomes a reference. The filter
 * is the KLN 90B's (kln90b NearestUtils).
 *
 * Its session starts at the first search: the boot does not wait for the facility database. One session serves every
 * search, which runs one at a time (NearestVorSearch).
 */
export class NearestVor {
    private search: Promise<NearestVorSearch> | null = null;

    constructor(private readonly loader: KLNFacilityLoader) {
    }

    /** @returns null when no VOR lies within RADIUS_NM */
    public async find(lat: number, lon: number): Promise<VorFacility | null> {
        return (await this.session()).search(lat, lon);
    }

    /** The session of the first search; a session that fails to start is started again at the next search */
    private session(): Promise<NearestVorSearch> {
        if (this.search === null) {
            const search = this.startSession();
            this.search = search;
            search.catch(() => {
                if (this.search === search) {
                    this.search = null;
                }
            });
        }
        return this.search;
    }

    private async startSession(): Promise<NearestVorSearch> {
        const session = await this.loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Vor);
        //A user VOR has the class Unknown (#206)
        session.setVorFilter(
            BitFlags.union(BitFlags.createFlag(VorClass.HighAlt), BitFlags.createFlag(VorClass.LowAlt), BitFlags.createFlag(VorClass.Terminal), BitFlags.createFlag(VorClass.Unknown)),
            BitFlags.union(BitFlags.createFlag(VorType.VOR), BitFlags.createFlag(VorType.VORDME), BitFlags.createFlag(VorType.VORTAC)),
        );
        return new NearestVorSearch(this.loader, session, RADIUS_NM);
    }
}

import {PAGE_TYPES, PageType} from "../Screen";
import {PageProps} from "./Page";
import {PageSlot, PageTree} from "./PageTreeController";
import {placeholderPage} from "./PlaceholderPage";
import {Set2Page} from "./Set2Page";
import {Set4Page} from "./Set4Page";
import {Set5Page} from "./Set5Page";
import {Set6Page} from "./Set6Page";
import {Set7Page} from "./Set7Page";
import {Set8Page} from "./Set8Page";
import {Set9Page} from "./Set9Page";
import {Set10Page} from "./Set10Page";
import {Set11Page} from "./Set11Page";
import {Set3Page} from "./Set3Page";
import {Oth1Page} from "./Oth1Page";
import {Set1Page} from "./Set1Page";
import {Set12Page} from "./Set12Page";
import {Oth2Page} from "./Oth2Page";
import {Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page, Apt7Page} from "./AptPage";
import {Apt8Page} from "./Apt8Page";
import {Vor1Page, Vor2Page} from "./VorPage";
import {Ndb1Page, Ndb2Page} from "./NdbPage";
import {Int1Page, Int2Page} from "./IntPage";
import {Usr1Page, Usr2Page, Usr3Page} from "./UsrPage";
import {Oth3Page} from "./Oth3Page";
import {Oth4Page} from "./Oth4Page";
import {Oth5Page} from "./Oth5Page";
import {Oth6Page} from "./Oth6Page";
import {FUEL_PAGES} from "./FuelPages";
import {Airdata1Page, Airdata2Page} from "./AirdataPages";
import {Nav1Page} from "./Nav1Page";
import {Nav2Page} from "./Nav2Page";
import {Nav3Page} from "./Nav3Page";
import {Nav4Page} from "./Nav4Page";
import {Fpl0Page, NUMBERED_FPL_PAGES} from "./FplPage";
import {ActPage} from "./ActPage";
import {Cal1Page, Cal2Page} from "./CalTripPage";
import {Cal3Page} from "./Cal3Page";
import {Cal4Page, Cal5Page, Cal6Page} from "./CalAirPages";
import {Cal7Page} from "./Cal7Page";
import {Cal8Page} from "./Cal8Page";

/**
 * A page that is built: its class, which names its type and number, and may tell by a static `isAvailable` whether the
 * knobs select it now (PageSlot)
 */
type BuiltPage = PageSlot;

/**
 * The slots of a page type in the order the inner knob walks them: a page that is built, or the number of a page and the
 * session that builds it
 */
type Slots = readonly (BuiltPage | readonly [number | null, number])[];

/**
 * The pages of every page type: the pages that are built, and for every other one the roadmap session that builds it.
 * Placeholders until then
 */
const SLOTS: Record<PageType, Slots> = {
    //APT 7 a placeholder on every unit; APT 8 only on a unit approved for approaches (aptSlots)
    APT: [Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page, Apt7Page, Apt8Page],
    VOR: [Vor1Page, Vor2Page],
    NDB: [Ndb1Page, Ndb2Page],
    INT: [Int1Page, Int2Page],
    //USR 0 is no slot: it is swapped in for the USR page shown (spec of session 6, section 6.6)
    USR: [Usr1Page, Usr2Page, Usr3Page],
    ACT: [ActPage],
    NAV: [Nav1Page, Nav2Page, Nav3Page, Nav4Page],
    FPL: [Fpl0Page, ...NUMBERED_FPL_PAGES],
    CAL: [Cal1Page, Cal2Page, Cal3Page, Cal4Page, Cal5Page, Cal6Page, Cal7Page, Cal8Page],
    SET: [Set1Page, Set2Page, Set3Page, Set4Page, Set5Page, Set6Page, Set7Page, Set8Page, Set9Page, Set10Page, Set11Page, Set12Page],
    //OTH 3 whatever the approval, as the KLN 90B's STA 5 (design of session 19b, section 8.4)
    OTH: [Oth1Page, Oth2Page, Oth3Page, Oth4Page, Oth5Page, Oth6Page],
};

/**
 * The OTH slots of a configuration (design 10 of session 16; 4-42, 4-45; IM 2-62, 2-63): the six every unit has, the fuel
 * pages with a fuel computer, and the air data pages with an air data computer, which know their
 * numbers from the configuration
 * @param airdata whether an air data computer is interfaced
 * @param fuel whether a fuel computer is interfaced
 */
function othSlots(airdata: boolean, fuel: boolean): Slots {
    const fuelPages: BuiltPage[] = fuel ? FUEL_PAGES : [];
    const airdataPages: BuiltPage[] = airdata ? [Airdata1Page, Airdata2Page] : [];
    return [...SLOTS.OTH, ...fuelPages, ...airdataPages];
}

/**
 * The APT slots of an approval (design of session 18, section 6.1): APT 8 only on a unit approved for approaches (5-1),
 * as on the KLN 90B (KLN 90B 3-49); APT 7 on every unit (5-1: an en route unit has SIDs and STARs)
 * @param approach whether the unit is approved for approaches (Apt8Page.isBuilt)
 */
function aptSlots(approach: boolean): Slots {
    return approach ? SLOTS.APT : SLOTS.APT.filter(slot => slot !== Apt8Page);
}

function buildTree(apt: Slots, oth: Slots): PageTree {
    return PAGE_TYPES.map(type =>
        (type === 'OTH' ? oth : type === 'APT' ? apt : SLOTS[type]).map(slot => typeof slot === 'function' ? slot : placeholderPage(type, slot[0], slot[1])));
}

/**
 * The page types in the order of PAGE_TYPES, the order of their names on the bezel: the tree of the default
 * configuration, which is approved for approaches
 */
export const PAGE_TREE: PageTree = buildTree(aptSlots(true), othSlots(false, false));

/**
 * The tree for a unit that is running: the APT slots by its approval, the OTH slots by its configuration. Later sessions
 * take out the pages the aircraft does not have
 * @param props the services of the unit
 */
export function buildPageTree(props: PageProps): PageTree {
    return buildTree(aptSlots(Apt8Page.isBuilt(props)),
        othSlots(props.planeSettings.input.airdata.isInterfaced, props.planeSettings.input.fuelComputer.isInterfaced));
}

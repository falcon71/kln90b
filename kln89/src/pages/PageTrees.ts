import {PAGE_TYPES, PageType} from "../Screen";
import {PageProps} from "./Page";
import {PageSlot, PageTree} from "./PageTreeController";
import {placeholderPage} from "./PlaceholderPage";
import {Set2Page} from "./Set2Page";
import {Set4Page} from "./Set4Page";
import {Set5Page} from "./Set5Page";
import {Set6Page} from "./Set6Page";
import {Set8Page} from "./Set8Page";
import {Set9Page} from "./Set9Page";
import {Oth1Page} from "./Oth1Page";
import {Set1Page} from "./Set1Page";
import {Set12Page} from "./Set12Page";
import {Oth2Page} from "./Oth2Page";
import {Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page} from "./AptPage";
import {Vor1Page, Vor2Page} from "./VorPage";
import {Ndb1Page, Ndb2Page} from "./NdbPage";
import {Int1Page, Int2Page} from "./IntPage";
import {Usr1Page, Usr2Page, Usr3Page} from "./UsrPage";
import {Oth4Page} from "./Oth4Page";
import {Oth5Page} from "./Oth5Page";
import {Nav1Page} from "./Nav1Page";
import {Nav2Page} from "./Nav2Page";
import {Nav3Page} from "./Nav3Page";
import {Nav4Page} from "./Nav4Page";
import {Fpl0Page, NUMBERED_FPL_PAGES} from "./FplPage";
import {ActPage} from "./ActPage";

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

/** The numbers of `first` to `last`, all built by one session */
function range(first: number, last: number, session: number): Slots {
    const slots: [number, number][] = [];
    for (let number = first; number <= last; number++) {
        slots.push([number, session]);
    }
    return slots;
}

/**
 * The pages of every page type: the pages that are built, and for every other one the roadmap session that builds it.
 * Placeholders until then
 */
const SLOTS: Record<PageType, Slots> = {
    APT: [Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page],
    VOR: [Vor1Page, Vor2Page],
    NDB: [Ndb1Page, Ndb2Page],
    INT: [Int1Page, Int2Page],
    //USR 0 is no slot: it is swapped in for the USR page shown (spec of session 6, section 6.6)
    USR: [Usr1Page, Usr2Page, Usr3Page],
    ACT: [ActPage],
    NAV: [Nav1Page, Nav2Page, Nav3Page, Nav4Page],
    FPL: [Fpl0Page, ...NUMBERED_FPL_PAGES],
    CAL: range(1, 8, 15),
    SET: [Set1Page, Set2Page, [3, 16], Set4Page, Set5Page, Set6Page, [7, 17], Set8Page, Set9Page, [10, 16], [11, 16], Set12Page],
    OTH: [Oth1Page, Oth2Page, [3, 19], Oth4Page, Oth5Page, [6, 16]],
};

/** The page types in the order of PAGE_TYPES, the order of their names on the bezel */
export const PAGE_TREE: PageTree = PAGE_TYPES.map(type =>
    SLOTS[type].map(slot => typeof slot === 'function' ? slot : placeholderPage(type, slot[0], slot[1])));

/**
 * The tree for a unit that is running. Later sessions take out the pages the aircraft does not have
 * @param props the services of the unit
 */
export function buildPageTree(props: PageProps): PageTree {
    return PAGE_TREE;
}

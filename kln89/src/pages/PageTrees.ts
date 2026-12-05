import {PAGE_TYPES, PageType} from "../Screen";
import {PageProps} from "./Page";
import {PageTree} from "./PageTreeController";
import {placeholderPage, PlaceholderPageClass} from "./PlaceholderPage";
import {FourLinePage} from "./FourLinePage";
import {Set2Page} from "./Set2Page";
import {Set5Page} from "./Set5Page";
import {Set8Page} from "./Set8Page";
import {Oth1Page} from "./Oth1Page";
import {Set1Page} from "./Set1Page";
import {Set12Page} from "./Set12Page";
import {Oth2Page} from "./Oth2Page";
import {Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page} from "./AptPage";
import {Vor1Page, Vor2Page} from "./VorPage";
import {Ndb1Page, Ndb2Page} from "./NdbPage";
import {Int1Page, Int2Page} from "./IntPage";

/** A page that is built: its class, which names its type and number */
type BuiltPage = new (props: PageProps) => FourLinePage;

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
    USR: range(0, 3, 6),
    ACT: [[null, 10]],
    NAV: [[1, 8], [2, 8], [3, 8], [4, 12]],
    FPL: range(0, 25, 10),
    CAL: range(1, 8, 15),
    SET: [Set1Page, Set2Page, [3, 16], [4, 11], Set5Page, [6, 7], [7, 17], Set8Page, [9, 14], [10, 16], [11, 16], Set12Page],
    OTH: [Oth1Page, Oth2Page, [3, 19], [4, 6], [5, 6], [6, 16]],
};

/** The page types in the order of PAGE_TYPES, the order of their names on the bezel */
export const PAGE_TREE: PageTree = PAGE_TYPES.map(type =>
    SLOTS[type].map(slot => typeof slot === 'function' ? slot : placeholderPage(type, slot[0], slot[1])));

/**
 * The placeholder class of the tree's slot with the page type and number, for the approval of a waypoint whose type has
 * no page 1 yet (WaypointConfirmPage)
 * @throws Error if the slot holds a page that is built, or there is no such slot: the session that builds the page
 * changes the approval
 */
export function placeholderClass(type: PageType, number: number): PlaceholderPageClass {
    const index = SLOTS[type].findIndex(slot => typeof slot !== 'function' && slot[0] === number);
    if (index === -1) {
        throw new Error(`placeholderClass: ${type} ${number} is no placeholder of the page tree`);
    }
    return PAGE_TREE[PAGE_TYPES.indexOf(type)][index] as PlaceholderPageClass;
}

/**
 * The tree for a unit that is running. Later sessions take out the pages the aircraft does not have
 * @param props the services of the unit
 */
export function buildPageTree(props: PageProps): PageTree {
    return PAGE_TREE;
}

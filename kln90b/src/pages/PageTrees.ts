import {PageProps} from "./Page";
import {filterPageTree} from "./PageTreeController";
import {removedWaypointPages, WAYPOINT_PAGE_TREE} from "./WaypointPageTree";
import {
    Fpl0Page,
    Fpl10Page,
    Fpl11Page,
    Fpl12Page,
    Fpl13Page,
    Fpl14Page,
    Fpl15Page,
    Fpl16Page,
    Fpl17Page,
    Fpl18Page,
    Fpl19Page,
    Fpl1Page,
    Fpl20Page,
    Fpl21Page,
    Fpl22Page,
    Fpl23Page,
    Fpl24Page,
    Fpl25Page,
    Fpl2Page,
    Fpl3Page,
    Fpl4Page,
    Fpl5Page,
    Fpl6Page,
    Fpl7Page,
    Fpl8Page,
    Fpl9Page,
} from "./left/FplPage";
import {Nav1Page} from "./left/Nav1Page";
import {Nav2Page} from "./left/Nav2Page";
import {Nav3Page} from "./left/Nav3Page";
import {Nav4LeftPage, Nav4RightPage} from "./left/Nav4Page";
import {Nav5Page} from "./left/Nav5Page";
import {Set1Page} from "./left/Set1Page";
import {Set2Page} from "./left/Set2Page";
import {Set3Page} from "./left/Set3Page";
import {Set4Page} from "./left/Set4Page";
import {Set5Page} from "./left/Set5Page";
import {Set6Page} from "./left/Set6Page";
import {Set7Page} from "./left/Set7Page";
import {Set8Page} from "./left/Set8Page";
import {Set9Page} from "./left/Set9Page";
import {Oth1Page} from "./left/Oth1Page";
import {Oth2Page} from "./left/Oth2Page";
import {Oth3Page} from "./left/Oth3Page";
import {Oth4Page} from "./left/Oth4Page";
import {ActPagePage} from "./right/ActPage";
import {Dt1Page} from "./right/Dt1Page";
import {Dt2Page} from "./right/Dt2Page";
import {Dt3Page} from "./right/Dt3Page";
import {Dt4Page} from "./right/Dt4Page";
import {Tri0Page} from "./left/Tri0Page";
import {Tri1Page} from "./left/Tri1Page";
import {Tri3Page} from "./left/Tri3Page";
import {Tri5Page} from "./left/Tri5Page";
import {Tri2Page} from "./left/Tri2Page";
import {Tri4Page} from "./left/Tri4Page";
import {Tri6Page} from "./left/Tri6Page";
import {Cal1Page} from "./left/Cal1Page";
import {Cal2Page} from "./left/Cal2Page";
import {Cal3Page} from "./left/Cal3Page";
import {Cal4Page} from "./left/Cal4Page";
import {Cal5Page} from "./left/Cal5Page";
import {Cal6Page} from "./left/Cal6Page";
import {Cal7Page} from "./left/Cal7Page";
import {RefPage} from "./right/RefPage";
import {Ctr1Page} from "./right/Ctr1Page";
import {Ctr2Page} from "./right/Ctr2Page";
import {Sta3Page} from "./left/Sta3Page";
import {Sta4Page} from "./left/Sta4Page";
import {Mod1Page} from "./left/Mod1Page";
import {Mod2Page} from "./left/Mod2Page";
import {Oth5Page} from "./left/Oth5Page";
import {Oth6Page} from "./left/Oth6Page";
import {Oth7Page} from "./left/Oth7Page";
import {Oth8Page} from "./left/Oth8Page";
import {Oth9Page} from "./left/Oth9Page";
import {Oth10Page} from "./left/Oth10Page";
import {Set0DummyPage} from "./left/Set0Page";
import {Sta2Page} from "./left/Sta2Page";
import {Sta5Page} from "./left/Sta5Page";
import {Sta1Page} from "./left/Sta1Page";
import {Set10Page} from "./left/Set10Page";

/*
 * The trees of the main page. They are here and not in PageTreeController.ts, so that the pages that own a controller
 * (ACT, the waypoint confirmation, FLR) do not import every page through it (#557)
 */

export const LEFT_PAGE_TREE = [
    [Tri0Page, Tri1Page, Tri2Page, Tri3Page, Tri4Page, Tri5Page, Tri6Page],
    [Mod1Page, Mod2Page],
    [Fpl0Page, Fpl1Page, Fpl2Page, Fpl3Page, Fpl4Page, Fpl5Page, Fpl6Page, Fpl7Page, Fpl8Page, Fpl9Page, Fpl10Page, Fpl11Page, Fpl12Page, Fpl13Page, Fpl14Page, Fpl15Page, Fpl16Page, Fpl17Page, Fpl18Page, Fpl19Page, Fpl20Page, Fpl21Page, Fpl22Page, Fpl23Page, Fpl24Page, Fpl25Page],
    [Nav1Page, Nav2Page, Nav3Page, Nav4LeftPage, Nav5Page],
    [Cal1Page, Cal2Page, Cal3Page, Cal4Page, Cal5Page, Cal6Page, Cal7Page],
    [Sta1Page, Sta2Page, Sta3Page, Sta4Page, Sta5Page],
    [Set1Page, Set2Page, Set3Page, Set4Page, Set5Page, Set6Page, Set7Page, Set8Page, Set9Page, Set10Page, Set0DummyPage],
    [Oth1Page, Oth2Page, Oth3Page, Oth4Page, Oth5Page, Oth6Page, Oth7Page, Oth8Page, Oth9Page, Oth10Page],
];

export const RIGHT_PAGE_TREE = [
    [Ctr1Page, Ctr2Page],
    [RefPage],
    [ActPagePage],
    [Dt1Page, Dt2Page, Dt3Page, Dt4Page],
    [Nav1Page, Nav2Page, Nav3Page, Nav4RightPage, Nav5Page],
    ...WAYPOINT_PAGE_TREE, //APT, VOR, NDB, INT, SUP
];

/**
 * LEFT_PAGE_TREE with only the pages this installation has
 */
export function buildLeftPageTree(props: PageProps): Function[][] {
    const removed: Function[] = [];
    if (!props.planeSettings.input.airdata.isInterfaced) {
        removed.push(Oth9Page, Oth10Page); //5-42 airdata pages
    }
    if (!props.planeSettings.input.fuelComputer.isInterfaced) {
        removed.push(Oth5Page, Oth6Page, Oth7Page, Oth8Page); //5-39 fuel computer pages
    }
    return filterPageTree(LEFT_PAGE_TREE, removed);
}

/**
 * RIGHT_PAGE_TREE with only the pages this installation has
 */
export function buildRightPageTree(props: PageProps): Function[][] {
    return filterPageTree(RIGHT_PAGE_TREE, removedWaypointPages(props));
}

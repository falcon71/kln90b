import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {VERSION} from "../Version";

/** The width of the host software's number in the cells after `Host ` */
const HOST_CELLS = 10;

//Real unit: fictional. The receiver's number 01621-0001 is the one figure 3-196 (Rev 4) draws; the unit has no serial
//number of its own, and the failure system will show it dashed (`----------`, as the trainer dashes it, not blank)
//once it exists, after the first release.
const RECEIVER_NUMBER = '01621-0001';

//Real unit: fictional. The database number's first part is the maintainer's call (design 9 of session 16): the class
//of the number is 23 for a data base on a diskette (71 would be a cartridge), and the region 088 stands for a
//fictional worldwide data base (085 is the Atlantic, 086 the Pacific and 087 the Americas; IM 1-7 lists the regions).
//The last four characters are the AIRAC cycle, YYCC.
const DB_PREFIX = '23-088';
/** The cycle's place when it is unknown */
const DB_UNKNOWN = '----';

/**
 * The host software's number: the unit's version with its dots as dashes, zeros in front up to ten characters, letters
 * kept (`0.0.1` shows `000000-0-1`, `2.3B3` shows `000002-3B3`). The encoding is the maintainer's call (design 9 of
 * session 16); figure 3-196 (Rev 4) draws only the layout.
 * @param version the package's version
 */
export function hostVersion(version: string): string {
    return version.replace(/\./g, '-').padStart(HOST_CELLS, '0');
}

/**
 * The data base's number: the prefix and the AIRAC cycle's YYCC, dashed for an unknown cycle (the maintainer's
 * encoding, design 9 of session 16)
 * @param cycleIdent the ident of the current cycle, null when unknown
 */
export function dbNumber(cycleIdent: string | null): string {
    return DB_PREFIX + (cycleIdent ?? DB_UNKNOWN);
}

/**
 * OTH 6, the software status (figure 3-196, Rev 4: the layout and the receiver's number; the host's and the data
 * base's numbers are the maintainer's, design 9 of session 16). The page area's rows:
 *
 * ```
 *  SW REVISION
 *  Host 000000-0-1
 *  Rcvr 01621-0001
 *  DB   23-0882605
 * ```
 *
 * The numbers of all three rows end in the page's last cell.
 *
 * No field of its own: CRSR puts the cursor on the mode field `Leg` of the frame, its only stop, while the course is not read from the indicator.
 */
export class Oth6Page extends FourLinePage {
    readonly pageType = 'OTH';
    readonly pageNumber = 6;
    readonly children = new UIElementChildren<Record<string, never>>({});
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const db = dbNumber(this.props.database.cycleIdent);
        return (
            <pre>
                {' SW REVISION    \n Host '}{hostVersion(VERSION)}{'\n Rcvr '}{RECEIVER_NUMBER}{'\n DB   '}{db}
            </pre>
        );
    }
}

/**
 * @license
 *     KLN 89B for MSFS
 *     Copyright (C) 2026 falcon71
 *
 *     This program is free software: you can redistribute it and/or modify
 *     it under the terms of the GNU Lesser General Public License as published by
 *     the Free Software Foundation, either version 3 of the License, or
 *     (at your option) any later version.
 *
 *     This program is distributed in the hope that it will be useful,
 *     but WITHOUT ANY WARRANTY; without even the implied warranty of
 *     MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *     GNU Lesser General Public License for more details.
 *
 *     You should have received a copy of the GNU Lesser General Public License
 *     along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
// noinspection JSUnusedGlobalSymbols

import '../KLN89B.scss';
import {eventLogLine, helloLogLine, SET3_PAGE_TYPE, SET3_ROWS} from "./HelloWorld";
import {buildScreen, pageBarColumn} from "./Screen";
import {VERSION} from "./Version";
import {ELEMENT_NAME, TEMPLATE_ID} from "./BorrowedIdentity";

/**
 * The KLN 89B (ORS 02). For now a hello world that proves the project structure and the look of the display: it
 * shows one static screen in the unit's dot matrix font and prints every H event it receives to the console. Numbers
 * like 3-12 reference a page of the KLN 89/89B Pilot's Guide (006-08786-0000).
 */
class KLN89B extends BaseInstrument {

    get templateID(): string {
        return TEMPLATE_ID;
    }

    get isInteractive(): boolean {
        return true;
    }

    connectedCallback(): void {
        super.connectedCallback();

        const container = document.getElementById('InstrumentsContainer')!;
        container.appendChild(buildScreen(document, SET3_ROWS, pageBarColumn(SET3_PAGE_TYPE)));
        console.log(helloLogLine(VERSION));
    }

    onInteractionEvent(args: Array<string>): void {
        super.onInteractionEvent(args);
        console.log(eventLogLine(args[0]));
    }
}

registerInstrument(ELEMENT_NAME, KLN89B);

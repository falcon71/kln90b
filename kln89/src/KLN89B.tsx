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

import {eventLogLine, helloLines} from "./HelloWorld";
import {VERSION} from "./Version";
import {ELEMENT_NAME, TEMPLATE_ID} from "./BorrowedIdentity";

/**
 * The KLN 89B (ORS 02). For now a hello world that proves the project structure: it shows a few lines of plain text
 * and prints every H event it receives to the console. Numbers like 3-12 will reference a page of the KLN 89/89B
 * Pilot's Guide (006-08786-0000).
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

        //Plain text without a stylesheet: the screen of the real unit is not researched yet
        const screen = document.createElement('pre');
        screen.style.cssText = 'margin: 0; padding: 20px; width: 100%; height: 100%; box-sizing: border-box; '
            + 'background-color: black; color: white; font-family: monospace; font-size: 40px;';
        screen.textContent = helloLines(VERSION).join('\n');
        document.getElementById('InstrumentsContainer')!.appendChild(screen);
    }

    onInteractionEvent(args: Array<string>): void {
        super.onInteractionEvent(args);
        console.log(eventLogLine(args[0]));
    }
}

registerInstrument(ELEMENT_NAME, KLN89B);

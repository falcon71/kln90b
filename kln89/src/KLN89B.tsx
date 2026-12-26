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
import {KLN89BCore} from "./KLN89BCore";
import {SIM_PLATFORM} from "./KLN89BPlatform";
import {ELEMENT_NAME, TEMPLATE_ID} from "./BorrowedIdentity";

/**
 * The KLN 89B (ORS 02). This class connects the instrument to the sim's BaseInstrument lifecycle, and KLN89BCore builds
 * everything else. Numbers like 3-12 reference a page of the KLN 89/89B Pilot's Guide (006-08786-0000).
 */
class KLN89B extends BaseInstrument {
    private readonly core = new KLN89BCore(SIM_PLATFORM);

    override get templateID(): string {
        return TEMPLATE_ID;
    }

    override get isInteractive(): boolean {
        return true;
    }

    override Init(): void {
        super.Init();

        // noinspection JSIgnoredPromiseFromCall
        this.core.init(this.xmlConfig);
    }

    /** The sim calls it when a sound the instrument asked for has played; the tone generator plays the next tone */
    public override onSoundEnd(soundEventId: Name_Z): void {
        this.core.onSoundEnd(soundEventId);
    }

    override onInteractionEvent(args: Array<string>): void {
        super.onInteractionEvent(args);
        this.core.onInteractionEvent(args);
    }
}

registerInstrument(ELEMENT_NAME, KLN89B);

import {NavMath} from '@microsoft/msfs-sdk';
import {CalcTickable} from '@klncore/TickController';
import {Message} from '@klncore/data/MessageHandler';
import {NavState} from '@klncore/data/NavState';
import {SustainedCondition} from '@klncore/data/SustainedCondition';
import {ModeController} from '@klncore/services/ModeController';
import {GPS} from '@klncore/gps/Gps';
import {KLN89BMagvar} from './navdata/KLN89BMagvar';
import {UnitFormat} from './UnitFormat';
import {DEGREE} from './Format';

/**
 * How long the read course must be off before `Adj Nav Crs to` shows: the KLN 90B's 12 s (KA 90 Installation Manual pp.
 * 3-43, 3-45; the KLN 90B's COURSE_MESSAGE_DELAY, #401, #434), counted in the receiver's time, which stands still while
 * the sim is paused. The maintainer took the KLN 90B's rule for the KLN 89 (2026-12-08; design of session 13, section 4)
 */
export const ADJUST_COURSE_DELAY = 12_000;

/** B-1, 4-10: the course is off by more than this, in degrees */
const ADJUST_COURSE_DEG = 5;

/** B-4: the distance to the active waypoint in OBS mode above which the message comes, NM */
const OBS_WAYPOINT_MAX_NM = 200;

/**
 * A lasting message whose condition the calculation tick computes into a flag (kln89/CLAUDE.md, "A message's
 * `isConditionValid()` is pure and cheap"). It stays listed once read while the flag holds, so the `M` stands steady, and
 * goes when the flag goes (KLN 89 3-16; the trainer, 2026-12-08, design of session 13, section 3a)
 */
export class FlagMessage implements Message {

    public seen: boolean = false;
    public flag: boolean = false;

    constructor(public readonly message: string[]) {
    }

    public isConditionValid(): boolean {
        return this.flag;
    }

    /**
     * A power-off forgets the flag. Defensive only: ModeMessages ticks before the message handler, so the first
     * calculation of the next power-on computes every flag again before the handler first reads it
     */
    public onPowerOff(): void {
        this.flag = false;
    }
}

/**
 * `Adj Nav Crs to XXX` and the degree sign (4-10, B-1; design of session 13, section 11): the KLN 90B's rule of a course the unit reads
 * (`AdjustCourseToMessage` of kln90b/src/data/PersistentMessages.ts, #434), computed in the calculation tick. Only in Leg
 * mode with a DTK and while the course is read from the indicator; without it the unit posts `GPS Course is` instead
 * (B-3; CourseMessage). The message shows while the read course is more than 5 degrees off the DTK: at once at a leg
 * change (NavState.legChangeDtkDelta), otherwise once it has been off for more than 12 s of the receiver's time. It goes
 * in the calculation after the course is within 5 degrees. Once read it goes, and comes back unread more than 12 s after
 * the read while the course stays off (the KLN 90B's rule, the maintainer, 2026-10-27). Not while the Self Test page
 * shows (`isSelfTestActive`, the KLN 90B's #330): its fixed DTK is part of the check. The number follows the live DTK,
 * blank padded as `GPS Course is` (a call: the guide's figures were not read for it)
 */
class AdjustCourseToMessage implements Message {

    public readonly message: string[] = [''];
    public seen: boolean = false;
    private valid: boolean = false;
    private readonly offTimer = new SustainedCondition(ADJUST_COURSE_DELAY);
    /** The whole degrees of the text, so that it is formatted again only when they change */
    private shownDtk: number = -1;

    constructor(private readonly nav: NavState, private readonly modeController: ModeController,
                private readonly obsMag: () => number | null, private readonly gps: GPS) {
    }

    public isConditionValid(): boolean {
        return this.valid;
    }

    public tick(): void {
        if (this.nav.isSelfTestActive) {
            this.reset();
            return;
        }

        const dtk = this.modeController.getDtkOrObsMagnetic();
        const obsMag = this.obsMag();
        if (dtk === null || this.modeController.isObsModeActive() || obsMag === null || !this.modeController.isObsReadFromIndicator()) {
            this.reset();
            return;
        }

        //Not padded: `%u` of the trainer's program (0x59CD0 of Kln89.exe; design of session 17, section 11)
        const whole = Math.round(dtk) % 360;
        if (whole !== this.shownDtk) {
            this.shownDtk = whole;
            this.message[0] = `Adj Nav Crs to ${whole}${DEGREE}`;
        }

        //The receiver replaces its time object on some ticks, so it is read through the receiver each time
        const now = this.gps.timeZulu.getTimestamp();
        const off = Math.abs(NavMath.diffAngle(dtk, obsMag)) > ADJUST_COURSE_DEG;
        if (this.nav.legChangeDtkDelta !== null && off) {
            //A leg change posts at once. It is a new message, so it is unread, also in the second the one before was read
            this.seen = false;
            this.offTimer.satisfy(now);
        }
        if (this.seen) {
            //Removed once read, and counted again from the read. MessageHandler sets seen back to false while the
            //message is invalid, so it comes back unread
            this.offTimer.restart(now);
            this.valid = false;
            return;
        }
        this.valid = this.offTimer.update(off, now);
    }

    /** Nothing carries over a time the message is not evaluated */
    public onPowerOff(): void {
        this.reset();
    }

    private reset(): void {
        this.offTimer.reset();
        this.valid = false;
    }
}

/**
 * The lasting messages of the KLN 89's modes and magnetic variation (design of session 13, sections 10.4 and 11), a
 * calculation tickable that computes their conditions into flags. It ticks after the variation (InputsTick), the mode
 * controller and the engine, and before the message handler, which reads the flags (KLN89BCore).
 *
 * The variation (4-46, 4-47, ORS 02; the KLN 89 trainer, 2026-12-08, design section 3a; the line breaks the trainer's):
 * - `Magnetic Var Invalid` / `Nav Data Referenced` / `To True North` in Auto while the variation is not valid, outside the
 *   coverage or in OBS mode with the active waypoint outside it (KLNMagvar.isMagvarValid).
 * - `Nav Data Referenced` / `To True North` with a manual 0, `Nav Data Referenced To` / `User-Defined Mag Var` with any
 *   other manual value, both only once the pilot has set a manual value since the power-on (a kept one raises none; the
 *   trainer, 2026-12-09, design of session 15, section 16a).
 * - `Mag Var for Published` / `VOR Being Used` with a manual value in OBS mode with a VOR active, whose published
 *   variation is then used (KLN89BMagvar.getMagvarForObs); the two before are not listed meanwhile.
 * - `Mag Var for Published` / `Approach Being Used` (4-46, 4-47) with a manual value set since the power-on while the
 *   active waypoint is one of an approach in FPL 0, whose variation the navigation then uses
 *   (KLN89BMagvar.usesApproachVariation); the two of a manual value are not listed meanwhile, and in Auto nothing is (the
 *   KLN 89 trainer, 2026-12-10, report-session-19a-approaches.md section 2). The design's calls (session 19a, section
 *   8): it is listed in place of the VOR's message with an approach VOR active in OBS mode, and `Magnetic Var Invalid` is
 *   not listed while an approach's waypoint is active, since the navigation is then not referenced to true north.
 *
 * `OBS Waypoint > 200nm` (B-4), `OBS Waypoint > 370km` with SET 8 in km, in OBS mode with the active waypoint more than
 * 200 NM away: at once, as the KLN 90B's `OBS WPT > 200NM`; gone in Leg mode (the trainer, 2026-12-08, section 3a).
 *
 * `Altitude Fail` (B-1, IM 2-71): the unit is approved for IFR and has no altitude input; a constant of the configuration,
 * listed from the approval of the Self Test page's `Ok?` on (design of session 14, section 13).
 *
 * `Adj Nav Crs to XXX` and the degree sign (4-10, B-1): AdjustCourseToMessage.
 */
export class ModeMessages implements CalcTickable {

    private readonly invalid = new FlagMessage(['Magnetic Var Invalid', 'Nav Data Referenced', 'To True North']);
    private readonly trueNorth = new FlagMessage(['Nav Data Referenced', 'To True North']);
    private readonly userDefined = new FlagMessage(['Nav Data Referenced To', 'User-Defined Mag Var']);
    private readonly publishedVor = new FlagMessage(['Mag Var for Published', 'VOR Being Used']);
    /** The program's text (0x5A2DD of Kln89.exe; design of session 19a, section 11) */
    private readonly publishedApproach = new FlagMessage(['Mag Var for Published', 'Approach Being Used']);
    private readonly obsWaypoint = new FlagMessage(['OBS Waypoint > 200nm']);
    /** B-1, IM 2-71: its condition is a constant of the configuration, set once in the constructor */
    private readonly altitudeFail = new FlagMessage(['Altitude Fail']);
    private readonly adjustCourse: AdjustCourseToMessage;

    /**
     * @param lacksAltitudeInput whether the unit is approved for IFR and has no altitude input (`Approval` en route or
     *                           approach with `Input.AltimeterInterfaced` false), which `Altitude Fail` stands for
     */
    constructor(private readonly nav: NavState, private readonly modeController: ModeController, private readonly magvar: KLN89BMagvar,
                private readonly unitFormat: UnitFormat, obsMag: () => number | null, gps: GPS, private readonly lacksAltitudeInput: boolean = false) {
        this.adjustCourse = new AdjustCourseToMessage(nav, modeController, obsMag, gps);
    }

    /** The lasting messages, for the message handler's persistent list */
    public messages(): Message[] {
        return [this.invalid, this.trueNorth, this.userDefined, this.publishedVor, this.publishedApproach, this.obsWaypoint, this.altitudeFail, this.adjustCourse];
    }

    public tick(): void {
        const active = this.nav.activeWaypoint.getActiveWpt();
        const obsMode = this.modeController.isObsModeActive();

        const manual = this.magvar.isManual();
        //An approach's waypoint active: the navigation takes the approach's variation, whose message replaces the others
        //(design of session 19a, section 8)
        const approach = this.magvar.usesApproachVariation();
        const vorUsed = manual && obsMode && active !== null && this.magvar.usesPublishedVorVariation(active) && !approach;
        this.invalid.flag = !manual && !this.magvar.isMagvarValid() && !approach;
        this.publishedVor.flag = vorUsed;
        //In manual mode the current variation is the pilot's value (KLN89BMagvar.getCurrentMagvar)
        const manualZero = manual && this.magvar.getCurrentMagvar() === 0;
        //Only for a value set since the power-on: a value kept over a short power-off raises none (the KLN 89 trainer,
        //2026-12-09; design of session 15, section 16a)
        const raised = this.magvar.isManualSetSincePowerOn();
        this.trueNorth.flag = raised && !vorUsed && manualZero && !approach;
        this.userDefined.flag = raised && !vorUsed && !manualZero && !approach;
        this.publishedApproach.flag = raised && approach;

        //Without a position the distance is null, which is no distance above 200 NM (the KLN 90B's #417)
        const dist = this.nav.distToActive;
        this.obsWaypoint.flag = obsMode && active !== null && dist !== null && dist > OBS_WAYPOINT_MAX_NM;
        //B-4: the text in the distance unit of SET 8. 200 NM are 370 km. The trainer's program has `OBS Waypoint > %5.5s`
        //(0x5A116 of Kln89.exe), so the guide's `>370 km` cannot be its text; the five cells in km are a call after
        //`200nm` (design of session 17, section 11)
        this.obsWaypoint.message[0] = this.unitFormat.distanceUnit() === 'km' ? 'OBS Waypoint > 370km' : 'OBS Waypoint > 200nm';

        //Not while the Self Test page shows: the message comes after the approval of Ok? (design of session 14, section 13)
        this.altitudeFail.flag = this.lacksAltitudeInput && !this.nav.isSelfTestActive;

        this.adjustCourse.tick();
    }
}

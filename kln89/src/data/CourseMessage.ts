import {EventBus} from '@microsoft/msfs-sdk';
import {CalcTickable} from '@klncore/TickController';
import {Message, MessageHandler} from '@klncore/data/MessageHandler';
import {NavState} from '@klncore/data/NavState';
import {ActiveWaypointChangedEvents} from '@klncore/data/flightplan/ActiveWaypoint';
import {KLNMagvar} from '@klncore/data/navdata/KLNMagvar';
import {ModeController} from '@klncore/services/ModeController';
import {DEGREE} from './Format';
import {isPilotDirectTo} from './PilotDirectTo';
import {ProcedureLoadEvents} from './ProcedureLoad';

/** B-3: the message comes when the desired track changes by more than this, in degrees */
const COURSE_CHANGE_DEG = 5;

/**
 * Whether a new desired track asks for the course message (B-3): there was none before, or the smaller angle between the
 * two is more than 5 degrees (the trainer, 2026-12-06: 4 degrees no, 10 degrees yes)
 * @param former the desired track before the Direct To, magnetic; null when nothing was active
 * @param next the desired track of the Direct To, magnetic
 */
export function courseChanged(former: number | null, next: number): boolean {
    if (former === null) {
        return true;
    }
    const diff = Math.abs((((next - former) % 360) + 540) % 360 - 180);
    return diff > COURSE_CHANGE_DEG;
}

/**
 * The posted `GPS Course is`, a one-time message (dropped at the handler's next tick once read). It keeps the true track
 * and shows it magnetic by the variation of the moment (design of session 13, section 10.1: on the trainer an unread one
 * changed its number when the variation changed, 2026-12-08), so its text is computed again in each calculation tick
 * while it is unread; the message page reads the text as it is
 */
class GpsCourseMessage implements Message {

    public seen: boolean = false;
    public readonly message: string[] = [''];
    /** The whole degrees of the text, so that it is formatted again only when they change */
    private shown: number = -1;

    constructor(private readonly trackTrue: number) {
    }

    public isConditionValid(): boolean {
        return !this.seen;
    }

    public update(magvar: KLNMagvar): void {
        //Rounded as NAV 1's line 3 shows the DTK, and not padded: `%u` of the trainer's program (0x59CE5 of Kln89.exe;
        //the trainer, 2026-12-10: `GPS Course is 30` with the degree sign; design of session 17, section 11)
        //By the variation of the navigation, as NAV 1 shows the DTK: an approach's while its waypoint is active (design of
        //session 19a, section 8)
        const whole = Math.round(magvar.trueToMag(this.trackTrue, magvar.getNavigationMagvar())) % 360;
        if (whole !== this.shown) {
            this.shown = whole;
            this.message[0] = `GPS Course is ${whole}${DEGREE}`;
        }
    }
}

/**
 * The message `GPS Course is nnn` with the degree sign after a Direct To, new or recentered (B-3; design of session 8b,
 * section 7.5), and at a turn of the flight plan (B-3: a change of the leg; design of session 10, section 11.3). A
 * calculation tickable, ticked after the engine and before the message handler.
 *
 * It keeps the last valid desired track, magnetic, and forgets it when nothing is active. A Direct To of the pilot in Leg
 * mode arms it and takes that track as the former one; a second Direct To while it waits keeps the former track. Armed,
 * it waits for the first tick on which the engine has a desired track (none without a fix), posts the message if the
 * track changed by more than 5 degrees or nothing was active before, and disarms. Any other change of the active
 * waypoint (a cancel, a sequencing, a plan's activation, the flag) disarms it: the core publishes `activeWaypointChanged`
 * for all of them, so a Direct To is told by the active waypoint's own flag, and the pilot's from the engine's by
 * `isPilotDirectTo`. A load of an approach, a SID or a STAR arms it too while a pilot's Direct To is active, which the
 * load may have moved to the procedure's copy without such an event (procedureLoaded; design of session 19a, section 8;
 * design of session 20, section 7.3).
 *
 * At a turn of the flight plan it posts in the calculation in which the engine moves on to the next leg by itself (the
 * start of an anticipated turn, or the sequencing without one: the engine's legChangeDtkDelta), when that changes the
 * desired track by more than 5 degrees. The trainer posted it with the DTK switch (2026-10-26, a leg change of 34
 * degrees).
 *
 * **In Leg mode only, and only while the course is not read from the indicator** (B-3; design of session 13, sections 11
 * and 3b): the trainer posted nothing after a Direct To in OBS mode, ACTIVATE, a turn of the course, or OBS back to Leg on
 * either side (2026-12-08), so the engine's own Direct Tos of the mode changes and the OBS course arm nothing. While the
 * unit reads the course, `Adj Nav Crs to` says what to set (4-10, B-1; ModeMessages)
 */
export class CourseMessage implements CalcTickable {

    /** The last valid desired track, magnetic; null after nothing was active */
    private lastTrack: number | null = null;
    private armed: boolean = false;
    /** The desired track before the Direct To that armed it */
    private formerTrack: number | null = null;
    /** The message last posted, removed when a newer one comes before it was read */
    private posted: GpsCourseMessage | null = null;

    constructor(bus: EventBus, private readonly nav: NavState, private readonly modeController: ModeController, private readonly magvar: KLNMagvar,
                private readonly handler: MessageHandler) {
        bus.getSubscriber<ActiveWaypointChangedEvents>().on('activeWaypointChanged').handle(() => this.activeWaypointChanged());
        bus.getSubscriber<ProcedureLoadEvents>().on('procedureLoaded').handle(() => this.procedureLoaded());
    }

    public tick(): void {
        //An unread message follows the variation of the moment (design of session 13, section 10.1)
        if (this.posted !== null && !this.posted.seen) {
            this.posted.update(this.magvar);
        }
        //No track is recorded during the self test: the engine's desired track is then its fixed 315 degrees (KLN 89 3-3;
        //NavCalculator), not a course the pilot flew, and the first Direct To after the self test must compare against
        //no track, as after any power-on (spec of session 9, section 6)
        if (this.nav.isSelfTestActive) {
            return;
        }
        //Nothing active: the track is forgotten here, in every tick. The flag's event comes only when something was active
        //(#593), and in the hidden OBS mode (#537) the OBS course is a track without an active waypoint
        if (this.nav.activeWaypoint.getActiveWpt() === null) {
            this.lastTrack = null;
            return;
        }
        //Null without a fix and without a path
        const track = this.modeController.getDtkOrObsMagnetic();
        if (track === null) {
            return;
        }
        //B-3: in Leg mode only (OBS mode does not sequence either), and not while the course is read
        const mayPost = !this.modeController.isObsModeActive() && !this.modeController.isObsReadFromIndicator();
        const legChange = this.nav.legChangeDtkDelta;
        if (this.armed) {
            this.armed = false;
            if (mayPost && courseChanged(this.formerTrack, track)) {
                this.post();
            }
        } else if (mayPost && legChange !== null && Math.abs(legChange) > COURSE_CHANGE_DEG) {
            this.post();
        }
        //Every tick with a track, the posting one too (section 7.5)
        this.lastTrack = track;
    }

    /**
     * A power-on: no Direct To is pending. The last track stays with a Direct To kept over a short power-off, so that a
     * recentering right after it compares with it; a Direct To dropped by a long one is the flag, whose event has
     * forgotten the track already (design of session 8b, section 7.5: forgotten when nothing is active)
     */
    public onPowerOn(): void {
        this.armed = false;
        this.formerTrack = null;
    }

    private activeWaypointChanged(): void {
        const active = this.nav.activeWaypoint;
        if (active.getActiveWpt() === null) {
            //The flag and a cancel without a plan: nothing is active, so the next Direct To has no former track
            this.lastTrack = null;
            this.armed = false;
        } else if (isPilotDirectTo(active) && !this.modeController.isObsModeActive()) {
            //The last track does not change while armed (a tick with a track disarms), so a second Direct To while it
            //waits takes the same former track
            this.armed = true;
            this.formerTrack = this.lastTrack;
        } else {
            this.armed = false;
        }
    }

    /**
     * An approach, a SID or a STAR was loaded into FPL 0. A pilot's Direct To that the load moved to the procedure's copy
     * is judged as a Direct To (design of session 19a, section 8; ruling R4 of session 18: the trainer posted `GPS Course
     * is` when a load moved a pilot's Direct To; design of session 20, section 7.3): armed with the track before, it posts
     * when the DTK changed by more than 5 degrees, as by an approach's variation. The move itself publishes no change of
     * the active waypoint. A Direct To the load left where it was keeps its DTK and posts nothing
     */
    private procedureLoaded(): void {
        if (isPilotDirectTo(this.nav.activeWaypoint) && !this.modeController.isObsModeActive()) {
            this.armed = true;
            this.formerTrack = this.lastTrack;
        }
    }

    /** Posts the desired track of Leg mode, true; the message shows it magnetic */
    private post(): void {
        if (this.posted !== null) {
            this.handler.removeMessage(this.posted);
        }
        this.posted = new GpsCourseMessage(this.nav.desiredTrack!);
        this.posted.update(this.magvar);
        this.handler.addMessage(this.posted);
    }
}

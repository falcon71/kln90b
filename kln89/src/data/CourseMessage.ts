import {EventBus} from '@microsoft/msfs-sdk';
import {CalcTickable} from '@klncore/TickController';
import {MessageHandler, OneTimeMessage} from '@klncore/data/MessageHandler';
import {NavState} from '@klncore/data/NavState';
import {ActiveWaypointChangedEvents} from '@klncore/data/flightplan/ActiveWaypoint';
import {ModeController} from '@klncore/services/ModeController';
import {DEGREE, formatBearing3} from './Format';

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
 * The message `GPS Course is nnn` with the degree sign after a Direct To, new or recentered (B-3; design of session 8b,
 * section 7.5), and at a turn of the flight plan (B-3: a change of the leg; design of session 10, section 11.3). A
 * calculation tickable, ticked after the engine and before the message handler.
 *
 * It keeps the last valid desired track, magnetic, and forgets it when nothing is active. A Direct To arms it and takes
 * that track as the former one; a second Direct To while it waits keeps the former track. Armed, it waits for the first
 * tick on which the engine has a desired track (none without a fix), posts the message if the track changed by more
 * than 5 degrees or nothing was active before, and disarms. Any other change of the active waypoint (a cancel, a
 * sequencing, a plan's activation, the flag) disarms it: the core publishes `activeWaypointChanged` for all of them, so
 * a Direct To is told by the active waypoint's own flag.
 *
 * At a turn of the flight plan it posts in the calculation in which the engine moves on to the next leg by itself (the
 * start of an anticipated turn, or the sequencing without one: the engine's legChangeDtkDelta), when that changes the
 * desired track by more than 5 degrees, in Leg mode only (OBS mode does not sequence). The trainer posted it with the
 * DTK switch (2026-10-26, a leg change of 34 degrees). The guide's `Adj Nav Crs to` at the start of turn anticipation
 * (4-10) comes with session 13
 */
export class CourseMessage implements CalcTickable {

    /** The last valid desired track, magnetic; null after nothing was active */
    private lastTrack: number | null = null;
    private armed: boolean = false;
    /** The desired track before the Direct To that armed it */
    private formerTrack: number | null = null;
    /** The message last posted, removed when a newer one comes before it was read */
    private posted: OneTimeMessage | null = null;

    constructor(bus: EventBus, private readonly nav: NavState, private readonly modeController: ModeController, private readonly handler: MessageHandler) {
        bus.getSubscriber<ActiveWaypointChangedEvents>().on('activeWaypointChanged').handle(() => this.activeWaypointChanged());
    }

    public tick(): void {
        //No track is recorded during the self test: the engine's desired track is then its fixed 315 degrees (KLN 89 3-3;
        //NavCalculator), not a course the pilot flew, and the first Direct To after the self test must compare against
        //no track, as after any power-on (spec of session 9, section 6)
        if (this.nav.isSelfTestActive) {
            return;
        }
        //Null without a fix, without a path and with nothing active; nothing active is told by the flag's event below
        const track = this.modeController.getDtkOrObsMagnetic();
        if (track === null) {
            return;
        }
        const legChange = this.nav.legChangeDtkDelta;
        if (this.armed) {
            this.armed = false;
            if (courseChanged(this.formerTrack, track)) {
                this.post(track);
            }
        } else if (legChange !== null && Math.abs(legChange) > COURSE_CHANGE_DEG && !this.modeController.isObsModeActive()) {
            this.post(track);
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
        } else if (active.isDctNavigation()) {
            //The last track does not change while armed (a tick with a track disarms), so a second Direct To while it
            //waits takes the same former track
            this.armed = true;
            this.formerTrack = this.lastTrack;
        } else {
            this.armed = false;
        }
    }

    private post(track: number): void {
        if (this.posted !== null) {
            this.handler.removeMessage(this.posted);
        }
        //Rounded as NAV 1's line 3 shows the DTK
        this.posted = new OneTimeMessage([`GPS Course is ${formatBearing3(Math.round(track))}${DEGREE}`]);
        this.handler.addMessage(this.posted);
    }
}

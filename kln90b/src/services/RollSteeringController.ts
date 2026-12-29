import {FlightPathUtils, GeoCircle, UnitType} from "@microsoft/msfs-sdk";
import {CalcTickable} from "@klncore/TickController";
import {dtkAtClosest} from "@klncore/data/navdata/SequencingGeometry";
import {Degrees} from "@klncore/data/Units";
import {Sensors} from "../Sensors";
import {VolatileMemory} from "../data/VolatileMemory";
import {courseToSteer, MIN_STEERING_GROUNDSPEED, SteeringArc, SteeringInput, wantedBank} from "./RollSteeringLaw";
import {RollCommandLimiter} from "./RollCommandLimiter";

/**
 * How long it takes for the bank to switch between 0 and 5° on the selft test page.
 * The manual does not mention how long this actual takes, so this is just a guess
 */
const SELF_TEST_TIME_SEC = 5;
const SELF_TEST_DIR_RIGHT = -1;
const SELF_TEST_DIR_LEFT = 1;

/**
 * Works out once a second the bank the autopilot shall fly (L:KLN90B_RollCommand, ARINC 429 label 121 on the real unit) and the course to steer,
 * with the law of RollSteeringLaw on the path NavCalculator publishes (NavState.steeringPath). RollCommandTick sends the bank ten times a
 * second behind a limiter.
 *
 * Both rates are those of the KLN 89 trainer's program (read and flown, 2026-12-29, docs/kln89-trainer-data/2026-12-29/report-roll-steering.md); for
 * the KLN 90B they are an inference, as the law is (RollSteeringLaw). They replace a command that was worked out and sent once a second without
 * a limit, by the framework's law (docs/superpowers/specs/2026-10-19-roll-steering-design.md, before the program was read).
 *
 * When there is no command (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 7.4): without a heading input, without a path or
 * with the navigation flagged it is 0 at once and starts again from 0, where the bus marks the word invalid. At 30 kt and less the wanted bank is 0,
 * and the command runs there.
 */
export class RollSteeringController implements CalcTickable {
    private selfTestBank = 0;
    private selfTestDirection: -1 | 1 = SELF_TEST_DIR_RIGHT;

    constructor(private readonly sensors: Sensors, private readonly memory: VolatileMemory, private readonly limiter: RollCommandLimiter) {
    }

    public tick(): void {
        const nav = this.memory.navPage;
        const gps = this.sensors.in.gps;
        //Null without a heading input, and while its port receives nothing (#368, #458)
        const heading = this.sensors.in.headingGyro;
        const track = gps.getTrackTrueRespectingGroundspeed();
        this.steer(heading, track);
        nav.steeringMemory = heading === null || track === null ? null : {groundspeed: gps.groundspeed, track, heading};
    }

    /** #702: after a hot swap nothing is left of the command and of the second before */
    public onTicksStopped(): void {
        this.clearCommand();
        this.memory.navPage.steeringMemory = null;
    }

    private steer(heading: Degrees | null, track: Degrees | null): void {
        const nav = this.memory.navPage;
        const out = this.sensors.out;
        if (heading === null || !nav.isSelfTestActive) {
            this.selfTestBank = 0;
            this.selfTestDirection = SELF_TEST_DIR_RIGHT;
        }
        //Installation Manual 2-69: without a heading input the unit gives no roll steering, so L:KLN90B_RollCommand is 0,
        //also during the self-test (#143). GPS COURSE TO STEER is 0 then too (the maintainer's decision, 2026-10-19, see
        //Sensors.setCourseToSteer). #373: without a path there is nothing to steer on
        if (heading === null || nav.isSelfTestActive || nav.steeringPath === null) {
            this.clearCommand();
            out.setCourseToSteer(null);
            if (nav.isSelfTestActive) { //RollCommandTick does not send then
                out.setRollCommand(heading === null ? 0 : this.selfTest());
            }
            return;
        }

        //2-70: roll steering needs a ground speed. The command runs to 0 within its limits, also below 2 kt, where there is no track
        const gps = this.sensors.in.gps;
        if (track === null || gps.groundspeed <= MIN_STEERING_GROUNDSPEED) {
            nav.wantedRollBank = 0;
            nav.isRollCommandHeld = false;
            out.setCourseToSteer(null);
            return;
        }

        //In a paused sim the receiver holds the position but keeps the ground speed: a command that went on would jump at its end
        nav.isRollCommandHeld = nav.isPositionHeld;
        if (nav.isRollCommandHeld) {
            return;
        }

        const path = nav.steeringPath;
        const input: SteeringInput = {
            crossTrack: UnitType.GA_RADIAN.convertTo(path.distance(gps.coords), UnitType.NMILE),
            course: dtkAtClosest(path, gps.coords) ?? track, //#433: on the center of a DME arc no point of the path is abeam, so the track counts
            groundspeed: gps.groundspeed,
            track, heading,
            previous: nav.steeringMemory,
            onCourse: nav.onCourse,
            turn: nav.steeringTurn,
            arc: this.arcOf(path),
        };
        nav.wantedRollBank = wantedBank(input);
        out.setCourseToSteer(courseToSteer(input));
    }

    /** The DME arc the aircraft flies, on the circle of a turn the one after it: its bank takes over where the turn's ends */
    private arcOf(path: GeoCircle): SteeringArc | null {
        const turnStack = this.memory.navPage.activeWaypoint.turnStack;
        const legPath = turnStack.length === 1 && turnStack[0].turnBisector !== undefined ? turnStack[0].pathForDtk : path;
        return legPath.isGreatCircle() ? null : {
            radius: UnitType.GA_RADIAN.convertTo(FlightPathUtils.getTurnRadiusFromCircle(legPath), UnitType.NMILE),
            direction: FlightPathUtils.getTurnDirectionFromCircle(legPath),
        };
    }

    /** No command: the next one starts from 0 */
    private clearCommand(): void {
        const nav = this.memory.navPage;
        nav.wantedRollBank = null;
        nav.isRollCommandHeld = false;
        this.limiter.reset();
    }

    /**
     * Installation manual page 2-70
     * @private
     */
    private selfTest(): number {
        this.selfTestBank = Math.max(Math.min(this.selfTestBank + (5 / SELF_TEST_TIME_SEC * this.selfTestDirection), 0), -5);
        if (this.selfTestBank <= -5) {
            this.selfTestDirection = SELF_TEST_DIR_LEFT;
        } else if (this.selfTestBank >= 0) {
            this.selfTestDirection = SELF_TEST_DIR_RIGHT;
        }
        return this.selfTestBank;
    }
}

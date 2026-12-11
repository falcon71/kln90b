import {describe, expect, it, MockInstance, vi} from 'vitest';
import {BootOptions, bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {NO_ALTIMETER, panelXml} from '../../../harness/panelXml';
import {GPSSatelliteState} from '@microsoft/msfs-sdk';
import {predictRaim} from '@klncore/gps/GpsSolution';
import {RAIM_ENROUTE_NOT_APPROACH, stubSatellites} from '@klncore/testing/gps/predictionStub';
import {standardRoute} from '../../../harness/fixtures';
import {intersection} from '@klncore/testing/navdata/builders';
import {distanceNm} from '@klncore/testing/flight/geo';
import {Screen} from '../../../harness/render/screen';
import {bootOnStandardRoute} from '../../../harness/worldBoot';

describe('STA 5 page (characterization)', () => {
    it('characterization: the defaults before a prediction on a unit with no flight plan', async () => {
        const unit = await bootUnit();
        await settle(unit);
        await unit.panel.selectPage('L', 'STA 5');

        expect(Screen.read().half('L')).toMatchInlineSnapshot(`
          "RAIM STATUS
          DEST:      
          ETA:  __:__
                  UTC
            ççççççç  
          -15  0  •15"
        `);
    });
});

// The defaults of the entry fields and the COMPUTING text come before the prediction. The prediction runs through
// gps.raimPrediction, a prediction context of the main computer (#214).
describe('STA 5 page, the defaults of the RAIM prediction (6-20)', () => {
    // 6-20: the destination defaults to the last waypoint of the active flight plan when it holds no approach, the time
    // to the current ETA there, and the page shows COMPUTING while it calculates. The ETA is derived from geo.ts: the
    // great-circle distance to ABC, then ABC to KBBB, at 120 kt, from the present time (UTC, the default time zone)
    it('defaults to the last waypoint of FPL 0 and its ETA, and shows COMPUTING (6-20)', async () => {
        const {abc, kbbb} = standardRoute();
        const unit = await bootOnStandardRoute();
        const here = {lat: 47.01, lon: 8.02};
        await moveAircraft(unit, here, {groundspeedKt: 120, trackTrue: 50});
        const eta = new Date(Date.now() + (distanceNm(here, abc) + distanceNm(abc, kbbb)) / 120 * 3600 * 1000);
        const hhmm = `${String(eta.getUTCHours()).padStart(2, '0')}:${String(eta.getUTCMinutes()).padStart(2, '0')}`;

        await unit.panel.selectPage('L', 'STA 5');

        const rows = Screen.read().rows('L');
        expect(rows.slice(1, 5)).toEqual(['DEST: KBBB ', `ETA:  ${hhmm}`, '        UTC', ' COMPUTING ']);
    });

    async function onStandardRouteAtSta5(opts: BootOptions = {}) {
        const {abc, kbbb} = standardRoute();
        const unit = await bootOnStandardRoute(opts);
        const here = {lat: 47.01, lon: 8.02};
        await moveAircraft(unit, here, {groundspeedKt: 120, trackTrue: 50});
        const eta = new Date(Date.now() + (distanceNm(here, abc) + distanceNm(abc, kbbb)) / 120 * 3600 * 1000);
        const hhmm = `${String(eta.getUTCHours()).padStart(2, '0')}:${String(eta.getUTCMinutes()).padStart(2, '0')}`;
        return {unit, kbbb, hhmm, eta};
    }

    // 6-20: after COMPUTING the page shows seven bars from -15 to +15 minutes, above the line where RAIM is available.
    // The constellation of the harness covers the destination at every offset
    it('shows RAIM available at all seven offsets after computing (6-20, #214)', async () => {
        const {unit} = await onStandardRouteAtSta5();
        await unit.panel.selectPage('L', 'STA 5');
        await vi.advanceTimersByTimeAsync(11_000);

        expect(Screen.read().rows('L')[4]).toBe('  èèèèèèè  ');
    });

    // 6-20: the bars below the line mean RAIM is not available. With no satellite the prediction has no solution (PDOP -1)
    it('shows RAIM not available at all seven offsets when no satellite can be used (6-20, #214)', async () => {
        const {unit} = await onStandardRouteAtSta5();
        const prediction = unit.props.sensors.in.gps.raimPrediction;
        await prediction.awaitInit();
        for (const sat of prediction.getSatellites()) {
            prediction.setSatelliteInhibit(sat.prn, true);
        }
        await unit.panel.selectPage('L', 'STA 5');
        await vi.advanceTimersByTimeAsync(11_000);

        expect(Screen.read().rows('L')[4]).toBe('  ééééééé  ');
    });

    /**
     * Inhibits on the prediction context every satellite but four of those it has in use at the destination at the ETA,
     * and checks that the four still give a position solution there
     */
    async function keepFourAtEta(unit: HeadlessUnit, at: { lat: number, lon: number }, eta: Date): Promise<void> {
        const prediction = unit.props.sensors.in.gps.raimPrediction;
        await prediction.awaitInit();
        prediction.setPosition(at.lat, at.lon, 0, eta.getTime()).predict();
        const inUse = prediction.getSatellites()
            .filter(sat => sat.state.get() === GPSSatelliteState.InUse || sat.state.get() === GPSSatelliteState.InUseDiffApplied)
            .map(sat => sat.prn);
        expect(inUse.length).toBeGreaterThan(4); // Precondition: more than four to begin with
        const kept = inUse.slice(0, 4);
        for (const sat of prediction.getSatellites()) {
            if (!kept.includes(sat.prn)) {
                prediction.setSatelliteInhibit(sat.prn, true);
            }
        }
        prediction.setPosition(at.lat, at.lon, 0, eta.getTime()).predict();
        expect(prediction.getDops()[0]).toBeGreaterThan(0); // Precondition: the four still give a position solution
    }

    // 6-20, #453: the bars show RAIM for the approach (the 0.3 NM limit), not only a solution. Four satellites and no
    // altitude input give a position but not the five measurements RAIM needs (design 5.2)
    it('predicts RAIM not available with four satellites and no altitude input (6-20, #453)', async () => {
        const {unit, kbbb, eta} = await onStandardRouteAtSta5({panelXml: panelXml(NO_ALTIMETER)});
        await keepFourAtEta(unit, kbbb, eta);

        await unit.panel.selectPage('L', 'STA 5');
        await vi.advanceTimersByTimeAsync(11_000);

        expect(Screen.read().rows('L')[4]).toBe('  ééééééé  ');
    });

    // #453, design 5.5: with an altitude input the altitude counts as the fifth measurement. Not every four satellites give
    // a geometry within the 0.3 NM limit with the weak altitude row, so the test looks for four that do at every offset
    it('predicts RAIM available with four satellites and an altitude input (6-20, #453)', async () => {
        const {unit, kbbb, eta} = await onStandardRouteAtSta5();
        expect(unit.props.sensors.in.airdata.pressureAltitude).not.toBeNull(); // Precondition: the unit has an altitude input
        const prediction = unit.props.sensors.in.gps.raimPrediction;
        await prediction.awaitInit();
        const pageEta = Math.floor(eta.getTime() / 60_000) * 60_000; // The page predicts for the whole minute it shows
        const offsets = [-15, -10, -5, 0, 5, 10, 15].map(m => pageEta + m * 60_000);
        prediction.setPosition(kbbb.lat, kbbb.lon, 0, pageEta).predict();
        const inUse = prediction.getSatellites()
            .filter(sat => sat.state.get() === GPSSatelliteState.InUse || sat.state.get() === GPSSatelliteState.InUseDiffApplied)
            .map(sat => sat.prn);
        const keep = (kept: number[]) => {
            for (const sat of prediction.getSatellites()) {
                prediction.setSatelliteInhibit(sat.prn, !kept.includes(sat.prn));
            }
        };
        let found: number[] | null = null;
        for (let a = 0; a < inUse.length && found === null; a++) {
            for (let b = a + 1; b < inUse.length && found === null; b++) {
                for (let c = b + 1; c < inUse.length && found === null; c++) {
                    for (let d = c + 1; d < inUse.length && found === null; d++) {
                        const four = [inUse[a], inUse[b], inUse[c], inUse[d]];
                        keep(four);
                        if (offsets.every(t => predictRaim(prediction, kbbb.lat, kbbb.lon, t, true, 0.3))) {
                            found = four;
                        }
                    }
                }
            }
        }
        expect(found).not.toBeNull(); // Precondition: four satellites that do, with the altitude
        keep(found!);
        expect(offsets.some(t => predictRaim(prediction, kbbb.lat, kbbb.lon, t, false, 0.3))).toBe(false); // And not without it

        await unit.panel.selectPage('L', 'STA 5');
        await vi.advanceTimersByTimeAsync(11_000);

        expect(Screen.read().rows('L')[4]).toBe('  èèèèèèè  ');
    });

    // #453, design 5.5: the bars are for the 0.3 NM limit of the approach. The prediction context hands out a geometry with
    // RAIM for 2 NM and 1 NM but not 0.3 NM without an altitude (predictionStub.ts)
    it('predicts RAIM for the approach limit of 0.3 NM (6-20, #453)', async () => {
        const {unit} = await onStandardRouteAtSta5({panelXml: panelXml(NO_ALTIMETER)});
        vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'getSatellites').mockReturnValue(stubSatellites(RAIM_ENROUTE_NOT_APPROACH));

        await unit.panel.selectPage('L', 'STA 5');
        await vi.advanceTimersByTimeAsync(11_000);

        expect(Screen.read().rows('L')[4]).toBe('  ééééééé  ');
    });

    // #471, rcvrInit (IM C-4, 0400): the altitude input does not reach the receiver while 0400 is latched, so its solution
    // has no altitude aiding (5-29), and the prediction follows the receiver. Four satellites predicted in use at zenith 45
    // degrees, 90 degrees apart, give RAIM for the approach limit only with the altitude row (ModeController.test.ts,
    // "the altitude input in the predictions")
    describe('with rcvrInit (#471)', () => {
        const FOUR_IN_USE: readonly [number, number][] = [[45, 0], [45, 90], [45, 180], [45, 270]];
        const RCVR_INIT = {failure_rcvrInit: '{"transient":0}'};

        async function barsWithFourPredicted(blocked: boolean): Promise<string> {
            const {unit} = await onStandardRouteAtSta5(blocked ? {storage: RCVR_INIT} : {});
            expect(unit.props.sensors.in.gps.failures.receiverErrors.hostBlocked).toBe(blocked); // Precondition
            expect(unit.props.sensors.in.airdata.pressureAltitude).not.toBeNull(); // Precondition: the unit has an altitude input
            vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'getSatellites').mockReturnValue(stubSatellites(FOUR_IN_USE));
            await unit.panel.selectPage('L', 'STA 5');
            await vi.advanceTimersByTimeAsync(11_000);
            return Screen.read().rows('L')[4];
        }

        it('predicts without the altitude input while 0400 is latched (6-20, 5-29, #471)', async () => {
            expect(await barsWithFourPredicted(true)).toBe('  ééééééé  ');
        });

        // The sibling: the same sky and altitude input without the failure
        it('predicts with the altitude input without 0400 (6-20, 5-29, #471)', async () => {
            expect(await barsWithFourPredicted(false)).toBe('  èèèèèèè  ');
        });
    });

    // 6-19, 6-20: the prediction is for the destination at the ETA, not for here and now (#214)
    it('predicts at the destination for the ETA and the six offsets around it (6-20, #214)', async () => {
        const {unit, kbbb, hhmm} = await onStandardRouteAtSta5();
        const setPosition = vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'setPosition');
        const predict = vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'predict');
        await unit.panel.selectPage('L', 'STA 5');
        await vi.advanceTimersByTimeAsync(11_000);

        const calls = setPosition.mock.calls;
        expect(calls).toHaveLength(7);
        for (const [lat, lon] of calls) {
            expect(lat).toBeCloseTo(kbbb.lat, 6);
            expect(lon).toBeCloseTo(kbbb.lon, 6);
        }
        const times = calls.map(c => c[3]);
        expect(times.map(t => t - times[3])).toEqual([-15, -10, -5, 0, 5, 10, 15].map(m => m * 60_000));
        expect(new Date(times[3]).toISOString().slice(11, 16)).toBe(hhmm);
        //The DOP of a fresh context reads 0, which counts as available: only predict() makes the bars mean something
        expect(predict.mock.invocationCallOrder).toEqual(setPosition.mock.invocationCallOrder.map(n => n + 1));
    });

    // #589: one prediction is costly, so the seven run one per calculation tick (1 Hz) and not in one frame; the page
    // still shows COMPUTING for its calculation time
    it('computes the seven predictions in seven calculation ticks, not in one (#589)', async () => {
        const {unit} = await onStandardRouteAtSta5();
        const predict = vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'predict');
        await unit.panel.selectPage('L', 'STA 5');

        let max = 0;
        let previous = predict.mock.calls.length; // the page's own start may have let a tick run already
        for (let second = 0; second < 12; second++) {
            await vi.advanceTimersByTimeAsync(1000);
            max = Math.max(max, predict.mock.calls.length - previous);
            previous = predict.mock.calls.length;
        }

        expect(predict.mock.calls).toHaveLength(7);
        expect(max).toBe(1);
    });

    // #589: the 10 s are only the calculation time shown; the bars need the finished series too. A series that is slower
    // than that (a slow prediction context) keeps COMPUTING, and no bar shows before its samples are computed
    it('keeps COMPUTING after its 10 s while the series is not done, and shows the bars once it is (#589)', async () => {
        const {unit} = await onStandardRouteAtSta5();
        const tick = vi.spyOn(unit.props.raimSeries, 'tick').mockImplementation(() => {}); // no sample is computed
        await unit.panel.selectPage('L', 'STA 5');

        await vi.advanceTimersByTimeAsync(15_000);
        expect(unit.props.raimSeries.isDone()).toBe(false); // Precondition: the series is still waiting
        expect(Screen.read().rows('L')[4]).toBe(' COMPUTING ');

        tick.mockRestore();
        await vi.advanceTimersByTimeAsync(9_000);
        expect(unit.props.raimSeries.isDone()).toBe(true);
        expect(Screen.read().rows('L')[4]).toBe('  èèèèèèè  ');
    });

    it('shows the bars after its 10 s as before (#589)', async () => {
        const {unit} = await onStandardRouteAtSta5();
        await unit.panel.selectPage('L', 'STA 5');

        await vi.advanceTimersByTimeAsync(9_000);
        expect(Screen.read().rows('L')[4]).toBe(' COMPUTING ');

        await vi.advanceTimersByTimeAsync(1_500);
        expect(Screen.read().rows('L')[4]).toBe('  èèèèèèè  ');
    });
});

// 6-20: the unit keeps the default ETA up to date. The KLN 89 trainer's OTH 3 (2026-11-25, docs/kln89-trainer-record.md)
// refreshes it while the page is shown, in jumps once it is more than about 2 minutes off, and only while the DEST and the
// ETA are still the defaults; a DEST the pilot enters gets the ETA direct from the present position (#473). The aircraft
// stands still in these tests, so the ETA moves with the groundspeed set, and with the seconds that pass
describe('STA 5 page, the ETA kept up to date (6-20, #473)', () => {
    const here = {lat: 47.01, lon: 8.02};
    const hhmmAt = (ms: number) => new Date(ms).toISOString().slice(11, 16);
    const shownEta = () => Screen.read().rows('L')[2].slice(6, 11);

    /** The ETA at KBBB along the route from here at the groundspeed, measured with geo.ts */
    function routeEtaMs(groundspeedKt: number): number {
        const {abc, kbbb} = standardRoute();
        return Date.now() + (distanceNm(here, abc) + distanceNm(abc, kbbb)) / groundspeedKt * 3600 * 1000;
    }

    /** The groundspeed that puts the route ETA `minutes` later than it is at 120 kt */
    function groundspeedForLaterEta(minutes: number): number {
        const {abc, kbbb} = standardRoute();
        const nm = distanceNm(here, abc) + distanceNm(abc, kbbb);
        return nm / (nm / 120 + minutes / 60);
    }

    async function atSta5(): Promise<HeadlessUnit> {
        const unit = await bootOnStandardRoute();
        await moveAircraft(unit, here, {groundspeedKt: 120, trackTrue: 50});
        await unit.panel.selectPage('L', 'STA 5');
        expect(shownEta()).toBe(hhmmAt(routeEtaMs(120))); // Precondition: the default ETA at 120 kt
        await vi.advanceTimersByTimeAsync(11_000);
        expect(Screen.read().rows('L')[4]).toBe('  èèèèèèè  '); // Precondition: the first prediction is done
        return unit;
    }

    it('refreshes the default ETA while the page is shown, and predicts again (6-20, #473)', async () => {
        const unit = await atSta5();

        const setPosition = vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'setPosition');
        await moveAircraft(unit, here, {groundspeedKt: 60});
        await vi.advanceTimersByTimeAsync(1000);

        expect(shownEta()).toBe(hhmmAt(routeEtaMs(60)));
        expect(Screen.read().rows('L')[4]).toBe(' COMPUTING ');
        const refreshed = shownEta();
        await vi.advanceTimersByTimeAsync(11_000);
        expect(setPosition.mock.calls).toHaveLength(7);
        expect(hhmmAt(setPosition.mock.calls[3][3])).toBe(refreshed);
        expect(Screen.read().rows('L')[4]).toBe('  èèèèèèè  ');
    });

    // The KLN 89 kept its ETA for five minutes while the current ETA drifted about 2 minutes, and NAV 3 moved on in steps
    // of one minute
    it('keeps the default ETA while it is off by less than 2 minutes (#473)', async () => {
        const unit = await atSta5();
        const before = shownEta();

        await moveAircraft(unit, here, {groundspeedKt: groundspeedForLaterEta(1.25)});
        await vi.advanceTimersByTimeAsync(5000);

        expect(unit.props.memory.navPage.eteToDest).not.toBeNull(); // Precondition: the unit has an ETA
        expect(shownEta()).toBe(before);
        expect(Screen.read().rows('L')[4]).toBe('  èèèèèèè  ');
    });

    it('refreshes the default ETA once it is off by more than 2 minutes (#473)', async () => {
        const unit = await atSta5();

        await moveAircraft(unit, here, {groundspeedKt: groundspeedForLaterEta(2.5)});
        await vi.advanceTimersByTimeAsync(1000);

        expect(shownEta()).toBe(hhmmAt(routeEtaMs(groundspeedForLaterEta(2.5))));
    });

    // The trainer showed only later ETAs; an earlier one is off just the same
    it('refreshes the default ETA when it gets earlier (#473)', async () => {
        const unit = await atSta5();

        await moveAircraft(unit, here, {groundspeedKt: 240});
        await vi.advanceTimersByTimeAsync(1000);

        expect(shownEta()).toBe(hhmmAt(routeEtaMs(240)));
    });

    // The KLN 89 held a pilot-entered ETA for 3.5 minutes while the current one drifted about 2 minutes a minute
    it('never overwrites an ETA the pilot entered (6-20, #473)', async () => {
        const unit = await atSta5();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1); // the ETA, after the destination
        await unit.panel.inner('L', 3);
        await unit.panel.ent();
        await unit.panel.cursor('L');
        const entered = shownEta();
        expect(entered).not.toBe(hhmmAt(routeEtaMs(120))); // Precondition: the entry changed the ETA

        await moveAircraft(unit, here, {groundspeedKt: 60});
        await vi.advanceTimersByTimeAsync(5000);

        expect(shownEta()).toBe(entered);
    });

    // The KLN 89 gave a DEST entered by the pilot the ETA direct from the present position, the cursor moved on to the
    // ETA, and the ETA stayed while the distance grew
    it('gives a DEST the pilot enters the ETA direct from the present position, and predicts for it (6-20, #473)', async () => {
        const {abc} = standardRoute();
        const unit = await atSta5();
        await unit.panel.cursor('L');
        await unit.panel.enterIdent('L', 'ABC');
        await unit.panel.ent();
        await unit.panel.ent();
        expect(Screen.read().rows('L')[1]).toBe('DEST: ABC  '); // Precondition: the DEST was entered

        const direct = Date.now() + distanceNm(here, abc) / 120 * 3600 * 1000;
        expect(shownEta()).toBe(hhmmAt(direct));
        expect(Screen.read().rows('L')[4]).toBe(' COMPUTING ');
        await unit.panel.cursor('L');

        await moveAircraft(unit, here, {groundspeedKt: 60});
        await vi.advanceTimersByTimeAsync(5000);
        expect(shownEta()).toBe(hhmmAt(direct));
    });

    // The entry counts, not the waypoint: the default destination entered by the pilot gets its direct ETA too, which is
    // not the ETA along the route, and keeps it
    it('keeps the direct ETA of the default destination when the pilot enters it (6-20, #473)', async () => {
        const {kbbb} = standardRoute();
        const unit = await atSta5();
        await unit.panel.cursor('L');
        await unit.panel.enterIdent('L', 'KBBB');
        await unit.panel.ent();
        await unit.panel.ent();
        await unit.panel.cursor('L');
        expect(Screen.read().rows('L')[1]).toBe('DEST: KBBB '); // Precondition: the same DEST as the default
        const direct = hhmmAt(Date.now() + distanceNm(here, kbbb) / 120 * 3600 * 1000);
        expect(direct).not.toBe(hhmmAt(routeEtaMs(120))); // Precondition: the direct ETA is not the one along the route

        await vi.advanceTimersByTimeAsync(5000);

        expect(shownEta()).toBe(direct);
    });

    // Not observed in the trainer: once the default destination is another waypoint (a Direct To here), the ETA to it
    // would not belong to the DEST shown, so the page keeps both
    it('stops refreshing when the default destination changes while the page is shown (#473)', async () => {
        const {kaaa} = standardRoute();
        const unit = await atSta5();
        const before = shownEta();

        unit.props.memory.navPage.activeWaypoint.directTo(kaaa, intersection('OUTSD', 47.6, 8.4)); // not in FPL 0
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.activeWaypoint.getDestination()?.icaoStruct.ident).toBe('OUTSD'); // Precondition
        expect(hhmmAt(Date.now() + unit.props.memory.navPage.eteToDest! * 1000)).not.toBe(before); // Precondition: another ETA

        expect(Screen.read().rows('L').slice(1, 3)).toEqual(['DEST: KBBB ', `ETA:  ${before}`]);
    });

    // Leaving the page drops the pilot's entries: the KLN 89 showed the default DEST and ETA again
    it('shows the default ETA again after leaving the page (6-20, #473)', async () => {
        const unit = await atSta5();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1);
        await unit.panel.inner('L', 3);
        await unit.panel.ent();
        await unit.panel.cursor('L');
        expect(shownEta()).not.toBe(hhmmAt(routeEtaMs(120))); // Precondition: the entry changed the ETA

        await unit.panel.selectPage('L', 'STA 4');
        await unit.panel.selectPage('L', 'STA 5');

        expect(shownEta()).toBe(hhmmAt(routeEtaMs(120)));
    });

    // Not observed in the trainer: there the groundspeed is set on another page. A blank ETA is the default too, so it
    // fills in once the unit has one
    it('fills in the blank default ETA once the unit has one (#473)', async () => {
        const unit = await bootOnStandardRoute();
        await moveAircraft(unit, here, {groundspeedKt: 0});
        await unit.panel.selectPage('L', 'STA 5');
        expect(Screen.read().rows('L')[2]).toBe('ETA:  __:__'); // Precondition: no ETA

        await moveAircraft(unit, here, {groundspeedKt: 120, trackTrue: 50});
        await vi.advanceTimersByTimeAsync(1000);

        expect(shownEta()).toBe(hhmmAt(routeEtaMs(120)));
        expect(Screen.read().rows('L')[4]).toBe(' COMPUTING ');
    });
});

// The prediction context computes the satellite geometry where and when it is told (#214)
describe('the RAIM prediction context', () => {
    it('gives a different PDOP at 47/8 and at its antipode for the same time (#214)', async () => {
        const unit = await bootUnit();
        await settle(unit);
        const prediction = unit.props.sensors.in.gps.raimPrediction;
        await prediction.awaitInit();

        const pdop = (lat: number, lon: number) => prediction.setPosition(lat, lon, 0, Date.now()).predict().getDops()[0];
        const here = pdop(47, 8);
        const antipode = pdop(-47, -172);

        expect(here).toBeGreaterThan(0);
        expect(antipode).toBeGreaterThan(0);
        expect(antipode).not.toBeCloseTo(here, 3);
    });
});

// 6-20: the ETA is entered in the time zone shown under it, so the prediction is for that time in UTC (#472). The time zone
// is the persisted setting `timezone`, an index into TIMEZONES; 5 is EST, five hours behind UTC
describe('STA 5 page, the ETA in a time zone other than UTC (#472)', () => {
    const EST = {timezone: 5};

    /** The spy is on from before the page opens when a calculation tick (#589) may run before this helper does */
    async function predictedUtcHhmm(unit: HeadlessUnit, spy?: MockInstance): Promise<string> {
        const setPosition = spy ?? vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'setPosition');
        await vi.advanceTimersByTimeAsync(11_000);
        const times = setPosition.mock.calls.map(c => c[3]);
        expect(times).toHaveLength(7); // Precondition: one prediction for the ETA and its six offsets
        return new Date(times[3]).toISOString().slice(11, 16);
    }

    /** Opens the ETA entry with the cursor and turns the hour by `clicks` */
    async function enterEtaHour(unit: HeadlessUnit, clicks: number): Promise<string> {
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1); // the ETA, after the destination
        await unit.panel.inner('L', clicks);
        await unit.panel.ent();
        return Screen.read().rows('L')[2].slice(6, 11);
    }

    const plusFiveHours = (hhmm: string) =>
        `${String((Number(hhmm.slice(0, 2)) + 5) % 24).padStart(2, '0')}:${hhmm.slice(3, 5)}`;

    // The ETA of the unit itself, as the sibling of the entries below: it was always converted
    it('predicts for the default ETA shown in EST (6-20, #472)', async () => {
        const unit = await bootOnStandardRoute({storage: EST});
        await moveAircraft(unit, {lat: 47.01, lon: 8.02}, {groundspeedKt: 120, trackTrue: 50});
        const setPosition = vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'setPosition');
        await unit.panel.selectPage('L', 'STA 5');
        const shown = Screen.read().rows('L')[2].slice(6, 11);
        expect(Screen.read().rows('L')[3]).toBe('        EST'); // Precondition

        expect(await predictedUtcHhmm(unit, setPosition)).toBe(plusFiveHours(shown));
    });

    it('predicts for an ETA entered over the default in EST (6-20, #472)', async () => {
        const unit = await bootOnStandardRoute({storage: EST});
        await moveAircraft(unit, {lat: 47.01, lon: 8.02}, {groundspeedKt: 120, trackTrue: 50});
        await unit.panel.selectPage('L', 'STA 5');
        const before = Screen.read().rows('L')[2].slice(6, 11);
        const entered = await enterEtaHour(unit, 3);
        expect(entered).not.toBe(before); // Precondition: the entry changed the ETA

        expect(await predictedUtcHhmm(unit)).toBe(plusFiveHours(entered));
    });

    // On the ground the unit has no ETA (no groundspeed), and the pilot fills in the blank field
    it('predicts for an ETA entered into the blank field in EST (6-20, #472)', async () => {
        const unit = await bootOnStandardRoute({storage: EST});
        await moveAircraft(unit, {lat: 47.01, lon: 8.02}, {groundspeedKt: 0});
        await unit.panel.selectPage('L', 'STA 5');
        expect(Screen.read().rows('L')[2]).toBe('ETA:  __:__'); // Precondition: no ETA
        const entered = await enterEtaHour(unit, 15);
        expect(entered).toMatch(/^\d\d:\d\d$/); // Precondition: an ETA was entered

        expect(await predictedUtcHhmm(unit)).toBe(plusFiveHours(entered));
    });

    // After the entry the ETA follows a change of the time zone on the page: the time entered in EST shows five hours
    // later in UTC, and the prediction stays at that time
    it('shows the ETA entered in EST in UTC when the time zone is changed to UTC (6-20, #472)', async () => {
        const unit = await bootOnStandardRoute({storage: EST});
        await moveAircraft(unit, {lat: 47.01, lon: 8.02}, {groundspeedKt: 0});
        const setPosition = vi.spyOn(unit.props.sensors.in.gps.raimPrediction, 'setPosition');
        await unit.panel.selectPage('L', 'STA 5');
        const entered = await enterEtaHour(unit, 15);
        expect(Screen.read().maskRows('L')[3]).toBe('........III'); // Precondition: the cursor moved on to the time zone
        await unit.panel.inner('L', -5); // EST is index 5, UTC index 0
        await settle(unit);

        expect(Screen.read().rows('L').slice(2, 4)).toEqual([`ETA:  ${plusFiveHours(entered)}`, '        UTC']);
        expect(await predictedUtcHhmm(unit, setPosition)).toBe(plusFiveHours(entered));
    });
});

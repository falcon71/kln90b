import {describe, expect, it} from 'vitest';
import {Facility, FSComponent, VNode} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {flashLooks, poweredUnit, poweredUnitWithoutFix, showTestPage} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {FourLinePage} from '../../../src/pages/FourLinePage';
import {PageProps, UIElementChildren} from '../../../src/pages/Page';
import {CursorController} from '../../../src/pages/CursorController';
import {intersection} from '@klncore/testing/navdata/builders';
import {BearingField} from '../../../src/controls/BearingField';

// The aircraft is at HOME, N 47 E 8. The variation there is 5 degrees east, so a magnetic bearing is the true one minus 5.
// The true bearings and distances are from an independent great circle calculation (distances on the SDK's earth radius):
//   HOME to KLO 38.83 deg, 35.36 nm; KLO to HOME 219.23 deg; HOME to TRA 23.08 deg, 45.1 nm; TRA to HOME 203.40 deg
//   N 80 E 8 to KLO 179.31 deg
// KLO's own variation is 3 east and TRA's 2 west (testDatabase).

class BearingTestPage extends FourLinePage {
    readonly pageType = 'VOR';
    readonly pageNumber = 1;
    readonly children: UIElementChildren<{ bearing: BearingField }>;
    readonly cursorController: CursorController;
    public to = true;
    public target: Facility | null = null;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            bearing: new BearingField(props, {get: () => this.to, set: to => this.to = to}, () => this.target),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        return FSComponent.buildComponent('pre', null, `${' '.repeat(16)}\n`, this.children.get('bearing').render(), '  \n', ' '.repeat(16), '\n', ' '.repeat(16))!;
    }
}

function facility(props: PageProps, ident: string): Facility {
    const found = testDatabase().find(f => f.icaoStruct.ident === ident);
    if (found === undefined) {
        throw new Error(`no ${ident}`);
    }
    return found;
}

async function bearingUnit(ident: string | Facility | null, options: BootOptions = {}, withoutFix = false,
                           magvar: (lat: number, lon: number) => number = () => 5):
    Promise<{ unit: HeadlessUnit, props: PageProps, page: BearingTestPage }> {
    coreSimEnv().magvar = magvar;
    const {unit, props} = await (withoutFix ? poweredUnitWithoutFix(options) : poweredUnit(options));
    await unit.advance(1000);
    const page = new BearingTestPage(props);
    page.target = ident === null || typeof ident !== 'string' ? ident : facility(props, ident);
    await showTestPage(unit, page);
    return {unit, props, page};
}

/** The great circle distance from the receiver's fix to a point, in nm, by the haversine formula on the SDK's earth radius, 6378100 m */
function nmFromFix(props: PageProps, lat: number, lon: number): number {
    const rad = Math.PI / 180;
    const here = props.gps.coords;
    const a = Math.sin((lat - here.lat) * rad / 2) ** 2
        + Math.cos(here.lat * rad) * Math.cos(lat * rad) * Math.sin((lon - here.lon) * rad / 2) ** 2;
    return 2 * Math.asin(Math.sqrt(a)) * 6378100 / 1852;
}

const KLO = {lat: 47 + 27.42 / 60, lon: 8 + 32.73 / 60};
const TRA = {lat: 47 + 41.37 / 60, lon: 8 + 26.22 / 60};

function row(unit: HeadlessUnit): string {
    return unit.screen.text()[1].substring(7);
}

describe('BearingField', () => {
    it('shows the magnetic bearing and the distance to the waypoint, nm in cells 19-20', async () => {
        const {unit} = await bearingUnit('KLO', {});
        expect(unit.screen.text()[1]).toBe(`------|> 34\u00B0To 35.4nm  `);
        expect(unit.screen.text()[1].substring(19, 21)).toBe('nm');
        expect(unit.errors).toEqual([]);
    });

    it('toggles To and Fr with CLR, the radial by the waypoint\'s own variation', async () => {
        const {unit, props, page} = await bearingUnit('KLO', {});
        const distance = nmFromFix(props, KLO.lat, KLO.lon).toFixed(1);
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(page.to).toBe(false);
        expect(row(unit).substring(0, 14)).toBe(`>216\u00B0Fr ${distance}nm`);
        unit.panel.clr();
        await unit.ticks();
        expect(page.to).toBe(true);
        expect(row(unit).substring(0, 14)).toBe(`> 34\u00B0To ${distance}nm`);
    });

    it('shows the bearing 0 for a waypoint at the present position, To and Fr (the KLN 89 trainer, 2026-12-05)', async () => {
        const {unit, page} = await bearingUnit('KLO', {position: KLO});
        expect(row(unit)).toBe(`>  0\u00B0To  0.0nm  `);
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(page.to).toBe(false);
        expect(row(unit)).toBe(`>  0\u00B0Fr  0.0nm  `);
    });

    it('uses TRA\'s variation for its radial', async () => {
        const {unit, props, page} = await bearingUnit('TRA', {});
        page.to = false;
        await unit.ticks();
        expect(row(unit).substring(0, 14)).toBe(`>205\u00B0Fr ${nmFromFix(props, TRA.lat, TRA.lon).toFixed(1)}nm`);
    });

    it('puts the cursor on cells 8-13 and keeps the underline on the dark tick', async () => {
        const {unit} = await bearingUnit('KLO', {});
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit[1]).toBe('.......' + '.UUUUUU' + '.......' + '..');
        expect(looks.dark[1]).toBe('.......' + '.uuuuuu' + '.......' + '..');
    });

    it('shows the kilometers with km', async () => {
        const {unit, props} = await bearingUnit('KLO', {});
        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks();
        const km = nmFromFix(props, KLO.lat, KLO.lon) * 1.852;
        expect(row(unit).substring(0, 14)).toBe(`> 34\u00B0To ${km.toFixed(1)}km`);
    });

    it('shows dashes without a fix', async () => {
        const {unit} = await bearingUnit('KLO', {}, true);
        expect(row(unit).substring(0, 14)).toBe('>---\u00B0To ----nm');
    });

    it('shows dashes without a waypoint', async () => {
        const {unit} = await bearingUnit(null);
        expect(row(unit).substring(0, 14)).toBe('>---\u00B0To ----nm');
    });

    it('takes the true bearing where the variation is not valid (N 80)', async () => {
        const {unit, props} = await bearingUnit('KLO', {position: {lat: 80, lon: 8}});
        expect(row(unit).substring(0, 14)).toBe(`>179\u00B0To ${Math.round(nmFromFix(props, KLO.lat, KLO.lon))}nm`);
    });

    it('takes the radial from the great circle from a far waypoint, not the reciprocal of the bearing', async () => {
        //N 60 E 100: the true bearing there is 39.63 and the radial back 299.54, 80 degrees from its reciprocal 219.63
        const {unit, page} = await bearingUnit(intersection('FARX', 60, 100), {});
        page.to = false;
        await unit.ticks();
        expect(row(unit).substring(0, 7)).toBe('>295\u00B0Fr');
        page.to = true;
        await unit.ticks();
        expect(row(unit).substring(0, 7)).toBe('> 35\u00B0To');
    });

    it('turns the radial of a waypoint that is no VOR by the variation model at the waypoint', async () => {
        //The variation is 5 east at HOME and 12 east at BADAN, N 47.5. True bearing HOME to BADAN 31.26, BADAN to HOME 211.59
        const {unit, page} = await bearingUnit('BADAN', {}, false, lat => lat > 47.2 ? 12 : 5);
        expect(row(unit).substring(0, 7)).toBe('> 26\u00B0To');
        page.to = false;
        await unit.ticks();
        expect(row(unit).substring(0, 7)).toBe('>200\u00B0Fr');
    });

    it('draws Fr at once when that is the choice, before any tick', async () => {
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await poweredUnit();
        await unit.advance(1000);
        const page = new BearingTestPage(props);
        page.to = false;
        page.target = facility(props, 'KLO');
        const host = document.createElement('div');
        FSComponent.render(page.children.get('bearing').render(), host);
        expect(host.textContent).toBe(`>216\u00B0Fr ${nmFromFix(props, KLO.lat, KLO.lon).toFixed(1)}nm`);
    });

    it('is a CLR field only', async () => {
        const {page} = await bearingUnit('KLO', {});
        const field = page.children.get('bearing');
        expect([field.isClearAccepted(), field.isEnterAccepted(), field.keyboard('A')]).toEqual([true, false, false]);
    });
});

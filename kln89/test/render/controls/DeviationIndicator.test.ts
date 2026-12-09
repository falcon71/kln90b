import {describe, expect, it} from 'vitest';
import {FSComponent, VNode} from '@microsoft/msfs-sdk';
import {FROM, TO} from '@klncore/data/NavState';
import {poweredUnit, showTestPage} from '../../harness/pages';
import {decodeDeviation} from '../../harness/render/deviation';
import {FourLinePage} from '../../../src/pages/FourLinePage';
import {CursorController} from '../../../src/pages/CursorController';
import {PageProps, UIElementChildren} from '../../../src/pages/Page';
import {DeviationIndicator, deviationText} from '../../../src/controls/displays/DeviationIndicator';

/** The indicator in cells 2 to 12 of row 1 of the page area, as NAV 1 has it in cells 3 to 13 */
class IndicatorTestPage extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 3;
    readonly children: UIElementChildren<{ indicator: DeviationIndicator }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({indicator: new DeviationIndicator(null, null, 5)});
        this.cursorController = new CursorController(this.children);
    }

    get indicator(): DeviationIndicator {
        return this.children.get('indicator');
    }

    render(): VNode {
        return FSComponent.buildComponent('pre', null, `${' '.repeat(16)}\n  `, this.indicator.render(), `   \n${' '.repeat(16)}\n${' '.repeat(16)}`)!;
    }
}

/** The indicator's eleven cells: cells 9 to 19 of screen row 1 */
const cells = (row: string): string => Array.from(row).slice(9, 20).join('');

describe('DeviationIndicator', () => {
    it('shows FLAG without a deviation, and the bar at the next display tick after a change', async () => {
        const {unit, props} = await poweredUnit();
        const page = new IndicatorTestPage(props);
        await showTestPage(unit, page);
        expect(cells(unit.screen.text()[1])).toBe(deviationText(null, null, 5));

        page.indicator.deviation = -2.5;
        page.indicator.toFrom = FROM;
        expect(decodeDeviation(cells(unit.screen.text()[1])).flag).toBe(true);
        await unit.ticks();
        expect(decodeDeviation(cells(unit.screen.text()[1]))).toEqual({barColumn: 18, triangle: 'from', flag: false});

        page.indicator.toFrom = TO;
        page.indicator.fullScale = 1;
        page.indicator.deviation = 0.29;
        await unit.ticks();
        expect(decodeDeviation(cells(unit.screen.text()[1]))).toEqual({barColumn: -10, triangle: 'to', flag: false});
        expect(unit.errors).toEqual([]);
    });
});

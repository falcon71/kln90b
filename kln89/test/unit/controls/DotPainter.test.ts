import {describe, expect, it} from 'vitest';
import {PixelGrid} from '@klncore/map/PixelGrid';
import {DotPainter} from '../../../src/controls/map/DotPainter';

/** A 2D context that records the calls made on it and the fill style at each */
function recorder(): { context: CanvasRenderingContext2D, calls: unknown[][] } {
    const calls: unknown[][] = [];
    const state = {fillStyle: ''};
    const context = new Proxy(state, {
        get: (target, name) => name === 'fillStyle'
            ? target.fillStyle
            : (...args: unknown[]) => calls.push([name, ...args, target.fillStyle]),
        set: (target, name, value) => {
            if (name === 'fillStyle') {
                target.fillStyle = value;
            }
            calls.push(['set', name, value]);
            return true;
        },
    }) as unknown as CanvasRenderingContext2D;
    return {context, calls};
}

/** A canvas of the dot, with the recorder as its context */
function dotCanvas() {
    const dot = recorder();
    const canvas = {width: 0, height: 0, getContext: () => dot.context} as unknown as HTMLCanvasElement;
    return {canvas, calls: dot.calls};
}

describe('DotPainter (design of session 12, section 6.3)', () => {
    it('draws the dot once: the ellipse of the font centered in 5 by 6 pixels, in the lit color (docs/font.md)', () => {
        const dot = dotCanvas();
        const painter = new DotPainter(() => dot.canvas);
        const grid = new PixelGrid(3, 2);
        grid.plot(1, 1);
        painter.paint(recorder().context, grid);
        painter.paint(recorder().context, grid);
        expect([dot.canvas.width, dot.canvas.height]).toEqual([5, 6]);
        // The radii are 0.8 of the half pitch: DOT_DIAMETER of the stylesheet and the font tool (Screen.test.ts)
        expect(dot.calls).toEqual([
            ['set', 'fillStyle', '#ffe45e'],
            ['beginPath', '#ffe45e'],
            ['ellipse', 2.5, 3, 2, expect.closeTo(2.4, 10), 0, 0, 2 * Math.PI, '#ffe45e'],
            ['fill', '#ffe45e'],
        ]);
    });

    it('clears the canvas and copies the dot onto each lit pixel, and paints nothing else', () => {
        const dot = dotCanvas();
        const painter = new DotPainter(() => dot.canvas);
        const grid = new PixelGrid(4, 3);
        grid.plot(0, 0);
        grid.plot(3, 1);
        grid.plot(2, 2);
        const map = recorder();
        painter.paint(map.context, grid);
        expect(map.calls).toEqual([
            ['clearRect', 0, 0, 20, 18, ''],
            ['drawImage', dot.canvas, 0, 0, ''],
            ['drawImage', dot.canvas, 15, 6, ''],
            ['drawImage', dot.canvas, 10, 12, ''],
        ]);
    });

    it('only clears where the dot has no 2D context', () => {
        const painter = new DotPainter(() => ({getContext: () => null}) as unknown as HTMLCanvasElement);
        const grid = new PixelGrid(2, 2);
        grid.plot(1, 1);
        const map = recorder();
        painter.paint(map.context, grid);
        expect(map.calls).toEqual([['clearRect', 0, 0, 10, 12, '']]);
    });
});

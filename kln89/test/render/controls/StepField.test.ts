import {describe, expect, it} from 'vitest';
import {FSComponent} from '@microsoft/msfs-sdk';
import {StepField} from '../../../src/controls/selects/StepField';
import {EnterResult} from '../../../src/pages/CursorController';

/** A field over a value the test owns, rendered into a div */
function fieldOver(width: number, readonly: () => boolean = () => false) {
    const state = {value: 'ab', steps: [] as number[], readonly: false};
    const field = new StepField(width, () => state.value, direction => state.steps.push(direction), () => state.readonly || readonly());
    const host = document.createElement('div');
    FSComponent.render(field.render(), host);
    const span = () => host.querySelector('span')!;
    return {state, field, span};
}

describe('StepField', () => {
    it('hands the direction of each click to the page and takes the knob', () => {
        const {state, field} = fieldOver(3);
        expect(field.innerRight()).toBe(true);
        expect(field.innerLeft()).toBe(true);
        expect(field.innerRight()).toBe(true);
        expect(state.steps).toEqual([1, -1, 1]);
    });

    it('does nothing on ENT, CLR, the outer knob and the keyboard', async () => {
        const {state, field} = fieldOver(3);
        expect(field.isEnterAccepted()).toBe(false);
        expect(await field.enter()).toBe(EnterResult.Not_Handled);
        expect(field.isClearAccepted()).toBe(false);
        expect(field.clear()).toBe(false);
        expect(field.outerLeft()).toBe(false);
        expect(field.outerRight()).toBe(false);
        expect(field.keyboard('5')).toBe(false);
        expect(state.steps).toEqual([]);
    });

    it('pads its text to the width on the right and follows the text in each tick', () => {
        const {state, field, span} = fieldOver(4);
        expect(span().textContent).toBe('ab  ');
        state.value = '1234567';
        field.tick(false);
        expect(span().textContent).toBe('1234');
        state.value = '9';
        field.tick(false);
        expect(span().textContent).toBe('9   ');
    });

    it('is read-only as the function says at each read, and keeps its text', () => {
        const {state, field, span} = fieldOver(3);
        expect(field.isReadonly).toBe(false);
        state.readonly = true;
        expect(field.isReadonly).toBe(true);
        field.tick(false);
        expect(span().textContent).toBe('ab ');
        state.readonly = false;
        expect(field.isReadonly).toBe(false);
    });

    it('underlines with the cursor, flashes the characters and keeps the underline lit on the dark tick', () => {
        const {field, span} = fieldOver(3);
        field.tick(false);
        expect(span().className).toBe('');
        field.setFocused(true);
        field.tick(false);
        expect(span().className).toBe('underlined');
        field.tick(true);
        expect(span().className).toBe('underline-only');
        field.setFocused(false);
        field.tick(false);
        expect(span().className).toBe('');
    });
});

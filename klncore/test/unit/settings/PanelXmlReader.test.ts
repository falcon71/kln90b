// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {PanelXmlReader} from '../../../src/settings/PanelXmlReader';

function doc(xml: string): Document {
    return new DOMParser().parseFromString(xml, 'text/xml');
}

function instrument(name: string, body: string): string {
    return `<Instrument><Name>${name}</Name>${body}</Instrument>`;
}

function config(...instruments: string[]): Document {
    return doc(`<PlaneHTMLConfig>${instruments.join('')}</PlaneHTMLConfig>`);
}

describe('PanelXmlReader', () => {

    describe('a missing document or instrument', () => {
        const noInstrument = doc('<PlaneHTMLConfig></PlaneHTMLConfig>');
        const otherName = config(instrument('Other', '<A>true</A><N>1</N>'));

        it.each([
            ['a null document', null],
            ['a document without an instrument', noInstrument],
            ['a document whose only instrument has another name', otherName],
        ])('gives every default for %s and records no problem', (_label, document) => {
            const reader = new PanelXmlReader(document, 'X');
            expect(reader.getText('A')).toBeUndefined();
            expect(reader.getString('A', 'def')).toBe('def');
            expect(reader.getBoolean('A', true)).toBe(true);
            expect(reader.getBoolean('A', false)).toBe(false);
            expect(reader.getChoice('N', [0, 1, 2], 2)).toBe(2);
            expect(reader.problems).toEqual([]);
        });
    });

    it('reads the instrument with the given name of two', () => {
        const document = config(instrument('One', '<V>1</V>'), instrument('Two', '<V>2</V>'));
        expect(new PanelXmlReader(document, 'One').getText('V')).toBe('1');
        expect(new PanelXmlReader(document, 'Two').getText('V')).toBe('2');
    });

    describe('getBoolean', () => {
        const read = (text: string) => {
            const reader = new PanelXmlReader(config(instrument('X', `<A><B>${text}</B></A>`)), 'X');
            return {value: reader.getBoolean('A.B', false), problems: reader.problems};
        };

        it('reads true and false', () => {
            expect(read('true')).toEqual({value: true, problems: []});
            expect(read('false')).toEqual({value: false, problems: []});
        });

        it('trims the text', () => {
            expect(read(' true ')).toEqual({value: true, problems: []});
        });

        it.each(['True', '1', ''])('rejects "%s"', (text) => {
            expect(read(text)).toEqual({
                value: false,
                problems: [`A.B: "${text}" is not true or false. The default false is used.`],
            });
        });
    });

    describe('getChoice', () => {
        const read = <T extends string | number>(text: string, choices: readonly T[], def: T) => {
            const reader = new PanelXmlReader(config(instrument('X', `<X>${text}</X>`)), 'X');
            return {value: reader.getChoice('X', choices, def), problems: reader.problems};
        };

        it('reads a listed value, as a number or as a string', () => {
            expect(read('2', [0, 1, 2], 1)).toEqual({value: 2, problems: []});
            expect(read('L', ['GAL', 'L'], 'GAL')).toEqual({value: 'L', problems: []});
        });

        it('rejects an empty element, which no number equals', () => {
            expect(read('', [0, 1, 2], 1)).toEqual({
                value: 1,
                problems: ['X: "" is not one of 0, 1, 2. The default 1 is used.'],
            });
        });

        it('trims the text', () => {
            expect(read(' 0 ', [0, 1, 2], 1)).toEqual({value: 0, problems: []});
            expect(read(' L ', ['GAL', 'L'], 'GAL')).toEqual({value: 'L', problems: []});
        });

        it('rejects a value that is not listed', () => {
            expect(read('3', [0, 1, 2], 1)).toEqual({
                value: 1,
                problems: ['X: "3" is not one of 0, 1, 2. The default 1 is used.'],
            });
            expect(read('gal', ['GAL', 'L'], 'L')).toEqual({
                value: 'L',
                problems: ['X: "gal" is not one of GAL, L. The default L is used.'],
            });
        });
    });

    describe('getString and the dotted path', () => {
        const reader = new PanelXmlReader(config(instrument('X', '<A><B><C> text </C></B></A>')), 'X');

        it('returns the text untrimmed', () => {
            expect(reader.getString('A.B.C', 'def')).toBe(' text ');
        });

        it('finds a path of three levels', () => {
            expect(reader.getText('A.B.C')).toBe(' text ');
        });

        it('gives the default for a missing middle level', () => {
            expect(reader.getString('A.Z.C', 'def')).toBe('def');
            expect(reader.getText('A.Z.C')).toBeUndefined();
        });

        it('gives the empty string, not the default, for an empty element, and records no problem', () => {
            const empty = new PanelXmlReader(config(instrument('X', '<A></A><B/>')), 'X');
            expect(empty.getString('A', 'def')).toBe('');
            expect(empty.getString('B', 'def')).toBe('');
            expect(empty.problems).toEqual([]);
        });
    });

    // #710: two keys of one name at different depths, as Input.ElectricitySimVar and Input.EmergencyBattery.ElectricitySimVar
    describe('the place of a key', () => {
        const nested = config(instrument('X', '<A><B><C>deep</C></B><C>own</C></A><D><B><C>deep</C></B></D>'));

        it('is only right below its parent', () => {
            const reader = new PanelXmlReader(nested, 'X');
            expect(reader.getText('A.C')).toBe('own');
            expect(reader.getText('A.B.C')).toBe('deep');
            expect(reader.getText('D.C')).toBeUndefined();
            expect(reader.getText('C')).toBeUndefined();
            expect(reader.getString('D.C', 'def')).toBe('def');
        });

        it('is the first of two elements of one name', () => {
            const twice = config(instrument('X', '<A><B>1</B><B>2</B></A>'));
            expect(new PanelXmlReader(twice, 'X').getText('A.B')).toBe('1');
        });
    });

    // #630: a key whose default is not empty
    describe('getNonEmptyString', () => {
        const read = (body: string) => {
            const reader = new PanelXmlReader(config(instrument('X', body)), 'X');
            return {value: reader.getNonEmptyString('A.B', 'a name', 'def'), problems: reader.problems};
        };

        it('returns the trimmed text', () => {
            expect(read('<A><B>\n  L:MY BUS:2 </B></A>')).toEqual({value: 'L:MY BUS:2', problems: []});
        });

        it('gives the default for a missing element and records no problem', () => {
            expect(read('<A></A>')).toEqual({value: 'def', problems: []});
        });

        it.each(['<A><B></B></A>', '<A><B/></A>', '<A><B> \n\t </B></A>'])('rejects %j', body => {
            expect(read(body)).toEqual({value: 'def', problems: ['A.B: "" is not a name. The default def is used.']});
        });
    });

    // #631: a default like null says nothing to the aircraft developer
    it('reject names what is used instead of the default, when it is given', () => {
        const reader = new PanelXmlReader(null, 'X');
        expect(reader.reject('A', 'x', 'a number', null, "The aircraft's value")).toBeNull();
        expect(reader.problems).toEqual(['A: "x" is not a number. The aircraft\'s value is used.']);
    });

    it('records two rejections as two lines in order', () => {
        const reader = new PanelXmlReader(config(instrument('X', '<A>yes</A><N>9</N>')), 'X');
        reader.getBoolean('A', false);
        reader.getChoice('N', [0, 1], 0);
        expect(reader.problems).toEqual([
            'A: "yes" is not true or false. The default false is used.',
            'N: "9" is not one of 0, 1. The default 0 is used.',
        ]);
    });
});

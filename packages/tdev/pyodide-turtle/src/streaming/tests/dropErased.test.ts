import { describe, expect, it } from 'vitest';
import type { TurtleCommand } from '../../../protocol';
import { dropAllDrawings, dropErased } from '../dropErased';
import { toSnapshot } from '../toSnapshot';

const LINE = { color: 'black', width: 1 };
const line = (turtle: number, x: number): TurtleCommand => ({
    type: 'move',
    turtle,
    x,
    y: 0,
    duration: 100,
    line: LINE
});
const turn = (turtle: number, heading: number): TurtleCommand => ({
    type: 'turn',
    turtle,
    heading,
    delta: 90,
    duration: 100
});
const clear = (turtle: number): TurtleCommand => ({ type: 'clear', turtle });

describe('dropErased', () => {
    it('drops everything before the last reset', () => {
        const commands: TurtleCommand[] = [
            line(0, 1),
            { type: 'reset' },
            line(0, 2),
            { type: 'reset' },
            line(0, 3)
        ];
        expect(dropErased(commands)).toEqual([{ type: 'reset' }, line(0, 3)]);
    });

    it('drops what a turtle drew before its clear(), but keeps where it stands and where it heads', () => {
        const commands = [line(0, 1), turn(0, 90), line(0, 5), clear(0), line(0, 6)];
        expect(dropErased(commands)).toEqual([
            { type: 'move', turtle: 0, x: 5, y: 0, duration: 0 },
            { type: 'turn', turtle: 0, heading: 90, delta: 0, duration: 0 },
            clear(0),
            line(0, 6)
        ]);
    });

    it('keeps the drawings of other turtles', () => {
        expect(dropErased([line(1, 1), line(0, 1), clear(0)])).toEqual([
            line(1, 1),
            { type: 'move', turtle: 0, x: 1, y: 0, duration: 0 },
            clear(0)
        ]);
    });

    // The sender merges a snapshot into its queue with dropErased: it must not change.
    it('changes nothing in a snapshot', () => {
        const commands = [
            line(0, 1),
            turn(0, 90),
            { type: 'reset' } as const,
            line(0, 2),
            turn(0, 180),
            clear(0),
            line(1, 3)
        ];
        const snapshot = toSnapshot(commands);
        expect(dropErased(snapshot)).toEqual(snapshot);
    });
});

describe('dropAllDrawings', () => {
    it('clears every turtle that drew, keeping their poses', () => {
        expect(dropAllDrawings([line(0, 1), line(1, 2)])).toEqual([
            { type: 'move', turtle: 0, x: 1, y: 0, duration: 0 },
            clear(0),
            { type: 'move', turtle: 1, x: 2, y: 0, duration: 0 },
            clear(1)
        ]);
    });
});

describe('toSnapshot', () => {
    it('draws at once and keeps only the last heading of a turtle', () => {
        expect(toSnapshot([turn(0, 90), line(0, 1), turn(0, 180)])).toEqual([
            { ...line(0, 1), duration: 0 },
            { type: 'turn', turtle: 0, heading: 180, delta: 0, duration: 0 }
        ]);
    });

    it('keeps only the last of several jumps in a row, e.g. of a clock that runs for an hour', () => {
        const jump = (x: number): TurtleCommand => ({ type: 'move', turtle: 0, x, y: 0, duration: 10 });
        expect(toSnapshot([jump(1), jump(2), jump(3), line(0, 4)])).toEqual([
            { ...jump(3), duration: 0 },
            { ...line(0, 4), duration: 0 }
        ]);
    });
});

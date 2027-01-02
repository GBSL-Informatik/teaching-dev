import { describe, expect, it } from 'vitest';
import type { TurtleCommand } from '../../../protocol';
import FrameQueue from '../FrameQueue';

const move = (x: number): TurtleCommand => ({ type: 'move', turtle: 0, x, y: 0, duration: 0 });
const moves = (...xs: number[]) => xs.map(move);
const sizeOf = (commands: TurtleCommand[]) => new TextEncoder().encode(JSON.stringify(commands)).length;

const queueOf = (...frames: TurtleCommand[][]) => {
    const queue = new FrameQueue();
    frames.forEach((frame) => queue.push(frame));
    return queue;
};

describe('FrameQueue', () => {
    it('rounds positions to a hundredth', () => {
        const queue = queueOf([move(1.23456)]);
        expect(queue.take(1000)?.commands).toEqual([move(1.23)]);
    });

    it('takes several frames whole into one message', () => {
        const queue = queueOf(moves(1, 2), moves(3));
        expect(queue.take(1000)).toEqual({ commands: moves(1, 2, 3), complete: true });
        expect(queue.isEmpty).toBe(true);
    });

    it('leaves a frame that does not fit for the next message instead of splitting it', () => {
        const queue = queueOf(moves(1), moves(2, 3));
        const maxSize = sizeOf(moves(1, 2));
        expect(queue.take(maxSize)).toEqual({ commands: moves(1), complete: true });
        expect(queue.take(maxSize)).toEqual({ commands: moves(2, 3), complete: true });
    });

    it('splits a frame that starts a message, and marks only its last part complete', () => {
        const queue = queueOf(moves(1, 2, 3));
        const maxSize = sizeOf(moves(1, 2));
        expect(queue.take(maxSize)).toEqual({ commands: moves(1, 2), complete: false });
        expect(queue.take(maxSize)).toEqual({ commands: moves(3), complete: true });
    });

    it('cannot take a command that alone is larger than a message', () => {
        const queue = queueOf(moves(1));
        // In a message, a command takes its size without one of the brackets: one byte too little.
        expect(queue.take(sizeOf(moves(1)) - 2)).toBeUndefined();
    });

    it('merges a frame that erases drawings with the waiting ones', () => {
        const queue = queueOf(moves(1), moves(2), [{ type: 'reset' }, move(3)]);
        expect(queue.commandCount).toBe(2);
        expect(queue.take(1000)?.commands).toEqual([{ type: 'reset' }, move(3)]);
    });

    it('keeps the rest of a split frame when a frame erases drawings', () => {
        const queue = queueOf(moves(1, 2, 3));
        queue.take(sizeOf(moves(1, 2)));
        queue.push([{ type: 'reset' }]);
        expect(queue.take(sizeOf(moves(3)))).toEqual({ commands: moves(3), complete: true });
        expect(queue.take(1000)?.commands).toEqual([{ type: 'reset' }]);
    });

    it('forgets waiting frames and a split when cleared', () => {
        const queue = queueOf(moves(1, 2, 3));
        queue.take(sizeOf(moves(1, 2)));
        queue.clear();
        queue.push(moves(4));
        queue.push([{ type: 'reset' }]);
        expect(queue.take(1000)?.commands).toEqual([{ type: 'reset' }]);
    });
});

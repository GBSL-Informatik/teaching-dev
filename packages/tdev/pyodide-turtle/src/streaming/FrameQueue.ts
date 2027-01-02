import type { TurtleCommand } from '../../protocol';
import { dropErased, erasesDrawings } from './dropErased';

/** Positions to a hundredth of a pixel make the messages much smaller. */
const PRECISION = 100;

/** The commands of a TurtleFrame, rounded, and their size in a message, in bytes. */
interface Frame {
    commands: TurtleCommand[];
    size: number;
}

/** What fits into one message. */
export interface MessagePart {
    commands: TurtleCommand[];
    /** False for the first parts of a split frame. */
    complete: boolean;
}

const roundNumbers = <T>(value: T): T => {
    if (typeof value === 'number') {
        return (Math.round(value * PRECISION) / PRECISION) as T;
    }
    if (Array.isArray(value)) {
        return value.map(roundNumbers) as T;
    }
    if (typeof value === 'object' && value !== null) {
        return Object.fromEntries(
            Object.entries(value).map(([key, field]) => [key, roundNumbers(field)])
        ) as T;
    }
    return value;
};

const textEncoder = new TextEncoder();

const sizeOf = (commands: TurtleCommand[]): number => textEncoder.encode(JSON.stringify(commands)).length;

const toFrame = (commands: TurtleCommand[]): Frame => {
    const rounded = roundNumbers(commands);
    return { commands: rounded, size: sizeOf(rounded) };
};

/** The frames waiting to be sent, taken in parts that fit into a message. */
export default class FrameQueue {
    private frames: Frame[] = [];
    /** Whether the first frame is the rest of a split frame. */
    private isSplitting = false;

    get isEmpty(): boolean {
        return this.frames.length === 0;
    }

    get commandCount(): number {
        return this.frames.reduce((count, frame) => count + frame.commands.length, 0);
    }

    /** Frames that erase drawings are merged with the waiting ones, so the screens do not fall behind. */
    push(commands: TurtleCommand[]) {
        if (!erasesDrawings(commands)) {
            this.frames.push(toFrame(commands));
            return;
        }
        // The rest of a split frame is sent as it is, or new frames could keep it from being drawn.
        const firstMergeable = this.isSplitting ? 1 : 0;
        const waiting = this.frames.slice(firstMergeable).flatMap((frame) => frame.commands);
        const merged = toFrame(dropErased(waiting.concat(commands)));
        this.frames = [...this.frames.slice(0, firstMergeable), merged];
    }

    /**
     * Takes the next frames that fit into a message of `maxSize` bytes. Only a frame that starts a message
     * is split, so that the screens draw the others whole. Returns undefined if its first command alone
     * does not fit.
     */
    take(maxSize: number): MessagePart | undefined {
        let commands: TurtleCommand[] = [];
        let size = 0;
        while (this.frames.length > 0) {
            const frame = this.frames[0];
            if (size + frame.size > maxSize) {
                return commands.length > 0
                    ? { commands, complete: true }
                    : this.takeFirstPart(frame, maxSize);
            }
            commands = commands.concat(frame.commands);
            size += frame.size;
            this.frames.shift();
            this.isSplitting = false;
        }
        return { commands, complete: true };
    }

    clear() {
        this.frames = [];
        this.isSplitting = false;
    }

    private takeFirstPart(frame: Frame, maxSize: number): MessagePart | undefined {
        let count = 0;
        let size = 0;
        for (const command of frame.commands) {
            // without one of the brackets: in the list, a command only adds a comma
            const commandSize = sizeOf([command]) - 1;
            if (size + commandSize > maxSize) {
                break;
            }
            count += 1;
            size += commandSize;
        }
        if (count === 0) {
            return;
        }
        this.frames[0] = { commands: frame.commands.slice(count), size: frame.size - size };
        this.isSplitting = true;
        return { commands: frame.commands.slice(0, count), complete: false };
    }
}

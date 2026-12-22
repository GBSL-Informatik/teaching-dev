import { action, observable } from 'mobx';
import { v4 as uuidv4 } from 'uuid';
import type { TurtleCommand, TurtleFrame } from '../../protocol';
import { dropAllDrawings, dropErased, erasesDrawings } from './dropErased';
import type { StreamMessage } from './messages';

/** About 30 frames per second, e.g. with tracer(0) and update(). The API must allow 40 messages a second. */
const MIN_INTERVAL_MS = 25;
/** Positions to a hundredth of a pixel make the messages much smaller. */
const PRECISION = 100;
/**
 * A message contains whole frames up to this size (approximately, in bytes), so screens draw a frame in one
 * go; a larger frame is split. The API rejects messages over 256 KiB.
 */
const MAX_MESSAGE_SIZE = 200_000;
/** Programs that draw much faster than the messages are sent, e.g. an endless loop with speed(0). */
const MAX_PENDING = 50_000;

export type StreamProblem = 'not-received' | 'too-fast';

/** The commands of a TurtleFrame, rounded, and their size in a message. */
interface Frame {
    commands: TurtleCommand[];
    size: number;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isFrame = (item: Frame | 'clear' | undefined): item is Frame => typeof item === 'object';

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

const sizeOf = (commands: TurtleCommand[]): number => JSON.stringify(commands).length;

const toFrame = (commands: TurtleCommand[]): Frame => {
    const rounded = roundNumbers(commands);
    return { commands: rounded, size: sizeOf(rounded) };
};

/**
 * Publishes what a program draws, one message at a time. A run is sent without a gap from its start, or not
 * at all: when a message does not reach any screen, the rest of the run is dropped.
 */
export default class StreamSender {
    private readonly publish: (message: StreamMessage) => Promise<number>;
    private pending: (Frame | 'clear')[] = [];
    /** Whether the first pending frame is the rest of a split frame. */
    private isSplitting = false;
    private runId?: string;
    private nextIndex = 0;
    private isSending = false;
    /** Number of screens that showed the last message. */
    @observable accessor receivers = 0;
    @observable accessor problem: StreamProblem | undefined = undefined;

    constructor(publish: (message: StreamMessage) => Promise<number>) {
        this.publish = publish;
    }

    /** Sends a frame of the running program, which is ignored unless its run was sent from the start. */
    @action
    send(frame: TurtleFrame) {
        if (frame.restart) {
            this.stop();
            this.runId = uuidv4();
        }
        if (!this.runId) {
            return;
        }
        this.enqueue(frame.commands);
        if (this.pendingCommands > MAX_PENDING) {
            this.fail('too-fast');
            return;
        }
        void this.sendPending();
    }

    /** Removes the person's drawings from all screens, also those of earlier runs. */
    clear() {
        // Otherwise the waiting drawings would appear on the screens that were already cleared.
        this.replaceWaiting(this.afterLastClear, dropAllDrawings);
        this.pending.push('clear');
        void this.sendPending();
    }

    /** Sends nothing more until the next run starts. */
    @action
    stop() {
        this.runId = undefined;
        this.nextIndex = 0;
        this.pending = [];
        this.isSplitting = false;
        this.receivers = 0;
        this.problem = undefined;
    }

    private get pendingCommands(): number {
        return this.pending.reduce((count, item) => count + (isFrame(item) ? item.commands.length : 0), 0);
    }

    /** Frames that erase drawings are merged with the waiting ones, so the screens do not fall behind. */
    private enqueue(commands: TurtleCommand[]) {
        if (!erasesDrawings(commands)) {
            this.pending.push(toFrame(commands));
            return;
        }
        this.replaceWaiting(this.firstMergeable, (waiting) => dropErased(waiting.concat(commands)));
    }

    /** Replaces the frames from `start` on with one frame of the commands that `update` returns. */
    private replaceWaiting(start: number, update: (waiting: TurtleCommand[]) => TurtleCommand[]) {
        const waiting = this.pending.slice(start).filter(isFrame);
        const commands = update(waiting.flatMap((frame) => frame.commands));
        const frames = commands.length > 0 ? [toFrame(commands)] : [];
        this.pending = [...this.pending.slice(0, start), ...frames];
    }

    /** A clear message must not move. */
    private get afterLastClear(): number {
        return this.pending.lastIndexOf('clear') + 1;
    }

    /** The rest of a split frame is sent as it is, or new frames could keep it from being drawn. */
    private get firstMergeable(): number {
        return Math.max(this.afterLastClear, this.isSplitting ? 1 : 0);
    }

    private async sendPending() {
        if (this.isSending) {
            return;
        }
        this.isSending = true;
        while (this.pending.length > 0) {
            const { runId } = this;
            const message = this.takeMessage();
            if (!message) {
                this.fail('too-fast');
                break;
            }
            const [receivers] = await Promise.all([this.publish(message), delay(MIN_INTERVAL_MS)]);
            // The answer to a clear says nothing about whether the run is received.
            if (message.type === 'commands' && runId === this.runId) {
                this.handleReceivers(receivers);
            }
        }
        this.isSending = false;
    }

    /** Returns undefined if the next command is too large to be sent. */
    private takeMessage(): StreamMessage | undefined {
        if (this.pending[0] === 'clear') {
            this.pending.shift();
            return { type: 'clear' };
        }
        let commands: TurtleCommand[] = [];
        let size = 0;
        while (isFrame(this.pending[0])) {
            const frame = this.pending[0];
            if (size + frame.size > MAX_MESSAGE_SIZE) {
                // Only a frame that starts a message is split, so that the screens draw the others whole.
                return commands.length > 0 ? this.commandMessage(commands, true) : this.takeFirstPart(frame);
            }
            commands = commands.concat(frame.commands);
            size += frame.size;
            this.pending.shift();
            this.isSplitting = false;
        }
        return this.commandMessage(commands, true);
    }

    /** Takes as many commands of a frame as fit into a message; undefined if the first one does not. */
    private takeFirstPart(frame: Frame): StreamMessage | undefined {
        let count = 0;
        let size = 0;
        for (const command of frame.commands) {
            const commandSize = sizeOf([command]);
            if (size + commandSize > MAX_MESSAGE_SIZE) {
                break;
            }
            count += 1;
            size += commandSize;
        }
        if (count === 0) {
            return;
        }
        this.pending[0] = { commands: frame.commands.slice(count), size: frame.size - size };
        this.isSplitting = true;
        return this.commandMessage(frame.commands.slice(0, count), false);
    }

    private commandMessage(commands: TurtleCommand[], complete: boolean): StreamMessage {
        return { type: 'commands', runId: this.runId!, index: this.nextIndex++, commands, complete };
    }

    @action
    private handleReceivers(receivers: number) {
        if (receivers === 0) {
            this.fail('not-received');
            return;
        }
        this.receivers = receivers;
    }

    @action
    private fail(problem: StreamProblem) {
        this.stop();
        this.problem = problem;
    }
}

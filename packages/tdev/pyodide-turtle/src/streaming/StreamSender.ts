import { action, observable } from 'mobx';
import { v4 as uuidv4 } from 'uuid';
import type { TurtleCommand, TurtleFrame } from '../../protocol';
import type { StreamMessage } from './messages';

const MIN_INTERVAL_MS = 100;
/** A message contains commands up to this size (approximately, in bytes), but at least one. */
const MAX_MESSAGE_SIZE = 48_000;
/** The API rejects larger messages, e.g. a filled polygon with thousands of points. */
const MAX_COMMAND_SIZE = 200_000;
/** Programs that draw much faster than the messages are sent, e.g. an endless loop with speed(0). */
const MAX_PENDING = 50_000;

export type StreamProblem = 'not-received' | 'too-fast';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Publishes what a program draws, one message at a time. A run is sent without a gap from its start, or not
 * at all: when a message does not reach any screen, the rest of the run is dropped.
 */
export default class StreamSender {
    private readonly publish: (message: StreamMessage) => Promise<number>;
    private pending: (TurtleCommand | 'clear')[] = [];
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
        if (this.pending.length + frame.commands.length > MAX_PENDING) {
            this.fail('too-fast');
            return;
        }
        // Not push(...commands): a frame may have more commands than a call may have arguments.
        this.pending = this.pending.concat(frame.commands);
        void this.sendPending();
    }

    /** Removes the person's drawings from all screens, also those of earlier runs. */
    clear() {
        this.pending.push('clear');
        void this.sendPending();
    }

    /** Sends nothing more until the next run starts. */
    @action
    stop() {
        this.runId = undefined;
        this.nextIndex = 0;
        this.pending = [];
        this.receivers = 0;
        this.problem = undefined;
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
        const commands: TurtleCommand[] = [];
        let size = 0;
        for (const command of this.pending) {
            if (command === 'clear') {
                break;
            }
            const commandSize = JSON.stringify(command).length;
            if (commandSize > MAX_COMMAND_SIZE) {
                return;
            }
            if (commands.length > 0 && size + commandSize > MAX_MESSAGE_SIZE) {
                break;
            }
            commands.push(command);
            size += commandSize;
        }
        this.pending.splice(0, commands.length);
        return { type: 'commands', runId: this.runId!, index: this.nextIndex++, commands };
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

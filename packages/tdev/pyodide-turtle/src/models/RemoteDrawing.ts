import type { TurtleCommand } from '../../protocol';
import type { StreamMessage } from '../streaming/messages';
import Drawing from './Drawing';

/** What another person draws on a shared screen, built from the messages of their program. */
export default class RemoteDrawing extends Drawing {
    readonly userId: string;
    private nextIndex = 0;
    /** The parts of a split frame received so far. */
    private partialFrame: TurtleCommand[] = [];

    constructor(userId: string) {
        super();
        this.userId = userId;
    }

    receive(message: StreamMessage) {
        if (message.type === 'clear') {
            this.wipe();
            return;
        }
        const { runId, index, commands, complete } = message;
        if (index === 0) {
            this.start(runId);
            this.nextIndex = 0;
        }
        if (!this.isFollowing(runId)) {
            return;
        }
        if (index !== this.nextIndex) {
            this.interrupt();
            return;
        }
        this.nextIndex += 1;
        this.partialFrame = this.partialFrame.concat(commands);
        if (complete) {
            this.draw(runId, this.partialFrame);
            this.partialFrame = [];
        }
    }

    interrupt() {
        super.interrupt();
        this.partialFrame = [];
    }
}

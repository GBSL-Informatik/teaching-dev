import type { ExecutionEventSource } from '@tdev/pyodide-code/events';
import type { WorkerContext } from '@tdev/pyodide-code/extensions';
import type { TurtleCommand, TurtleFrame } from '../../protocol';

// Synchronous Python code never returns to the event loop, so time also triggers a flush.
const FLUSH_INTERVAL_MS = 16;

/**
 * Collects the commands of the Python module and sends them to the page in frames.
 * Commands are sent when Python waits for the animation, after FLUSH_INTERVAL_MS, once Python
 * returns to the event loop and when the execution ends. With auto flush off (tracer(0)), only
 * request_flush() (update()), flush() or the end of the execution sends them.
 */
export default class TurtleChannel {
    readonly events: ExecutionEventSource;
    private readonly context: WorkerContext<TurtleFrame>;
    private readonly targetId: string;
    private commands: TurtleCommand[] = [];
    private restart = true;
    private autoFlush = true;
    private lastFlush = performance.now();
    private idleFlush?: ReturnType<typeof setTimeout>;
    private measureContext?: OffscreenCanvasRenderingContext2D | null;

    constructor(context: WorkerContext<TurtleFrame>) {
        this.context = context;
        // One screen per editor: the editor id keeps event sources of several editors apart.
        this.targetId = context.editorId;
        this.events = context.events.source(this.targetId);
        context.onFinish(() => this.flush());
    }

    push(command: string) {
        this.commands.push(JSON.parse(command));
        if (this.autoFlush) {
            this.request_flush();
        }
    }

    /**
     * Sends the commands at most every FLUSH_INTERVAL_MS, as often as the page draws. Each message waits
     * for a reply, which synchronous Python code never receives: sending at every step would pile them up.
     */
    request_flush() {
        if (performance.now() - this.lastFlush >= FLUSH_INTERVAL_MS) {
            this.flush();
            return;
        }
        this.idleFlush ??= setTimeout(() => this.flush(), 0);
    }

    flush() {
        clearTimeout(this.idleFlush);
        this.idleFlush = undefined;
        this.lastFlush = performance.now();
        if (this.commands.length === 0 && !this.restart) {
            return;
        }
        this.context.send(this.targetId, { restart: this.restart, commands: this.commands });
        this.commands = [];
        this.restart = false;
    }

    set_auto_flush(autoFlush: boolean) {
        this.autoFlush = autoFlush;
    }

    /** Width of a text in pixels, for write(move=True). */
    measure_text(text: string, font: string): number {
        const context = this.getMeasureContext();
        if (!context) {
            const size = Number.parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? '11');
            return text.length * size * 0.6;
        }
        context.font = font;
        return context.measureText(text).width;
    }

    private getMeasureContext() {
        if (this.measureContext === undefined) {
            this.measureContext =
                typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(1, 1).getContext('2d');
        }
        return this.measureContext;
    }
}

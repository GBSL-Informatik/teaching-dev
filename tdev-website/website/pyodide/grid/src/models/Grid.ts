import type { EventSource } from '@tdev/pyodide-code/events';
import { action, computed, observable } from 'mobx';
import { defaultGridScale, type GridFrame } from '../../protocol';
import type GridRenderer from '../rendering/GridRenderer';
import type GridStore from '../stores/GridStore';
import { parseTextGrid, type TextColors } from '../textGrid';

export default class Grid {
    readonly id: string;
    readonly store: GridStore;
    readonly eventSource: EventSource;
    @observable accessor hasFrame = false;
    // Not observable: frames arrive at animation rate and are drawn directly by the renderers.
    private frame?: GridFrame;
    private showsDefaultFrame = false;
    private colorContext?: CanvasRenderingContext2D;
    private readonly renderers = new Set<GridRenderer>();

    constructor(id: string, store: GridStore) {
        this.id = id;
        this.store = store;
        this.eventSource = { extension: store.context.name, targetId: id };
    }

    @computed
    get isConnected(): boolean {
        return this.store.context.events.isConnected(this.eventSource);
    }

    get rows(): number {
        return this.frame?.rows ?? 0;
    }

    get cols(): number {
        return this.frame?.cols ?? 0;
    }

    @action
    setFrame(frame: GridFrame) {
        this.validateColors(frame);
        for (const renderer of this.renderers) {
            renderer.draw(frame);
        }
        this.frame = frame;
        this.showsDefaultFrame = false;
        this.hasFrame = true;
    }

    /** Shows a text picture until Python renders its first frame. */
    @action
    showDefault(picture: string, colors?: TextColors) {
        if (this.frame && !this.showsDefaultFrame) {
            return;
        }
        const { rows, cols, palette, cells } = parseTextGrid(picture, colors);
        this.setFrame({ rows, cols, palette, cells, scale: defaultGridScale(rows, cols), text: [] });
        this.showsDefaultFrame = true;
    }

    attachRenderer(renderer: GridRenderer): () => void {
        if (this.frame) {
            renderer.draw(this.frame);
        }
        this.renderers.add(renderer);
        return () => {
            this.renderers.delete(renderer);
        };
    }

    handleClick(x: number, y: number) {
        const row = Math.floor(y);
        const col = Math.floor(x);
        if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) {
            return;
        }
        void this.store.context.events.emit(this.eventSource, { type: 'click', payload: { row, col, x, y } });
    }

    handleKey(key: string) {
        void this.store.context.events.emit(this.eventSource, { type: 'key', payload: { key } });
    }

    private validateColors(frame: GridFrame) {
        const context = this.getColorContext();
        for (const color of [...frame.palette, ...frame.text.map((cell) => cell.color)]) {
            // Canvas ignores unsupported colors; two sentinels distinguish rejection from black or white.
            context.fillStyle = '#000000';
            context.fillStyle = color;
            const parsed = context.fillStyle;
            context.fillStyle = '#ffffff';
            context.fillStyle = color;
            if (context.fillStyle !== parsed) {
                throw new Error(`Invalid grid color: ${color}`);
            }
        }
    }

    private getColorContext(): CanvasRenderingContext2D {
        if (this.colorContext) {
            return this.colorContext;
        }
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext('2d');
        if (!context) {
            throw new Error('The browser could not create a canvas context for grid colors.');
        }
        this.colorContext = context;
        return context;
    }
}

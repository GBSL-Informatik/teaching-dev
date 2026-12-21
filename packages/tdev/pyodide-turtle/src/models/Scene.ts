import type { LineStyle, Point, TurtleCommand } from '../../protocol';

type Command<Type extends TurtleCommand['type']> = Extract<TurtleCommand, { type: Type }>;
export type AnimatedCommand = Command<'move'> | Command<'turn'>;

export interface Sprite {
    visible: boolean;
    polygon: Point[];
    fill: string;
    outline: string;
    width: number;
    x: number;
    y: number;
    heading: number;
}

export type SceneItem =
    | { kind: 'path'; turtle: number; color: string; width: number; points: Point[] }
    | { kind: 'fill'; turtle: number; fill: number; color?: string; points?: Point[] }
    | { kind: 'dot'; turtle: number; x: number; y: number; size: number; color: string }
    | (Omit<Command<'text'>, 'type'> & { kind: 'text' })
    | (Omit<Command<'stamp'>, 'type'> & { kind: 'stamp' });

/** A move or turn that is being animated: the sprite's current pose and the line drawn so far. */
export interface Preview {
    turtle: number;
    x: number;
    y: number;
    heading: number;
    line?: { from: Point; to: Point; style: LineStyle };
}

const DEFAULT_SPRITE: Sprite = {
    visible: true,
    polygon: [],
    fill: 'black',
    outline: 'black',
    width: 1,
    x: 0,
    y: 0,
    heading: 0
};

/**
 * The drawing of a turtle screen, built from the commands of the Python module.
 * Items are appended while drawing; `revision` changes whenever existing items change,
 * so renderers know when to draw everything again.
 */
export default class Scene {
    width = 500;
    height = 500;
    background = 'transparent';
    title = '';
    /** Whether the turtles move at the same time, see TurtleCommand. */
    parallel = true;
    items: SceneItem[] = [];
    readonly sprites = new Map<number, Sprite>();
    /** The moves and turns being animated, by turtle. */
    readonly previews = new Map<number, Preview>();
    revision = 0;

    apply(command: TurtleCommand) {
        switch (command.type) {
            case 'reset':
                this.reset();
                break;
            case 'screen':
                this.updateScreen(command);
                break;
            case 'sprite':
                this.updateSprite(command);
                break;
            case 'move':
                this.move(command);
                break;
            case 'turn':
                this.sprite(command.turtle).heading = command.heading;
                break;
            case 'beginFill':
                this.items.push({ kind: 'fill', turtle: command.turtle, fill: command.fill });
                break;
            case 'fill':
                this.fill(command);
                break;
            case 'dot':
                this.items.push({ ...command, kind: 'dot' });
                break;
            case 'text':
                this.items.push({ ...command, kind: 'text' });
                break;
            case 'stamp':
                this.items.push({ ...command, kind: 'stamp' });
                break;
            case 'clearStamp':
                this.removeItems((item) => item.kind === 'stamp' && item.stamp === command.stamp);
                break;
            case 'clear':
                this.removeItems((item) => item.turtle === command.turtle);
                break;
            case 'focus':
            case 'sync':
                break;
        }
    }

    /** Shows an animated command at a progress between 0 and 1, without applying it. */
    showPreview(command: AnimatedCommand, progress: number) {
        const sprite = this.sprite(command.turtle);
        if (command.type === 'turn') {
            const heading = command.heading - command.delta * (1 - progress);
            this.previews.set(command.turtle, { turtle: command.turtle, x: sprite.x, y: sprite.y, heading });
            return;
        }
        const x = sprite.x + (command.x - sprite.x) * progress;
        const y = sprite.y + (command.y - sprite.y) * progress;
        const preview: Preview = { turtle: command.turtle, x, y, heading: sprite.heading };
        if (command.line) {
            preview.line = { from: [sprite.x, sprite.y], to: [x, y], style: command.line };
        }
        this.previews.set(command.turtle, preview);
    }

    hidePreviews() {
        this.previews.clear();
    }

    private reset() {
        this.items = [];
        this.sprites.clear();
        this.previews.clear();
        this.revision += 1;
    }

    private updateScreen(command: Command<'screen'>) {
        this.width = command.width;
        this.height = command.height;
        this.background = command.background;
        this.title = command.title;
        this.parallel = command.parallel;
        this.revision += 1;
    }

    private updateSprite({ turtle, visible, polygon, fill, outline, width }: Command<'sprite'>) {
        Object.assign(this.sprite(turtle), { visible, polygon, fill, outline, width });
    }

    private move(command: Command<'move'>) {
        const sprite = this.sprite(command.turtle);
        const from: Point = [sprite.x, sprite.y];
        sprite.x = command.x;
        sprite.y = command.y;
        if (command.line) {
            this.addLine(command.turtle, from, [command.x, command.y], command.line);
        }
    }

    /** Extends the last path when the line continues it, so a polygon is drawn as one path. */
    private addLine(turtle: number, from: Point, to: Point, style: LineStyle) {
        const last = this.items.at(-1);
        const end = last?.kind === 'path' ? last.points.at(-1) : undefined;
        const continues =
            last?.kind === 'path' &&
            last.turtle === turtle &&
            last.color === style.color &&
            last.width === style.width &&
            end?.[0] === from[0] &&
            end?.[1] === from[1];
        if (continues) {
            last.points.push(to);
            return;
        }
        this.items.push({ kind: 'path', turtle, color: style.color, width: style.width, points: [from, to] });
    }

    private fill(command: Command<'fill'>) {
        // The fill was reserved at begin_fill(), so it lies below the lines drawn while filling.
        const item = this.items.find((entry) => entry.kind === 'fill' && entry.fill === command.fill);
        if (item?.kind !== 'fill') {
            return;
        }
        item.color = command.color;
        item.points = command.points;
        this.revision += 1;
    }

    private removeItems(predicate: (item: SceneItem) => boolean) {
        this.items = this.items.filter((item) => !predicate(item));
        this.revision += 1;
    }

    private sprite(turtle: number): Sprite {
        const existing = this.sprites.get(turtle);
        if (existing) {
            return existing;
        }
        const sprite = { ...DEFAULT_SPRITE };
        this.sprites.set(turtle, sprite);
        return sprite;
    }
}

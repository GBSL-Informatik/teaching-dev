import { toCanvasColor } from '../protocol';

export type TextColors = Readonly<Record<string, string>>;

export interface TextGrid {
    rows: number;
    cols: number;
    palette: string[];
    cells: Uint32Array;
}

const DEFAULT_TEXT_COLORS: TextColors = { s: 'black', '1': 'black', x: 'black' };
const BACKGROUND_KEY = 'bg';

/**
 * Shared by `<Grid text=... />` and Python's `Grid.from_text()`: characters map to colors,
 * unknown characters and padding use the `bg` color.
 */
export const parseTextGrid = (text: string, colors: TextColors = DEFAULT_TEXT_COLORS): TextGrid => {
    // Spread into code points, so a character like an emoji fills exactly one cell.
    const lines = trimEmptyLines(text.toLowerCase().split(/\r\n|\r|\n/)).map((line) => [...line]);
    const rows = lines.length;
    const cols = Math.max(0, ...lines.map((line) => line.length));
    if (cols === 0) {
        throw new Error('Grid text must contain at least one non-empty line.');
    }

    const background = toCanvasColor(colorOf(colors, BACKGROUND_KEY) ?? '');
    const palette = [background];
    const paletteIndices = new Map([[background, 0]]);
    const indexOf = (color: string): number => {
        const existing = paletteIndices.get(color);
        if (existing !== undefined) {
            return existing;
        }
        palette.push(color);
        paletteIndices.set(color, palette.length - 1);
        return palette.length - 1;
    };

    const cells = new Uint32Array(rows * cols);
    lines.forEach((line, row) => {
        line.forEach((character, col) => {
            const color = colorOf(colors, character);
            cells[row * cols + col] = color === undefined ? 0 : indexOf(toCanvasColor(color));
        });
    });
    return { rows, cols, palette, cells };
};

const trimEmptyLines = (lines: string[]): string[] => {
    const trimmed = [...lines];
    while (trimmed.length > 0 && trimmed[0] === '') {
        trimmed.shift();
    }
    while (trimmed.length > 0 && trimmed[trimmed.length - 1] === '') {
        trimmed.pop();
    }
    return trimmed;
};

// `hasOwn` keeps characters like `constructor` from matching inherited object keys.
const colorOf = (colors: TextColors, character: string): string | undefined =>
    Object.hasOwn(colors, character) ? colors[character] : undefined;

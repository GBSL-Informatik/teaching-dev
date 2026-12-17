export interface GridText {
    row: number;
    col: number;
    text: string;
    color: string;
    scale: number;
}

export interface GridFrame {
    rows: number;
    cols: number;
    scale: number;
    cells: GridCells;
    palette: readonly string[];
    text: readonly GridText[];
}

export type GridCells = Uint8Array | Uint16Array | Uint32Array;

export const MAX_GRID_CELLS = 16_777_216;
export const MAX_CANVAS_DIMENSION = 8192;
const TRANSPARENT = 'rgba(0,0,0,0)';

/** Python and the text pictures use `''` for a transparent cell. */
export const toCanvasColor = (color: string): string => (color === '' ? TRANSPARENT : color);

export const defaultGridScale = (rows: number, cols: number): number =>
    Math.max(1, Math.floor(500 / Math.max(rows, cols)));

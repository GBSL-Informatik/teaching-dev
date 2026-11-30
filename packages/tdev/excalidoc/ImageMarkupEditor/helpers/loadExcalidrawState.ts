import type { ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import requestFileHandle from '@tdev-components/utils/localFS/requestFileHandle';
import { createExcalidrawMarkup, updateRectangleDimensions } from './createExcalidrawMarkup';
import extractExalidrawImageName from './extractExalidrawImageName';

/**
 * Load the excalidraw state for the given image path: the `.excalidraw` sidecar when it exists,
 * otherwise a new scene created from the image. The sidecar is only written when the image is saved.
 */
const loadExcalidrawState = async (
    root: FileSystemDirectoryHandle,
    src: string
): Promise<ExcalidrawInitialDataState> => {
    const sidecar = await readSidecar(root, extractExalidrawImageName(src).excaliSrc);
    if (sidecar) {
        return updateRectangleDimensions(sidecar);
    }
    const { fileHandle } = await requestFileHandle(root, src, 'read');
    return updateRectangleDimensions(await createExcalidrawMarkup(await fileHandle.getFile()));
};

const readSidecar = async (root: FileSystemDirectoryHandle, excaliSrc: string) => {
    try {
        const { fileHandle } = await requestFileHandle(root, excaliSrc, 'read');
        const text = await (await fileHandle.getFile()).text();
        return JSON.parse(text) as ExcalidrawInitialDataState;
    } catch {
        return null;
    }
};

export default loadExcalidrawState;

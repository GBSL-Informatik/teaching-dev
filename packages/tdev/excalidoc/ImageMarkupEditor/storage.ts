import type { ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import { deleteFile, readFile, readTextFile, writeFile } from '@tdev-api/devServerFs';
import { createExcalidrawMarkup, updateRectangleDimensions } from './helpers/createExcalidrawMarkup';
import exportPaths from './helpers/exportPaths';
import extractExalidrawImageName from './helpers/extractExalidrawImageName';
import loadExcalidrawState from './helpers/loadExcalidrawState';
import originalImageFromScene from './helpers/originalImageFromScene';
import restoreExcalidrawFromFs from './helpers/restoreExcalidrawFromFs';
import saveExcalidrawToFs from './helpers/saveExcalidrawToFs';

/**
 * Where an image and its `<image>.excalidraw` sidecar are read from and written to,
 * e.g. the site directory in dev mode, a local folder or a github repository in the cms.
 * The sidecar is only written when the image is saved.
 */
export interface ExcalidrawImageStorage {
    /** the scene of the sidecar, or a new scene created from the image when there is no sidecar */
    load: () => Promise<ExcalidrawInitialDataState>;
    /** writes the sidecar and the exported image. @returns the image path, it changes when converted to webp */
    save: (state: ExcalidrawInitialDataState, blob: Blob, asWebp: boolean) => Promise<string>;
    /** writes back the original image and removes the sidecar. @returns the image path, null if not restorable */
    restore: () => Promise<string | null>;
}

/** the images of the site directory, read and written through the dev server */
export const devServerImageStorage = (imagePath: string): ExcalidrawImageStorage => {
    const { excaliSrc, imgName, mimeType } = extractExalidrawImageName(imagePath);

    const loadSidecar = async (): Promise<ExcalidrawInitialDataState | null> => {
        const sidecar = await readTextFile(excaliSrc);
        return sidecar === null ? null : JSON.parse(sidecar);
    };

    return {
        load: async () => {
            const sidecar = await loadSidecar();
            if (sidecar) {
                return updateRectangleDimensions(sidecar);
            }
            const image = new File([await readFile(imagePath)], imgName, { type: mimeType });
            return updateRectangleDimensions(await createExcalidrawMarkup(image));
        },
        save: async (state, blob, asWebp) => {
            const { imgExport, excaliExport, isRenamed } = exportPaths(imagePath, excaliSrc, imgName, asWebp);
            await writeFile(excaliExport, JSON.stringify(state, null, 2));
            await writeFile(imgExport, blob);
            if (isRenamed) {
                await deleteFile(imagePath);
                await deleteFile(excaliSrc);
            }
            return imgExport;
        },
        restore: async () => {
            const sidecar = await loadSidecar();
            const original = sidecar && originalImageFromScene(sidecar, imgName);
            if (!original) {
                return null;
            }
            const restoredPath = excaliSrc.replace(`${imgName}.excalidraw`, original.name);
            await writeFile(restoredPath, original.blob);
            await deleteFile(excaliSrc);
            if (restoredPath !== imagePath) {
                await deleteFile(imagePath);
            }
            return restoredPath;
        }
    };
};

/** the images of a local folder, picked with the File System Access API (see `StandaloneEditor`) */
export const fsImageStorage = (
    root: FileSystemDirectoryHandle,
    imagePath: string
): ExcalidrawImageStorage => {
    const { excaliSrc, excaliName, imgName } = extractExalidrawImageName(imagePath);
    return {
        load: () => loadExcalidrawState(root, imagePath),
        save: (state, blob, asWebp) =>
            saveExcalidrawToFs(root, imagePath, excaliSrc, imgName, state, blob, asWebp),
        restore: () => restoreExcalidrawFromFs(root, excaliSrc, excaliName, imgName)
    };
};

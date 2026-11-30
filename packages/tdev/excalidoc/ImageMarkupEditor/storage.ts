import type { ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import { deleteFile, readFile, readTextFile, writeFile } from '@tdev-api/devServerFs';
import requestFileHandle from '@tdev-components/utils/localFS/requestFileHandle';
import { createExcalidrawMarkup, updateRectangleDimensions } from './helpers/createExcalidrawMarkup';
import exportPaths from './helpers/exportPaths';
import extractExalidrawImageName from './helpers/extractExalidrawImageName';
import originalImageFromScene from './helpers/originalImageFromScene';
import writeFileHandle from './helpers/writeFileHandle';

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

/** the file operations an `ExcalidrawImageStorage` of a directory needs */
interface ImageFiles {
    /** @returns null when the file does not exist */
    readText: (path: string) => Promise<string | null>;
    readBlob: (path: string) => Promise<Blob>;
    write: (path: string, content: Blob | string) => Promise<void>;
    /** succeeds when the file does not exist */
    remove: (path: string) => Promise<void>;
}

/** the images of the site directory, read and written through the dev server */
export const devServerImageStorage = (imagePath: string): ExcalidrawImageStorage => {
    return fileImageStorage(imagePath, {
        readText: readTextFile,
        readBlob: readFile,
        write: async (path, content) => {
            await writeFile(path, content);
        },
        remove: deleteFile
    });
};

/** the images of a local folder, picked with the File System Access API (see `StandaloneEditor`) */
export const fsImageStorage = (
    root: FileSystemDirectoryHandle,
    imagePath: string
): ExcalidrawImageStorage => {
    // a file which cannot be located is treated as missing, e.g. when its directory does not exist
    const locate = (path: string, mode: FileSystemPermissionMode) =>
        requestFileHandle(root, path, mode).catch(() => null);
    return fileImageStorage(imagePath, {
        readText: async (path) => {
            const located = await locate(path, 'read');
            return located ? (await located.fileHandle.getFile()).text() : null;
        },
        readBlob: async (path) => {
            const { fileHandle } = await requestFileHandle(root, path, 'read');
            return fileHandle.getFile();
        },
        write: async (path, content) => {
            const { fileHandle } = await requestFileHandle(root, path, 'readwrite', true);
            await writeFileHandle(fileHandle, content);
        },
        remove: async (path) => {
            const located = await locate(path, 'readwrite');
            await located?.parentDir.removeEntry(located.fileHandle.name);
        }
    });
};

const fileImageStorage = (imagePath: string, files: ImageFiles): ExcalidrawImageStorage => {
    const { excaliSrc, imgName, mimeType } = extractExalidrawImageName(imagePath);

    const loadSidecar = async (): Promise<ExcalidrawInitialDataState | null> => {
        const sidecar = await files.readText(excaliSrc);
        return sidecar === null ? null : JSON.parse(sidecar);
    };

    return {
        load: async () => {
            const sidecar = await loadSidecar();
            if (sidecar) {
                return updateRectangleDimensions(sidecar);
            }
            const image = new File([await files.readBlob(imagePath)], imgName, { type: mimeType });
            return updateRectangleDimensions(await createExcalidrawMarkup(image));
        },
        save: async (state, blob, asWebp) => {
            const { imgExport, excaliExport, isRenamed } = exportPaths(imagePath, excaliSrc, imgName, asWebp);
            await files.write(excaliExport, JSON.stringify(state, null, 2));
            await files.write(imgExport, blob);
            if (isRenamed) {
                await files.remove(imagePath);
                await files.remove(excaliSrc);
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
            await files.write(restoredPath, original.blob);
            await files.remove(excaliSrc);
            if (restoredPath !== imagePath) {
                await files.remove(imagePath);
            }
            return restoredPath;
        }
    };
};

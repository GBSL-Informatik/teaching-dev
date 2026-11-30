import type { ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import {
    createExcalidrawMarkup,
    updateRectangleDimensions
} from '@tdev/excalidoc/ImageMarkupEditor/helpers/createExcalidrawMarkup';
import exportPaths from '@tdev/excalidoc/ImageMarkupEditor/helpers/exportPaths';
import extractExalidrawImageName from '@tdev/excalidoc/ImageMarkupEditor/helpers/extractExalidrawImageName';
import originalImageFromScene from '@tdev/excalidoc/ImageMarkupEditor/helpers/originalImageFromScene';
import type { ExcalidrawImageStorage } from '@tdev/excalidoc/ImageMarkupEditor/storage';
import type CmsBackend from '../../../models/CmsBackend';
import type { FileChange } from '../../../models/CmsBackend';
import FileStub from '../../../models/FileStub';

/**
 * The images of a branch of the cms backend, on github each save or restore is a single commit to the branch.
 * The sidecar is only written when the image is saved.
 */
export const cmsImageStorage = (
    backend: CmsBackend,
    branch: string,
    imagePath: string
): ExcalidrawImageStorage => {
    const { excaliSrc, imgName } = extractExalidrawImageName(imagePath);

    const fetchFile = (path: string) => backend.fetchFile(FileStub.DummyFile(path, branch, backend.store));

    const loadedFile = (path: string) => {
        const entry = backend.store.findEntry(branch, path);
        return entry?.type === 'file' || entry?.type === 'bin_file' ? entry : undefined;
    };

    /** a deletion of the file, when it exists in the backend */
    const deletionOf = (path: string): FileChange[] => {
        const entry = backend.store.findEntry(branch, path);
        const exists = entry && entry.type !== 'dir' && !entry.isDummy;
        return exists ? [{ path, content: null }] : [];
    };

    const asBytes = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

    const loadSidecar = async (): Promise<ExcalidrawInitialDataState | null> => {
        const sidecar = await fetchFile(excaliSrc);
        if (!sidecar || Array.isArray(sidecar) || sidecar.type !== 'file') {
            return null;
        }
        return JSON.parse(sidecar.content);
    };

    return {
        load: async () => {
            const sidecar = await loadSidecar();
            if (sidecar) {
                return updateRectangleDimensions(sidecar);
            }
            const image = loadedFile(imagePath) ?? (await fetchFile(imagePath));
            if (!image || Array.isArray(image) || image.type !== 'bin_file') {
                throw new Error(`${imagePath} not found`);
            }
            const file = new File([image.binData], image.name, {
                type: `${image.mimeType}/${image.mimeExtension}`
            });
            return updateRectangleDimensions(await createExcalidrawMarkup(file));
        },
        save: async (state, blob, asWebp) => {
            const { imgExport, excaliExport, isRenamed } = exportPaths(imagePath, excaliSrc, imgName, asWebp);
            const oldFiles = isRenamed ? [...deletionOf(imagePath), ...deletionOf(excaliSrc)] : [];
            await backend.commitFiles(branch, `Update drawing ${imgExport}`, [
                { path: excaliExport, content: JSON.stringify(state, null, 2) },
                { path: imgExport, content: await asBytes(blob) },
                ...oldFiles
            ]);
            return imgExport;
        },
        restore: async () => {
            const sidecar = await loadSidecar();
            const original = sidecar && originalImageFromScene(sidecar, imgName);
            if (!original) {
                return null;
            }
            const restoredPath = excaliSrc.replace(`${imgName}.excalidraw`, original.name);
            const oldImage = restoredPath !== imagePath ? deletionOf(imagePath) : [];
            await backend.commitFiles(branch, `Restore original ${restoredPath}`, [
                { path: restoredPath, content: await asBytes(original.blob) },
                ...deletionOf(excaliSrc),
                ...oldImage
            ]);
            return restoredPath;
        }
    };
};

import type { ExcalidrawInitialDataState } from '@excalidraw/excalidraw/types';
import React from 'react';
import extractExalidrawImageName from '../helpers/extractExalidrawImageName';
import { fsImageStorage } from '../storage';

const useExcalidrawSource = (root: FileSystemDirectoryHandle | null, src: string | null) => {
    const [excaliState, setExcaliState] = React.useState<ExcalidrawInitialDataState | null>(null);
    const loadIdRef = React.useRef(0);
    const { excaliName, excaliSrc, imgName, mimeType } = React.useMemo(
        () =>
            src
                ? extractExalidrawImageName(src)
                : { excaliName: '', excaliSrc: '', imgName: '', mimeType: '' },
        [src]
    );

    const load = React.useCallback(
        async (sourceOverride?: string) => {
            const target = sourceOverride ?? src;
            if (!root || !target) {
                return;
            }
            const id = ++loadIdRef.current;
            setExcaliState(null);
            try {
                const data = await fsImageStorage(root, target).load();
                if (id === loadIdRef.current) {
                    setExcaliState(data);
                }
            } catch (error) {
                if (id === loadIdRef.current) {
                    console.error('Error processing image:', error);
                    window.alert(`Error processing image: ${error}`);
                }
            }
        },
        [root, src]
    );

    const save = React.useCallback(
        async (state: ExcalidrawInitialDataState, blob: Blob, asWebp: boolean) => {
            if (!root || !src) {
                return;
            }
            return fsImageStorage(root, src).save(state, blob, asWebp);
        },
        [root, src]
    );

    const restore = React.useCallback(async () => {
        if (!root || !src) {
            return false;
        }
        return fsImageStorage(root, src).restore();
    }, [root, src]);

    return {
        excaliState,
        setExcaliState,
        excaliName,
        excaliSrc,
        imgName,
        mimeType,
        load,
        save,
        restore
    };
};

export default useExcalidrawSource;

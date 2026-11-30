import React from 'react';
import type File from '../models/File';
import { useCmsStore } from './useCmsStore';

const isSaveShortcut = (event: KeyboardEvent) => {
    const isModifier = event.ctrlKey || event.metaKey;
    return isModifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 's';
};

/**
 * Ctrl+S (Cmd+S on macOS) saves the file instead of the page in the browser,
 * when the backend allows it, see `BackendCapabilities`.
 */
export const useSaveShortcut = (file: File) => {
    const cmsStore = useCmsStore();
    React.useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (!cmsStore.backend?.capabilities.savesWithShortcut || !isSaveShortcut(event)) {
                return;
            }
            event.preventDefault();
            file.flushEditor();
            if (file.canSave) {
                file.save();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [cmsStore, file]);
};

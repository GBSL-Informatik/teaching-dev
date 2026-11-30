import extractExalidrawImageName from '../helpers/extractExalidrawImageName';
import ImageEditorPopup from '../ImageEditorPopup';
import { devServerImageStorage } from '../storage';

interface Props {
    src: string;
    className?: string;
}

/**
 * Edits an image of the site directory through the dev server (dev mode).
 */
const EditorPopup = (props: Props) => {
    const openStorage = async () => devServerImageStorage(props.src);

    return (
        <ImageEditorPopup
            className={props.className}
            mimeType={extractExalidrawImageName(props.src).mimeType}
            openStorage={openStorage}
        />
    );
};

export default EditorPopup;

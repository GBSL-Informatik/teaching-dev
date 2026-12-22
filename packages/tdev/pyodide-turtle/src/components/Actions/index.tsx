import { mdiFileImageOutline, mdiVectorPolyline } from '@mdi/js';
import Button from '@tdev-components/documents/CodeEditor/Button';
import { observer } from 'mobx-react-lite';
import type Screen from '../../models/Screen';

interface Props {
    screen: Screen;
    className?: string;
}

const Actions = observer(({ screen, className }: Props) => {
    const handleDownloadSvg = () => screen.downloadSvg();
    const handleDownloadPng = () => {
        void screen.downloadPng();
    };
    return (
        <>
            <Button
                icon={mdiVectorPolyline}
                title="Als SVG herunterladen"
                onClick={handleDownloadSvg}
                className={className}
            />
            <Button
                icon={mdiFileImageOutline}
                title="Als PNG herunterladen"
                onClick={handleDownloadPng}
                className={className}
            />
        </>
    );
});

export default Actions;

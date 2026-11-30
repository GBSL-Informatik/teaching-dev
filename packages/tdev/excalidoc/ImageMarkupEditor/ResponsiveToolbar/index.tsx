import { mdiTune } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import clsx from 'clsx';
import React from 'react';
import styles from './styles.module.scss';

interface Props {
    /** excalidraw's own mobile layout flag, passed to `renderTopRightUI` */
    isMobile: boolean;
    children: React.ReactNode;
}

/**
 * On mobile, excalidraw places the top right ui next to its tool bar, where there
 * is no room for a row of buttons: collapse them behind a settings button.
 */
const ResponsiveToolbar = (props: Props) => {
    const [isOpen, setIsOpen] = React.useState(false);
    const handleToggle = () => setIsOpen((open) => !open);

    if (!props.isMobile) {
        return <div className={styles.toolbar}>{props.children}</div>;
    }
    return (
        <div className={styles.collapsible}>
            <div className={styles.toolbar}>
                <Button
                    icon={mdiTune}
                    active={isOpen}
                    color="primary"
                    title={isOpen ? 'Optionen ausblenden' : 'Optionen anzeigen'}
                    onClick={handleToggle}
                />
            </div>
            {isOpen && <div className={clsx(styles.toolbar, styles.dropdown)}>{props.children}</div>}
        </div>
    );
};

export default ResponsiveToolbar;

import { mdiEmoticonSadOutline } from '@mdi/js';
import Icon from '@mdi/react';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import styles from './styles.module.scss';

interface Props {
    size?: number;
    header?: string;
    children?: React.ReactNode;
}

const DEFAULT_SIZE = 3;

const NoAccess = observer((props: Props) => {
    const size = props.size || DEFAULT_SIZE;
    return (
        <div
            className={clsx(styles.noAccess)}
            style={{ ['--tdev-no-access-scale' as any]: size / DEFAULT_SIZE }}
        >
            {props.header && <h2 className={clsx(styles.header)}>{props.header}</h2>}
            <div className={clsx(styles.icon)}>
                <Icon path={mdiEmoticonSadOutline} size={size} color="var(--ifm-color-primary)" />
            </div>
            <div className={clsx(styles.text)}>Keine Berechtigung</div>
            {props.children}
        </div>
    );
});

export default NoAccess;

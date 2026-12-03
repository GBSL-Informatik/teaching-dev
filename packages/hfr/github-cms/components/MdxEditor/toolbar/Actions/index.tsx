import {
    mdiChevronDown,
    mdiCloseCircle,
    mdiCloseCircleOutline,
    mdiContentSaveAlert,
    mdiSourceBranchPlus
} from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { Confirm } from '@tdev-components/shared/Button/Confirm';
import Card from '@tdev-components/shared/Card';
import { apiButtonColor, apiIcon } from '@tdev-components/utils/apiStateIcon';
import useIsMobileView from '@tdev-hooks/useIsMobileView';
import { ApiState } from '@tdev-stores/iStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import Popup from 'reactjs-popup';
import { PopupActions } from 'reactjs-popup/dist/types';
import { useCmsStore } from '../../../../hooks/useCmsStore';
import File from '../../../../models/File';
import NewBranch from '../../../Github/Branch/NewBranch';
import Save from './Save';
import styles from './styles.module.scss';

const SMALL_SCREEN_WIDTH = 620;
const SAVE_BUTTON_WIDTH = 82;
const SAVE_ICON_WIDTH = 30;

export interface Props {
    file: File;
    onNeedsRefresh?: () => void;
}

const Actions = observer((props: Props) => {
    const cmsStore = useCmsStore();
    const { backend } = cmsStore;
    const { file } = props;
    const optionsRef = React.useRef<PopupActions>(null);
    const newBranchRef = React.useRef<PopupActions>(null);
    const saveState = file.apiState;
    const isSmallScreen = useIsMobileView(SMALL_SCREEN_WIDTH);
    if (!backend) {
        return null;
    }
    return (
        <div className={clsx(styles.actions, 'button-group')}>
            <Save file={file} className={clsx(styles.button)} apiState={saveState} iconOnly={isSmallScreen} />
            <Popup
                ref={optionsRef}
                trigger={
                    <span>
                        <Button
                            icon={mdiChevronDown}
                            className={clsx(styles.optionsButton, styles.button)}
                            color="black"
                            disabled={!file.isDirty}
                        />
                    </span>
                }
                disabled={!file.isDirty}
                on={'click'}
                keepTooltipInside="#__docusaurus"
                position={['bottom left']}
                arrow={false}
                // aligns the options with the left edge of the save button
                offsetX={isSmallScreen ? -SAVE_ICON_WIDTH : -SAVE_BUTTON_WIDTH}
                offsetY={0}
                nested
            >
                <Card classNames={{ card: styles.optionsCard, body: styles.body }}>
                    <ul className={clsx(styles.options)}>
                        <li className={clsx(styles.option)}>
                            <Confirm
                                text="Änderungen verwerfen"
                                onConfirm={() => {
                                    // close before the file is clean: a disabled popup ignores close()
                                    optionsRef.current?.close();
                                    file.reset();
                                    props.onNeedsRefresh?.();
                                }}
                                confirmText="Verwerfen?"
                                confirmIcon={mdiCloseCircle}
                                confirmColor="red"
                                icon={mdiCloseCircleOutline}
                                iconSide="left"
                            />
                        </li>
                        {file.isOnMainBranch && cmsStore.github?.canWrite && (
                            <>
                                <li className={clsx(styles.option)}>
                                    <Popup
                                        trigger={
                                            <div>
                                                <Button
                                                    text="In neuem Branch speichern"
                                                    spin={saveState === ApiState.SYNCING}
                                                    icon={apiIcon(mdiSourceBranchPlus, saveState, true)}
                                                    color={apiButtonColor('primary', saveState, true)}
                                                    iconSide="left"
                                                />
                                            </div>
                                        }
                                        ref={newBranchRef}
                                        nested
                                        modal
                                        on="click"
                                        overlayStyle={{ background: 'rgba(0,0,0,0.5)' }}
                                    >
                                        <NewBranch
                                            onDone={() => {
                                                newBranchRef.current?.close();
                                                optionsRef.current?.close();
                                            }}
                                            onDiscard={() => {
                                                newBranchRef.current?.close();
                                            }}
                                            showCreatePrOption
                                            file={file}
                                        />
                                    </Popup>
                                </li>
                                <li className={clsx(styles.option)}>
                                    <Confirm
                                        text={`Speichern`}
                                        onConfirm={() => {
                                            // close before the file is clean: a disabled popup ignores close()
                                            optionsRef.current?.close();
                                            file.save();
                                        }}
                                        icon={apiIcon(mdiContentSaveAlert, saveState, true)}
                                        spin={saveState === ApiState.SYNCING}
                                        confirmColor="orange"
                                        confirmText={`Wirklich im ${file.branch}-Branch speichern?`}
                                        color="green"
                                        iconSide="left"
                                    />
                                </li>
                            </>
                        )}
                    </ul>
                </Card>
            </Popup>
        </div>
    );
});

export default Actions;

import { AssessableType } from '@tdev-api/document';
import LoginRequiredForDocumentType from '@tdev-components/shared/Alert/LoginRequiredForDocumentType';
import NoAccess from '@tdev-components/shared/NoAccess';
import { DocumentRootIdContext } from '@tdev-hooks/useContextDocumentRootId';
import { isDummyId } from '@tdev-hooks/useDummyId';
import { useFirstMainDocument } from '@tdev-hooks/useFirstMainDocument';
import { useIsAccessDenied } from '@tdev-hooks/useIsAccessDenied';
import useLinkedMetaModel from '@tdev-hooks/useLinkedMetaModel';
import { useScrollTo } from '@tdev-hooks/useScrollTo';
import { AssessableComponentProps } from '@tdev-models/documents/Assessable/AssessableMeta';
import { ModelMeta } from '@tdev-models/documents/Assessable/Quiz';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import { QuizScore } from '../Feedback/QuizScore';
import OfflineQuiz from './OfflineQuiz';
import QuizControls from './QuizControls';
import styles from './styles.module.scss';

export interface Props extends AssessableComponentProps<AssessableType> {
    id: string;
    qid: never;
    questionIds: string[];
    hideQuestionNumbers?: boolean;
    randomizeOptions?: boolean;
    randomizeQuestions?: boolean;
    resetMode: 'all' | 'incorrect' | 'noReset';
    minPoints?: number;
    allowSelection?: boolean;
    shuffleOnReset?: boolean;
}

const Quiz = observer((props: Props) => {
    const meta = React.useMemo(() => new ModelMeta(props), [props.id]);
    const doc = useFirstMainDocument(props.id, meta);
    const [ref, animate] = useScrollTo(doc, 'end');
    useLinkedMetaModel(doc, meta);
    const isAccessDenied = useIsAccessDenied(props.id);

    if (isAccessDenied) {
        return <NoAccess size={1} />;
    }
    if (!doc) {
        return <LoginRequiredForDocumentType type={meta.type} />;
    }
    if (doc.isDummy || isDummyId(doc.id)) {
        return <OfflineQuiz documentRootId={props.id}>{props.children}</OfflineQuiz>;
    }

    return (
        <div
            className={clsx(
                styles.quiz,
                animate && styles.animate,
                props.allowSelection && styles.allowSelection,
                doc.isAssessed && doc.assessment && styles[doc.assessment?.correctness]
            )}
            ref={ref}
        >
            <DocumentRootIdContext id={props.id}>
                <div className={styles.content}>{props.children}</div>
                <div className={styles.footer}>
                    <QuizScore doc={doc} />
                    <QuizControls
                        doc={doc}
                        resetMode={props.resetMode ?? 'all'}
                        shuffleOnReset={props.shuffleOnReset}
                    />
                </div>
            </DocumentRootIdContext>
        </div>
    );
});

export default Quiz;

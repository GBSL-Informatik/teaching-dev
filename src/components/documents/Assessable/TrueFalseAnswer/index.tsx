import { DocContext } from '@tdev-components/documents/DocumentContext';
import UnknownDocumentType from '@tdev-components/shared/Alert/UnknownDocumentType';
import NoAccess from '@tdev-components/shared/NoAccess';
import { useDocumentRootId } from '@tdev-hooks/useContextDocumentRootId';
import { useIsAccessDenied } from '@tdev-hooks/useIsAccessDenied';
import { useNestedAssessableDocumentBy } from '@tdev-hooks/useNestedAssessableDocumentBy';
import { AssessableComponentProps } from '@tdev-models/documents/Assessable/AssessableMeta';
import {
    type default as TrueFalseAnswerModel,
    ModelMeta
} from '@tdev-models/documents/Assessable/TrueFalseAnswer';
import { action } from 'mobx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import Option from '../Inputs/Option';
import Options from '../Inputs/Options';
import QuestionCard from '../QuestionCard';

interface BaseProps extends AssessableComponentProps<'true_false_answer'> {}

interface FalseyProps {
    isFalse?: boolean;
    incorrect?: boolean;
}

interface TruthyProps {
    isTrue?: boolean;
    correct?: boolean;
}

export type Props = BaseProps & FalseyProps & TruthyProps;

const onUpdateSelection = action((doc: TrueFalseAnswerModel, optionIndex: number, checked: boolean) => {
    if (!checked) {
        return doc.setValue(null);
    }
    doc.setValue(optionIndex === 0);
});
const TrueFalseAnswer = observer((props: Props) => {
    const meta = React.useMemo(() => new ModelMeta({ ...props }), [props.id]);
    const docRootId = useDocumentRootId(props.id);
    const doc = useNestedAssessableDocumentBy(docRootId, meta, props.qid);
    const isAccessDenied = useIsAccessDenied(docRootId);

    if (isAccessDenied) {
        return <NoAccess size={1} />;
    }
    if (!doc) {
        return <UnknownDocumentType type={meta.type} />;
    }
    return (
        <QuestionCard doc={doc}>
            <DocContext.Provider value={doc}>
                <>
                    {props.children}
                    <Options>
                        <Option
                            type="true_false_answer"
                            optionIndex={0}
                            onChange={onUpdateSelection}
                            isChecked={doc.value === true}
                        >
                            Richtig
                        </Option>
                        <Option
                            type="true_false_answer"
                            optionIndex={1}
                            onChange={onUpdateSelection}
                            isChecked={doc.value === false}
                        >
                            Falsch
                        </Option>
                    </Options>
                </>
            </DocContext.Provider>
        </QuestionCard>
    );
});

export default TrueFalseAnswer;

import useIsBrowser from '@docusaurus/useIsBrowser';
import { DocContext } from '@tdev-components/documents/DocumentContext';
import Loader from '@tdev-components/Loader';
import UnknownDocumentType from '@tdev-components/shared/Alert/UnknownDocumentType';
import NoAccess from '@tdev-components/shared/NoAccess';
import { useComputed } from '@tdev-hooks/useComputed';
import { useDocument } from '@tdev-hooks/useContextDocument';
import { useDocumentRootId } from '@tdev-hooks/useContextDocumentRootId';
import { useIsAccessDenied } from '@tdev-hooks/useIsAccessDenied';
import { useNestedAssessableDocumentBy } from '@tdev-hooks/useNestedAssessableDocumentBy';
import { AssessableComponentProps } from '@tdev-models/documents/Assessable/AssessableMeta';
import { type default as ChoiceAnswerModel, ModelMeta } from '@tdev-models/documents/Assessable/ChoiceAnswer';
import { action } from 'mobx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import Option, { Props as OptionProps } from '../Inputs/Option';
import Options from '../Inputs/Options';
import QuestionCard from '../QuestionCard';

interface SharedProps extends AssessableComponentProps<'choice_answer'> {
    multiple?: boolean;
    randomizeOptions?: boolean;
    optionsCount: number;
    allowSelection?: boolean;
}

export interface StandaloneProps extends SharedProps {
    id: string;
    qid: never;
}

export interface InQuizProps extends SharedProps {
    qid: string;
}

export type ChoiceAnswerProps = StandaloneProps | InQuizProps;

interface ThinWrapperProps {
    children: React.ReactNode;
}

type ChoiceAnswerSubComponents = {
    Options: React.FC<ThinWrapperProps>;
    Option: React.FC<OptionProps<'choice_answer'>>;
};

const ChoiceAnswer = observer((props: ChoiceAnswerProps) => {
    const meta = React.useMemo(() => new ModelMeta(props), [props.id]);

    const docRootId = useDocumentRootId(props.id);

    const doc = useNestedAssessableDocumentBy(docRootId, meta, props.qid);
    const isBrowser = useIsBrowser();
    const isAccessDenied = useIsAccessDenied(docRootId);

    if (isAccessDenied) {
        return <NoAccess size={1} />;
    }

    if (!doc) {
        return <UnknownDocumentType type={meta.type} />;
    }

    if (!isBrowser) {
        return <Loader />;
    }

    return (
        <QuestionCard doc={doc} allowSelection={props.allowSelection}>
            <DocContext.Provider value={doc}>{props.children}</DocContext.Provider>
        </QuestionCard>
    );
}) as unknown as React.FC<ChoiceAnswerProps> & ChoiceAnswerSubComponents;

ChoiceAnswer.Options = Options;

const onUpdateSelection = action((doc: ChoiceAnswerModel, optionIndex: number, checked: boolean) => {
    doc.updateSelection(optionIndex, checked, doc.multiple);
});
ChoiceAnswer.Option = observer((props: Omit<OptionProps<'choice_answer'>, 'onChange'>) => {
    const doc = useDocument<'choice_answer'>();
    const isChecked = useComputed(() => doc.choices.has(props.optionIndex), [doc, props.optionIndex]);
    return (
        <Option
            {...props}
            onChange={onUpdateSelection}
            optionOrder={doc.optionsDisplayOrder(props.optionIndex)}
            isChecked={isChecked}
            multiple={doc.multiple}
        />
    );
});

export default ChoiceAnswer;

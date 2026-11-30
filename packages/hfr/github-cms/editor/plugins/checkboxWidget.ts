interface CheckboxOptions {
    checked: boolean;
    className: string;
    title?: string;
    onChange: (checked: boolean) => void;
}

/** a checkbox for a widget decoration, clicking it keeps the focus and selection in the editor */
export const createCheckbox = ({ checked, className, title, onChange }: CheckboxOptions) => {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = checked;
    checkbox.className = className;
    if (title) {
        checkbox.title = title;
    }
    checkbox.contentEditable = 'false';
    checkbox.addEventListener('mousedown', (event) => event.preventDefault());
    checkbox.addEventListener('change', () => onChange(checkbox.checked));
    return checkbox;
};

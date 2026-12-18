// A dropdown that only takes one of its choices: nothing can be typed in.
// Drawn with Combobox's box, arrow and list (Combobox.tsx), so it looks the
// same as the dropdowns you can type in. Used for "Posting for", the shul,
// the length and the audience in ShiurForm.
//
// Click or press ↓ to open, ↑ ↓ to move, Enter to pick, Esc to close.

import { useId, useState } from 'react';
import type { PortalChoice } from '@shiurfinder/shared';
import { Arrow, BOX, ChoiceList } from './Combobox';

export function PickList({
  value,
  onChange,
  choices,
  none,
  placeholder,
}: {
  /** the picked choice's id; '' for none */
  value: string;
  onChange: (id: string) => void;
  choices: PortalChoice[];
  /** for an optional field: a first choice, e.g. "None", that clears it */
  none?: string;
  placeholder?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);

  const all = none ? [{ id: '', name: none }, ...choices] : choices;
  const picked = all.find((choice) => choice.id === value);

  /** Opens the list with the current choice highlighted, like a normal dropdown. */
  function show() {
    setHighlighted(Math.max(0, all.indexOf(picked!)));
    setOpen(true);
  }

  function choose(choice: PortalChoice) {
    onChange(choice.id);
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) return show();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setHighlighted((i) => (i + step + all.length) % all.length);
    } else if (event.key === 'Enter' || event.key === ' ') {
      // Enter picks instead of sending the form.
      event.preventDefault();
      if (!open) return show();
      const choice = all[highlighted];
      if (choice) choose(choice);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <div className="relative">
        <input
          type="text"
          readOnly
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          value={value || !none ? (picked?.name ?? '') : ''}
          placeholder={none ?? placeholder}
          onClick={() => (open ? setOpen(false) : show())}
          // Delay so a click on a choice lands before the list closes.
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          className={`${BOX} cursor-pointer caret-transparent`}
        />
        <Arrow onToggle={() => (open ? setOpen(false) : show())} />
      </div>
      {open && (
        <ChoiceList
          id={listId}
          choices={all}
          highlighted={highlighted}
          onHighlight={setHighlighted}
          onChoose={choose}
        />
      )}
    </div>
  );
}

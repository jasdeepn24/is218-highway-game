// The draft lives only while this dialog is open. The form owns the committed value.
const letters = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const symbols = ['!@#$%^&*()', '-_=+[]{}', ";:'\"\\|", ',.<>/?`~'];

export function accountKeyboard(resetPointer) {
  let dialog, field, draft, preview, rows, uppercase, punctuation;

  function close(apply) {
    if (!dialog) return;
    const input = field;
    if (apply && input.value !== draft) {
      input.value = draft;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    preview.textContent = '';
    draft = '';
    dialog.close();
    dialog.remove();
    dialog = field = preview = rows = null;
    resetPointer();
    input.focus();
  }

  function updatePreview() {
    preview.textContent = field.type === 'password' ? '•'.repeat(Array.from(draft).length) : draft;
  }

  function render(focusLabel) {
    rows.replaceChildren();
    const layout = (punctuation ? symbols : letters).map(row =>
      Array.from(uppercase && !punctuation ? row.toUpperCase() : row));
    layout.push(['Shift', 'Symbols', 'Space', 'Backspace'], ['Cancel', 'Done']);
    for (const labels of layout) {
      const row = document.createElement('div');
      row.className = 'key-row';
      for (const label of labels) {
        const key = document.createElement('button');
        key.type = 'button';
        key.textContent = label;
        if (label === 'Shift' || label === 'Symbols') {
          key.setAttribute('aria-pressed', String(label === 'Shift' ? uppercase : punctuation));
        }
        key.onclick = () => {
          switch (label) {
            case 'Done': return close(true);
            case 'Cancel': return close(false);
            case 'Shift': uppercase = !uppercase; punctuation = false; return render(label);
            case 'Symbols': punctuation = !punctuation; return render(label);
            case 'Backspace': draft = Array.from(draft).slice(0, -1).join(''); break;
            default:
              const value = draft + (label === 'Space' ? ' ' : label);
              if (field.maxLength < 0 || value.length <= field.maxLength) draft = value;
          }
          updatePreview();
        };
        row.append(key);
      }
      rows.append(row);
    }
    const keys = [...rows.querySelectorAll('button')];
    (keys.find(key => key.textContent === focusLabel) ?? keys[0]).focus();
  }

  function open(input) {
    field = input;
    draft = field.value;
    uppercase = punctuation = false;
    dialog = document.createElement('dialog');
    dialog.className = 'account-keyboard';
    dialog.setAttribute('aria-labelledby', 'keyboard-title');
    const title = document.createElement('h2');
    title.id = 'keyboard-title';
    title.textContent = 'Edit ' + (input.labels[0]?.textContent || 'field');
    preview = document.createElement('p');
    preview.setAttribute('aria-label', 'Current edit');
    rows = document.createElement('div');
    dialog.append(title, preview, rows);
    document.body.append(dialog);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(false); });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const keys = rows.querySelectorAll('button');
      const edge = event.shiftKey ? 0 : keys.length - 1;
      if (document.activeElement === keys[edge]) {
        event.preventDefault();
        keys[event.shiftKey ? keys.length - 1 : 0].focus();
      }
    });
    resetPointer();
    dialog.showModal();
    updatePreview();
    render();
  }

  function move(command) {
    const row = document.activeElement.closest('.key-row') ?? rows.firstElementChild;
    const index = Math.max(0, [...row.children].indexOf(document.activeElement));
    if (command === 'up' || command === 'down') {
      const next = command === 'up' ? row.previousElementSibling ?? rows.lastElementChild :
        row.nextElementSibling ?? rows.firstElementChild;
      next.children[Math.min(index, next.children.length - 1)].focus();
    } else if (command === 'left' || command === 'right') {
      row.children[(index + (command === 'left' ? -1 : 1) + row.children.length) % row.children.length].focus();
    } else if (command === 'accept') row.children[index].click();
    else if (command === 'back') close(false);
  }
  return { open, move, get dialog() { return dialog; } };
}

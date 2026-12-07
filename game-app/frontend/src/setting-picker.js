export function openSetting(select, dialog, title, choices) {
  title.textContent = select.labels[0].textContent.replace(select.textContent, '').trim();
  choices.replaceChildren();
  let selected;
  for (const option of select.options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.textContent;
    button.disabled = option.disabled;
    button.setAttribute('aria-pressed', String(option.selected));
    if (option.selected) selected = button;
    button.onclick = () => {
      if (select.value !== option.value) {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      dialog.close();
    };
    choices.append(button);
  }
  dialog.onclose = () => select.focus();
  dialog.showModal();
  selected?.focus();
}

const $ = <T extends HTMLElement>(selector: string) => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing page element: ${selector}`);
  return element;
};

const nameInput = $<HTMLInputElement>('#token-name');
const symbolInput = $<HTMLInputElement>('#token-symbol');
const supplyInput = $<HTMLInputElement>('#token-supply');
const decimalsInput = $<HTMLSelectElement>('#token-decimals');
const formatter = new Intl.NumberFormat('en-US');
let selectedProgram: 'spl' | 'token-2022' = 'spl';

document
  .querySelectorAll<HTMLButtonElement>('[data-program-choice]')
  .forEach((button) => {
    button.addEventListener('click', () => {
      selectedProgram =
        button.dataset.programChoice === 'token-2022' ? 'token-2022' : 'spl';
      document
        .querySelectorAll<HTMLButtonElement>('[data-program-choice]')
        .forEach((item) => {
          item.setAttribute('aria-pressed', String(item === button));
        });
      setText('[data-program-badge]', selectedProgram === 'token-2022' ? '2022' : 'SPL');
      setText(
        '[data-program-fee]',
        `Service fee: from ${selectedProgram === 'token-2022' ? '0.10' : '0.05'} SOL`,
      );
    });
  });

const presetButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-quick-preset]'),
);
presetButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const supply = button.dataset.presetSupply;
    const decimals = button.dataset.presetDecimals;
    if (supply) supplyInput.value = supply;
    if (decimals) decimalsInput.value = decimals;
    presetButtons.forEach((item) => {
      item.setAttribute('aria-pressed', String(item === button));
    });
    updatePreview();
  });
});

const setText = (selector: string, value: string) => {
  document.querySelectorAll(selector).forEach((element) => {
    element.textContent = value;
  });
};

const formError = document.createElement('p');
formError.className = 'form-error';
formError.id = 'studio-error';
formError.setAttribute('role', 'alert');
formError.hidden = true;
$('.studio-footer').before(formError);

function clearError() {
  formError.hidden = true;
  [nameInput, symbolInput, supplyInput].forEach((input) => {
    input.classList.remove('input-error');
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  });
}

function showError(input: HTMLInputElement, message: string) {
  formError.textContent = message;
  formError.hidden = false;
  input.classList.add('input-error');
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', 'studio-error');
  input.focus();
}

function updatePreview() {
  clearError();
  const name = nameInput.value.trim() || 'Your token';
  const symbol = symbolInput.value.trim().toUpperCase() || 'TOKEN';
  const supply = /^\d+$/.test(supplyInput.value)
    ? formatter.format(BigInt(supplyInput.value))
    : '—';
  setText('[data-symbol], [data-preview-symbol]', symbol);
  setText('[data-preview-name], [data-identity-name]', name);
  setText('[data-identity-symbol]', symbol);
  setText('[data-identity-initial]', Array.from(name)[0].toUpperCase());
  setText('[data-preview-supply], [data-supply]', supply);
  setText('[data-preview-decimals]', decimalsInput.value);
  setText('[data-decimals]', `${decimalsInput.value} decimals`);
  const identity = $('#panel-basics .setting-value');
  identity.replaceChildren(document.createTextNode(name + ' '));
  const badge = document.createElement('span');
  badge.textContent = symbol;
  identity.append(badge);
}

[nameInput, symbolInput, supplyInput, decimalsInput].forEach((input) =>
  input.addEventListener('input', updatePreview),
);
symbolInput.addEventListener('change', () => {
  symbolInput.value = symbolInput.value.trim().toUpperCase();
});

document.querySelectorAll<HTMLElement>('[data-start]').forEach((button) => {
  button.addEventListener('click', (event) => {
    event.preventDefault();
    clearError();
    if (!nameInput.value.trim())
      return showError(nameInput, 'Give your token a name to continue.');
    if (new TextEncoder().encode(nameInput.value.trim()).length > 32)
      return showError(
        nameInput,
        'The token name must fit within 32 UTF-8 bytes.',
      );
    if (!/^[a-zA-Z0-9]{1,10}$/.test(symbolInput.value.trim()))
      return showError(
        symbolInput,
        'Use 1–10 letters or numbers for your symbol.',
      );
    if (!/^\d+$/.test(supplyInput.value) || BigInt(supplyInput.value) < 1n)
      return showError(
        supplyInput,
        'Enter a whole-number supply greater than zero.',
      );
    const baseUnits =
      BigInt(supplyInput.value) * 10n ** BigInt(decimalsInput.value);
    if (baseUnits > 18446744073709551615n)
      return showError(
        supplyInput,
        'This supply exceeds the SPL token limit at the selected decimals. Reduce the supply or decimals.',
      );
    updatePreview();
    const params = new URLSearchParams({
      name: nameInput.value.trim(),
      symbol: symbolInput.value.trim().toUpperCase(),
      supply: supplyInput.value,
      decimals: decimalsInput.value,
      program: selectedProgram,
    });
    window.location.assign('/create-token/?' + params.toString());
  });
});

const tabs = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-tab]'),
);
function activateTab(tab: HTMLButtonElement) {
  tabs.forEach((item) => {
    const active = item === tab;
    item.setAttribute('aria-selected', String(active));
    item.tabIndex = active ? 0 : -1;
    $(`#panel-${item.dataset.tab}`).hidden = !active;
  });
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activateTab(tab));
  tab.addEventListener('keydown', (event) => {
    let next: number | undefined;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft')
      next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    activateTab(tabs[next]);
    tabs[next].focus();
  });
});


updatePreview();

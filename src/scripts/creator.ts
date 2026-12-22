import {
  extensions,
  extensionIssues,
  toBaseUnits,
  isPublicAddress,
  U64_MAX,
  DECIMALS_CHOICES,
} from '../lib/creator';
import { calculateServiceFee, getPricingPreview } from '../lib/pricing';

const $ = <T extends HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing creator element: ${selector}`);
  return element;
};
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Issue = { field: string; message: string; step: number };
const form = $<HTMLFormElement>('#creator-form');
const status = $('#creator-status');
const draftKey = 'solana-token-maker:creator:v1';
const reviewDialog = $<HTMLDialogElement>('#review-dialog');
let logoFile: File | null = null;
let logoUrl: string | null = null;
let logoGeneration = 0;
let isRestoring = true;
const value = (name: string) =>
  (
    form.elements.namedItem(name) as Control | RadioNodeList | null
  )?.value?.trim() || '';
const control = (id: string) => $<Control>(`#${id}`);
const is2022 = () => value('program') === 'token2022';
const decimals = () =>
  Number(
    value('decimalsChoice') === 'custom'
      ? value('customDecimals')
      : value('decimalsChoice'),
  );
const checked = (id: string) => $<HTMLInputElement>(`#ext-${id}`).checked;
const selected = () =>
  is2022() ? extensions.filter((extension) => checked(extension.id)) : [];
const text = (selector: string, content: string) =>
  document.querySelectorAll(selector).forEach((element) => {
    element.textContent = content;
  });
const announce = (message: string, error = false) => {
  status.textContent = message;
  if (reviewDialog.open) $('#review-status').textContent = message;
  status.classList.toggle('error-status', error);
};
const byteLength = (content: string) =>
  new TextEncoder().encode(content).length;

function validHttps(content: string) {
  try {
    const url = new URL(content);
    return (
      url.protocol === 'https:' &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
function metadataRows() {
  return Array.from(
    document.querySelectorAll<HTMLElement>('.custom-metadata-row'),
  ).map((row) => ({
    key: row.querySelector<HTMLInputElement>('[data-meta-key]')!.value.trim(),
    value: row
      .querySelector<HTMLInputElement>('[data-meta-value]')!
      .value.trim(),
  }));
}
function validate(step?: number): Issue[] {
  const issues: Issue[] = [];
  const add = (field: string, message: string, scope: number) => {
    if (step === undefined || step === scope)
      issues.push({ field, message, step: scope });
  };
  if (!value('name')) add('name', 'Give your token a name.', 0);
  else if (byteLength(value('name')) > 32)
    add(
      'name',
      'Token names must fit within 32 UTF-8 bytes. Emoji and some characters use more than one byte.',
      0,
    );
  if (!/^[a-zA-Z0-9]{1,10}$/.test(value('symbol')))
    add('symbol', 'Use 1–10 letters or numbers for the symbol.', 0);
  const custom = value('decimalsChoice') === 'custom';
  if (
    custom &&
    (!/^\d+$/.test(value('customDecimals')) ||
      decimals() < 0 ||
      decimals() > 255)
  )
    add('customDecimals', 'Decimals must be a whole number from 0 to 255.', 0);
  else if (toBaseUnits(value('supply'), decimals()) === null)
    add(
      'supply',
      'Enter a non-negative token amount that fits the selected precision and the SPL 64-bit supply limit. Do not use commas or scientific notation.',
      0,
    );
  if (
    value('recipientMode') === 'custom' &&
    !isPublicAddress(value('recipientAddress'))
  )
    add(
      'recipientAddress',
      'Enter a valid 32-byte Solana public address for the recipient.',
      0,
    );
  for (const field of ['website', 'twitter', 'telegram', 'discord'])
    if (value(field) && !validHttps(value(field)))
      add(
        field,
        'Use a complete HTTPS link without embedded login credentials.',
        1,
      );
  const uri = value('metadataUri');
  if (uri && !validHttps(uri) && !/^(ipfs|ar):\/\/[^\s]+$/.test(uri))
    add('metadataUri', 'Use an HTTPS, ipfs://, or ar:// metadata URI.', 1);
  if (byteLength(uri) > 200)
    add('metadataUri', 'Keep the metadata URI within 200 UTF-8 bytes.', 1);
  const pairs = metadataRows();
  if (pairs.some((pair) => !pair.key || !pair.value))
    add(
      'add-metadata',
      'Complete the key and value of each custom field, or remove the empty row.',
      1,
    );
  if (new Set(pairs.map((pair) => pair.key)).size !== pairs.length)
    add('add-metadata', 'Custom metadata keys must be unique.', 1);
  if (
    pairs.some((pair) =>
      ['name', 'symbol', 'uri', 'image', 'description'].includes(
        pair.key.toLowerCase(),
      ),
    )
  )
    add(
      'add-metadata',
      'Custom keys cannot replace name, symbol, uri, image, or description.',
      1,
    );
  for (const name of ['mint', 'freeze', 'update'])
    if (
      value(`${name}Authority`) === 'custom' &&
      !isPublicAddress(value(`${name}Address`))
    )
      add(
        `${name}Address`,
        'Assign this authority to a valid Solana public address.',
        2,
      );
  for (const extension of selected()) {
    for (const field of extension.fields || []) {
      const content = value(field.id);
      if (field.required && !content) {
        add(field.id, `${field.label} is required for ${extension.name}.`, 2);
        continue;
      }
      if (field.address && content && !isPublicAddress(content))
        add(
          field.id,
          'Use a valid Solana public address, or leave optional wallet fields blank.',
          2,
        );
      if (field.type === 'number') {
        const number = Number(content);
        if (
          !content ||
          !Number.isFinite(number) ||
          (field.min !== undefined && number < Number(field.min)) ||
          (field.max !== undefined && number > Number(field.max))
        )
          add(
            field.id,
            `Enter a valid ${field.label.toLowerCase()}${field.min !== undefined ? ` from ${field.min}` : ''}${field.max !== undefined ? ` to ${field.max}` : ''}.`,
            2,
          );
        else if (
          ['feePercent', 'interestRate'].includes(field.id) &&
          !/^-?\d+(?:\.\d{1,2})?$/.test(content)
        )
          add(field.id, 'Use no more than two decimal places.', 2);
      }
    }
    if (
      extension.id === 'transferFee' &&
      toBaseUnits(value('maxFee'), decimals()) === null
    )
      add(
        'maxFee',
        'The maximum fee must fit your token’s precision and the unsigned 64-bit amount limit.',
        2,
      );
    if (
      extension.id === 'tokenGroup' &&
      (!/^\d+$/.test(value('groupSize')) ||
        value('groupSize').length > 20 ||
        BigInt(value('groupSize') || '0') < 1n ||
        BigInt(value('groupSize') || '0') > U64_MAX)
    )
      add(
        'groupSize',
        'Use a positive whole number within the unsigned 64-bit limit.',
        2,
      );
  }
  for (const message of extensionIssues(
    selected().map((extension) => extension.id),
    value('freezeAuthority'),
    value('metadataMode'),
  ))
    add('advanced-settings', message, 2);
  return issues;
}

function clearErrors() {
  document
    .querySelectorAll('.inline-creator-error')
    .forEach((error) => error.remove());
  document
    .querySelectorAll<HTMLElement>('[aria-invalid=true]')
    .forEach((field) => {
      field.removeAttribute('aria-invalid');
      field.classList.remove('invalid-field');
      const describedBy = field
        .getAttribute('aria-describedby')
        ?.split(' ')
        .filter((id) => !id.endsWith('-creator-error'))
        .join(' ');
      if (describedBy) field.setAttribute('aria-describedby', describedBy);
      else field.removeAttribute('aria-describedby');
    });
  $('#creator-errors').hidden = true;
}
function openParents(element: HTMLElement) {
  if (element.closest<HTMLElement>('[data-extension]')?.hidden) {
    $<HTMLInputElement>('#extensionSearch').value = '';
    document
      .querySelectorAll<HTMLElement>('[data-extension], [data-extension-group]')
      .forEach((item) => {
        item.hidden = false;
      });
    $('#extension-empty').hidden = true;
  }
  let parent = element.parentElement;
  while (parent) {
    if (parent instanceof HTMLDetailsElement) parent.open = true;
    parent = parent.parentElement;
  }
  if (element instanceof HTMLDetailsElement) element.open = true;
}
function focusIssue(issue: Issue) {
  focusSection(issue.step, false);
  const target = $<HTMLElement>(`#${issue.field}`);
  openParents(target);
  if (target instanceof HTMLDetailsElement)
    target.querySelector<HTMLElement>('summary')?.focus();
  else target.focus();
  target.scrollIntoView({
    block: 'center',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
  });
}
function displayErrors(issues: Issue[]) {
  clearErrors();
  if (!issues.length) return;
  const panel = $('#creator-errors');
  const list = $<HTMLUListElement>('#creator-errors ul');
  list.replaceChildren();
  issues.forEach((issue) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = issue.message;
    button.addEventListener('click', () => focusIssue(issue));
    li.append(button);
    list.append(li);
    const field = document.getElementById(issue.field);
    if (
      field instanceof HTMLInputElement ||
      field instanceof HTMLSelectElement ||
      field instanceof HTMLTextAreaElement
    ) {
      if (field.hasAttribute('aria-invalid')) return;
      const error = document.createElement('p');
      error.id = `${issue.field}-creator-error`;
      error.className = 'field-error inline-creator-error';
      error.textContent = issue.message;
      field.after(error);
      field.classList.add('invalid-field');
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute(
        'aria-describedby',
        [field.getAttribute('aria-describedby'), error.id]
          .filter(Boolean)
          .join(' '),
      );
    }
  });
  panel.hidden = false;
  focusSection(issues[0].step, false);
  openParents($(`#${issues[0].field}`));
  panel.focus();
  panel.scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
  });
}

function authorityLabel(name: string) {
  const mode = value(`${name}Authority`);
  return mode === 'retain'
    ? 'Kept with your wallet'
    : mode === 'custom'
      ? value(`${name}Address`) || 'Custom address required'
      : name === 'update'
        ? 'Immutable metadata record'
        : 'Removed after mint';
}
function update() {
  const program2022 = is2022();
  const fee = calculateServiceFee({
    program: program2022 ? 'token2022' : 'spl',
    revokeMint: value('mintAuthority') === 'revoke',
    revokeFreeze: value('freezeAuthority') === 'revoke',
    revokeUpdate: value('updateAuthority') === 'revoke',
    extensionCount: selected().length,
  });
  const estTotal = (fee.totalServiceFeeSol + fee.estimatedNetworkRentSol).toFixed(2);
  text('[data-service-fee]', fee.totalServiceFee);
  text(
    '[data-price-expression]',
    `${fee.totalServiceFee} SOL service (~${estTotal} SOL est. w/ rent)`,
  );
  $<HTMLFieldSetElement>('#extensions-fieldset').disabled = !program2022;
  $('#standard-notice').hidden = program2022;
  $('#token2022-notice').hidden = !program2022;
  const metadataOption = $<HTMLOptionElement>('[data-token2022-option]');
  metadataOption.disabled = !program2022;
  if (!program2022 && value('metadataMode') === 'onmint') {
    control('metadataMode').value = 'json';
    if (!isRestoring)
      announce(
        'On-mint metadata uses Token-2022. The metadata layout has been changed to off-chain JSON.',
      );
  }
  $('#custom-decimals-field').hidden = value('decimalsChoice') !== 'custom';
  $('#recipient-address-field').hidden = value('recipientMode') !== 'custom';
  for (const name of ['mint', 'freeze', 'update']) {
    const mode = value(`${name}Authority`);
    $(`#${name}-address-field`).hidden = mode !== 'custom';
    const state = $(`[data-authority-state=${name}]`);
    state.textContent =
      mode === 'revoke'
        ? name === 'update'
          ? 'Immutable'
          : 'Remove after mint'
        : mode === 'custom'
          ? 'Custom authority'
          : 'Retained';
    state.classList.toggle('retained', mode !== 'revoke');
    const explanation = $(`[data-authority-explanation=${name}]`);
    explanation.classList.toggle('is-removed', mode === 'revoke');
    explanation.querySelector('p')!.textContent =
      mode === 'revoke'
        ? explanation.dataset.revoked!
        : mode === 'custom'
          ? 'This permission will belong to the public address you assign. That authority may need to sign future operations.'
          : explanation.dataset.retained!;
  }
  extensions.forEach((extension) => {
    const fields = document.querySelector<HTMLFieldSetElement>(
      `[data-extension-fields=${extension.id}]`,
    );
    if (fields) {
      fields.hidden = !checked(extension.id);
      fields.disabled = !checked(extension.id) || !program2022;
    }
  });
  const name = value('name') || 'Your token';
  const symbol = value('symbol').toUpperCase() || 'TOKEN';
  text('[data-summary-name]', name);
  text('[data-summary-symbol]', symbol);
  text('[data-summary-initial]', Array.from(name)[0].toUpperCase());
  $('#summary-description').textContent =
    value('description') || 'Your project starts here.';
  $('#description-count').textContent =
    `${value('description').length.toLocaleString('en-US')} / 1,000`;
  text('[data-summary-program]', program2022 ? 'Token-2022' : 'Standard SPL');
  text('[data-summary-supply]', formatSupply(value('supply')));
  text(
    '[data-summary-decimals]',
    Number.isInteger(decimals()) && decimals() >= 0 && decimals() <= 255
      ? String(decimals())
      : 'Check precision',
  );
  text('[data-summary-mint]', authorityLabel('mint'));
  text('[data-summary-freeze]', authorityLabel('freeze'));
  text(
    '[data-summary-network]',
    value('network') === 'mainnet' ? 'Mainnet preview' : 'Devnet preview',
  );
  const active = selected();
  text(
    '[data-summary-extension-count], [data-extension-count]',
    `${active.length} selected`,
  );
  const list = $('#summary-extension-list');
  list.replaceChildren();
  if (!active.length) {
    const li = document.createElement('li');
    li.className = 'summary-empty';
    li.textContent = program2022
      ? 'No optional extensions selected.'
      : 'Standard SPL uses the core token settings.';
    list.append(li);
  }
  active.forEach((extension) => {
    const li = document.createElement('li');
    li.textContent = extension.name;
    list.append(li);
  });
  const conflicts = extensionIssues(
    active.map((extension) => extension.id),
    value('freezeAuthority'),
    value('metadataMode'),
  );
  $('#summary-compatibility').hidden = !conflicts.length;
  $('#summary-compatibility-text').textContent = conflicts.length
    ? conflicts[0] +
      (conflicts.length > 1
        ? ` Plus ${conflicts.length - 1} more combination to review.`
        : '')
    : '';
  const precision = decimals();
  $('#precision-example').textContent =
    Number.isInteger(precision) && precision >= 0 && precision <= 255
      ? `1 token = ${precision <= 18 ? (10n ** BigInt(precision)).toLocaleString('en-US') : `10^${precision}`} base units. Decimals do not set a price.`
      : 'Choose a valid decimal precision.';
}
function formatSupply(content: string) {
  if (!/^\d+(?:\.\d+)?$/.test(content) || content.length > 280)
    return 'Check supply';
  const [whole, fraction] = content.split('.');
  return (
    BigInt(whole).toLocaleString('en-US') + (fraction ? `.${fraction}` : '')
  );
}

function configuration() {
  const authority = (name: string) => ({
    mode: value(`${name}Authority`),
    address:
      value(`${name}Authority`) === 'custom' ? value(`${name}Address`) : null,
  });
  const automatic = is2022()
    ? ['ImmutableOwner (recipient associated token account)']
    : [];
  if (is2022() && value('metadataMode') === 'onmint')
    automatic.push('MetadataPointer (self)', 'TokenMetadata');
  if (selected().some((extension) => extension.id === 'tokenGroup'))
    automatic.push('GroupPointer (self)', 'TokenGroup');
  if (selected().some((extension) => extension.id === 'groupMember'))
    automatic.push('GroupMemberPointer (self)', 'TokenGroupMember');
  if (selected().some((extension) => extension.id === 'transferFee'))
    automatic.push('TransferFeeAmount (recipient account)');
  if (selected().some((extension) => extension.id === 'nonTransferable'))
    automatic.push('NonTransferableAccount (recipient account)');
  if (selected().some((extension) => extension.id === 'transferHook'))
    automatic.push('TransferHookAccount (recipient account)');
  if (selected().some((extension) => extension.id === 'pausable'))
    automatic.push('PausableAccount (recipient account)');
  if (selected().some((extension) => extension.id === 'confidential'))
    automatic.push(
      'ConfidentialTransferAccount (requires separate account configuration)',
    );
  if (selected().some((extension) => extension.id === 'confidentialFee'))
    automatic.push('ConfidentialTransferFeeAmount (recipient account)');
  return {
    schemaVersion: 1,
    mode: 'frontend-configuration-preview',
    network: value('network'),
    program: value('program'),
    token: {
      name: value('name'),
      symbol: value('symbol').toUpperCase(),
      initialSupply: value('supply'),
      decimals: decimals(),
      baseUnits: toBaseUnits(value('supply'), decimals())?.toString() ?? null,
    },
    recipient: {
      mode: value('recipientMode'),
      address:
        value('recipientMode') === 'custom' ? value('recipientAddress') : null,
    },
    metadata: {
      layout: value('metadataMode'),
      description: value('description'),
      uri: value('metadataUri') || null,
      links: Object.fromEntries(
        ['website', 'twitter', 'telegram', 'discord']
          .filter((key) => value(key))
          .map((key) => [key, value(key)]),
      ),
      custom: metadataRows(),
      logo: logoFile
        ? {
            name: logoFile.name,
            type: logoFile.type,
            size: logoFile.size,
            requiresUpload: true,
          }
        : null,
    },
    authorities: {
      mint: authority('mint'),
      freeze: authority('freeze'),
      update: authority('update'),
    },
    extensions: selected().map((extension) => ({
      id: extension.id,
      name: extension.name,
      scope: extension.scope,
      settings: Object.fromEntries(
        (extension.fields || []).map((field) => [
          field.id,
          value(field.id) ||
            (field.address ? 'connected-wallet-at-integration' : null),
        ]),
      ),
    })),
    automaticExtensions: automatic,
    costs: getPricingPreview(is2022() ? 'token2022' : 'spl'),
    limitations: [
      'The published service fee is shown for reference. Network fees, account balances, and the final total are not estimated. No wallet is connected, files uploaded, payment collected, or token created.',
      'Addresses, deployed programs, extension availability, metadata contents, signers, and venue compatibility need verification at integration.',
    ],
  };
}

function reviewBlock(title: string, step: number, rows: [string, string][]) {
  const block = document.createElement('section');
  block.className = 'review-block';
  const heading = document.createElement('div');
  heading.className = 'review-block-heading';
  const h3 = document.createElement('h3');
  h3.textContent = title;
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.textContent = 'Edit';
  edit.addEventListener('click', () => focusSection(step));
  heading.append(h3, edit);
  block.append(heading);
  const dl = document.createElement('dl');
  rows.forEach(([label, content]) => {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = content;
    row.append(dt, dd);
    dl.append(row);
  });
  block.append(dl);
  return block;
}
function renderReview() {
  const config = configuration();
  const content = $('#review-content');
  content.replaceChildren();
  const fee = calculateServiceFee({
    program: is2022() ? 'token2022' : 'spl',
    revokeMint: value('mintAuthority') === 'revoke',
    revokeFreeze: value('freezeAuthority') === 'revoke',
    revokeUpdate: value('updateAuthority') === 'revoke',
    extensionCount: config.extensions.length,
  });
  const estTotal = (fee.totalServiceFeeSol + fee.estimatedNetworkRentSol)
    .toFixed(3)
    .replace(/0+$/, '')
    .replace(/\.$/, '');
  const priceRows: [string, string][] = [
    ...fee.items.map((item): [string, string] => [item.label, `${item.amountFormatted} SOL`]),
    ['Service fee subtotal', `${fee.totalServiceFee} SOL`],
    ['Solana network & rent (est.)', `~${fee.estimatedNetworkRentSol.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')} SOL`],
    ['Estimated total', `~${estTotal} SOL`],
  ];
  content.append(reviewBlock('Price breakdown', 0, priceRows));
  content.firstElementChild?.classList.add('review-pricing');
  content.append(
    reviewBlock('Token & supply', 0, [
      ['Token name', config.token.name],
      ['Symbol', config.token.symbol],
      ['Standard', is2022() ? 'Token-2022' : 'Standard SPL'],
      ['Initial supply', formatSupply(config.token.initialSupply)],
      ['Decimals', String(config.token.decimals)],
      ['Raw base units', config.token.baseUnits || 'Invalid amount'],
      [
        'Recipient',
        config.recipient.address || 'Your connected wallet at integration',
      ],
    ]),
  );
  content.append(
    reviewBlock('Identity & metadata', 1, [
      ['Description', config.metadata.description || 'Not provided'],
      [
        'Logo',
        config.metadata.logo
          ? `${config.metadata.logo.name} · local file, upload pending`
          : 'No logo selected',
      ],
      [
        'Metadata layout',
        config.metadata.layout === 'onmint'
          ? 'On-mint token metadata + off-chain URI'
          : 'Metadata record + off-chain JSON',
      ],
      [
        'Metadata URI',
        config.metadata.uri || 'To be generated and uploaded at integration',
      ],
      ...Object.entries(config.metadata.links).map(
        ([key, val]): [string, string] => [key, val],
      ),
    ] as [string, string][]),
  );
  const metadataBlock = content.lastElementChild!;
  // Custom fields stay separate from standard metadata, with no key substitution.
  if (config.metadata.custom.length) {
    const dl = metadataBlock.querySelector('dl')!;
    config.metadata.custom.forEach((pair) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = `Custom: ${pair.key}`;
      dd.textContent = pair.value;
      row.append(dt, dd);
      dl.append(row);
    });
  }
  content.append(
    reviewBlock('Authorities', 2, [
      ['Mint authority', authorityLabel('mint')],
      ['Freeze authority', authorityLabel('freeze')],
      ['Metadata update authority', authorityLabel('update')],
    ]),
  );
  const extensionBlock = reviewBlock('Advanced configuration', 2, [
    [
      'Network',
      config.network === 'mainnet'
        ? 'Mainnet (preview only)'
        : 'Devnet (preview only)',
    ],
    ['Optional settings', String(config.extensions.length)],
    [
      'Automatic account / metadata state',
      config.automaticExtensions.join('\n') || 'No Token-2022 extensions',
    ],
  ]);
  config.extensions.forEach((extension) => {
    const item = document.createElement('article');
    item.className = 'review-extension';
    const h4 = document.createElement('h4');
    h4.textContent = extension.name;
    const scope = document.createElement('p');
    scope.textContent = `Applies to: ${extension.scope.toLowerCase()}`;
    item.append(h4, scope);
    const dl = document.createElement('dl');
    const definition = extensions.find(
      (candidate) => candidate.id === extension.id,
    )!;
    Object.entries(extension.settings).forEach(([key, val]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent =
        definition.fields?.find((field) => field.id === key)?.label || key;
      dd.textContent =
        val === 'connected-wallet-at-integration'
          ? 'Your connected wallet at integration'
          : val || 'Not configured';
      row.append(dt, dd);
      dl.append(row);
    });
    item.append(dl);
    extensionBlock.append(item);
  });
  content.append(extensionBlock);
  const notes = [
    'Wallets and exchanges decide which standards, extensions, and metadata they support. Creating a token does not create liquidity or an exchange listing.',
  ];
  if (value('mintAuthority') === 'revoke')
    notes.push(
      'Mint authority will be removed after the initial mint. Future minting would be impossible.',
    );
  if (value('updateAuthority') === 'revoke')
    notes.push(
      'The metadata record will be immutable. A hosted JSON file or image can still change at its URL.',
    );
  if (toBaseUnits(value('supply'), decimals()) === 0n)
    notes.push(
      'The initial supply is zero.' +
        (value('mintAuthority') === 'revoke'
          ? ' Removing mint authority would leave this token permanently without supply.'
          : ' Minting later will require the retained mint authority.'),
    );
  if (selected().some((extension) => extension.id === 'defaultFrozen'))
    notes.push(
      'New accounts start frozen. The receiving account must be thawed before the initial supply is minted.',
    );
  if (selected().some((extension) => extension.id === 'permanentDelegate'))
    notes.push(
      'The permanent delegate can transfer or burn tokens from holders’ accounts. This is a significant issuer capability.',
    );
  if (
    selected().some((extension) =>
      ['interestBearing', 'scaledUi'].includes(extension.id),
    )
  )
    notes.push(
      'Display adjustments do not create new tokens, increase raw supply, or guarantee investment returns.',
    );
  if (selected().some((extension) => extension.id.startsWith('confidential')))
    notes.push(
      'Confidential settings require dedicated proof and account integration. Participant addresses remain public, and auditor viewing rights must be understood.',
    );
  if (logoFile)
    notes.push(
      'The selected logo is only in memory. Exporting a configuration or saving a draft does not upload or embed the image.',
    );
  if (value('metadataUri'))
    notes.push(
      'The supplied metadata URI is not fetched in this preview. Its content may differ from the local identity fields.',
    );
  if (config.automaticExtensions.length)
    notes.push(
      'Automatic extension entries describe planned state. Exact initialization, account scope, and support are checked at integration.',
    );
  const list = $('#review-notes');
  list.replaceChildren();
  notes.forEach((note) => {
    const li = document.createElement('li');
    li.textContent = note;
    list.append(li);
  });
}

function focusSection(section: number, shouldFocus = true) {
  if (reviewDialog.open) reviewDialog.close();
  if (!shouldFocus) return;
  const target = $<HTMLElement>(`#creator-section-${section}`);
  openParents(target);
  const heading = target.querySelector<HTMLElement>('h2') || target;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  target.scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
  });
}
function requestReview() {
  const issues = validate();
  if (issues.length) {
    displayErrors(issues);
    return;
  }
  clearErrors();
  renderReview();
  $('#review-status').textContent = '';
  reviewDialog.showModal();
  $('.review-dialog-content').scrollTop = 0;
}
function exportConfiguration() {
  const issues = validate();
  if (issues.length) {
    displayErrors(issues);
    return;
  }
  const blob = new Blob([JSON.stringify(configuration(), null, 2) + '\n'], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${value('symbol').toLowerCase()}-token-configuration.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  announce(
    'Configuration exported. No token was created and no transaction was sent.',
  );
}

function addMetadataRow(key = '', content = '') {
  const rows = metadataRows();
  if (rows.length >= 10) {
    announce('You can add up to 10 custom metadata fields.', true);
    return;
  }
  const fragment = $<HTMLTemplateElement>(
    '#metadata-row-template',
  ).content.cloneNode(true) as DocumentFragment;
  const row = fragment.querySelector<HTMLElement>('.custom-metadata-row')!;
  row.querySelector<HTMLInputElement>('[data-meta-key]')!.value = key;
  row.querySelector<HTMLInputElement>('[data-meta-value]')!.value = content;
  row.querySelector('button')!.addEventListener('click', () => {
    row.remove();
    clearErrors();
    update();
  });
  $('#custom-metadata-list').append(fragment);
}
$('#add-metadata').addEventListener('click', () => {
  addMetadataRow();
  const inputs = document.querySelectorAll<HTMLInputElement>('[data-meta-key]');
  inputs[inputs.length - 1]?.focus();
});

function saveDraft() {
  const fields: Record<string, string | boolean> = {};
  Array.from(form.elements).forEach((element) => {
    if (
      !(
        element instanceof HTMLInputElement ||
        element instanceof HTMLSelectElement ||
        element instanceof HTMLTextAreaElement
      ) ||
      !element.name ||
      element.type === 'file'
    )
      return;
    if (element instanceof HTMLInputElement && element.type === 'radio') {
      if (element.checked) fields[element.name] = element.value;
    } else
      fields[element.name] =
        element instanceof HTMLInputElement && element.type === 'checkbox'
          ? element.checked
          : element.value;
  });
  try {
    localStorage.setItem(
      draftKey,
      JSON.stringify({
        version: 1,
        fields,
        metadata: metadataRows(),
        logoName: logoFile?.name || null,
      }),
    );
    announce(
      'Draft saved on this device.' +
        (logoFile
          ? ' Re-add your logo after a reload; files are not saved.'
          : ''),
    );
  } catch {
    announce(
      'This browser could not save the draft. You can still review and export the configuration.',
      true,
    );
  }
}
function restoreDraft() {
  try {
    const raw = localStorage.getItem(draftKey);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (
      draft?.version !== 1 ||
      !draft.fields ||
      typeof draft.fields !== 'object' ||
      Array.isArray(draft.fields)
    )
      return;
    Array.from(form.elements).forEach((element) => {
      if (
        !(
          element instanceof HTMLInputElement ||
          element instanceof HTMLSelectElement ||
          element instanceof HTMLTextAreaElement
        ) ||
        !element.name ||
        element.type === 'file'
      )
        return;
      const stored = draft.fields[element.name];
      if (element instanceof HTMLInputElement && element.type === 'checkbox') {
        if (typeof stored === 'boolean') element.checked = stored;
      } else if (
        element instanceof HTMLInputElement &&
        element.type === 'radio'
      )
        element.checked = stored === element.value;
      else if (typeof stored === 'string' && stored.length <= 1000) {
        if (element instanceof HTMLSelectElement) {
          if (
            Array.from(element.options).some(
              (option) => option.value === stored,
            )
          )
            element.value = stored;
        } else
          element.value =
            element.maxLength >= 0
              ? stored.slice(0, element.maxLength)
              : stored;
      }
    });
    if (!['spl', 'token2022'].includes(value('program')))
      $<HTMLInputElement>('[name=program][value=spl]').checked = true;
    if (Array.isArray(draft.metadata))
      draft.metadata.slice(0, 10).forEach((pair: unknown) => {
        if (
          pair &&
          typeof pair === 'object' &&
          'key' in pair &&
          'value' in pair &&
          typeof pair.key === 'string' &&
          typeof pair.value === 'string'
        )
          addMetadataRow(pair.key.slice(0, 64), pair.value.slice(0, 256));
      });
    announce(
      'Saved draft restored.' +
        (draft.logoName
          ? ' Re-add the image file to restore its logo preview.'
          : ''),
    );
  } catch {
    announce(
      'The saved draft could not be read. You can start a new configuration.',
      true,
    );
  }
}
function prefillFromHomepage() {
  const params = new URLSearchParams(location.search);
  for (const key of ['name', 'symbol', 'supply']) {
    const content = params.get(key);
    if (content !== null)
      control(key).value = content.slice(
        0,
        key === 'name' ? 32 : key === 'symbol' ? 10 : 280,
      );
  }
  const decimal = params.get('decimals');
  if (decimal !== null && /^\d+$/.test(decimal) && Number(decimal) <= 255) {
    control('decimalsChoice').value = DECIMALS_CHOICES.includes(Number(decimal))
      ? decimal
      : 'custom';
    control('customDecimals').value = decimal;
  }
  const programParam = params.get('program');
  if (programParam === 'token-2022' || programParam === 'token2022') {
    $<HTMLInputElement>('[name=program][value=token2022]').checked = true;
  } else if (programParam === 'spl') {
    $<HTMLInputElement>('[name=program][value=spl]').checked = true;
  }
  if (
    ['name', 'symbol', 'supply', 'decimals', 'program'].some((key) =>
      params.has(key),
    )
  ) {
    history.replaceState(null, '', location.pathname);
    announce(
      'Token details carried over from the homepage. Review the remaining settings.',
    );
  }
}

async function selectLogo(file: File) {
  const error = $('#logo-error');
  error.hidden = true;
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size === 0 ||
    file.size > 2 * 1024 * 1024
  ) {
    error.textContent =
      'Choose a PNG, JPEG, or WebP image up to 2 MB. No file has been uploaded.';
    error.hidden = false;
    return;
  }
  const generation = ++logoGeneration;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    if (generation !== logoGeneration) {
      URL.revokeObjectURL(url);
      return;
    }
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    logoFile = file;
    logoUrl = url;
    for (const id of ['upload-preview', 'summary-image']) {
      const preview = $<HTMLImageElement>(`#${id}`);
      preview.src = url;
      preview.hidden = false;
    }
    $('.logo-placeholder').hidden = true;
    $('[data-summary-initial]').hidden = true;
    $('#logo-label').textContent = file.name;
    $('#remove-logo').hidden = false;
  } catch {
    URL.revokeObjectURL(url);
    if (generation === logoGeneration) {
      error.textContent =
        'This image could not be decoded. Choose a different image.';
      error.hidden = false;
    }
  }
}
function clearLogo() {
  logoGeneration++;
  if (logoUrl) URL.revokeObjectURL(logoUrl);
  logoUrl = null;
  logoFile = null;
  $<HTMLInputElement>('#logo').value = '';
  for (const id of ['upload-preview', 'summary-image']) {
    const image = $<HTMLImageElement>(`#${id}`);
    image.hidden = true;
    image.removeAttribute('src');
  }
  $('.logo-placeholder').hidden = false;
  $('[data-summary-initial]').hidden = false;
  $('#logo-label').textContent = 'Choose a token logo';
  $('#remove-logo').hidden = true;
  $('#logo-error').hidden = true;
}
$<HTMLInputElement>('#logo').addEventListener('change', (event) => {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (file) void selectLogo(file);
});
const dropzone = $('#logo-dropzone');
for (const name of ['dragenter', 'dragover'])
  dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.add('dragover');
  });
for (const name of ['dragleave', 'drop'])
  dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.remove('dragover');
  });
dropzone.addEventListener('drop', (event) => {
  const file = event.dataTransfer?.files[0];
  if (file) void selectLogo(file);
});
$('#remove-logo').addEventListener('click', clearLogo);
window.addEventListener('pagehide', () => {
  if (logoUrl) URL.revokeObjectURL(logoUrl);
});

$('#export-configuration').addEventListener('click', exportConfiguration);
$('#review-configuration').addEventListener('click', requestReview);
document
  .querySelectorAll('[data-save]')
  .forEach((button) => button.addEventListener('click', saveDraft));
document
  .querySelectorAll<HTMLButtonElement>('[data-supply-preset]')
  .forEach((button) =>
    button.addEventListener('click', () => {
      control('supply').value = button.dataset.supplyPreset!;
      clearErrors();
      update();
    }),
  );
document
  .querySelectorAll<HTMLButtonElement>('[data-authority-preset]')
  .forEach((button) =>
    button.addEventListener('click', () => {
      control('mintAuthority').value =
        button.dataset.authorityPreset === 'fixed' ? 'revoke' : 'retain';
      control('freezeAuthority').value = 'revoke';
      update();
      announce(
        button.dataset.authorityPreset === 'fixed'
          ? 'Fixed-supply preset selected: mint and freeze authorities removed after the initial mint.'
          : 'Rewards preset selected: mint authority retained; freeze authority removed.',
      );
    }),
  );
$('#switch-standard').addEventListener('click', () => {
  $<HTMLInputElement>('[name=program][value=token2022]').checked = true;
  update();
  announce('Token-2022 selected. You can now configure advanced settings.');
});
form.addEventListener('input', (event) => {
  const target = event.target as HTMLElement;
  if (target.id === 'extensionSearch') return;
  if (target.hasAttribute('aria-invalid')) {
    target.removeAttribute('aria-invalid');
    target.classList.remove('invalid-field');
    const error = document.getElementById(`${target.id}-creator-error`);
    error?.remove();
    const described = target
      .getAttribute('aria-describedby')
      ?.split(' ')
      .filter((id) => !id.endsWith('-creator-error'))
      .join(' ');
    if (described) target.setAttribute('aria-describedby', described);
    else target.removeAttribute('aria-describedby');
  }
  update();
});
form.addEventListener('change', () => {
  update();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  requestReview();
});
control('symbol').addEventListener('change', () => {
  control('symbol').value = value('symbol').toUpperCase();
  update();
});
$('#extensionSearch').addEventListener('input', () => {
  const query = $<HTMLInputElement>('#extensionSearch')
    .value.trim()
    .toLowerCase();
  let count = 0;
  document
    .querySelectorAll<HTMLElement>('[data-extension]')
    .forEach((option) => {
      option.hidden = !option.dataset.search!.includes(query);
      if (!option.hidden) count++;
    });
  document
    .querySelectorAll<HTMLDetailsElement>('[data-extension-group]')
    .forEach((group) => {
      group.hidden = !Array.from(
        group.querySelectorAll<HTMLElement>('[data-extension]'),
      ).some((option) => !option.hidden);
      if (query && !group.hidden) group.open = true;
    });
  $('#extension-empty').hidden = count > 0;
});
$('#toggle-preview').addEventListener('click', () => {
  const button = $('#toggle-preview');
  const open = button.getAttribute('aria-expanded') !== 'true';
  button.setAttribute('aria-expanded', String(open));
  $('#token-preview').dataset.mobileOpen = String(open);
  button.querySelector('span')!.textContent = open
    ? 'Hide live token preview'
    : 'Show live token preview';
});
const resetDialog = $<HTMLDialogElement>('#reset-dialog');
document
  .querySelectorAll('[data-reset]')
  .forEach((button) =>
    button.addEventListener('click', () => resetDialog.showModal()),
  );
$('#confirm-reset').addEventListener('click', () => {
  form.reset();
  document
    .querySelectorAll<HTMLElement>('[data-extension]')
    .forEach((option) => {
      option.hidden = false;
    });
  document
    .querySelectorAll<HTMLDetailsElement>('[data-extension-group]')
    .forEach((group) => {
      group.hidden = false;
      group.open = false;
    });
  $('#extension-empty').hidden = true;
  $('#custom-metadata-list').replaceChildren();
  clearLogo();
  clearErrors();
  try {
    localStorage.removeItem(draftKey);
  } catch {}
  document
    .querySelectorAll<HTMLDetailsElement>('#creator-form details')
    .forEach((details) => {
      details.open = false;
    });
  if (reviewDialog.open) reviewDialog.close();
  resetDialog.close();
  update();
  focusSection(0);
  announce('Configuration reset. Your previous saved draft was cleared.');
});
document
  .querySelectorAll<HTMLButtonElement>('.close-dialog')
  .forEach((button) =>
    button.addEventListener('click', () => button.closest('dialog')?.close()),
  );
document.querySelectorAll<HTMLDialogElement>('dialog').forEach((dialog) =>
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close();
  }),
);

restoreDraft();
prefillFromHomepage();
isRestoring = false;
update();

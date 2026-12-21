export type ExtensionField = {
  id: string;
  label: string;
  type?: 'text' | 'number' | 'select';
  value?: string;
  placeholder?: string;
  help?: string;
  options?: [string, string][];
  address?: boolean;
  required?: boolean;
  min?: string;
  max?: string;
  step?: string;
};
export type Extension = {
  id: string;
  name: string;
  summary: string;
  consequence: string;
  scope: 'Mint' | 'Recipient account';
  fields?: ExtensionField[];
  source: string;
};
export type ExtensionGroup = {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  items: Extension[];
};
const address = (
  id: string,
  label: string,
  required = false,
): ExtensionField => ({
  id,
  label,
  address: true,
  required,
  placeholder: required
    ? 'Solana public address'
    : 'Use my wallet when connected',
  help: required
    ? 'A public address only. Never enter a private key.'
    : 'Leave blank to use your connected wallet at integration.',
});
export const extensionGroups: ExtensionGroup[] = [
  {
    id: 'transfers',
    title: 'Transfer rules',
    subtitle: 'How your token moves between holders.',
    icon: 'sliders',
    items: [
      {
        id: 'transferFee',
        name: 'Transfer fees',
        summary: 'Withhold a percentage of each transfer, up to a maximum.',
        consequence:
          'Fees are withheld in destination token accounts and collected by the withdrawal authority. They are not automatically paid into a wallet on every transfer.',
        scope: 'Mint',
        source: 'transfer-fees',
        fields: [
          {
            id: 'feePercent',
            label: 'Transfer fee (%)',
            type: 'number',
            value: '1',
            min: '0',
            max: '100',
            step: '0.01',
            help: 'For example, 1 means 1%. Maximum precision: two decimal places.',
          },
          {
            id: 'maxFee',
            label: 'Maximum fee (tokens)',
            value: '100',
            help: 'A cap per transfer, denominated in your token, not SOL.',
          },
          address('feeAuthority', 'Fee configuration authority'),
          address('withdrawAuthority', 'Fee withdrawal authority'),
        ],
      },
      {
        id: 'nonTransferable',
        name: 'Non-transferable token',
        summary: 'Keep tokens with their original holder.',
        consequence:
          'Useful for credentials and achievements. Holders can still burn tokens unless other controls restrict burning. Transfer fees and hooks are not offered with this preset.',
        scope: 'Mint',
        source: 'non-transferable-tokens',
      },
      {
        id: 'pausable',
        name: 'Pause controls',
        summary: 'Let an authority pause minting, transfers, and burning.',
        consequence:
          'This is an ongoing issuer permission. Holders should understand that an authority can stop these operations.',
        scope: 'Mint',
        source: 'pausable-mint',
        fields: [address('pauseAuthority', 'Pause authority')],
      },
      {
        id: 'defaultFrozen',
        name: 'Default-frozen accounts',
        summary: 'Require new token accounts to be thawed before use.',
        consequence:
          'Requires an active freeze authority. The initial recipient must be thawed before the initial supply can be minted into that account.',
        scope: 'Mint',
        source: 'default-account-state',
      },
      {
        id: 'transferHook',
        name: 'Custom transfer hook',
        summary: 'Call an existing hook program during transfers.',
        consequence:
          'Requires a compatible deployed program and extra transfer accounts. This setting does not create or audit a hook program.',
        scope: 'Mint',
        source: 'transfer-hook',
        fields: [
          address('hookProgram', 'Hook program address', true),
          address('hookAuthority', 'Hook update authority'),
        ],
      },
    ],
  },
  {
    id: 'controls',
    title: 'Issuer controls',
    subtitle: 'Optional permissions that deserve a deliberate choice.',
    icon: 'shield',
    items: [
      {
        id: 'permanentDelegate',
        name: 'Permanent delegate',
        summary:
          'Allow a delegate to transfer or burn from any holder account.',
        consequence:
          'A powerful permission that applies across the mint. Holders do not individually approve this delegate. Disclose it clearly.',
        scope: 'Mint',
        source: 'permanent-delegate',
        fields: [
          address('delegateAddress', 'Permanent delegate address', true),
        ],
      },
      {
        id: 'mintClose',
        name: 'Mint close authority',
        summary: 'Allow the mint account to be closed when supply is zero.',
        consequence:
          'Closing is only possible when the token supply is zero and other program conditions are met. It does not close holders’ token accounts.',
        scope: 'Mint',
        source: 'mint-close-authority',
        fields: [address('closeAuthority', 'Mint close authority')],
      },
      {
        id: 'permissionedBurn',
        name: 'Permissioned burning',
        summary: 'Require approval from the configured authority to burn.',
        consequence:
          'Restricts burning by holders. Program availability and required signers will be checked when blockchain integration is added.',
        scope: 'Mint',
        source: 'permissioned-burn',
        fields: [address('burnAuthority', 'Burn approval authority', true)],
      },
    ],
  },
  {
    id: 'display',
    title: 'Balance display',
    subtitle: 'Change displayed amounts without minting new units.',
    icon: 'layers',
    items: [
      {
        id: 'interestBearing',
        name: 'Interest-bearing display',
        summary: 'Display balances using an annualized interest rate.',
        consequence:
          'This changes UI amounts only. It does not mint yield, increase raw supply, or guarantee a return. Cannot be combined with scaled UI amounts.',
        scope: 'Mint',
        source: 'interest-bearing-tokens',
        fields: [
          {
            id: 'interestRate',
            label: 'Annual display rate (%)',
            type: 'number',
            value: '0',
            min: '-327.68',
            max: '327.67',
            step: '0.01',
            help: 'Signed rate with up to two decimal places.',
          },
          address('rateAuthority', 'Rate update authority'),
        ],
      },
      {
        id: 'scaledUi',
        name: 'Scaled UI amount',
        summary: 'Apply a multiplier to the balance shown by supported apps.',
        consequence:
          'Raw balances and supply stay unchanged. Wallet support varies. Choose this or interest-bearing display, not both.',
        scope: 'Mint',
        source: 'scaled-ui-amount',
        fields: [
          {
            id: 'multiplier',
            label: 'Display multiplier',
            type: 'number',
            value: '1',
            min: '0.000001',
            step: 'any',
            help: 'For example, 2 displays twice the raw UI amount.',
          },
          address('scaleAuthority', 'Multiplier update authority'),
        ],
      },
    ],
  },
  {
    id: 'groups',
    title: 'Groups & pointers',
    subtitle: 'Connect metadata and related assets.',
    icon: 'globe',
    items: [
      {
        id: 'metadataPointer',
        name: 'External metadata pointer',
        summary: 'Point to an existing metadata-interface account.',
        consequence:
          'The target is an on-chain account, not an image URL. On-mint metadata selected in the Identity step includes its own metadata pointer automatically.',
        scope: 'Mint',
        source: 'metadata',
        fields: [
          address('metadataAccount', 'Metadata account address', true),
          address('pointerAuthority', 'Pointer update authority'),
        ],
      },
      {
        id: 'tokenGroup',
        name: 'Token group',
        summary: 'Make this mint represent a group of related tokens.',
        consequence:
          'Includes a group pointer to this mint and the group configuration. A maximum size controls how many members can join.',
        scope: 'Mint',
        source: 'group-member',
        fields: [
          {
            id: 'groupSize',
            label: 'Maximum group members',
            value: '100',
            help: 'A positive whole number within the unsigned 64-bit limit.',
          },
          address('groupAuthority', 'Group update authority'),
        ],
      },
      {
        id: 'groupMember',
        name: 'Token group member',
        summary: 'Register this mint as a member of an existing group.',
        consequence:
          'Includes a member pointer to this mint. Joining requires the existing group authority’s approval; entering an address does not grant it.',
        scope: 'Mint',
        source: 'group-member',
        fields: [address('memberGroup', 'Existing group mint address', true)],
      },
      {
        id: 'groupPointer',
        name: 'External group pointer',
        summary: 'Reference group data held in another on-chain account.',
        consequence:
          'This only configures a pointer. It does not initialize group data or add the token as a member.',
        scope: 'Mint',
        source: 'group-member',
        fields: [
          address('groupAccount', 'Group data account', true),
          address('groupPointerAuthority', 'Group pointer authority'),
        ],
      },
      {
        id: 'memberPointer',
        name: 'External member pointer',
        summary: 'Reference existing group-member data.',
        consequence:
          'This only configures a pointer to compatible member data. It does not itself register membership.',
        scope: 'Mint',
        source: 'group-member',
        fields: [
          address('memberAccount', 'Member data account', true),
          address('memberPointerAuthority', 'Member pointer authority'),
        ],
      },
    ],
  },
  {
    id: 'accounts',
    title: 'Recipient account options',
    subtitle: 'Apply to the initial receiving account, not every holder.',
    icon: 'wallet',
    items: [
      {
        id: 'memoRequired',
        name: 'Require incoming transfer memos',
        summary: 'Require a memo with incoming transfers to this account.',
        consequence:
          'An account-level preference. It does not force memo requirements on every future holder’s account.',
        scope: 'Recipient account',
        source: 'memo-transfer',
      },
      {
        id: 'cpiGuard',
        name: 'CPI guard',
        summary: 'Restrict privileged operations made through other programs.',
        consequence:
          'Applies to the initial recipient account. Can affect application integrations; account owners manage their own guard settings.',
        scope: 'Recipient account',
        source: 'cpi-guard',
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Confidential balances',
    subtitle: 'Specialist configuration for compatible wallets and services.',
    icon: 'lock',
    items: [
      {
        id: 'confidential',
        name: 'Confidential balance support',
        summary: 'Configure encrypted balances and transfer amounts.',
        consequence:
          'Account owners, account addresses, and the mint remain public. Requires dedicated proof, account, and wallet integration; this page only records the configuration.',
        scope: 'Mint',
        source: 'confidential-transfer',
        fields: [
          address(
            'confidentialAuthority',
            'Confidential configuration authority',
          ),
          {
            id: 'approvalMode',
            label: 'Account approval',
            type: 'select',
            value: 'manual',
            options: [
              ['manual', 'Authority approval required'],
              ['automatic', 'Automatically approve accounts'],
            ],
          },
          {
            id: 'auditorKey',
            label: 'Auditor public key (optional)',
            placeholder: 'Public auditor key only',
            help: 'Optional viewing capability. Key format will be checked at integration. Never enter a secret key.',
          },
        ],
      },
      {
        id: 'confidentialFee',
        name: 'Confidential transfer fees',
        summary: 'Support withheld fees on confidential transfers.',
        consequence:
          'Requires both transfer fees and confidential balance support. The collection path also needs dedicated confidential-fee integration.',
        scope: 'Mint',
        source: 'confidential-transfer',
      },
      {
        id: 'confidentialMintBurn',
        name: 'Confidential mint & burn',
        summary: 'Extend confidential support to minting and burning.',
        consequence:
          'Requires confidential balances. Program support, supply handling, and proof generation must be verified during integration.',
        scope: 'Mint',
        source: 'confidential-transfer',
      },
    ],
  },
];
export const extensions = extensionGroups.flatMap((group) => group.items);
export const U64_MAX = 18446744073709551615n;
export function toBaseUnits(amount: string, decimals: number): bigint | null {
  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 255 ||
    amount.length > 280 ||
    !/^\d+(?:\.\d+)?$/.test(amount)
  )
    return null;
  const [whole, fraction = ''] = amount.split('.');
  if (fraction.length > decimals) return null;
  const value =
    BigInt(whole) * 10n ** BigInt(decimals) +
    BigInt(fraction.padEnd(decimals, '0') || '0');
  return value <= U64_MAX ? value : null;
}
export function isPublicAddress(value: string): boolean {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  let amount = 0n;
  for (const char of value)
    amount = amount * 58n + BigInt(alphabet.indexOf(char));
  let bytes = 0;
  while (amount > 0n) {
    bytes++;
    amount >>= 8n;
  }
  return bytes + (value.match(/^1*/)?.[0].length || 0) === 32;
}
export function extensionIssues(
  selected: string[],
  freezeMode: string,
  metadataMode: string,
): string[] {
  const has = (id: string) => selected.includes(id);
  const issues: string[] = [];
  if (has('interestBearing') && has('scaledUi'))
    issues.push(
      'Choose either interest-bearing display or scaled UI amounts. They cannot be combined.',
    );
  if (has('defaultFrozen') && freezeMode === 'revoke')
    issues.push(
      'Default-frozen accounts need a retained freeze authority to thaw the recipient before minting.',
    );
  if (has('nonTransferable') && (has('transferFee') || has('transferHook')))
    issues.push(
      'This creator keeps non-transferable tokens separate from transfer fees and hooks. Remove those transfer rules.',
    );
  if (has('transferFee') && has('confidential') && !has('confidentialFee'))
    issues.push(
      'Transfer fees with confidential balances also require confidential transfer fees.',
    );
  if (has('confidentialFee') && (!has('transferFee') || !has('confidential')))
    issues.push(
      'Confidential transfer fees require both transfer fees and confidential balance support.',
    );
  if (has('confidentialMintBurn') && !has('confidential'))
    issues.push(
      'Confidential mint & burn requires confidential balance support.',
    );
  if (
    has('nonTransferable') &&
    has('confidential') &&
    !has('confidentialMintBurn')
  )
    issues.push(
      'Non-transferable confidential tokens also require confidential mint & burn.',
    );
  if (has('metadataPointer') && metadataMode === 'onmint')
    issues.push(
      'On-mint metadata already includes a self-referencing pointer. Remove the external metadata pointer or choose off-chain JSON metadata.',
    );
  if (has('tokenGroup') && has('groupPointer'))
    issues.push(
      'A token group includes its own pointer. Choose an initialized group or an external group pointer.',
    );
  if (has('groupMember') && has('memberPointer'))
    issues.push(
      'A group member includes its own pointer. Choose membership or an external member pointer.',
    );
  return issues;
}
export const DECIMALS_CHOICES = [0, 2, 6, 9, 18];

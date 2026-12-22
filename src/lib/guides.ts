export type GuideSection = {
  id: string;
  heading: string;
  text: string;
};

export type Guide = {
  id: string;
  slug: string;
  index: string;
  category: string;
  readTime: string;
  title: string;
  description: string;
  source: string;
  sourceLabel: string;
  sections: GuideSection[];
};

export const guides: Guide[] = [
  {
    id: 'basics',
    slug: 'how-to-create-a-solana-token',
    index: '01',
    category: 'THE BASICS',
    readTime: '3 MIN READ',
    title: 'What actually happens when you create a token?',
    description:
      'Learn how a Solana mint account, existing token programs, supply decimals, and off-chain metadata work together when you create a token.',
    source: 'https://solana.com/developers/docs/tokens',
    sourceLabel: 'Solana token documentation',
    sections: [
      {
        id: 'identity-on-chain',
        heading: 'An identity on the blockchain',
        text: 'A Solana token starts with a mint account: a record that identifies the token and stores its supply, decimals, and authorities. Its address is the definitive identifier. Two tokens can share a name and symbol, so always use the mint address to tell them apart.',
      },
      {
        id: 'existing-program',
        heading: 'An existing program does the work',
        text: 'Standard token creation uses an existing Solana token program. You create and initialize a mint account, create a token account to receive the initial supply, and mint units to it. You usually do not write or deploy a new smart contract for a basic token. Each token holder keeps balances in token accounts associated with that mint.',
      },
      {
        id: 'smallest-unit',
        heading: 'Your supply has a smallest unit',
        text: 'Decimals determine how finely a token can be divided. With 6 decimals, one token represents 1,000,000 base units. Decimals do not set the price or economic value. The token program stores supply as a bounded integer in base units, so your supply and decimal choice must fit together.',
      },
      {
        id: 'logo-and-metadata',
        heading: 'The logo lives somewhere else',
        text: 'A common metadata setup stores a name, symbol, and a metadata URI on-chain. That URI points to a JSON document containing a description, an image URL, and project information. The document and image must remain available. Individual wallets and explorers decide how and when to display them.',
      },
      {
        id: 'only-the-beginning',
        heading: 'Creation is only the beginning',
        text: 'A valid token does not automatically have a market price, liquidity, an exchange listing, or verified status. Those are separate steps and depend on the services you use. Creating a token establishes its on-chain identity and supply; what you build around it is up to your project.',
      },
    ],
  },
  {
    id: 'authorities',
    slug: 'solana-token-authorities',
    index: '02',
    category: 'PERMISSIONS',
    readTime: '4 MIN READ',
    title: 'Mint, freeze, update. Know your authorities.',
    description:
      'Understand the difference between mint, freeze, and metadata update authorities on Solana—and what happens when you revoke or transfer them.',
    source: 'https://solana.com/developers/docs/tokens/basics/set-authority',
    sourceLabel: 'Solana set-authority documentation',
    sections: [
      {
        id: 'permissions-by-design',
        heading: 'Permissions are part of the design',
        text: 'Authorities specify which addresses can perform particular operations. They are separate permissions, even when one wallet initially controls all of them. Before creating a token, decide which capabilities your project needs and how you will explain them to holders. A clear policy is more useful than enabling or disabling everything by habit.',
      },
      {
        id: 'mint-authority',
        heading: 'Mint authority: who can increase supply?',
        text: 'The mint authority can create additional units. Keeping it may suit a rewards system with ongoing issuance. Revoking it makes further minting impossible under the standard token program. Revocation is irreversible, and transferring authority to another address is a different operation. Minting additional units changes supply; changing decimals is not a substitute.',
      },
      {
        id: 'freeze-authority',
        heading: 'Freeze authority: who can restrict movement?',
        text: 'The freeze authority can freeze individual token accounts for that mint. A frozen account cannot perform normal token transfers until thawed. Projects may require this for specific operational policies, but holders should understand the capability. Before revoking freeze authority, resolve any already-frozen accounts: removing authority does not itself thaw them.',
      },
      {
        id: 'update-authority',
        heading: 'Update authority: who can edit metadata?',
        text: 'In a typical Metaplex metadata setup, an update authority controls permitted changes to the on-chain metadata record. Making metadata immutable restricts future updates. This does not make an ordinary web-hosted JSON document or image immutable: the content at that URL can still change. On-chain metadata control and file hosting are distinct decisions.',
      },
      {
        id: 'read-final-transaction',
        heading: 'Read the final transaction',
        text: 'An irreversible choice deserves a deliberate review. Confirm the mint address, the affected authority, the new authority if applicable, and the consequences before signing. Never share a wallet seed phrase or private key with a token creator. Your wallet approves operations using signatures; a website does not need your recovery phrase.',
      },
    ],
  },
  {
    id: 'standards',
    slug: 'spl-vs-token-2022',
    index: '03',
    category: 'TOKEN STANDARDS',
    readTime: '3 MIN READ',
    title: 'SPL or Token-2022: which fits your idea?',
    description:
      'Compare Solana’s original Token Program (SPL) with Token-2022 extensions, wallet compatibility, account size, and how to choose before launching.',
    source: 'https://solana.com/developers/docs/tokens/extensions',
    sourceLabel: 'Solana token extensions documentation',
    sections: [
      {
        id: 'start-with-needs',
        heading: 'Start with what your token needs to do',
        text: 'Solana has an original Token Program and a Token Extensions Program, commonly called Token-2022. Both provide token functionality. Token-2022 adds optional extensions for more specialized behavior. Choosing the newer program is not automatically the right decision: the important question is whether your use case requires a feature it provides.',
      },
      {
        id: 'original-program',
        heading: 'The original program covers the essentials',
        text: 'A basic community or product token often needs a supply, decimals, transfers, and clear authorities. The original Token Program supports those foundations. Its established tooling can make it a practical choice, while off-chain metadata can provide a description and logo through a separate metadata system.',
      },
      {
        id: 'extensions-capabilities',
        heading: 'Extensions add specific capabilities',
        text: 'Token-2022 supports extensions such as transfer fees, non-transferable tokens, and configurable default account states. A transfer fee changes the behavior of supported transfers. A non-transferable token is designed to stay with its holder. These are meaningful product decisions, not cosmetic upgrades, and the settings deserve an explanation for users.',
      },
      {
        id: 'compatibility-matters',
        heading: 'Compatibility matters',
        text: 'Wallets, exchanges, and liquidity protocols do not all support every extension. Some extension combinations are incompatible, and many must be selected when creating the token because they affect the size and layout of its accounts. More extensions can also mean larger accounts and a larger minimum SOL balance.',
      },
      {
        id: 'plan-before-minting',
        heading: 'Plan before you mint',
        text: 'List your required behavior, check whether your intended wallets and trading venues support it, and test the exact configuration on Devnet. This local frontend previews a planned feature structure. Its Token-2022 options are not an active creation service or a promise of universal compatibility.',
      },
    ],
  },
  {
    id: 'cost',
    slug: 'solana-token-creation-cost',
    index: '04',
    category: 'PRICING & FEES',
    readTime: '3 MIN READ',
    title: 'How much does it cost to create a Solana token?',
    description:
      'Break down our base service fees (0.05 SOL SPL, 0.10 SOL Token-2022), optional add-ons (+0.01–0.02 SOL), Solana network fees, and account rent.',
    source: 'https://solana.com/docs/core/fees',
    sourceLabel: 'Solana transaction fee documentation',
    sections: [
      {
        id: 'three-cost-parts',
        heading: 'Three separate cost components',
        text: 'Creating a token involves three distinct parts: the platform service fee (base fee plus any optional add-ons you choose), Solana network transaction fees, and the minimum SOL balance required to keep newly created accounts rent-exempt on-chain. Keeping these separate lets you see exactly what goes to the service and what stays on the Solana network.',
      },
      {
        id: 'flat-service-fees',
        heading: 'Low base fees + optional add-ons',
        text: 'Our base service fee is 0.05 SOL for Standard SPL and 0.10 SOL for Token-2022, including name, symbol, supply, decimals, on-chain metadata, and IPFS logo setup. Optional authority revokes (mint, freeze, or immutable metadata) are +0.01 SOL each, and Token-2022 extensions are +0.02 SOL per extension. Post-launch actions on /manage-token/ carry a 0 SOL platform service fee—you only pay the Solana network fee.',
      },
      {
        id: 'network-and-rent',
        heading: 'Network fees and account rent vary',
        text: 'On Solana, every new account (such as the mint account, metadata account, and receiving token account) requires a minimum rent-exempt SOL balance based on its byte size. On Mainnet, that typically adds ~0.02 SOL for Standard SPL (~0.07 SOL estimated total with the base fee) or ~0.025 SOL for Token-2022 (~0.125 SOL estimated total). Exact network and rent figures are estimated live before you sign.',
      },
      {
        id: 'what-is-not-included',
        heading: 'What is not included in token creation',
        text: 'Creating a token establishes its mint and initial supply. It does not include creating a liquidity pool, depositing liquidity, exchange listings, marketing, or building custom smart-contract programs (such as a custom transfer hook program). Those are separate products and costs.',
      },
    ],
  },
  {
    id: 'metadata',
    slug: 'solana-token-logo-metadata-requirements',
    index: '05',
    category: 'METADATA & LOGOS',
    readTime: '4 MIN READ',
    title: 'Solana token logo & metadata JSON requirements',
    description:
      'Fix missing token logos in Phantom, Solflare, and Solscan by formatting your off-chain JSON metadata, image size, HTTPS hosting, and UTF-8 limits correctly.',
    source: 'https://solana.com/developers/docs/tokens',
    sourceLabel: 'Solana token documentation',
    sections: [
      {
        id: 'why-logos-are-off-chain',
        heading: 'Why logos live outside the mint account',
        text: 'A Solana mint account does not embed image bytes directly. Instead, metadata stores a short name, symbol, and URI that points to an off-chain JSON document. That JSON document then links to your logo image via its image field.',
      },
      {
        id: 'required-json-fields',
        heading: 'Standard JSON fields wallets expect',
        text: 'Keep your JSON clean and valid UTF-8 with name, symbol, description, and image. Optional fields like external_url and extensions (website, twitter, telegram, discord) help explorers and community dashboards display project links accurately.',
      },
      {
        id: 'image-sizing-and-hosting',
        heading: 'Image dimensions, format, and reliable hosting',
        text: 'Use a square PNG, JPG, or WebP logo—typically 512×512 or 1000×1000 pixels—served over permanent HTTPS storage (such as Arweave or IPFS) or a reliable CDN that allows cross-origin requests. Avoid temporary links or blocked image hosts.',
      },
      {
        id: 'field-length-limits',
        heading: 'Respect UTF-8 byte limits',
        text: 'Common metadata fields cap the token name at 32 bytes, the symbol at 10 bytes, and the metadata URI at 200 bytes. Non-ASCII characters and emojis take multiple bytes, so always check byte length rather than character count.',
      },
      {
        id: 'wallet-caching-delays',
        heading: 'Why a logo may not appear immediately',
        text: 'Even when metadata is valid, wallets and explorers cache token data aggressively and apply their own indexing and spam filters. Updating an existing URL can take time to refresh across apps.',
      },
    ],
  },
  {
    id: 'revoke-authorities',
    slug: 'revoke-mint-and-freeze-authority',
    index: '06',
    category: 'SECURITY CHECKLIST',
    readTime: '3 MIN READ',
    title: 'Revoking mint & freeze authority: pre-launch checklist',
    description:
      'Learn when and why projects revoke mint and freeze authorities on Solana, what cannot be undone, and what to verify before locking permissions.',
    source: 'https://solana.com/developers/docs/tokens/basics/set-authority',
    sourceLabel: 'Solana set-authority documentation',
    sections: [
      {
        id: 'why-holders-check',
        heading: 'Why holders inspect token authorities',
        text: 'Before buying or providing liquidity, users and analytics tools inspect whether a token still has an active mint authority or freeze authority. Active authorities tell holders the issuer retains supply or account-freezing powers.',
      },
      {
        id: 'before-revoking-mint',
        heading: 'Check supply before revoking mint authority',
        text: 'Revoking mint authority permanently prevents creating additional tokens under the standard Token Program. Confirm your final supply, decimals, and initial recipient distribution before signing—there is no undo button.',
      },
      {
        id: 'before-revoking-freeze',
        heading: 'Check accounts before revoking freeze authority',
        text: 'Removing freeze authority stops you from freezing or thawing any token account in the future. If any account is currently frozen, thaw it before revoking freeze authority so funds are not permanently stuck.',
      },
      {
        id: 'metadata-immutability',
        heading: 'Separate metadata updates from supply rules',
        text: 'Making metadata immutable locks the on-chain metadata record, including its URI. If you still plan to adjust your description or logo URI later, keep update authority until your off-chain JSON is finalized on permanent storage.',
      },
    ],
  },
  {
    id: 'transfer-fees',
    slug: 'token-2022-transfer-fee-guide',
    index: '07',
    category: 'TOKEN-2022',
    readTime: '4 MIN READ',
    title: 'How Token-2022 transfer fees actually work',
    description:
      'Understand basis points, maximum fee caps, withheld fee harvesting, and wallet or DEX compatibility before enabling transfer fees on Token-2022.',
    source: 'https://solana.com/developers/docs/tokens/extensions',
    sourceLabel: 'Solana token extensions documentation',
    sections: [
      {
        id: 'built-in-fee-logic',
        heading: 'Protocol-level fees without a custom contract',
        text: 'The Token-2022 Transfer Fee extension lets a mint charge a percentage fee on transfers at the token program level. You define the fee rate in basis points (100 bps = 1%) and a maximum fee cap per transfer.',
      },
      {
        id: 'withheld-not-sent-instantly',
        heading: 'Fees are withheld before withdrawal',
        text: 'Transfer fees are not automatically swapped or sent to a treasury on every transfer. Instead, they accumulate as withheld balances inside recipient token accounts (or the mint) until the designated withdraw authority harvests them.',
      },
      {
        id: 'epoch-activation',
        heading: 'Fee changes take effect by epoch',
        text: 'When a transfer fee config authority updates the fee rate or cap, Solana schedules the new configuration for a future epoch rather than changing it mid-transaction. This gives users and integrators predictable settlement behavior.',
      },
      {
        id: 'compatibility-checks',
        heading: 'Test compatibility before launch',
        text: 'Not every decentralized exchange, pool, or wallet handles withheld transfer fees the same way. Always test transfers, pool creation, and fee harvesting on Devnet with your target apps before launching on Mainnet.',
      },
    ],
  },
];

export function getGuideBySlug(slug: string): Guide | undefined {
  return guides.find((guide) => guide.slug === slug);
}

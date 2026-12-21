# Token creation pricing: research and approved fees

These are advertised prices on the linked providers’ own pages, checked during the single-page studio redesign. No wallet was connected and no checkout or transaction was executed. Network expenses, storage, optional actions, and supported extensions differ between products; these are reference prices, not equivalent quotes.

| Provider                                                               | Advertised price      | Stated scope                                                                                                                           |
| ---------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [SoulMinter Pro](https://soulminter.io/create/pro)                     | 0.10 SOL              | Token-2022 Pro fee with supported features included. Do not assume every possible extension or external integration is covered.        |
| [DexLab Minting Lab](https://app.dexlab.space/token/create)            | 0.15 SOL creation fee | Its FAQ also budgets approximately 0.02 SOL for account rent; actual rent and transaction fees vary.                                   |
| [Smithii Token Creator](https://tools.smithii.io/token-creator/solana) | 0.50 SOL              | Advertised as including creation-related on-chain fees. Its FAQ lists mint/freeze authority revocation at an additional 0.10 SOL each. |

## Source discrepancies

SoulMinter’s Pro page describes Standard as 0.05 SOL and Pro as 0.10 SOL. However, its [Standard creator FAQ](https://soulminter.io/create) says 0.20 SOL. The comparison above therefore uses only the explicit Pro listing; Standard should not be treated as a verified checkout price. Search snippets and different cached page versions also vary. Always recheck the actual quote before relying on a competitor’s advertised total.

## Approved service fees

| Our configuration                          | Approved service fee |
| ------------------------------------------ | -------------------- |
| Standard SPL                               | **0.05 SOL**         |
| Token-2022 with supported advanced options | **0.10 SOL**         |

Logo/metadata setup, project links, and authority choices are included in the relevant package. There are no per-checkbox charges, supply-based surcharges, or percentage-of-supply fees. Network transaction fees and required account storage balances remain separate and require a live estimate once RPC integration is ready.

Keep the following separate in the final pre-signing breakdown:

1. Platform service fee (`0.05 SOL` Standard SPL or `0.10 SOL` Token-2022).
2. Live network transaction fees and required account storage balances.
3. Any external storage charge, if the chosen storage route has one.

The actual total must come from the chosen configuration and live network estimates. A liquidity pool, deposited liquidity, custom program development, and future token-management transactions are separate products, not automatically part of token creation.

The frontend preview displays these approved service fees from `src/lib/pricing.ts` while leaving network fees, account balances, and the final total unset (`null`). No billing is active and configuration exports are not transactions.

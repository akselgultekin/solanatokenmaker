export type TokenProgram = 'spl' | 'token2022';

// Approved base service fees & add-ons. Solana network fees & rent are separate.
export const TOKEN_PRICING = {
  spl: { label: 'Standard SPL', serviceFee: '0.05', baseFeeSol: 0.05 },
  token2022: { label: 'Token-2022', serviceFee: '0.10', baseFeeSol: 0.1 },
} as const;

export const ADDON_PRICING = {
  revokeMint: 0.01,
  revokeFreeze: 0.01,
  revokeUpdate: 0.01,
  token2022Extension: 0.02,
} as const;

export const ESTIMATED_NETWORK_RENT_SOL = {
  spl: 0.02,
  token2022: 0.025,
} as const;

export interface ServiceFeeInput {
  program: TokenProgram;
  revokeMint?: boolean;
  revokeFreeze?: boolean;
  revokeUpdate?: boolean;
  extensionCount?: number;
}

export interface ServiceFeeItem {
  label: string;
  amountSol: number;
  amountFormatted: string;
}

export interface ServiceFeeBreakdown {
  baseFeeSol: number;
  addonsFeeSol: number;
  totalServiceFeeSol: number;
  totalServiceFee: string;
  estimatedNetworkRentSol: number;
  items: ServiceFeeItem[];
}

const toMilliSol = (sol: number) => Math.round(sol * 1000);
const fromMilliSol = (milli: number) => milli / 1000;
const fmtSol = (sol: number) => sol.toFixed(2);

export function calculateServiceFee(input: ServiceFeeInput): ServiceFeeBreakdown {
  const baseMilli = toMilliSol(TOKEN_PRICING[input.program].baseFeeSol);
  let addonsMilli = 0;
  const items: ServiceFeeItem[] = [
    {
      label: `${TOKEN_PRICING[input.program].label} base fee`,
      amountSol: fromMilliSol(baseMilli),
      amountFormatted: fmtSol(fromMilliSol(baseMilli)),
    },
  ];

  if (input.revokeMint) {
    const m = toMilliSol(ADDON_PRICING.revokeMint);
    addonsMilli += m;
    items.push({
      label: 'Revoke mint authority',
      amountSol: ADDON_PRICING.revokeMint,
      amountFormatted: fmtSol(ADDON_PRICING.revokeMint),
    });
  }
  if (input.revokeFreeze) {
    const m = toMilliSol(ADDON_PRICING.revokeFreeze);
    addonsMilli += m;
    items.push({
      label: 'Revoke freeze authority',
      amountSol: ADDON_PRICING.revokeFreeze,
      amountFormatted: fmtSol(ADDON_PRICING.revokeFreeze),
    });
  }
  if (input.revokeUpdate) {
    const m = toMilliSol(ADDON_PRICING.revokeUpdate);
    addonsMilli += m;
    items.push({
      label: 'Immutable metadata (revoke update)',
      amountSol: ADDON_PRICING.revokeUpdate,
      amountFormatted: fmtSol(ADDON_PRICING.revokeUpdate),
    });
  }
  const extCount =
    input.program === 'token2022'
      ? Math.max(0, Math.floor(input.extensionCount ?? 0))
      : 0;
  if (extCount > 0) {
    const extMilli = extCount * toMilliSol(ADDON_PRICING.token2022Extension);
    addonsMilli += extMilli;
    items.push({
      label: `Token-2022 extensions (${extCount} × ${fmtSol(ADDON_PRICING.token2022Extension)})`,
      amountSol: fromMilliSol(extMilli),
      amountFormatted: fmtSol(fromMilliSol(extMilli)),
    });
  }

  const totalMilli = baseMilli + addonsMilli;
  const totalSol = fromMilliSol(totalMilli);

  return {
    baseFeeSol: fromMilliSol(baseMilli),
    addonsFeeSol: fromMilliSol(addonsMilli),
    totalServiceFeeSol: totalSol,
    totalServiceFee: fmtSol(totalSol),
    estimatedNetworkRentSol: ESTIMATED_NETWORK_RENT_SOL[input.program],
    items,
  };
}

export function getPricingPreview(program: TokenProgram) {
  return {
    currency: 'SOL' as const,
    serviceFee: TOKEN_PRICING[program].serviceFee,
    networkFee: null,
    accountBalances: null,
    total: null,
    quoteStatus: 'frontend-preview-network-estimate-pending' as const,
  };
}

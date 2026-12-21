export type TokenProgram = 'spl' | 'token2022';

// Approved service prices. Network charges are separate and require a live quote.
export const TOKEN_PRICING = {
  spl: { label: 'Standard SPL', serviceFee: '0.05' },
  token2022: { label: 'Token-2022', serviceFee: '0.10' },
} as const;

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

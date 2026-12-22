import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toBaseUnits,
  isPublicAddress,
  extensionIssues,
  U64_MAX,
} from '../src/lib/creator.ts';
import {
  TOKEN_PRICING,
  calculateServiceFee,
  getPricingPreview,
} from '../src/lib/pricing.ts';

test('calculates base and add-on service fees without floating point drift', () => {
  const splBase = calculateServiceFee({ program: 'spl' });
  assert.equal(splBase.totalServiceFee, '0.05');
  assert.equal(splBase.addonsFeeSol, 0);

  const splAllRevokes = calculateServiceFee({
    program: 'spl',
    revokeMint: true,
    revokeFreeze: true,
    revokeUpdate: true,
  });
  assert.equal(splAllRevokes.totalServiceFee, '0.08');
  assert.equal(splAllRevokes.items.length, 4);

  const t22Extensions = calculateServiceFee({
    program: 'token2022',
    revokeMint: true,
    extensionCount: 2,
  });
  assert.equal(t22Extensions.totalServiceFee, '0.15');

  const splIgnoresExtensions = calculateServiceFee({
    program: 'spl',
    extensionCount: 3,
  });
  assert.equal(splIgnoresExtensions.totalServiceFee, '0.05');
});

test('converts fractional supply exactly without floating point rounding', () => {
  assert.equal(toBaseUnits('0.000000001', 9), 1n);
  assert.equal(toBaseUnits('1000000000', 9), 1000000000000000000n);
  assert.equal(toBaseUnits('18446744073.709551615', 9), U64_MAX);
  assert.equal(toBaseUnits('18446744073.709551616', 9), null);
  assert.equal(toBaseUnits('0', 9), 0n);
});
test('rejects unsupported precision, notation, and amounts', () => {
  for (const amount of ['1e9', '-1', '1,000', '1.0000000001', '', '.1'])
    assert.equal(toBaseUnits(amount, 9), null);
  assert.equal(toBaseUnits('1.1', 0), null);
  assert.equal(toBaseUnits('1', -1), null);
  assert.equal(toBaseUnits('1', 256), null);
  assert.equal(toBaseUnits('1', 1.5), null);
  assert.equal(toBaseUnits('0.' + '0'.repeat(254) + '1', 255), 1n);
});
test('validates the full decoded public-address length, including leading zeros', () => {
  assert.equal(isPublicAddress('11111111111111111111111111111111'), true);
  assert.equal(
    isPublicAddress('So11111111111111111111111111111111111111112'),
    true,
  );
  assert.equal(
    isPublicAddress('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
    true,
  );
  assert.equal(isPublicAddress('111111111111111111111111111111111'), false);
  assert.equal(isPublicAddress('00000000000000000000000000000000'), false);
  assert.equal(isPublicAddress('not an address'), false);
});
test('requires confidential fee and mint-burn dependencies', () => {
  assert.equal(
    extensionIssues(['confidentialFee'], 'retain', 'json').length,
    1,
  );
  assert.equal(
    extensionIssues(['transferFee', 'confidential'], 'retain', 'json').length,
    1,
  );
  assert.deepEqual(
    extensionIssues(
      ['transferFee', 'confidential', 'confidentialFee'],
      'retain',
      'json',
    ),
    [],
  );
  assert.equal(
    extensionIssues(['nonTransferable', 'confidential'], 'retain', 'json')
      .length,
    1,
  );
  assert.deepEqual(
    extensionIssues(
      ['nonTransferable', 'confidential', 'confidentialMintBurn'],
      'retain',
      'json',
    ),
    [],
  );
});
test('blocks conflicting display, pointer, and authority configurations', () => {
  assert.equal(
    extensionIssues(['interestBearing', 'scaledUi'], 'retain', 'json').length,
    1,
  );
  assert.equal(extensionIssues(['defaultFrozen'], 'revoke', 'json').length, 1);
  assert.deepEqual(extensionIssues(['defaultFrozen'], 'retain', 'json'), []);
  assert.equal(
    extensionIssues(['metadataPointer'], 'retain', 'onmint').length,
    1,
  );
  assert.equal(
    extensionIssues(['tokenGroup', 'groupPointer'], 'retain', 'json').length,
    1,
  );
  assert.equal(
    extensionIssues(['groupMember', 'memberPointer'], 'retain', 'json').length,
    1,
  );
});
test('returns approved service fees with null network costs and totals', () => {
  assert.equal(TOKEN_PRICING.spl.serviceFee, '0.05');
  assert.equal(TOKEN_PRICING.token2022.serviceFee, '0.10');
  const spl = getPricingPreview('spl');
  assert.equal(spl.currency, 'SOL');
  assert.equal(spl.serviceFee, '0.05');
  assert.equal(spl.networkFee, null);
  assert.equal(spl.accountBalances, null);
  assert.equal(spl.total, null);
  assert.equal(spl.quoteStatus, 'frontend-preview-network-estimate-pending');
  const token2022 = getPricingPreview('token2022');
  assert.equal(token2022.serviceFee, '0.10');
  assert.equal(token2022.networkFee, null);
  assert.equal(token2022.accountBalances, null);
  assert.equal(token2022.total, null);
});

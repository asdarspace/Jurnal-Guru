import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDonationWhatsAppUrl,
  createDefaultAppAccess,
  formatRupiah,
  isSemiOnlineActive,
  isSupporterUnlocked,
  isValidEmailBasic,
  shouldHideBrandFooter,
} from './supporter';

describe('Public Semi-Online & Pure Donation Helpers — Jurnal Guru', () => {
  it('enables Semi-Online and all display/export options freely for every user', () => {
    const base = createDefaultAppAccess();
    assert.equal(base.mode, 'semi-online');
    assert.equal(isSemiOnlineActive(base), true);
    assert.equal(isSupporterUnlocked(base), true);
    assert.equal(shouldHideBrandFooter(base), false);
    assert.equal(shouldHideBrandFooter({ ...base, hideBrandFooter: true }), true);
  });

  it('validates email, formats Rupiah, and builds simple WhatsApp donation/feedback links without activation codes', () => {
    assert.equal(isValidEmailBasic('guru@gmail.com'), true);
    assert.equal(isValidEmailBasic('invalid-email'), false);
    assert.equal(formatRupiah(25000), 'Rp 25.000');

    const url = buildDonationWhatsAppUrl({
      adminWa: '0812-3456-7890',
      amount: 50000,
      note: 'Semoga bermanfaat',
    });
    assert.ok(url.startsWith('https://wa.me/6281234567890?text='));
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    assert.ok(decoded.includes('Jurnal Guru'));
    assert.ok(decoded.includes('Rp 50.000'));
    assert.ok(decoded.includes('Semoga bermanfaat'));
    assert.ok(!decoded.includes('ACT-'));
    assert.ok(!decoded.includes('ES-'));
  });
});

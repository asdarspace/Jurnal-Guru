import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDonationWhatsAppUrl,
  computeActivationKey,
  createDefaultAppAccess,
  formatRupiah,
  generateActivationRequestCode,
  isSemiOnlineActive,
  isSupporterUnlocked,
  isValidEmailBasic,
  shouldHideBrandFooter,
  verifyActivationKey
} from './supporter';

describe('Supporter & Semi-Online Helpers — EduSpace ID', () => {
  it('generates deterministic ES-XXXX-XX activation request codes for emails', () => {
    const a = generateActivationRequestCode('guru@sekolah.sch.id');
    const b = generateActivationRequestCode('  GURU@SEKOLAH.SCH.ID ');
    const c = generateActivationRequestCode('lain@gmail.com');
    assert.match(a, /^ES-[A-Z2-9]{4}-[A-Z2-9]{2}$/);
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  it('always hides brand footer automatically for Semi Online users', () => {
    const base = createDefaultAppAccess();
    assert.equal(shouldHideBrandFooter(base), false);
    assert.equal(isSemiOnlineActive(base), false);
    assert.equal(isSupporterUnlocked(base), false);

    // Offline verified supporter follows toggle
    const verifiedOff = { ...base, donationStatus: 'verified' as const, hideBrandFooter: false };
    assert.equal(isSupporterUnlocked(verifiedOff), true);
    assert.equal(shouldHideBrandFooter(verifiedOff), false);
    assert.equal(shouldHideBrandFooter({ ...verifiedOff, hideBrandFooter: true }), true);

    // Semi Online user ALWAYS hides brand footer even if hideBrandFooter flag were false
    const semiOnline = { ...base, mode: 'semi-online' as const, hideBrandFooter: false };
    assert.equal(isSemiOnlineActive(semiOnline), true);
    assert.equal(isSupporterUnlocked(semiOnline), true);
    assert.equal(shouldHideBrandFooter(semiOnline), true);
  });

  it('validates email, formats Rupiah, and builds WhatsApp confirmation links', () => {
    assert.equal(isValidEmailBasic('guru@gmail.com'), true);
    assert.equal(isValidEmailBasic('invalid-email'), false);
    assert.equal(formatRupiah(25000), 'Rp 25.000');

    const url = buildDonationWhatsAppUrl({
      adminWa: '0812-3456-7890',
      email: 'guru@gmail.com',
      requestCode: 'ES-AB12-CD',
      amount: 50000,
      method: 'QRIS',
      teacherName: 'Budi Santoso',
      note: 'Terima kasih'
    });
    assert.ok(url.startsWith('https://wa.me/6281234567890?text='));
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    assert.ok(decoded.includes('EduSpace ID'));
    assert.ok(decoded.includes('ES-AB12-CD'));
    assert.ok(decoded.includes('guru@gmail.com'));
    assert.ok(decoded.includes('Rp 50.000'));
    assert.ok(decoded.includes('QRIS'));
  });

  it('computes and verifies deterministic ACT-XXXX-XXXX activation keys per email', () => {
    const email = 'pendidik@gmail.com';
    const key = computeActivationKey(email);
    assert.match(key, /^ACT-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.equal(verifyActivationKey(email, key), true);
    assert.equal(verifyActivationKey('  PENDIDIK@GMAIL.COM ', key.toLowerCase().replace(/-/g, ' ')), true);
    assert.equal(verifyActivationKey('lain@gmail.com', key), false);
    assert.equal(verifyActivationKey(email, 'ACT-0000-0000'), false);
  });
});

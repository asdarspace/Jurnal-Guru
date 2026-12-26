/**
 * Konfigurasi tunggal Pusat Saran & Donasi serta konfirmasi WhatsApp EduSpace ID.
 */
export interface DonationAccount {
  id: string;
  label: string;
  kind: 'bank' | 'ewallet';
  accountNumber: string;
  accountHolder: string;
  isPlaceholder?: boolean;
}

export interface DonationTier {
  id: string;
  amount: number;
  label: string;
  desc: string;
}

export const DONATION_CONFIG = {
  /** Nomor WhatsApp Admin (format internasional tanpa + atau spasi) */
  adminWhatsApp: '6282248200649',
  adminWhatsAppPlaceholder: false,
  /** Status QRIS saat ini sedang dalam proses pembuatan */
  qrisInProgress: true,
  /** Jalur file QRIS resmi (mis. '/qris-eduspace.png') — kosongkan selama masih dalam proses pembuatan */
  qrisImageUrl: '',
  qrisMerchantName: 'EduSpace ID — Dukungan Pengembangan',
  qrisNmid: 'Dalam proses pembuatan',
  accounts: [
    {
      id: 'bri',
      label: 'BRI',
      kind: 'bank',
      accountNumber: '3627 0102 9536 532',
      accountHolder: 'ASDAR A. MA',
      isPlaceholder: false,
    },
    {
      id: 'shopeepay',
      label: 'ShopeePay',
      kind: 'ewallet',
      accountNumber: '112082248200649',
      accountHolder: 'ASDAR',
      isPlaceholder: false,
    },
    {
      id: 'gopay',
      label: 'GoPay',
      kind: 'ewallet',
      accountNumber: '082248200649',
      accountHolder: 'GP-082248200649',
      isPlaceholder: false,
    },
  ] as DonationAccount[],
  tiers: [
    {
      id: 'tier_15k',
      amount: 15000,
      label: 'Secangkir Kopi',
      desc: 'Apresiasi ringan pemeliharaan & update rutin',
    },
    {
      id: 'tier_25k',
      amount: 25000,
      label: 'Pendukung Aktif',
      desc: 'Dukung pengembangan fitur guru & alat simulasi',
    },
    {
      id: 'tier_50k',
      amount: 50000,
      label: 'Sahabat EduSpace',
      desc: 'Dukung rilis fitur baru & kesiapan Android/Web',
    },
    {
      id: 'tier_100k',
      amount: 100000,
      label: 'Mitra Pendidikan',
      desc: 'Dukungan penuh keberlanjutan aplikasi gratis',
    },
  ] as DonationTier[],
  minCustomAmount: 5000,
  transparencyNote:
    'Seluruh fitur inti mengajar di mode Full Offline (1 perangkat) tetap gratis selamanya. EduSpace ID berjalan tanpa server database berbayar sehingga donasi sukarela dipakai untuk pemeliharaan pembaruan aplikasi, serta membuka status Pendukung dan akses mode Semi-Online multi-perangkat melalui Google Drive pribadi Anda.',
} as const;

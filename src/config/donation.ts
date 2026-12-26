/**
 * Konfigurasi tunggal halaman Donasi Sukarela Jurnal Guru.
 * Murni donasi sukarela — tanpa bonus, tanpa aktivasi, tanpa fasilitas khusus pasca-donasi.
 */
export interface DonationAccount {
  id: string;
  label: string;
  kind: 'bank' | 'ewallet';
  accountNumber: string;
  accountHolder: string;
  isPlaceholder?: boolean;
}

export const DONATION_CONFIG = {
  /** Nomor WhatsApp Admin (format internasional tanpa + atau spasi) */
  adminWhatsApp: '6282248200649',
  /** Status QRIS saat ini sedang dalam proses pembuatan */
  qrisInProgress: true,
  /** Jalur file QRIS resmi (mis. '/qris-jurnal-guru.png') — kosongkan selama masih dalam proses pembuatan */
  qrisImageUrl: '',
  qrisMerchantName: 'Jurnal Guru — Donasi Sukarela',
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
  suggestedAmounts: [10000, 20000, 50000, 100000],
  shortMessage:
    'Jurnal Guru gratis untuk semua guru. Jika aplikasi ini membantu pekerjaan Anda, donasi sukarela seikhlasnya sangat berarti untuk mendukung pemeliharaan dan pengembangannya. Tidak ada kewajiban dan tidak memengaruhi fitur apa pun.',
} as const;

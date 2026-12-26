export const APP_VERSION = '1.1.0';
export const APP_BUILD_DATE = '2026-12-25';

export interface ChangelogEntry {
  version: string;
  date: string;
  notes: string[];
}

export const APP_CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.1.0',
    date: '2026-12-25',
    notes: [
      'Pembaruan identitas resmi menjadi EduSpace ID dengan logo baru yang bersih dan tajam.',
      'Penambahan Pusat Donasi & Apresiasi Pendukung (QRIS, rekening manual, dan alur konfirmasi WhatsApp).',
      'Bonus pendukung: 4 pilihan tema aksen, 3 gaya kop dokumen resmi, dan opsi sembunyikan catatan kaki merek (otomatis terhapus bagi pengguna Semi Online).',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-25',
    notes: [
      'Rilis perdana EduSpace ID dengan identitas netral untuk seluruh guru Indonesia (umum & madrasah).',
      'Database lokal mandiri (IndexedDB) terpisah penuh dengan contoh data fiktif bersih yang siap diedit atau direset.',
      'Dukungan instalasi PWA khusus Google Chrome lengkap dengan panduan buka di Chrome dan tombol salin tautan.',
      'Fasilitas pembaruan otomatis aman yang menjaga seluruh data lokal pengguna tetap utuh.',
      'Ekspor resmi 5 format (PNG, PDF, Word, Excel, PowerPoint) dengan kop lembaga yang dapat dikustomisasi.',
    ],
  },
];

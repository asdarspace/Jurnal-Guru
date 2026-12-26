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
    date: '2026-12-26',
    notes: [
      'Pembaruan nama dan logo resmi menjadi Jurnal Guru — Aplikasi Digital.',
      'Tampilan halaman masuk disederhanakan: langsung masuk dengan Google (sinkron Google Drive pribadi).',
      'Tombol Login/Logout menggantikan ikon printer di header; tombol Sinkron kini khusus untuk sinkronisasi manual ke Google Drive.',
      'Aplikasi bersifat publik, gratis sepenuhnya, dan murni donasi sukarela tanpa aktivasi maupun fasilitas khusus pasca-donasi.',
      'Pernyataan Penafian Tanggung Jawab (Disclaimer) tersedia di menu Profil → Akun & Lembaga.',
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

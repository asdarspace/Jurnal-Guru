/**
 * Konfigurasi tunggal identitas merek, penyimpanan lokal, dan kebijakan instalasi.
 * Ubah file ini saja jika Anda ingin mengganti nama merek di seluruh aplikasi.
 */
export const BRAND_CONFIG = {
  appName: 'Jurnal Guru',
  shortName: 'Jurnal Guru',
  tagline: 'Aplikasi Digital',
  organizationFallback: 'Satuan Pendidikan / Lembaga Anda',
  description:
    'Aplikasi digital administrasi guru, presensi, buku nilai, leger, jadwal multi-lembaga, modul/RPM, bank soal, dan alat simulasi mengajar yang gratis, bersifat publik, dan semi-online (perangkat lokal & Google Drive pribadi).',
  themeColor: '#0D6A56',
  backgroundColor: '#F4F7F6',
  indexedDbName: 'EduSpaceIDDB_v1',
  indexedDbKey: 'eduspaceid_state_v1',
  backupFilePrefix: 'backup-jurnalguru',
  exportFileFallback: 'dokumen-jurnalguru',
  logoSrc: '/assets/aistudio/Logo_Jurnal_Guru_ee7f09a3.png',
  chromeOnlyInstall: true,
} as const;

export const APP_DISCLAIMER = {
  title: 'Penafian Tanggung Jawab (Disclaimer)',
  shortNotice:
    'Pengembang tidak bertanggung jawab atas segala masalah, kerugian, kehilangan data, kesalahan perhitungan, maupun dampak lain yang ditimbulkan oleh penggunaan aplikasi ini.',
  points: [
    'Aplikasi ini bersifat publik, gratis sepenuhnya, dan disediakan apa adanya (as is) tanpa jaminan dalam bentuk apa pun.',
    'Seluruh data disimpan secara mandiri di perangkat masing-masing pengguna (IndexedDB) dan/atau di akun Google Drive pribadi masing-masing pengguna — tanpa server penyimpanan milik pengembang.',
    'Pengembang tidak bertanggung jawab atas segala masalah, kerusakan, kehilangan data, gangguan layanan, kesalahan perhitungan, maupun kerugian langsung maupun tidak langsung yang ditimbulkan dari penggunaan aplikasi ini.',
    'Pengguna bertanggung jawab penuh atas keamanan akun, keakuratan data, serta pencadangan berkala data masing-masing.',
  ],
  checkboxLabel:
    'Saya telah membaca, memahami, dan menyetujui bahwa pengembang tidak bertanggung jawab atas segala masalah yang ditimbulkan oleh penggunaan aplikasi ini.',
} as const;

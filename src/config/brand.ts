/**
 * Konfigurasi tunggal identitas merek, penyimpanan lokal, dan kebijakan instalasi.
 * Ubah file ini saja jika Anda ingin mengganti nama merek di seluruh aplikasi.
 */
export const BRAND_CONFIG = {
  appName: 'EduSpace ID',
  shortName: 'EduSpace ID',
  tagline: 'Asisten Administrasi & Pembelajaran Guru Indonesia',
  organizationFallback: 'Satuan Pendidikan / Lembaga Anda',
  description:
    'Aplikasi administrasi guru, presensi, buku nilai, leger, jadwal multi-lembaga, modul/RPM, bank soal, dan alat simulasi mengajar berbasis offline-first yang dapat dipasang khusus melalui Google Chrome.',
  themeColor: '#0D6A56',
  backgroundColor: '#F4F7F6',
  indexedDbName: 'EduSpaceIDDB_v1',
  indexedDbKey: 'eduspaceid_state_v1',
  backupFilePrefix: 'backup-eduspaceid',
  exportFileFallback: 'dokumen-eduspaceid',
  logoSrc: '/assets/aistudio/Logo_32999ccd.webp',
  chromeOnlyInstall: true,
} as const;

import { BehaviorPointType } from './types';

export const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const SCHED_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export const SCHOOL_LEVELS_MADRASAH = ['RA', 'MI', 'MTs', 'MA', 'MAK', 'Pondok / Diniyah'];
export const SCHOOL_LEVELS_SEKOLAH = ['PAUD/TK', 'SD', 'SMP', 'SMA', 'SMK'];

export const CASE_CATS: Record<string, string[]> = {
  Prestasi: ['Tahfidz / Keagamaan', 'Akademik / Olimpiade', 'Olahraga / Seni', 'Kepemimpinan / Akhlak', 'Lainnya'],
  'Kasus / Pelanggaran': ['Kedisiplinan', 'Ketertiban Kelas', 'Seragam / Atribut', 'Etika / Sopan Santun', 'Kehadiran', 'Lainnya'],
  'Bimbingan / Konseling': ['Kesulitan Belajar', 'Motivasi & Emosi', 'Pergaulan Teman', 'Komunikasi Wali', 'Lainnya']
};

export const DEFAULT_SUBJECTS = [
  'Matematika', 'Bahasa Indonesia', 'IPAS', "Al-Qur'an Hadis", 'Fiqih', 'Akidah Akhlak',
  'SKI', 'Bahasa Arab', 'Pendidikan Pancasila', 'Seni Budaya', 'PJOK', 'Bahasa Inggris'
];

export const DEFAULT_POINT_TYPES: BehaviorPointType[] = [
  { id: 'pt1', name: 'Tahfidz / Setoran Lancar', type: 'pos', points: 10, icon: '📖' },
  { id: 'pt2', name: 'Shalat Dhuha / Jamaah Tertib', type: 'pos', points: 5, icon: '🕌' },
  { id: 'pt3', name: 'Aktif & Berani Bertanya', type: 'pos', points: 5, icon: '🙋' },
  { id: 'pt4', name: 'Membantu Teman / Piket Rapi', type: 'pos', points: 5, icon: '🤝' },
  { id: 'pt5', name: 'Juara / Prestasi Kelas', type: 'pos', points: 15, icon: '🏆' },
  { id: 'pt6', name: 'Terlambat Masuk Kelas', type: 'neg', points: -3, icon: '⏰' },
  { id: 'pt7', name: 'Tidak Mengerjakan Tugas', type: 'neg', points: -5, icon: '📝' },
  { id: 'pt8', name: 'Mengganggu Teman', type: 'neg', points: -5, icon: '⚠️' },
  { id: 'pt9', name: 'Atribut Seragam Tidak Lengkap', type: 'neg', points: -2, icon: '👔' }
];

export const ASSESSMENT_TYPES = [
  'Penilaian Harian (PH)',
  'Tugas / PR',
  'Kuis',
  'Praktik / Unjuk Kerja',
  'Proyek / Portofolio',
  'STS / PTS',
  'SAS / PAS',
  'Observasi / Sikap',
  'Remedial'
];

export const DEFAULT_WEIGHTS: Record<string, number> = {
  'Penilaian Harian (PH)': 30,
  'Tugas / PR': 15,
  'Kuis': 10,
  'Praktik / Unjuk Kerja': 10,
  'Proyek / Portofolio': 10,
  'STS / PTS': 10,
  'SAS / PAS': 15,
  'Observasi / Sikap': 0,
  'Remedial': 0
};

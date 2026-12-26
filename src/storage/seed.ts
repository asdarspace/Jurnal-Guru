import { DEFAULT_POINT_TYPES, DEFAULT_SUBJECTS, DEFAULT_WEIGHTS } from '../constants';
import { createDefaultAppAccess } from '../domain/supporter';
import { AppState } from '../types';
import { getActiveSchedDay, getTodayISO, getYesterdayISO } from '../utils/core';
import { SAMPLE_CLASSES, SAMPLE_SCHOOL_MTS_ID, SAMPLE_SCHOOL_SD_ID, SAMPLE_STUDENTS } from './sampleStudents';

export function getDefaultState(): AppState {
  const today = getTodayISO();
  const yest = getYesterdayISO();
  const day = getActiveSchedDay();
  const nowISO = new Date().toISOString();

  const sdSubjects = [
    'Matematika',
    'Bahasa Indonesia',
    'IPAS',
    'Pendidikan Pancasila',
    'Seni Budaya',
    'PJOK',
    'Bahasa Inggris'
  ];
  const mtsSubjects = [
    'Matematika',
    'Bahasa Indonesia',
    'Bahasa Inggris',
    'IPA',
    "Al-Qur'an Hadis",
    'Fiqih'
  ];

  const sampleStudents = SAMPLE_STUDENTS.map(m => ({ ...m, updatedAt: nowISO, syncStatus: 'local' as const }));

  return {
    schemaVersion: 4,
    theme: 'light',
    kktp: 75,
    activeSchoolId: 'ALL',
    activeClassId: '5A',
    activeMapel: 'Matematika',
    settings: {
      pinHash: '',
      pinSalt: '',
      lockKasus: false,
      lastBackupAt: today,
      backupIntervalDays: 7,
      backupSnoozedUntil: '',
      schedReminder: true,
      largeText: false,
      desktopFrame: 'full'
    },
    profile: {
      nama: 'Nama Guru, S.Pd.',
      nip: '',
      status: 'Guru Kelas & Mata Pelajaran',
      kota: 'Kota Anda',
      tahunAjaran: '2026/2027',
      semester: 'Ganjil',
      photoDataUrl: null,
      logoDataUrl: null
    },
    schools: [
      {
        id: SAMPLE_SCHOOL_SD_ID,
        name: 'SD Nusantara Harapan',
        type: 'sekolah',
        level: 'SD',
        headmaster: 'Kepala Sekolah, M.Pd.',
        city: 'Kota Anda',
        npsn: '',
        roleDefault: 'kelas',
        updatedAt: nowISO,
        syncStatus: 'local'
      },
      {
        id: SAMPLE_SCHOOL_MTS_ID,
        name: 'MTs Bina Cendekia',
        type: 'madrasah',
        level: 'MTs',
        headmaster: 'Kepala Madrasah, M.Pd.',
        city: 'Kota Anda',
        npsn: '',
        roleDefault: 'mapel',
        updatedAt: nowISO,
        syncStatus: 'local'
      }
    ],
    classes: [
      ...SAMPLE_CLASSES.map(c => ({ ...c, updatedAt: nowISO, syncStatus: 'local' as const }))
    ],
    subjects: [...DEFAULT_SUBJECTS],
    subjectsByClass: {
      '5A': [...sdSubjects],
      'VII-A': [...mtsSubjects]
    },
    subjectKktpByName: {
      Matematika: 72,
      'Bahasa Indonesia': 75,
      IPAS: 75,
      'Pendidikan Pancasila': 75,
      'Seni Budaya': 78,
      PJOK: 75,
      'Bahasa Inggris': 72,
      IPA: 75,
      "Al-Qur'an Hadis": 75,
      Fiqih: 75
    },
    catWeights: { ...DEFAULT_WEIGHTS },
    catWeightsByKey: {},
    customTypes: [],
    customDesc: {},
    savedGroups: {},
    behaviorGradeLinks: {},
    students: [...sampleStudents],
    attendance: {
      [today]: {
        '5A': {
          stu_5a_01: { status: 'H', note: '' },
          stu_5a_02: { status: 'H', note: '' },
          stu_5a_03: { status: 'S', note: 'Demam ringan' },
          stu_5a_04: { status: 'H', note: '' },
          stu_5a_05: { status: 'H', note: '' },
          stu_5a_06: { status: 'H', note: '' },
          stu_5a_07: { status: 'T', note: 'Terlambat 5 menit' },
          stu_5a_08: { status: 'H', note: '' }
        }
      },
      [yest]: {
        '5A': {
          stu_5a_01: { status: 'H', note: '' },
          stu_5a_02: { status: 'H', note: '' },
          stu_5a_03: { status: 'H', note: '' },
          stu_5a_04: { status: 'H', note: '' },
          stu_5a_05: { status: 'I', note: 'Izin keluarga' },
          stu_5a_06: { status: 'H', note: '' },
          stu_5a_07: { status: 'H', note: '' },
          stu_5a_08: { status: 'H', note: '' }
        }
      }
    },
    assessments: [
      { id: 'as1', classId: '5A', mapel: 'Matematika', name: 'PH 1 Pecahan', type: 'Penilaian Harian (PH)', date: yest, maxScore: 100, tp: 'Menjumlahkan pecahan berbeda penyebut', tpId: 'tp_mtk_1' },
      { id: 'as2', classId: '5A', mapel: 'Matematika', name: 'Tugas LKPD Pecahan', type: 'Tugas / PR', date: today, maxScore: 100, tp: 'Menyelesaikan soal cerita pecahan', tpId: 'tp_mtk_2' },
      { id: 'as3', classId: '5A', mapel: 'Matematika', name: 'SAS Ganjil', type: 'SAS / PAS', date: today, maxScore: 100, tp: 'Capaian semester ganjil', tpId: 'tp_mtk_1' },
      { id: 'as4', classId: '5A', mapel: 'Bahasa Indonesia', name: 'PH 1 Ide Pokok', type: 'Penilaian Harian (PH)', date: today, maxScore: 100, tp: 'Menemukan ide pokok paragraf', tpId: 'tp_bindo_1' }
    ],
    grades: {
      stu_5a_01: { as1: 86, as2: 90, as3: 84, as4: 88 },
      stu_5a_02: { as1: 94, as2: 96, as3: 92, as4: 95 },
      stu_5a_03: { as1: 68, as2: 74, as3: 70, as4: 78 },
      stu_5a_04: { as1: 92, as2: 94, as3: 90, as4: 92 },
      stu_5a_05: { as1: 76, as2: 80, as3: 75, as4: 82 },
      stu_5a_06: { as1: 88, as2: 90, as3: 86, as4: 90 },
      stu_5a_07: { as1: 72, as2: 78, as3: 74, as4: 79 },
      stu_5a_08: { as1: 84, as2: 88, as3: 82, as4: 86 }
    },
    pointTypes: DEFAULT_POINT_TYPES.map(p => ({ ...p })),
    behaviorLog: [
      { id: 'bl1', studentId: 'stu_5a_02', typeId: 'pt3', name: 'Aktif & Berani Bertanya', points: 5, date: today, note: 'Aktif berdiskusi di kelas' },
      { id: 'bl2', studentId: 'stu_5a_04', typeId: 'pt4', name: 'Membantu Teman / Piket Rapi', points: 5, date: today, note: 'Merapikan pojok baca' },
      { id: 'bl3', studentId: 'stu_5a_07', typeId: 'pt6', name: 'Terlambat Masuk Kelas', points: -3, date: today, note: 'Terlambat 5 menit' }
    ],
    cases: [
      {
        id: 'cs1',
        studentId: 'stu_5a_02',
        type: 'Prestasi',
        category: 'Akademik / Olimpiade',
        date: today,
        title: 'Juara 2 Lomba Cerdas Cermat Tingkat Kecamatan',
        desc: 'Mewakili sekolah pada cabang literasi & numerasi.',
        followup: 'Apresiasi saat upacara bendera hari Senin.',
        status: 'Selesai',
        syncPoints: true,
        pointsVal: 15,
        photo: null,
        parentSign: null,
        parentSignAt: ''
      },
      {
        id: 'cs2',
        studentId: 'stu_5a_03',
        type: 'Bimbingan / Konseling',
        category: 'Kesulitan Belajar',
        date: today,
        title: 'Pendampingan Operasi Pecahan',
        desc: 'Perlu latihan tambahan menyamakan penyebut KPK.',
        followup: 'Remedial terpandu 15 menit setelah jam pelajaran.',
        status: 'Proses',
        syncPoints: false,
        pointsVal: 0,
        photo: null,
        parentSign: null,
        parentSignAt: ''
      }
    ],
    schedules: [
      { id: 'sc1', schoolId: SAMPLE_SCHOOL_SD_ID, classId: '5A', mapel: 'Matematika', day, time: '07:30–08:40', period: '1–2', room: 'R. 5A', teacher: 'Nama Guru, S.Pd.' },
      { id: 'sc2', schoolId: SAMPLE_SCHOOL_SD_ID, classId: '5A', mapel: 'Bahasa Indonesia', day, time: '08:50–10:00', period: '3–4', room: 'R. 5A', teacher: 'Nama Guru, S.Pd.' },
      { id: 'sc3', schoolId: SAMPLE_SCHOOL_MTS_ID, classId: 'VII-A', mapel: 'Matematika', day: 'Senin', time: '10:15–11:35', period: '5–6', room: 'R. VII-A', teacher: 'Nama Guru, S.Pd.' },
      { id: 'sc4', schoolId: SAMPLE_SCHOOL_SD_ID, classId: '5A', mapel: 'IPAS', day: 'Selasa', time: '07:30–08:40', period: '1–2', room: 'R. 5A', teacher: 'Nama Guru, S.Pd.' }
    ],
    agendas: [
      { id: 'ag1', schoolId: SAMPLE_SCHOOL_SD_ID, date: today, title: 'Rapat Evaluasi Tengah Semester', place: 'Ruang Guru', note: 'Membawa rekap presensi dan leger nilai.' }
    ],
    journals: [
      {
        id: 'jn1',
        schoolId: SAMPLE_SCHOOL_SD_ID,
        classId: '5A',
        mapel: 'Matematika',
        date: today,
        period: '1–2',
        topic: 'Penjumlahan Pecahan Campuran',
        method: 'Diskusi Kelompok & Kartu Pecahan',
        att: 'H:6 T:1 I:0 S:1 A:0',
        reflection: 'Sebagian besar murid cepat paham dengan media kertas lipat.',
        followup: 'Latihan soal nomor 1–5.',
        photo: null,
        tpId: 'tp_mtk_1'
      }
    ],
    moduls: [
      {
        id: 'md1',
        kind: 'Materi',
        classId: '5A',
        mapel: 'Matematika',
        alokasi: '2 x 35 menit',
        title: 'Materi Ajar: Operasi Pecahan Campuran',
        tujuan: '1. Memahami konsep pecahan senilai.\n2. Menjumlahkan pecahan berbeda penyebut.',
        isi: '## Langkah Utama\n- Ubah pecahan campuran menjadi pecahan biasa.\n- Samakan penyebut memakai **KPK**.\n- Jumlahkan pembilang lalu sederhanakan.\n\nRumus cepat: a/b + c/d = (a×d + b×c) ÷ (b×d)',
        refLink: '',
        asesmen: '5 soal latihan tertulis dan tanya jawab lisan.',
        attachmentName: '',
        attachmentData: null
      },
      {
        id: 'md2',
        kind: 'RPM',
        classId: '5A',
        mapel: 'Bahasa Indonesia',
        alokasi: '2 x 35 menit',
        title: 'RPM: Menemukan Ide Pokok Paragraf',
        tujuan: 'Peserta didik mampu mengidentifikasi kalimat utama dan ide pokok dari teks informatif.',
        isi: '## Memahami\nMembaca teks pendek bersama-sama dan menandai kalimat penting.\n## Mengaplikasi\n- Diskusi berpasangan merangkum ide pokok tiap paragraf.\n## Merefleksi\n- Murid mempresentasikan kesimpulan secara singkat.',
        refLink: '',
        asesmen: 'Lembar kerja analisis paragraf & tanya jawab lisan.',
        attachmentName: '',
        attachmentData: null
      }
    ],
    questions: [
      { id: 'q1', type: 'PG', mapel: 'Matematika', classId: '5A', tp: 'Operasi Pecahan', score: 10, level: 'Mudah', hots: false, isArabic: false, stimulus: '', text: 'Hasil dari 1/2 + 1/4 adalah ...', options: ['1/6', '2/6', '3/4', '1'], answer: 'C', explanation: '1/2 = 2/4, sehingga 2/4 + 1/4 = 3/4.', image: null },
      { id: 'q2', type: 'PGK', mapel: 'Matematika', classId: '5A', tp: 'Bilangan Prima', score: 15, level: 'Sedang', hots: false, isArabic: false, stimulus: '', text: 'Manakah di antara angka berikut yang termasuk bilangan prima?', options: ['2', '4', '5', '9'], answer: ['A', 'C'], explanation: 'Bilangan prima hanya memiliki 2 faktor: 1 dan dirinya sendiri.', image: null },
      { id: 'q3', type: 'BS', mapel: 'Bahasa Indonesia', classId: '5A', tp: 'Ide Pokok', score: 15, level: 'Sedang', hots: false, isArabic: false, stimulus: '', text: 'Tentukan Benar atau Salah untuk pernyataan berikut!', items: [{ s: 'Ide pokok selalu berada di kalimat pertama saja', a: 'S' }, { s: 'Paragraf yang baik memiliki satu gagasan utama', a: 'B' }], answer: '', explanation: 'Ide pokok dapat terletak di awal, akhir, atau campuran.', image: null },
      { id: 'q4', type: 'Menjodohkan', mapel: 'IPAS', classId: '5A', tp: 'Ekosistem', score: 20, level: 'Sedang', hots: false, isArabic: false, stimulus: '', text: 'Jodohkan komponen ekosistem dengan perannya!', pairs: [{ l: 'Tumbuhan hijau', r: 'Produsen' }, { l: 'Kelinci', r: 'Konsumen I' }, { l: 'Jamur', r: 'Pengurai' }], answer: '', explanation: 'Rantai makanan tersusun dari produsen, konsumen, dan pengurai.', image: null }
    ],
    examPackages: [
      { id: 'pk1', title: 'Evaluasi Tengah Semester — Kelas 5A', mapel: 'Matematika', classId: '5A', duration: 60, instructions: '1. Berdoalah sebelum mengerjakan.\n2. Kerjakan soal yang paling mudah terlebih dahulu.', questionIds: ['q1', 'q2', 'q3', 'q4'] }
    ],
    tasks: [
      {
        id: 'tk1',
        classId: '5A',
        mapel: 'Matematika',
        title: 'LKPD Penjumlahan Pecahan',
        category: 'Tugas / PR',
        tp: 'Menjumlahkan pecahan berbeda penyebut',
        instruction: 'Kerjakan soal 1–5 di buku tulis beserta langkah KPK-nya.',
        submissionType: 'Buku Tulis',
        rubric: 'Ketepatan langkah (60%), Kerapian (40%)',
        refLink: '',
        startDate: today,
        deadline: today,
        duration: '30 menit',
        priority: 'Sedang',
        maxScore: 100,
        mode: 'Individu',
        groupSize: 4,
        targetType: 'all',
        targetIds: [],
        allowLate: true,
        notifyParent: true,
        linkAssessmentId: 'as2',
        submissions: {
          stu_5a_01: { st: 'Dinilai', score: 90 },
          stu_5a_02: { st: 'Dinilai', score: 96 },
          stu_5a_04: { st: 'Dikumpulkan', score: '' },
          stu_5a_06: { st: 'Dikumpulkan', score: '' }
        }
      }
    ],
    archives: [],
    piketByClass: {},
    cps: [
      {
        id: 'cp_mtk_c',
        code: 'CP-MTK-C',
        mapel: 'Matematika',
        fase: 'C',
        classId: '5A',
        semester: 'Ganjil',
        desc: 'Peserta didik dapat membandingkan dan mengurutkan berbagai pecahan serta melakukan operasi penjumlahan dan pengurangan pecahan.',
        updatedAt: nowISO,
        syncStatus: 'local'
      },
      {
        id: 'cp_bindo_c',
        code: 'CP-IND-C',
        mapel: 'Bahasa Indonesia',
        fase: 'C',
        classId: '5A',
        semester: 'Ganjil',
        desc: 'Peserta didik mampu mengidentifikasi ide pokok dan informasi pendukung dalam teks deskripsi, narasi, dan eksposisi sederhana.',
        updatedAt: nowISO,
        syncStatus: 'local'
      }
    ],
    tps: [
      {
        id: 'tp_mtk_1',
        cpId: 'cp_mtk_c',
        code: 'TP-MTK-1',
        mapel: 'Matematika',
        classId: '5A',
        semester: 'Ganjil',
        desc: 'Menjumlahkan pecahan berbeda penyebut',
        kktp: 72,
        updatedAt: nowISO,
        syncStatus: 'local'
      },
      {
        id: 'tp_mtk_2',
        cpId: 'cp_mtk_c',
        code: 'TP-MTK-2',
        mapel: 'Matematika',
        classId: '5A',
        semester: 'Ganjil',
        desc: 'Menyelesaikan soal cerita pecahan',
        kktp: 75,
        updatedAt: nowISO,
        syncStatus: 'local'
      },
      {
        id: 'tp_bindo_1',
        cpId: 'cp_bindo_c',
        code: 'TP-IND-1',
        mapel: 'Bahasa Indonesia',
        classId: '5A',
        semester: 'Ganjil',
        desc: 'Menemukan ide pokok paragraf',
        kktp: 75,
        updatedAt: nowISO,
        syncStatus: 'local'
      }
    ],
    atps: [
      {
        id: 'atp_mtk_1',
        tpId: 'tp_mtk_1',
        mapel: 'Matematika',
        classId: '5A',
        semester: 'Ganjil',
        order: 1,
        alokasiJP: 4,
        notes: 'Mulai dengan media kertas lipat & KPK',
        updatedAt: nowISO,
        syncStatus: 'local'
      },
      {
        id: 'atp_mtk_2',
        tpId: 'tp_mtk_2',
        mapel: 'Matematika',
        classId: '5A',
        semester: 'Ganjil',
        order: 2,
        alokasiJP: 4,
        notes: 'Latihan kontekstual & LKPD',
        updatedAt: nowISO,
        syncStatus: 'local'
      },
      {
        id: 'atp_bindo_1',
        tpId: 'tp_bindo_1',
        mapel: 'Bahasa Indonesia',
        classId: '5A',
        semester: 'Ganjil',
        order: 1,
        alokasiJP: 3,
        notes: 'Diskusi teks bacaan pendek',
        updatedAt: nowISO,
        syncStatus: 'local'
      }
    ],
    appAccess: createDefaultAppAccess()
  };
}

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addDaysISO,
  addPiketMember,
  archiveAndPromoteYear,
  buildClassPiketRows,
  buildGradeDistribution,
  buildLegerKelas,
  buildLegerMapel,
  buildNotifications,
  buildScheduleTableRows,
  buildSnakeDraftGroups,
  buildStudentIndividualReport,
  buildTeachingHoursRecap,
  buildWhatsAppSummaryText,
  clampPdfPage,
  clampPdfZoom,
  computeBehaviorLinkedScore,
  computeFinalScore,
  convertUnitValue,
  distributePiketEvenly,
  deleteSubjectWithRefs,
  ensureSubjectsSynced,
  evaluateScientificExpr,
  findScheduleConflicts,
  formatAttendanceShort,
  gcdTwo,
  getActiveFilteredClasses,
  getBackupReminderStatus,
  getEffectiveClassFilter,
  getEffectiveMapelFilter,
  getEffectiveRole,
  getRoleFilterTriggerLabel,
  getSubjectsForClass,
  getSubjectsForScope,
  getKktpForAssessment,
  getKktpForSubject,
  getKktpForTp,
  getPredikat,
  getSemesterMonthPrefixes,
  getStudentAttendanceSummary,
  hasHomeroomDuty,
  isMenuVisibleForRole,
  lcmTwo,
  LEGACY_DEFAULT_CLASS_IDS,
  LEGACY_DEMO_STUDENT_IDS,
  migrateLegacyDefaultClasses,
  normalizeLetterNumber,
  parseCurriculumCSV,
  parseGradesCSV,
  parsePeriodCount,
  parseQuestionCSV,
  PIKET_DAYS,
  removePiketMember,
  renameSubjectWithRefs,
  shouldShowHomeroomFeatures,
  stepPdfZoom,
  suggestNextAtpOrder,
  suggestNextCpCode,
  suggestNextTahunAjaran,
  suggestNextTpCode,
  syncBehaviorPointsToGrades,
  upsertCaseRecord
} from './calculations';
import { getDefaultState } from '../storage/seed';
import { AppState } from '../types';
import { parseCSV, parseTimeRange } from '../utils/core';

function makeMinimalState(): AppState {
  return {
    schemaVersion: 2,
    theme: 'light',
    kktp: 75,
    activeSchoolId: 'ALL',
    activeClassId: 'V-A',
    activeMapel: 'Matematika',
    settings: {
      pinHash: 'abc',
      pinSalt: 'def',
      lockKasus: true,
      lastBackupAt: '2026-12-01',
      schedReminder: true,
      largeText: false,
      desktopFrame: 'full'
    },
    profile: {
      nama: 'Guru Uji',
      nip: '123',
      status: 'Guru',
      kota: 'Kota Uji',
      tahunAjaran: '2026/2027',
      semester: 'Ganjil',
      photoDataUrl: null,
      logoDataUrl: null
    },
    schools: [
      { id: 'sch1', name: 'SD Nusantara', type: 'sekolah', level: 'SD', headmaster: 'Kepala A', city: 'Kota Uji', roleDefault: 'kelas' },
      { id: 'sch2', name: 'MTs Cendekia', type: 'madrasah', level: 'MTs', headmaster: 'Kamad B', city: 'Kota Uji', roleDefault: 'mapel' }
    ],
    classes: [
      { id: 'V-A', schoolId: 'sch1', name: 'Kelas V-A', roleType: 'kelas' },
      { id: 'VII-A', schoolId: 'sch2', name: 'Kelas VII-A', roleType: 'mapel' }
    ],
    subjects: ['Matematika', 'Fiqih'],
    subjectsByClass: {
      'V-A': ['Matematika', 'Fiqih'],
      'VII-A': ['Matematika']
    },
    catWeights: {
      'Penilaian Harian (PH)': 60,
      'Tugas / PR': 40,
      'Observasi / Sikap': 0,
      'Remedial': 0
    },
    catWeightsByKey: {},
    customTypes: [],
    customDesc: {},
    savedGroups: {},
    behaviorGradeLinks: {
      'V-A__Matematika': {
        id: 'V-A__Matematika',
        classId: 'V-A',
        mapel: 'Matematika',
        enabled: true,
        assessmentId: 'as_sikap',
        columnName: 'Sikap / Poin Perilaku',
        assessmentType: 'Observasi / Sikap',
        baseScore: 80,
        pointScale: 1,
        minScore: 0,
        maxScore: 100
      }
    },
    students: [
      { id: 's1', classId: 'V-A', nisn: '001', name: 'Ali', gender: 'L', parent: 'P1', wa: '6281' },
      { id: 's2', classId: 'V-A', nisn: '002', name: 'Budi', gender: 'L', parent: 'P2', wa: '6282' },
      { id: 's3', classId: 'V-A', nisn: '003', name: 'Citra', gender: 'P', parent: 'P3', wa: '6283' }
    ],
    attendance: {
      '2026-12-20': {
        'V-A': {
          s1: { status: 'H', note: '' },
          s2: { status: 'S', note: 'Demam' },
          s3: { status: 'H', note: '' }
        }
      }
    },
    assessments: [
      { id: 'a1', classId: 'V-A', mapel: 'Matematika', name: 'PH 1', type: 'Penilaian Harian (PH)', date: '2026-12-10', maxScore: 100, tp: 'Pecahan' },
      { id: 'a2', classId: 'V-A', mapel: 'Matematika', name: 'Tugas 1', type: 'Tugas / PR', date: '2026-12-12', maxScore: 100, tp: 'LKPD' },
      { id: 'a_rem', classId: 'V-A', mapel: 'Matematika', name: 'Remedial PH', type: 'Remedial', date: '2026-12-15', maxScore: 100, tp: 'Remedial' },
      { id: 'as_sikap', classId: 'V-A', mapel: 'Matematika', name: 'Sikap / Poin Perilaku', type: 'Observasi / Sikap', date: '2026-12-20', maxScore: 100, tp: 'Poin Perilaku', isBehaviorLinked: true },
      { id: 'a3', classId: 'V-A', mapel: 'Fiqih', name: 'PH Fiqih', type: 'Penilaian Harian (PH)', date: '2026-12-11', maxScore: 100, tp: 'Shalat' }
    ],
    grades: {
      s1: { a1: 90, a2: 80, a3: 95 },
      s2: { a1: 60, a2: 70, a_rem: 88, a3: 80 }, // Remedial caps a1 (60) up to KKTP (75)
      s3: { a1: 90, a2: 80, a3: 85 } // Same Math score as s1 -> tie rank in Leger Mapel
    },
    pointTypes: [],
    behaviorLog: [
      { id: 'b1', studentId: 's1', typeId: 'pt1', name: 'Rajin', points: 35, date: '2026-12-10', note: '' }, // 80+35=115 -> clamped 100
      { id: 'b2', studentId: 's2', typeId: 'pt6', name: 'Terlambat', points: -12, date: '2026-12-10', note: '' } // 80-12=68
    ],
    cases: [
      { id: 'c1', studentId: 's2', type: 'Kasus / Pelanggaran', category: 'Disiplin', date: '2026-12-10', title: 'Kasus Rahasia', desc: '', followup: '', status: 'Proses', syncPoints: false, pointsVal: 0, photo: null, parentSign: null, parentSignAt: '' }
    ],
    schedules: [
      { id: 'sc1', schoolId: 'sch1', classId: 'V-A', mapel: 'Matematika', day: 'Senin', time: '07:30–08:40', period: '1–2', room: 'R1' },
      { id: 'sc2', schoolId: 'sch2', classId: 'VII-A', mapel: 'Matematika', day: 'Senin', time: '09:00–10:10', period: '3–4', room: 'R2' }
    ],
    agendas: [],
    journals: [],
    moduls: [],
    questions: [],
    examPackages: [],
    tasks: []
  };
}

describe('Domain Calculations — EduSpace ID', () => {
  it('clamps behavior-linked scores cleanly between minScore and maxScore', () => {
    const cfg = { baseScore: 80, pointScale: 1, minScore: 0, maxScore: 100 };
    assert.equal(computeBehaviorLinkedScore(10, cfg), 90);
    assert.equal(computeBehaviorLinkedScore(50, cfg), 100);
    assert.equal(computeBehaviorLinkedScore(-120, cfg), 0);
    assert.equal(computeBehaviorLinkedScore(-5, { baseScore: 75, pointScale: 2, minScore: 50, maxScore: 95 }), 65);
  });

  it('syncs behavior logs into the linked gradebook assessment column', () => {
    const state = makeMinimalState();
    const { grades, syncedCount } = syncBehaviorPointsToGrades(state);
    assert.equal(syncedCount, 3);
    assert.equal(grades.s1.as_sikap, 100); // 80 + 35 clamped to 100
    assert.equal(grades.s2.as_sikap, 68);  // 80 - 12
    assert.equal(grades.s3.as_sikap, 80);  // 80 + 0
  });

  it('computes weighted final scores and applies KKTP cap on remedial', () => {
    const state = makeMinimalState();
    // s1: PH 90 (60%) + Tugas 80 (40%) = 54 + 32 = 86
    assert.equal(computeFinalScore(state, 's1', 'V-A', 'Matematika'), 86);
    // s2: both PH 60 and Tugas 70 are below KKTP 75, lifted by remedial 88 (capped at KKTP 75) -> 75*0.6 + 75*0.4 = 75
    assert.equal(computeFinalScore(state, 's2', 'V-A', 'Matematika'), 75);
    assert.equal(getPredikat(86, 75).grade, 'B');
    assert.equal(getPredikat(73, 75).grade, 'D');
  });

  it('builds Leger per Mapel with competition ranking and statistics', () => {
    const state = makeMinimalState();
    const leger = buildLegerMapel(state, 'V-A', 'Matematika');
    const s1 = leger.rows.find(r => r.student.id === 's1')!;
    const s3 = leger.rows.find(r => r.student.id === 's3')!;
    const s2 = leger.rows.find(r => r.student.id === 's2')!;
    assert.equal(s1.rank, 1);
    assert.equal(s3.rank, 1);
    assert.equal(s2.rank, 3);
    assert.equal(leger.tuntasCount, 3);
    assert.equal(leger.highest, 86);
    assert.equal(leger.lowest, 75);
  });

  it('builds Leger per Kelas combining all subjects, attendance, and behavior points', () => {
    const state = makeMinimalState();
    const leger = buildLegerKelas(state, 'V-A', '2026-12');
    assert.deepEqual(leger.subjects, ['Matematika', 'Fiqih']);
    const s1 = leger.rows.find(r => r.student.id === 's1')!;
    // s1: Math 86, Fiqih 95 -> avg 90.5, rank 1
    assert.equal(s1.averageScore, 90.5);
    assert.equal(s1.rank, 1);
    assert.equal(s1.attendance.H, 1);
    assert.equal(s1.behaviorPoints, 35);
    const s3 = leger.rows.find(r => r.student.id === 's3')!;
    // s3: Math 86, Fiqih 85 -> avg 85.5, rank 2
    assert.equal(s3.averageScore, 85.5);
    assert.equal(s3.rank, 2);
  });

  it('detects schedule conflicts across different schools', () => {
    const state = makeMinimalState();
    const overlap = findScheduleConflicts(state.schedules, {
      day: 'Senin',
      time: '08:20–09:30',
      schoolId: 'sch2'
    });
    assert.equal(overlap.length, 2); // overlaps both sch1 (07:30-08:40) and sch2 (09:00-10:10)

    const noOverlap = findScheduleConflicts(state.schedules, {
      day: 'Senin',
      time: '08:40–09:00'
    });
    assert.equal(noOverlap.length, 0);
  });

  it('hides case titles inside notifications when PIN lock is active', () => {
    const state = makeMinimalState();
    const locked = buildNotifications(state, false, '2026-12-20');
    assert.ok(locked.some(n => n.id === 'n_case_locked'));
    assert.ok(!locked.some(n => n.title.includes('Kasus Rahasia')));

    const unlocked = buildNotifications(state, true, '2026-12-20');
    assert.ok(unlocked.some(n => n.title.includes('Kasus Rahasia')));
  });

  it('parses semicolon CSV and time ranges accurately', () => {
    const rows = parseCSV('NISN;Nama;JK\n001;"Ahmad, Ali";L\n002;Aisyah;P');
    assert.equal(rows.length, 3);
    assert.equal(rows[1][1], 'Ahmad, Ali');
    assert.deepEqual(parseTimeRange('07:30–08:40'), [450, 520]);
    assert.equal(parseTimeRange('09:00-08:00'), null);
  });

  it('builds balanced snake-draft groups ordered by student score', () => {
    const groups = buildSnakeDraftGroups(
      [
        { name: 'A', score: 98 },
        { name: 'B', score: 90 },
        { name: 'C', score: 75 },
        { name: 'D', score: 65 }
      ],
      2
    );
    // Row 0 forward: A->0, B->1. Row 1 reverse: C->1, D->0.
    assert.deepEqual(groups[0], ['A', 'D']);
    assert.deepEqual(groups[1], ['B', 'C']);
  });

  it('parses Bank Soal CSV and bulk Grades CSV safely', () => {
    const qCsv = 'Tipe,Pertanyaan,OpsiA,OpsiB,OpsiC,OpsiD,Kunci,TP,Level,Skor,Pembahasan\nPG,"Berapa 2+3?",4,5,6,7,B,Penjumlahan,Mudah,10,"2+3=5"\nIsian,"Ibukota Indonesia?",,,,,Jakarta,Geografi,Sedang,15,""';
    const qs = parseQuestionCSV(qCsv, 'V-A', 'Matematika');
    assert.equal(qs.length, 2);
    assert.equal(qs[0].type, 'PG');
    assert.equal(qs[0].options?.[1], '5');
    assert.equal(qs[0].answer, 'B');
    assert.equal(qs[1].type, 'Isian');

    const state = makeMinimalState();
    const gCsv = 'NISN;Nama Murid;Nilai\n001;Ali;105\n;Budi;82,5\n999;TidakAda;70';
    const res = parseGradesCSV(gCsv, state.students, 100);
    assert.equal(res.matched.s1, 100); // clamped
    assert.equal(res.matched.s2, 82.5);
    assert.deepEqual(res.unmatched, ['TidakAda']);
  });

  it('parses period ranges and aggregates weekly teaching hours per school', () => {
    assert.equal(parsePeriodCount('1–2'), 2);
    assert.equal(parsePeriodCount('Jam 3-5'), 3);
    assert.equal(parsePeriodCount('1,2,3,4'), 4);
    assert.equal(parsePeriodCount('2'), 1);

    const state = makeMinimalState();
    const recap = buildTeachingHoursRecap(state, 24);
    assert.equal(recap.totalJP, 4);
    assert.equal(recap.totalMinutes, 140); // 70 + 70
    assert.equal(recap.bySchool.length, 2);
    assert.equal(recap.bySchool[0].totalJP, 2);
    assert.equal(recap.bySchool[1].totalJP, 2);
    assert.equal(recap.shortfallJP, 20);
    assert.equal(recap.meetsCertification, false);
  });

  it('builds individual student report combining grades, rank, attendance, and behavior', () => {
    const state = makeMinimalState();
    const rep = buildStudentIndividualReport(state, 's1', '2026-12');
    assert.ok(rep);
    assert.equal(rep.student.name, 'Ali');
    assert.equal(rep.school?.name, 'SD Nusantara');
    assert.equal(rep.overallRank, 1);
    assert.equal(rep.classSize, 3);
    assert.equal(rep.averageScore, 90.5);
    assert.equal(rep.attendance.H, 1);
    assert.equal(rep.behaviorPoints, 35);
    assert.equal(rep.subjectRows.length, 2);
    assert.equal(rep.behaviorLogs.length, 1);
    assert.equal(buildStudentIndividualReport(state, 'missing-id'), null);
  });

  it('formats attendance summaries and computes predicate distribution', () => {
    const state = makeMinimalState();
    assert.equal(
      formatAttendanceShort(state.attendance['2026-12-20']['V-A']),
      'H:2 T:0 I:0 S:1 A:0'
    );
    assert.equal(formatAttendanceShort(undefined), 'H:0 T:0 I:0 S:0 A:0');

    const dist = buildGradeDistribution([
      { finalScore: 95, predikat: 'A', tuntas: true },
      { finalScore: 86, predikat: 'B', tuntas: true },
      { finalScore: 76, predikat: 'C', tuntas: true },
      { finalScore: 68, predikat: 'D', tuntas: false },
      { finalScore: null, predikat: '-', tuntas: false }
    ]);
    assert.deepEqual(dist.counts, { A: 1, B: 1, C: 1, D: 1, ungraded: 1 });
    assert.equal(dist.tuntasCount, 3);
    assert.equal(dist.remedialCount, 1);
    assert.equal(dist.tuntasPct, 75);
  });

  it('evaluates configurable backup reminder intervals and snooze dates', () => {
    assert.equal(addDaysISO('2026-12-23', 3), '2026-12-26');
    assert.equal(addDaysISO('2026-12-30', 5), '2027-01-04');

    const due = getBackupReminderStatus(
      { lastBackupAt: '2026-12-10', backupIntervalDays: 7, backupSnoozedUntil: '' },
      '2026-12-23'
    );
    assert.equal(due.isDue, true);
    assert.equal(due.daysSince, 13);

    const notDueMonthly = getBackupReminderStatus(
      { lastBackupAt: '2026-12-10', backupIntervalDays: 30, backupSnoozedUntil: '' },
      '2026-12-23'
    );
    assert.equal(notDueMonthly.isDue, false);

    const snoozed = getBackupReminderStatus(
      { lastBackupAt: '2026-12-10', backupIntervalDays: 7, backupSnoozedUntil: '2026-12-26' },
      '2026-12-23'
    );
    assert.equal(snoozed.isDue, false);
    assert.equal(snoozed.snoozed, true);

    const disabled = getBackupReminderStatus(
      { lastBackupAt: '', backupIntervalDays: 0, backupSnoozedUntil: '' },
      '2026-12-23'
    );
    assert.equal(disabled.isDue, false);
  });

  it('archives current academic year snapshot and promotes or graduates students cleanly', () => {
    assert.equal(suggestNextTahunAjaran('2026/2027'), '2027/2028');
    const state = makeMinimalState();
    // Add one student in VII-A to test graduation
    state.students.push({
      id: 's4',
      classId: 'VII-A',
      nisn: '004',
      name: 'Dewi',
      gender: 'P',
      parent: 'P4',
      wa: '6284'
    });

    const result = archiveAndPromoteYear(state, {
      nextTahunAjaran: '2027/2028',
      nextSemester: 'Ganjil',
      saveArchive: true,
      classMappings: {
        'V-A': '__NEW__:Kelas VI-A',
        'VII-A': '__GRADUATE__'
      },
      resetGrades: true,
      resetAttendance: true,
      resetJournals: true,
      resetBehavior: true,
      resetTasks: true,
      todayISO: '2027-06-25'
    });

    assert.ok(result.archiveCreated);
    assert.equal(result.archiveCreated.summary.studentCount, 4);
    assert.equal(result.archiveCreated.summary.assessmentCount, 5);
    assert.equal(result.promotedCount, 3);
    assert.equal(result.graduatedCount, 1);
    assert.equal(result.newClassesCreated, 1);
    assert.equal(result.nextState.profile.tahunAjaran, '2027/2028');
    assert.equal(result.nextState.students.length, 3);
    assert.ok(result.nextState.students.every(s => s.classId === 'VI-A'));
    assert.equal(result.nextState.assessments.length, 0);
    assert.deepEqual(result.nextState.grades, {});
    assert.deepEqual(result.nextState.attendance, {});
    assert.equal(result.nextState.behaviorLog.length, 0);
    assert.equal(result.nextState.archives?.length, 1);
    // Original state must remain untouched (immutability check)
    assert.equal(state.students.length, 4);
    assert.equal(state.assessments.length, 5);
  });

  it('loads neutral sample schools, classes, and fictional students with no legacy personal data', () => {
    const def = getDefaultState();
    assert.equal(def.schemaVersion, 4);
    assert.equal(def.schools.length, 2);
    assert.equal(def.classes.length, 2);
    assert.ok(def.students.length >= 10);
    assert.ok(def.students.every(s => !LEGACY_DEMO_STUDENT_IDS.has(s.id)));
    assert.ok(def.students.every(s => s.id.startsWith('stu_')));
    assert.ok(def.behaviorLog.every(l => !LEGACY_DEMO_STUDENT_IDS.has(l.studentId)));
  });

  it('creates, edits, and unsyncs Prestasi / Kasus / BK records cleanly with grade sync', () => {
    const state = makeMinimalState();
    // Create a linked Prestasi case for s2 (+20 points -> behavior becomes -12 + 20 = +8 -> score 88)
    const created = upsertCaseRecord(state, {
      studentId: 's2',
      type: 'Prestasi',
      category: 'Akademik / Olimpiade',
      date: '2026-12-20',
      title: 'Juara 1 Kuis',
      desc: 'Menang lomba.',
      followup: 'Apresiasi upacara',
      status: 'Selesai',
      syncPoints: true,
      pointsVal: 20,
      photo: null,
      parentSign: null
    });
    assert.equal(created.nextState.cases.length, 2);
    assert.equal(created.nextState.grades.s2.as_sikap, 88);

    // Edit title, status, and pointsVal from +20 to +10 (-12 + 10 = -2 -> score 78)
    const edited = upsertCaseRecord(
      created.nextState,
      {
        studentId: 's2',
        type: 'Prestasi',
        category: 'Akademik / Olimpiade',
        date: '2026-12-21',
        title: 'Juara 1 Kuis Tingkat Kabupaten',
        desc: 'Menang lomba revisi.',
        followup: 'Piagam diserahkan',
        status: 'Pantau',
        syncPoints: true,
        pointsVal: 10,
        photo: null,
        parentSign: null
      },
      created.recordId
    );
    assert.equal(edited.nextState.cases.length, 2);
    const updatedCase = edited.nextState.cases.find(c => c.id === created.recordId)!;
    assert.equal(updatedCase.title, 'Juara 1 Kuis Tingkat Kabupaten');
    assert.equal(updatedCase.status, 'Pantau');
    assert.equal(edited.nextState.behaviorLog.filter(l => l.caseId === created.recordId).length, 1);
    assert.equal(edited.nextState.grades.s2.as_sikap, 78);

    // Edit to disable syncPoints -> removes linked behavior log and restores score 68
    const unsynced = upsertCaseRecord(
      edited.nextState,
      {
        ...updatedCase,
        syncPoints: false
      },
      created.recordId
    );
    assert.equal(unsynced.nextState.behaviorLog.filter(l => l.caseId === created.recordId).length, 0);
    assert.equal(unsynced.nextState.grades.s2.as_sikap, 68);
  });

  it('clamps PDF zoom scale and page numbers safely', () => {
    assert.equal(clampPdfZoom(0.1), 0.5);
    assert.equal(clampPdfZoom(10), 4);
    assert.equal(clampPdfZoom(1.25), 1.25);
    assert.equal(stepPdfZoom(1, 0.25), 1.25);
    assert.equal(stepPdfZoom(0.5, -0.25), 0.5);
    assert.equal(clampPdfPage(0, 5), 1);
    assert.equal(clampPdfPage(9, 5), 5);
    assert.equal(clampPdfPage(3, 5), 3);
  });

  it('normalizes optional letter numbers and builds formal WhatsApp summaries', () => {
    assert.equal(normalizeLetterNumber('  042 / MIS-AS  /  XII / 2026  '), '042 / MIS-AS / XII / 2026');
    assert.equal(normalizeLetterNumber('   '), '');

    const withNo = buildWhatsAppSummaryText({
      title: 'Jadwal Pelajaran Kelas IV',
      subtitle: 'Semester Ganjil',
      schoolName: 'SD Nusantara Harapan',
      tahunAjaran: '2026/2027',
      semester: 'Ganjil',
      nomorSurat: '001/SD-NH/2026',
      rowCount: 12,
      formatLabel: 'PDF Resmi',
      intro: 'Mohon diperhatikan.'
    });
    assert.ok(withNo.includes('SD NUSANTARA HARAPAN'));
    assert.ok(withNo.includes('Nomor: 001/SD-NH/2026'));
    assert.ok(withNo.includes('Tahun Ajaran 2026/2027 · Semester Ganjil'));
    assert.ok(withNo.includes('PDF Resmi'));
    assert.ok(withNo.includes('EduSpace ID'));

    const withoutNo = buildWhatsAppSummaryText({
      title: 'Daftar Piket',
      tahunAjaran: '2026/2027',
      semester: 'Ganjil',
      rowCount: 6,
      formatLabel: 'Gambar (PNG)',
      hideBrandFooter: true
    });
    assert.ok(!withoutNo.includes('Nomor:'));
    assert.ok(!withoutNo.includes('EduSpace ID'));
    assert.ok(!withoutNo.includes('Dikirim melalui'));
  });

  it('manages Wali Kelas piket members, deduplication, removal, and even distribution', () => {
    let piket = addPiketMember({}, 'ECI-IV', 'Senin', '  Ali  ');
    piket = addPiketMember(piket, 'ECI-IV', 'Senin', 'ali'); // duplicate ignored
    piket = addPiketMember(piket, 'ECI-IV', 'Senin', 'Budi');
    assert.deepEqual(piket['ECI-IV'].Senin, ['Ali', 'Budi']);

    piket = removePiketMember(piket, 'ECI-IV', 'Senin', 'Ali');
    assert.deepEqual(piket['ECI-IV'].Senin, ['Budi']);

    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const even = distributePiketEvenly({}, 'ECI-IV', names, PIKET_DAYS);
    assert.deepEqual(even['ECI-IV'].Senin, ['A', 'G']);
    assert.deepEqual(even['ECI-IV'].Selasa, ['B']);
    assert.deepEqual(even['ECI-IV'].Sabtu, ['F']);

    const rows = buildClassPiketRows('ECI-IV', even);
    assert.equal(rows.length, 6);
    assert.equal(rows[0][1], 'Senin');
    assert.equal(rows[0][2], 'A, G');
    assert.equal(rows[0][3], '2');
  });

  it('builds complete schedule table rows sorted by day/time with optional Guru Pengampu column', () => {
    const state = makeMinimalState();
    state.schedules = [
      { id: 'sc_rabu', schoolId: 'sch1', classId: 'V-A', mapel: 'Fiqih', day: 'Rabu', time: '09:00–10:10', period: '3–4', room: 'R1', teacher: 'Ustadz Ahmad' },
      { id: 'sc_senin_b', schoolId: 'sch1', classId: 'V-A', mapel: 'Bahasa Arab', day: 'Senin', time: '09:00–10:10', period: '3–4', room: 'R1' },
      { id: 'sc_senin_a', schoolId: 'sch1', classId: 'V-A', mapel: 'Matematika', day: 'Senin', time: '07:30–08:40', period: '1–2', room: 'R1', teacher: 'Budi Santoso, S.Pd.' }
    ];
    const table = buildScheduleTableRows(state.schedules, state.classes, state.schools);
    assert.ok(table.columns.includes('Guru Pengampu'));
    assert.equal(table.rows.length, 3);
    assert.equal(table.rows[0][5], 'Matematika');
    assert.equal(table.rows[0][6], 'Budi Santoso, S.Pd.');
    assert.equal(table.rows[1][5], 'Bahasa Arab');
    assert.equal(table.rows[1][6], '-');
    assert.equal(table.rows[2][1], 'Rabu');
    assert.equal(table.rows[2][6], 'Ustadz Ahmad');
  });

  it('gates Wali Kelas duty per school and resolves per-TP / per-subject KKTP', () => {
    const def = getDefaultState();
    assert.equal(hasHomeroomDuty(def, 'ALL'), true);
    assert.equal(hasHomeroomDuty(def, 'sch_sd'), true);
    assert.equal(hasHomeroomDuty(def, 'sch_mts'), false);

    assert.equal(getKktpForSubject(def, 'Matematika'), 72);
    assert.equal(getKktpForSubject(def, 'Seni Budaya'), 78);
    assert.equal(getKktpForSubject(def, 'Mapel Tanpa KKTP'), def.kktp);
    assert.equal(getKktpForTp(def, 'tp_mtk_2', 'Matematika'), 75);
    assert.equal(getKktpForTp(def, 'tp_unknown', 'Matematika'), 72);
    assert.equal(getKktpForAssessment(def, { tpId: 'tp_bindo_1', mapel: 'Bahasa Indonesia' }), 75);
  });

  it('renames and deletes subjects with cascading references and migrates legacy default classes', () => {
    const def = getDefaultState();
    const renamed = renameSubjectWithRefs(def, 'Matematika', 'Matematika Wajib', 80);
    assert.ok(renamed.subjects.includes('Matematika Wajib'));
    assert.ok(!renamed.subjects.includes('Matematika'));
    assert.equal(getKktpForSubject(renamed, 'Matematika Wajib'), 80);
    assert.ok(renamed.assessments.some(a => a.mapel === 'Matematika Wajib'));
    assert.ok((renamed.tps || []).some(t => t.mapel === 'Matematika Wajib'));

    const deleted = deleteSubjectWithRefs(renamed, 'Matematika Wajib');
    assert.ok(!deleted.subjects.includes('Matematika Wajib'));
    assert.equal(deleted.subjectKktpByName?.['Matematika Wajib'], undefined);

    // Migration v4 removes VII-A / VIII-B while preserving custom class IX-C
    const base = makeMinimalState();
    base.schemaVersion = 3;
    base.classes.push({ id: 'IX-C', schoolId: 'sch1', name: 'Kelas IX-C', roleType: 'mapel' });
    const mig = migrateLegacyDefaultClasses(base);
    assert.equal(mig.schemaVersion, 4);
    assert.ok(!mig.classes.some(c => c.id === 'VII-A' || c.id === 'VIII-B'));
    assert.ok(mig.classes.some(c => c.id === 'IX-C'));
  });

  it('computes semester month prefixes and reads session-source attendance summaries', () => {
    const ganjil = getSemesterMonthPrefixes('2026/2027', 'Ganjil');
    assert.deepEqual(ganjil, ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    const genap = getSemesterMonthPrefixes('2026/2027', 'Genap');
    assert.deepEqual(genap, ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06']);

    const state = makeMinimalState();
    state.attendanceBySession = {
      '2026-08-10__V-A__Matematika__1': {
        s1: { status: 'H', note: '' },
        s2: { status: 'A', note: '' }
      },
      '2027-02-10__V-A__Matematika__1': {
        s1: { status: 'T', note: '' }
      }
    };
    const sumGanjil = getStudentAttendanceSummary(state, 'V-A', 's1', undefined, {
      source: 'session',
      monthPrefixes: ganjil
    });
    assert.equal(sumGanjil.H, 1);
    assert.equal(sumGanjil.T, 0);
    const sumGenap = getStudentAttendanceSummary(state, 'V-A', 's1', undefined, {
      source: 'session',
      monthPrefixes: genap
    });
    assert.equal(sumGenap.H, 0);
    assert.equal(sumGenap.T, 1);
  });

  it('avoids false schedule conflicts when different named teachers teach different classes', () => {
    const scheds = [
      { id: 'sc_a', schoolId: 'sch1', classId: 'V-A', mapel: 'Matematika', day: 'Senin', time: '07:30–08:40', period: '1–2', room: 'R1', teacher: 'Pak Ahmad' }
    ];
    const diffTeacher = findScheduleConflicts(scheds, {
      day: 'Senin',
      time: '07:30–08:40',
      classId: 'VI-A',
      teacher: 'Bu Siti'
    });
    assert.equal(diffTeacher.length, 0);

    const sameTeacher = findScheduleConflicts(scheds, {
      day: 'Senin',
      time: '07:30–08:40',
      classId: 'VI-A',
      teacher: 'Pak Ahmad'
    });
    assert.equal(sameTeacher.length, 1);

    const sameClass = findScheduleConflicts(scheds, {
      day: 'Senin',
      time: '07:30–08:40',
      classId: 'V-A',
      teacher: 'Bu Siti'
    });
    assert.equal(sameClass.length, 1);
  });

  it('filters homeroom & BK features cleanly based on active role', () => {
    const def = getDefaultState();
    assert.equal(getEffectiveRole(def), 'ALL');
    assert.equal(shouldShowHomeroomFeatures({ ...def, activeRole: 'mapel' }, 'sch_sd'), false);
    assert.equal(shouldShowHomeroomFeatures({ ...def, activeRole: 'kelas' }, 'sch_mts'), true);
    assert.equal(shouldShowHomeroomFeatures({ ...def, activeRole: 'ALL' }, 'sch_sd'), true);
    assert.equal(shouldShowHomeroomFeatures({ ...def, activeRole: 'ALL' }, 'sch_mts'), false);
    assert.equal(isMenuVisibleForRole('kasus', 'mapel', true), false);
    assert.equal(isMenuVisibleForRole('kasus', 'kelas', false), true);
    assert.equal(isMenuVisibleForRole('wali', 'mapel', true), false);
    assert.equal(isMenuVisibleForRole('wali', 'kelas', false), true);
  });

  it('evaluates scientific expressions safely without eval and handles errors', () => {
    assert.equal(evaluateScientificExpr('sin(30)+2^3', 'DEG'), 8.5);
    assert.equal(evaluateScientificExpr('sqrt(144)+5!', 'DEG'), 132);
    assert.equal(evaluateScientificExpr('log(1000)', 'DEG'), 3);
    assert.equal(evaluateScientificExpr('cos(0)+sin(pi/2)', 'RAD'), 2);
    assert.equal(evaluateScientificExpr('(3×4)÷2−1', 'DEG'), 5);
    assert.throws(() => evaluateScientificExpr('10/0', 'DEG'));
    assert.throws(() => evaluateScientificExpr('alert(1)', 'DEG'));
  });

  it('converts units across categories, computes KPK/FPB, and parses curriculum CSV', () => {
    assert.equal(convertUnitValue('panjang', 1, 'km', 'm'), 1000);
    assert.equal(convertUnitValue('suhu', 100, 'C', 'F'), 212);
    assert.equal(convertUnitValue('suhu', 0, 'C', 'K'), 273.15);
    assert.equal(convertUnitValue('massa', 2.5, 'kg', 'g'), 2500);
    assert.equal(convertUnitValue('data', 1, 'GB', 'MB'), 1024);

    assert.equal(gcdTwo(12, 18), 6);
    assert.equal(lcmTwo(12, 18), 36);

    const csv = 'Kode,Mapel,Fase,Kelas,Semester,Deskripsi\nCP-MTK-9,Matematika,C,ECI-V,Ganjil,"Memahami pecahan"\n,,,,,\nCP-MTK-10,Matematika,C,ECI-V,Genap,"Geometri dasar"';
    const parsed = parseCurriculumCSV(csv, 'CP');
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.rows[0].kode, 'CP-MTK-9');
    assert.equal(parsed.skipped, 0);
  });

  it('computes combined role/class/subject filter state and labels', () => {
    const base = {
      activeSchoolId: 'ALL',
      activeRole: 'ALL' as const,
      activeClassFilter: 'ALL',
      activeMapelFilter: 'ALL',
      classes: [
        { id: 'c1', schoolId: 's1', name: 'Kelas V', level: 'MI', roleType: 'kelas' as const },
        { id: 'c2', schoolId: 's2', name: 'VII A', level: 'SMP', roleType: 'mapel' as const }
      ],
      subjects: ['Matematika', 'IPA'],
      subjectsByClass: { c1: ['Matematika', 'Fiqih'], c2: ['IPA'] }
    };

    assert.equal(getEffectiveClassFilter(base), 'ALL');
    assert.equal(getEffectiveMapelFilter(base), 'ALL');
    assert.equal(getActiveFilteredClasses(base).length, 2);
    assert.equal(getRoleFilterTriggerLabel(base), 'Semua Peran');

    const classScoped = { ...base, activeClassFilter: 'c1' };
    assert.equal(getEffectiveClassFilter(classScoped), 'c1');
    assert.deepEqual(getActiveFilteredClasses(classScoped).map(c => c.id), ['c1']);
    assert.deepEqual(getSubjectsForScope(classScoped), ['Matematika', 'Fiqih']);
    assert.equal(getRoleFilterTriggerLabel(classScoped), 'Kelas V');

    const wrongSchool = { ...classScoped, activeSchoolId: 's2' };
    assert.equal(getEffectiveClassFilter(wrongSchool), 'ALL');
    assert.deepEqual(getActiveFilteredClasses(wrongSchool).map(c => c.id), ['c2']);

    const combined = { ...base, activeRole: 'mapel' as const, activeClassFilter: 'c1', activeMapelFilter: 'Fiqih' };
    assert.equal(getRoleFilterTriggerLabel(combined), 'Mapel · Kelas V · Fiqih');
    assert.equal(getRoleFilterTriggerLabel({ ...base, activeRole: 'kelas' as const }), 'Wali Kelas');
  });

  it('syncs custom subjects globally and never leaks unselected subjects into class or school scopes', () => {
    const def = getDefaultState();
    const classId = def.classes[0].id;
    // Explicitly uncheck all subjects in a class -> must return [] instead of falling back to global/default subjects
    const cleared = {
      ...def,
      subjectsByClass: { ...def.subjectsByClass, [classId]: [] }
    };
    assert.deepEqual(getSubjectsForClass(cleared, classId), []);
    assert.deepEqual(
      getSubjectsForScope(cleared, def.classes[0].schoolId, classId),
      []
    );

    // Adding a custom subject (e.g. from Jadwal) registers globally, in class list, and in KKTP map
    const synced = ensureSubjectsSynced(cleared, ['Robotika'], [classId], 78);
    assert.ok(synced.subjects.includes('Robotika'));
    assert.deepEqual(getSubjectsForClass(synced, classId), ['Robotika']);
    assert.equal(getKktpForSubject(synced, 'Robotika'), 78);

    // School scope only shows explicitly assigned subjects (does not leak unrelated global subjects)
    const schoolClassesOnlyOne = {
      ...synced,
      classes: [def.classes[0]],
      subjects: [...synced.subjects, 'Mapel Tidak Dipilih'],
      subjectsByClass: { [classId]: ['Robotika'] }
    };
    assert.deepEqual(
      getSubjectsForScope(schoolClassesOnlyOne, def.classes[0].schoolId, 'ALL'),
      ['Robotika']
    );
  });

  it('suggests sequential CP, TP, and ATP codes per subject, fase, and parent CP', () => {
    const cps = [
      { id: 'cp1', code: 'CP-MTK-C-01', mapel: 'Matematika', fase: 'C' },
      { id: 'cp2', code: 'CP-MTK-C-03', mapel: 'Matematika', fase: 'C' },
      { id: 'cp3', code: 'CP-MTK-D-01', mapel: 'Matematika', fase: 'D' }
    ];
    assert.equal(suggestNextCpCode(cps, 'Matematika', 'C'), 'CP-MTK-C-04');
    assert.equal(suggestNextCpCode(cps, 'Matematika', 'D'), 'CP-MTK-D-02');
    assert.equal(suggestNextCpCode(cps, 'Bahasa Indonesia', 'C'), 'CP-BIN-C-01');

    const tps = [
      { id: 'tp1', cpId: 'cp1', code: 'TP-MTK-C-01.1', mapel: 'Matematika' },
      { id: 'tp2', cpId: 'cp1', code: 'TP-MTK-C-01.2', mapel: 'Matematika' }
    ];
    assert.equal(suggestNextTpCode(tps, cps, 'Matematika', 'cp1'), 'TP-MTK-C-01.3');
    assert.equal(suggestNextTpCode(tps, cps, 'Matematika', 'cp2'), 'TP-MTK-C-03.1');
    assert.equal(suggestNextTpCode([], cps, 'IPA'), 'TP-IPA-01');

    const atps = [
      { order: 1, mapel: 'Matematika', classId: 'V-A' },
      { order: 4, mapel: 'Matematika', classId: 'V-A' },
      { order: 2, mapel: 'IPA', classId: 'V-A' }
    ];
    assert.equal(suggestNextAtpOrder(atps, 'Matematika', 'V-A'), 5);
    assert.equal(suggestNextAtpOrder(atps, 'IPA', 'V-A'), 3);
    assert.equal(suggestNextAtpOrder(atps, 'Bahasa Indonesia', 'V-A'), 1);
  });
});


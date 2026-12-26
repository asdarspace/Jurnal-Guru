import { BRAND_CONFIG } from '../config/brand';
import { DEFAULT_WEIGHTS } from '../constants';
import {
  AcademicYearArchive,
  AppSettings,
  AppState,
  Assessment,
  AttendanceCell,
  BehaviorGradeLinkConfig,
  BehaviorLog,
  CaseRecord,
  ClassItem,
  CpItem,
  GradeMap,
  QuestionItem,
  QuestionType,
  ScheduleItem,
  School,
  Student,
  TpItem,
  AtpItem
} from '../types';
import { clampScore, daysBetweenISO, getTodayISO, hasArabic, parseCSV, parseTimeRange, uid } from '../utils/core';

export function makeBehaviorLinkKey(classId: string, mapel: string): string {
  return `${classId}__${mapel}`;
}

export function getSchoolById(state: Pick<AppState, 'schools'>, schoolId?: string): School | undefined {
  if (!schoolId || schoolId === 'ALL') return undefined;
  return state.schools.find(s => s.id === schoolId);
}

export function getSchoolForClass(
  state: Pick<AppState, 'schools' | 'classes'>,
  classId: string
): School | undefined {
  const cls = state.classes.find(c => c.id === classId);
  if (!cls) return undefined;
  return state.schools.find(s => s.id === cls.schoolId);
}

export function getClassesForSchool(
  state: Pick<AppState, 'classes'>,
  schoolId: string
): ClassItem[] {
  if (!schoolId || schoolId === 'ALL') return state.classes;
  return state.classes.filter(c => c.schoolId === schoolId);
}

export function getSubjectsForClass(
  state: Pick<AppState, 'subjects' | 'subjectsByClass'>,
  classId: string
): string[] {
  const custom = state.subjectsByClass[classId];
  if (Array.isArray(custom)) return custom;
  return state.subjects;
}

/**
 * Menambahkan mata pelajaran baru secara tersinkron ke daftar global (state.subjects),
 * daftar mapel per kelas terpilih (state.subjectsByClass), dan KKTP mapel default.
 * Memastikan mapel yang ditambahkan dari menu mana pun langsung terbaca di Profil dan menu lain.
 */
export function ensureSubjectsSynced(
  state: AppState,
  rawMapels: string[],
  classIds?: string[],
  defaultKktp?: number
): AppState {
  const cleaned = Array.from(new Set(rawMapels.map(m => m.trim()).filter(Boolean)));
  if (cleaned.length === 0) return state;

  let changed = false;
  const nextSubjects = [...state.subjects];
  const nextByClass: Record<string, string[]> = { ...state.subjectsByClass };
  const nextKktpMap: Record<string, number> = { ...(state.subjectKktpByName || {}) };
  const targetKktp = Math.min(100, Math.max(1, Math.round(defaultKktp ?? state.kktp ?? 75)));

  for (const mapel of cleaned) {
    if (!nextSubjects.includes(mapel)) {
      nextSubjects.push(mapel);
      changed = true;
    }
    if (nextKktpMap[mapel] === undefined) {
      nextKktpMap[mapel] = targetKktp;
      changed = true;
    }
    for (const cid of classIds || []) {
      if (!cid) continue;
      const cur = Array.isArray(nextByClass[cid]) ? nextByClass[cid] : [];
      if (!cur.includes(mapel)) {
        nextByClass[cid] = [...cur, mapel];
        changed = true;
      }
    }
  }

  if (!changed) return state;
  return {
    ...state,
    subjects: nextSubjects,
    subjectsByClass: nextByClass,
    subjectKktpByName: nextKktpMap
  };
}

export function getWeightsForKey(
  state: Pick<AppState, 'catWeights' | 'catWeightsByKey'>,
  classId: string,
  mapel: string
): Record<string, number> {
  const key = `${classId}__${mapel}`;
  const custom = state.catWeightsByKey[key];
  return custom
    ? { ...DEFAULT_WEIGHTS, ...state.catWeights, ...custom }
    : { ...DEFAULT_WEIGHTS, ...state.catWeights };
}

export function getStudentsInClass(state: Pick<AppState, 'students'>, classId: string): Student[] {
  return state.students
    .filter(s => s.classId === classId)
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
}

export function getStudentBehaviorTotal(
  state: Pick<AppState, 'behaviorLog'>,
  studentId: string
): number {
  return state.behaviorLog
    .filter(l => l.studentId === studentId)
    .reduce((sum, l) => sum + Number(l.points || 0), 0);
}

/**
 * Computes the gradebook score derived from a student's behavior point balance.
 * Clamps cleanly within [minScore, maxScore] so raw points never break gradebook averages.
 */
export function computeBehaviorLinkedScore(
  totalBehaviorPoints: number,
  config: Pick<BehaviorGradeLinkConfig, 'baseScore' | 'pointScale' | 'minScore' | 'maxScore'>
): number {
  const raw = Number(config.baseScore) + totalBehaviorPoints * Number(config.pointScale);
  const clamped = Math.max(Number(config.minScore), Math.min(Number(config.maxScore), raw));
  return Math.round(clamped * 100) / 100;
}

/**
 * Pure helper returning updated grades map for all linked behavior assessments that are enabled.
 */
export function syncBehaviorPointsToGrades(
  state: Pick<AppState, 'behaviorGradeLinks' | 'students' | 'behaviorLog' | 'assessments' | 'grades'>
): { grades: GradeMap; syncedCount: number } {
  const nextGrades: GradeMap = {};
  for (const [sid, map] of Object.entries(state.grades)) {
    nextGrades[sid] = { ...map };
  }
  let syncedCount = 0;

  for (const cfg of Object.values(state.behaviorGradeLinks || {})) {
    if (!cfg || !cfg.enabled || !cfg.assessmentId) continue;
    const exists = state.assessments.some(a => a.id === cfg.assessmentId);
    if (!exists) continue;
    const classStudents = state.students.filter(s => s.classId === cfg.classId);
    for (const st of classStudents) {
      const pts = getStudentBehaviorTotal(state, st.id);
      const score = computeBehaviorLinkedScore(pts, cfg);
      if (!nextGrades[st.id]) nextGrades[st.id] = {};
      nextGrades[st.id][cfg.assessmentId] = score;
      syncedCount++;
    }
  }
  return { grades: nextGrades, syncedCount };
}

export function getNormalizedScore(
  grades: GradeMap,
  studentId: string,
  assessment: Assessment,
  allAssessmentsForMapel: Assessment[],
  kktp: number
): number | null {
  const raw = grades[studentId]?.[assessment.id];
  if (raw === '' || raw === null || raw === undefined) return null;
  const max = Number(assessment.maxScore) || 100;
  let score = (Number(raw) / max) * 100;
  if (Number.isNaN(score)) return null;

  // Remedial rule: if student has a 'Remedial' assessment and scored below KKTP, lift up to KKTP (or higher remedial capped at KKTP if desired)
  if (assessment.type !== 'Remedial' && score < kktp) {
    const remedials = allAssessmentsForMapel.filter(a => a.type === 'Remedial');
    let bestRem: number | null = null;
    for (const rm of remedials) {
      const rv = grades[studentId]?.[rm.id];
      if (rv !== '' && rv !== null && rv !== undefined) {
        const rn = (Number(rv) / (Number(rm.maxScore) || 100)) * 100;
        if (bestRem === null || rn > bestRem) bestRem = rn;
      }
    }
    if (bestRem !== null && bestRem > score) {
      score = Math.min(kktp, bestRem);
    }
  }
  return Math.round(score * 100) / 100;
}

export function computeFinalScore(
  state: Pick<AppState, 'assessments' | 'grades' | 'catWeights' | 'catWeightsByKey' | 'kktp' | 'subjectKktpByName' | 'tps'>,
  studentId: string,
  classId: string,
  mapel: string
): number | null {
  const list = state.assessments.filter(a => a.classId === classId && a.mapel === mapel);
  if (list.length === 0) return null;
  const weights = getWeightsForKey(state, classId, mapel);

  const byType: Record<string, number[]> = {};
  for (const a of list) {
    if (a.type === 'Remedial') continue;
    const aKktp = getKktpForAssessment(state, a);
    const sc = getNormalizedScore(state.grades, studentId, a, list, aKktp);
    if (sc === null) continue;
    if (!byType[a.type]) byType[a.type] = [];
    byType[a.type].push(sc);
  }

  const typesPresent = Object.keys(byType);
  if (typesPresent.length === 0) return null;

  let weightedSum = 0;
  let weightTotal = 0;
  for (const t of typesPresent) {
    const w = Number(weights[t] ?? 0);
    if (w > 0) {
      const avg = byType[t].reduce((s, x) => s + x, 0) / byType[t].length;
      weightedSum += avg * w;
      weightTotal += w;
    }
  }
  if (weightTotal > 0) {
    return Math.round((weightedSum / weightTotal) * 100) / 100;
  }

  // Fallback simple average across all graded non-remedial assessments
  const allScores = typesPresent.flatMap(t => byType[t]);
  if (allScores.length === 0) return null;
  return Math.round((allScores.reduce((s, x) => s + x, 0) / allScores.length) * 100) / 100;
}

export function getPredikat(score: number | null, kktp = 75): { grade: string; label: string } {
  if (score === null) return { grade: '-', label: 'Belum Ada Nilai' };
  const step = (100 - kktp) / 3;
  if (score >= Math.round(kktp + step * 2)) return { grade: 'A', label: 'Sangat Baik' };
  if (score >= Math.round(kktp + step)) return { grade: 'B', label: 'Baik' };
  if (score >= kktp) return { grade: 'C', label: 'Cukup' };
  return { grade: 'D', label: 'Perlu Bimbingan' };
}

export function buildAutoDescription(
  studentName: string,
  mapel: string,
  score: number | null,
  kktp: number,
  assessments: Assessment[],
  grades: GradeMap,
  studentId: string
): string {
  if (score === null) return `${studentName} belum memiliki nilai pada mata pelajaran ${mapel}.`;
  const graded = assessments
    .filter(a => a.type !== 'Remedial')
    .map(a => ({ a, sc: getNormalizedScore(grades, studentId, a, assessments, kktp) }))
    .filter((x): x is { a: Assessment; sc: number } => x.sc !== null)
    .sort((x, y) => y.sc - x.sc);

  const high = graded[0]?.a.tp || graded[0]?.a.name || `materi ${mapel}`;
  const low = graded[graded.length - 1]?.a.tp || graded[graded.length - 1]?.a.name || '';
  if (score >= kktp + 15) {
    return `Menunjukkan penguasaan sangat baik dalam ${high}.`;
  }
  if (score >= kktp) {
    return `Menunjukkan penguasaan baik dalam ${high}${low && low !== high ? `, dan terus tingkatkan pada ${low}` : ''}.`;
  }
  return `Perlu bimbingan lebih lanjut dalam ${low || high} agar mencapai ketuntasan (${kktp}).`;
}

export interface AttendanceSummary {
  H: number;
  T: number;
  I: number;
  S: number;
  A: number;
  total: number;
  pctHadir: number;
}

export function getSemesterMonthPrefixes(
  tahunAjaran: string,
  semester: 'Ganjil' | 'Genap'
): string[] {
  const m = String(tahunAjaran || '').match(/(\d{4})\s*\/\s*(\d{4})/);
  const startYear = m ? Number(m[1]) : new Date().getFullYear();
  const endYear = m ? Number(m[2]) : startYear + 1;
  if (semester === 'Ganjil') {
    return [7, 8, 9, 10, 11, 12].map(mo => `${startYear}-${String(mo).padStart(2, '0')}`);
  }
  return [1, 2, 3, 4, 5, 6].map(mo => `${endYear}-${String(mo).padStart(2, '0')}`);
}

export function getStudentAttendanceSummary(
  state: Pick<AppState, 'attendance' | 'attendanceBySession'>,
  classId: string,
  studentId: string,
  monthPrefix?: string, // e.g., '2026-12'
  opts?: { source?: 'daily' | 'session'; monthPrefixes?: string[] }
): AttendanceSummary {
  const res: AttendanceSummary = { H: 0, T: 0, I: 0, S: 0, A: 0, total: 0, pctHadir: 0 };
  const matchesDate = (dateISO: string) => {
    if (opts?.monthPrefixes && opts.monthPrefixes.length > 0) {
      return opts.monthPrefixes.some(p => dateISO.startsWith(p));
    }
    if (monthPrefix) return dateISO.startsWith(monthPrefix);
    return true;
  };
  if (opts?.source === 'session') {
    for (const [key, cellMap] of Object.entries(state.attendanceBySession || {})) {
      const [dateISO, cid] = key.split('__');
      if (cid !== classId) continue;
      if (!dateISO || !matchesDate(dateISO)) continue;
      const cell = cellMap?.[studentId];
      if (!cell) continue;
      res[cell.status] = (res[cell.status] || 0) + 1;
      res.total++;
    }
  } else {
    for (const [dateISO, byCls] of Object.entries(state.attendance || {})) {
      if (!matchesDate(dateISO)) continue;
      const cell = byCls?.[classId]?.[studentId];
      if (!cell) continue;
      res[cell.status] = (res[cell.status] || 0) + 1;
      res.total++;
    }
  }
  res.pctHadir = res.total > 0 ? Math.round(((res.H + res.T) / res.total) * 100) : 0;
  return res;
}

export interface LegerMapelRow {
  student: Student;
  scoresByAssessment: Record<string, number | null>;
  finalScore: number | null;
  predikat: string;
  label: string;
  rank: number | null;
  behaviorPoints: number;
  description: string;
  tuntas: boolean;
}

export interface LegerMapelData {
  classId: string;
  mapel: string;
  assessments: Assessment[];
  rows: LegerMapelRow[];
  classAverage: number | null;
  highest: number | null;
  lowest: number | null;
  tuntasCount: number;
  totalGraded: number;
}

export function buildLegerMapel(
  state: Pick<AppState, 'students' | 'assessments' | 'grades' | 'catWeights' | 'catWeightsByKey' | 'kktp' | 'subjectKktpByName' | 'tps' | 'behaviorLog' | 'customDesc'>,
  classId: string,
  mapel: string
): LegerMapelData {
  const students = getStudentsInClass(state, classId);
  const subjectKktp = getKktpForSubject(state, mapel);
  const assessments = state.assessments
    .filter(a => a.classId === classId && a.mapel === mapel)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  const rows: LegerMapelRow[] = students.map(student => {
    const scoresByAssessment: Record<string, number | null> = {};
    for (const a of assessments) {
      scoresByAssessment[a.id] = getNormalizedScore(state.grades, student.id, a, assessments, getKktpForAssessment(state, a));
    }
    const finalScore = computeFinalScore(state, student.id, classId, mapel);
    const pred = getPredikat(finalScore, subjectKktp);
    const customKey = `${classId}__${mapel}__${student.id}`;
    const desc =
      state.customDesc[customKey] ||
      buildAutoDescription(student.name, mapel, finalScore, subjectKktp, assessments, state.grades, student.id);

    return {
      student,
      scoresByAssessment,
      finalScore,
      predikat: pred.grade,
      label: pred.label,
      rank: null,
      behaviorPoints: getStudentBehaviorTotal(state, student.id),
      description: desc,
      tuntas: finalScore !== null && finalScore >= subjectKktp
    };
  });

  // Compute competition ranking (1, 2, 2, 4)
  const sorted = [...rows].filter(r => r.finalScore !== null).sort((a, b) => (b.finalScore ?? 0) - (a.finalScore ?? 0));
  sorted.forEach((r, idx) => {
    if (idx > 0 && sorted[idx - 1].finalScore === r.finalScore) {
      r.rank = sorted[idx - 1].rank;
    } else {
      r.rank = idx + 1;
    }
  });

  const vals = sorted.map(r => r.finalScore as number);
  return {
    classId,
    mapel,
    assessments,
    rows,
    classAverage: vals.length ? Math.round((vals.reduce((s, x) => s + x, 0) / vals.length) * 100) / 100 : null,
    highest: vals.length ? Math.max(...vals) : null,
    lowest: vals.length ? Math.min(...vals) : null,
    tuntasCount: rows.filter(r => r.tuntas).length,
    totalGraded: vals.length
  };
}

export interface LegerKelasRow {
  student: Student;
  scoresBySubject: Record<string, number | null>;
  totalScore: number;
  gradedSubjectCount: number;
  averageScore: number | null;
  predikat: string;
  rank: number | null;
  attendance: AttendanceSummary;
  behaviorPoints: number;
}

export interface LegerKelasData {
  classId: string;
  subjects: string[];
  rows: LegerKelasRow[];
  subjectAverages: Record<string, number | null>;
  overallAverage: number | null;
}

export function buildLegerKelas(
  state: Pick<
    AppState,
    'students' | 'subjects' | 'subjectsByClass' | 'assessments' | 'grades' | 'catWeights' | 'catWeightsByKey' | 'kktp' | 'subjectKktpByName' | 'tps' | 'attendance' | 'behaviorLog'
  >,
  classId: string,
  monthPrefix?: string
): LegerKelasData {
  const students = getStudentsInClass(state, classId);
  const subjectsFromClass = getSubjectsForClass(state, classId);
  const assessedSubjects = Array.from(
    new Set(state.assessments.filter(a => a.classId === classId).map(a => a.mapel))
  );
  const subjects = Array.from(new Set([...subjectsFromClass, ...assessedSubjects]));

  const rows: LegerKelasRow[] = students.map(student => {
    const scoresBySubject: Record<string, number | null> = {};
    let totalScore = 0;
    let gradedSubjectCount = 0;
    for (const m of subjects) {
      const sc = computeFinalScore(state, student.id, classId, m);
      scoresBySubject[m] = sc;
      if (sc !== null) {
        totalScore += sc;
        gradedSubjectCount++;
      }
    }
    const averageScore =
      gradedSubjectCount > 0 ? Math.round((totalScore / gradedSubjectCount) * 100) / 100 : null;
    const pred = getPredikat(averageScore, state.kktp);
    return {
      student,
      scoresBySubject,
      totalScore: Math.round(totalScore * 100) / 100,
      gradedSubjectCount,
      averageScore,
      predikat: pred.grade,
      rank: null,
      attendance: getStudentAttendanceSummary(state, classId, student.id, monthPrefix),
      behaviorPoints: getStudentBehaviorTotal(state, student.id)
    };
  });

  // Ranking by average score (tie-breaker total score)
  const ranked = [...rows]
    .filter(r => r.averageScore !== null)
    .sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0) || b.totalScore - a.totalScore);
  ranked.forEach((r, idx) => {
    if (
      idx > 0 &&
      ranked[idx - 1].averageScore === r.averageScore &&
      ranked[idx - 1].totalScore === r.totalScore
    ) {
      r.rank = ranked[idx - 1].rank;
    } else {
      r.rank = idx + 1;
    }
  });

  const subjectAverages: Record<string, number | null> = {};
  for (const m of subjects) {
    const vals = rows.map(r => r.scoresBySubject[m]).filter((x): x is number => x !== null);
    subjectAverages[m] = vals.length
      ? Math.round((vals.reduce((s, x) => s + x, 0) / vals.length) * 100) / 100
      : null;
  }

  const allAvgs = ranked.map(r => r.averageScore as number);
  return {
    classId,
    subjects,
    rows,
    subjectAverages,
    overallAverage: allAvgs.length
      ? Math.round((allAvgs.reduce((s, x) => s + x, 0) / allAvgs.length) * 100) / 100
      : null
  };
}

/**
 * Checks schedule conflicts across ALL institutions (a teacher cannot be in two places at once!).
 */
export function findScheduleConflicts(
  schedules: ScheduleItem[],
  candidate: {
    day: string;
    time: string;
    schoolId?: string;
    classId?: string;
    teacher?: string;
    excludeId?: string;
  }
): ScheduleItem[] {
  const candRange = parseTimeRange(candidate.time);
  if (!candRange) return [];
  const candTeacher = (candidate.teacher || '').trim().toLowerCase();
  return schedules.filter(sc => {
    if (candidate.excludeId && sc.id === candidate.excludeId) return false;
    if (sc.day !== candidate.day) return false;
    const scRange = parseTimeRange(sc.time);
    if (!scRange) return false;
    const overlaps = candRange[0] < scRange[1] && scRange[0] < candRange[1];
    if (!overlaps) return false;
    const scTeacher = (sc.teacher || '').trim().toLowerCase();
    // If both entries name different teachers AND are in different classes, no conflict!
    if (candTeacher && scTeacher && candTeacher !== scTeacher) {
      return Boolean(candidate.classId && sc.classId === candidate.classId);
    }
    return true;
  });
}

export interface NotificationItem {
  id: string;
  level: 'warn' | 'info' | 'ok';
  title: string;
  desc: string;
  view: 'jadwal' | 'kasus' | 'soal' | 'profil' | 'presensi' | 'nilai';
  date?: string;
}

export function buildNotifications(
  state: AppState,
  kasusUnlocked: boolean,
  todayISO = getTodayISO()
): NotificationItem[] {
  const list: NotificationItem[] = [];

  // Backup reminder (configurable interval + snooze support)
  const backupStatus = getBackupReminderStatus(state.settings, todayISO);
  if (backupStatus.isDue) {
    list.push({
      id: 'n_backup',
      level: 'warn',
      title: 'Saatnya Backup Data',
      desc: backupStatus.lastBackupAt
        ? `Backup terakhir ${backupStatus.daysSince} hari lalu (${backupStatus.lastBackupAt}). Simpan salinan JSON agar aman.`
        : 'Belum pernah melakukan backup data JSON.',
      view: 'profil'
    });
  }

  // Tasks due today or overdue with ungraded/unsubmitted students
  for (const tk of state.tasks) {
    const dueDiff = daysBetweenISO(todayISO, tk.deadline);
    if (dueDiff <= 1) {
      const targetStudents =
        tk.targetType === 'selected' && tk.targetIds.length
          ? state.students.filter(s => tk.targetIds.includes(s.id))
          : state.students.filter(s => s.classId === tk.classId);
      const pending = targetStudents.filter(st => {
        const sub = tk.submissions[st.id];
        return !sub || sub.st === 'Belum' || sub.st === 'Terlambat';
      }).length;
      if (pending > 0) {
        list.push({
          id: `n_tk_${tk.id}`,
          level: dueDiff < 0 ? 'warn' : 'info',
          title: `Tugas: ${tk.title}`,
          desc: `${pending} murid belum mengumpulkan (batas ${tk.deadline}).`,
          view: 'soal',
          date: tk.deadline
        });
      }
    }
  }

  // Open cases (respect PIN lock!)
  const openCases = state.cases.filter(c => c.status !== 'Selesai');
  if (openCases.length > 0) {
    if (state.settings.lockKasus && !kasusUnlocked) {
      list.push({
        id: 'n_case_locked',
        level: 'info',
        title: `${openCases.length} Catatan Kasus/BK Aktif`,
        desc: 'Terkunci PIN privasi. Buka menu Kasus untuk melihat detail.',
        view: 'kasus'
      });
    } else {
      for (const cs of openCases.slice(0, 5)) {
        const st = state.students.find(s => s.id === cs.studentId);
        list.push({
          id: `n_cs_${cs.id}`,
          level: cs.type === 'Kasus / Pelanggaran' ? 'warn' : 'info',
          title: `${cs.type}: ${cs.title}`,
          desc: `${st?.name || 'Murid'} — Status: ${cs.status}.`,
          view: 'kasus',
          date: cs.date
        });
      }
    }
  }

  // Upcoming agendas
  for (const ag of state.agendas) {
    const diff = daysBetweenISO(todayISO, ag.date);
    if (diff >= 0 && diff <= 3) {
      list.push({
        id: `n_ag_${ag.id}`,
        level: 'ok',
        title: `Agenda: ${ag.title}`,
        desc: `${ag.date} · ${ag.place || 'Lokasi belum diisi'}`,
        view: 'jadwal',
        date: ag.date
      });
    }
  }

  // Students absent A (Alfa) today
  const attToday = state.attendance[todayISO] || {};
  for (const [cid, map] of Object.entries(attToday)) {
    const alfa = Object.entries(map).filter(([, cell]) => cell.status === 'A');
    if (alfa.length > 0) {
      const cls = state.classes.find(c => c.id === cid);
      list.push({
        id: `n_alfa_${cid}`,
        level: 'warn',
        title: `${alfa.length} Murid Alfa di ${cls?.name || cid}`,
        desc: 'Periksa presensi hari ini dan pertimbangkan konfirmasi wali.',
        view: 'presensi',
        date: todayISO
      });
    }
  }

  return list;
}

/**
 * Snake-draft grouping balanced by score (highest -> lowest alternating forward/backward).
 */
export function buildSnakeDraftGroups(
  items: { name: string; score: number }[],
  groupCount: number
): string[][] {
  const k = Math.max(2, Math.min(groupCount, Math.max(2, items.length)));
  const sorted = [...items].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'id'));
  const buckets: string[][] = Array.from({ length: k }, () => []);
  sorted.forEach((item, idx) => {
    const row = Math.floor(idx / k);
    const col = idx % k;
    const bucketIdx = row % 2 === 0 ? col : k - 1 - col;
    buckets[bucketIdx].push(item.name);
  });
  return buckets;
}

/**
 * Parses a Bank Soal CSV (headers: Tipe, Pertanyaan, OpsiA, OpsiB, OpsiC, OpsiD, Kunci, TP, Level, Skor, Pembahasan).
 */
export function parseQuestionCSV(
  csvText: string,
  defaultClassId: string,
  defaultMapel: string
): QuestionItem[] {
  const rows = parseCSV(csvText);
  if (rows.length < 2) return [];
  const head = rows[0].map(h => h.toLowerCase().trim());
  const col = (...keys: string[]) => head.findIndex(h => keys.some(k => h.includes(k)));
  const iType = col('tipe', 'type', 'jenis');
  const iText = col('pertanyaan', 'soal', 'text');
  const iA = col('opsia', 'opsi a', 'pilihan a', 'a');
  const iB = col('opsib', 'opsi b', 'pilihan b', 'b');
  const iC = col('opsic', 'opsi c', 'pilihan c', 'c');
  const iD = col('opsid', 'opsi d', 'pilihan d', 'd');
  const iAns = col('kunci', 'jawaban', 'answer');
  const iTp = col('tp', 'indikator', 'materi');
  const iLvl = col('level', 'kesulitan');
  const iScore = col('skor', 'bobot', 'score');
  const iExp = col('pembahasan', 'penjelasan', 'explanation');

  const validTypes: QuestionType[] = ['PG', 'PGK', 'BS', 'Isian', 'Uraian', 'Menjodohkan', 'Urutan'];
  const out: QuestionItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const text = (r[iText >= 0 ? iText : 1] || '').trim();
    if (!text) continue;
    const rawType = (iType >= 0 ? r[iType] : 'PG').trim().toUpperCase();
    const type: QuestionType =
      validTypes.find(t => t.toUpperCase() === rawType) || 'PG';
    const rawLvl = (iLvl >= 0 ? r[iLvl] : 'Sedang').toLowerCase();
    const level: QuestionItem['level'] = rawLvl.includes('mudah')
      ? 'Mudah'
      : rawLvl.includes('sukar') || rawLvl.includes('sulit')
      ? 'Sukar'
      : 'Sedang';
    const options =
      type === 'PG' || type === 'PGK'
        ? [iA >= 0 ? r[iA] || '' : '', iB >= 0 ? r[iB] || '' : '', iC >= 0 ? r[iC] || '' : '', iD >= 0 ? r[iD] || '' : '']
        : undefined;
    const rawAns = (iAns >= 0 ? r[iAns] || '' : '').trim();
    const answer = type === 'PGK' ? rawAns.split(/[|,;]/).map(x => x.trim().toUpperCase()).filter(Boolean) : rawAns;
    out.push({
      id: uid('q'),
      type,
      classId: defaultClassId,
      mapel: defaultMapel,
      tp: iTp >= 0 ? r[iTp] || '' : '',
      score: Math.max(1, Number(iScore >= 0 ? r[iScore] : 10) || 10),
      level,
      hots: rawLvl.includes('hots'),
      isArabic: hasArabic(text),
      stimulus: '',
      text,
      options,
      answer,
      explanation: iExp >= 0 ? r[iExp] || '' : '',
      image: null,
      updatedAt: new Date().toISOString()
    });
  }
  return out;
}

/**
 * Parses bulk student scores CSV matching by NISN first, then case-insensitive student name.
 */
export function parseGradesCSV(
  csvText: string,
  students: Student[],
  maxScore = 100
): { matched: Record<string, number>; unmatched: string[] } {
  const rows = parseCSV(csvText);
  const matched: Record<string, number> = {};
  const unmatched: string[] = [];
  if (rows.length < 2) return { matched, unmatched };
  const head = rows[0].map(h => h.toLowerCase().trim());
  const iNisn = head.findIndex(h => h.includes('nisn') || h.includes('nis'));
  const iName = head.findIndex(h => h.includes('nama'));
  const iScore = head.findIndex(h => h.includes('nilai') || h.includes('skor') || h.includes('score'));
  if (iScore < 0) return { matched, unmatched };

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const nisn = iNisn >= 0 ? (r[iNisn] || '').trim() : '';
    const name = iName >= 0 ? (r[iName] || '').trim() : '';
    const rawScore = (r[iScore] || '').replace(',', '.').trim();
    if (rawScore === '') continue;
    const clamped = clampScore(rawScore, maxScore, 0);
    if (clamped === '') continue;

    let st: Student | undefined;
    if (nisn) st = students.find(s => s.nisn.trim() === nisn);
    if (!st && name) st = students.find(s => s.name.trim().toLowerCase() === name.toLowerCase());
    if (st) matched[st.id] = clamped;
    else if (name || nisn) unmatched.push(name || nisn);
  }
  return { matched, unmatched };
}

/**
 * Parses Indonesian teaching period strings like "1–2", "3-4", "1,2,3", or "Jam 5" into JP count.
 */
export function parsePeriodCount(periodStr: string): number {
  const clean = (periodStr || '').replace(/jam/gi, '').trim();
  if (!clean) return 1;
  // Comma-separated list e.g. "1,2,3"
  if (clean.includes(',')) {
    const parts = clean.split(',').map(p => p.trim()).filter(Boolean);
    return Math.max(1, parts.length);
  }
  // Range e.g. "1–2", "1-3", "5 — 6"
  const range = clean.match(/(\d+)\s*[–—-]\s*(\d+)/);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && b >= a) return b - a + 1;
  }
  const single = clean.match(/\d+/);
  return single ? 1 : 1;
}

export interface TeachingHoursSubjectRow {
  mapel: string;
  jp: number;
  slots: number;
  minutes: number;
}

export interface TeachingHoursSchoolSummary {
  school: School;
  slotsCount: number;
  totalJP: number;
  totalMinutes: number;
  classes: string[];
  subjects: string[];
  days: string[];
  byDay: Record<string, number>;
  bySubject: TeachingHoursSubjectRow[];
}

export interface TeachingHoursRecap {
  bySchool: TeachingHoursSchoolSummary[];
  totalJP: number;
  totalMinutes: number;
  totalSlots: number;
  targetJP: number;
  shortfallJP: number;
  pctOfTarget: number;
  meetsCertification: boolean;
}

/**
 * Aggregates weekly teaching hours (JP & minutes) per school/madrasah for teacher workload & certification recaps.
 */
export function buildTeachingHoursRecap(
  state: Pick<AppState, 'schools' | 'classes' | 'schedules'>,
  targetJP = 24
): TeachingHoursRecap {
  const bySchool: TeachingHoursSchoolSummary[] = state.schools.map(school => {
    const schSlots = state.schedules.filter(s => s.schoolId === school.id);
    let totalJP = 0;
    let totalMinutes = 0;
    const classSet = new Set<string>();
    const subjectSet = new Set<string>();
    const daySet = new Set<string>();
    const byDay: Record<string, number> = {};
    const subjMap: Record<string, TeachingHoursSubjectRow> = {};

    for (const slot of schSlots) {
      const jp = parsePeriodCount(slot.period);
      const range = parseTimeRange(slot.time);
      const mins = range ? range[1] - range[0] : 0;
      totalJP += jp;
      totalMinutes += mins;

      const cls = state.classes.find(c => c.id === slot.classId);
      classSet.add(cls?.name || slot.classId);
      subjectSet.add(slot.mapel);
      daySet.add(slot.day);
      byDay[slot.day] = (byDay[slot.day] || 0) + jp;

      if (!subjMap[slot.mapel]) {
        subjMap[slot.mapel] = { mapel: slot.mapel, jp: 0, slots: 0, minutes: 0 };
      }
      subjMap[slot.mapel].jp += jp;
      subjMap[slot.mapel].slots += 1;
      subjMap[slot.mapel].minutes += mins;
    }

    return {
      school,
      slotsCount: schSlots.length,
      totalJP,
      totalMinutes,
      classes: Array.from(classSet),
      subjects: Array.from(subjectSet),
      days: Array.from(daySet),
      byDay,
      bySubject: Object.values(subjMap).sort((a, b) => b.jp - a.jp || a.mapel.localeCompare(b.mapel, 'id'))
    };
  });

  const totalJP = bySchool.reduce((acc, s) => acc + s.totalJP, 0);
  const totalMinutes = bySchool.reduce((acc, s) => acc + s.totalMinutes, 0);
  const totalSlots = bySchool.reduce((acc, s) => acc + s.slotsCount, 0);
  const safeTarget = Math.max(1, targetJP);
  const shortfallJP = Math.max(0, safeTarget - totalJP);
  const pctOfTarget = Math.min(100, Math.round((totalJP / safeTarget) * 100));

  return {
    bySchool,
    totalJP,
    totalMinutes,
    totalSlots,
    targetJP: safeTarget,
    shortfallJP,
    pctOfTarget,
    meetsCertification: totalJP >= safeTarget
  };
}

export interface StudentSubjectReportRow {
  mapel: string;
  finalScore: number | null;
  predikat: string;
  label: string;
  tuntas: boolean;
  description: string;
}

export interface StudentIndividualReport {
  student: Student;
  cls?: ClassItem;
  school?: School;
  attendance: AttendanceSummary;
  behaviorPoints: number;
  behaviorLogs: BehaviorLog[];
  subjectRows: StudentSubjectReportRow[];
  totalScore: number;
  averageScore: number | null;
  overallPredikat: string;
  overallRank: number | null;
  classSize: number;
  cases: CaseRecord[];
}

/**
 * Builds a complete individual student report (shadow report card / portfolio) ready for A4/PDF printing.
 */
export function buildStudentIndividualReport(
  state: Pick<
    AppState,
    | 'schools'
    | 'classes'
    | 'students'
    | 'subjects'
    | 'subjectsByClass'
    | 'assessments'
    | 'grades'
    | 'catWeights'
    | 'catWeightsByKey'
    | 'kktp'
    | 'subjectKktpByName'
    | 'tps'
    | 'attendance'
    | 'behaviorLog'
    | 'customDesc'
    | 'cases'
  >,
  studentId: string,
  monthPrefix?: string
): StudentIndividualReport | null {
  const student = state.students.find(s => s.id === studentId);
  if (!student) return null;
  const cls = state.classes.find(c => c.id === student.classId);
  const school = cls ? state.schools.find(sc => sc.id === cls.schoolId) : undefined;
  const legerKelas = buildLegerKelas(state, student.classId, monthPrefix);
  const legerRow = legerKelas.rows.find(r => r.student.id === studentId);

  const subjectRows: StudentSubjectReportRow[] = legerKelas.subjects.map(mapel => {
    const asmtList = state.assessments.filter(a => a.classId === student.classId && a.mapel === mapel);
    const subjectKktp = getKktpForSubject(state, mapel);
    const finalScore = computeFinalScore(state, student.id, student.classId, mapel);
    const pred = getPredikat(finalScore, subjectKktp);
    const customKey = `${student.classId}__${mapel}__${student.id}`;
    const description =
      state.customDesc[customKey] ||
      buildAutoDescription(student.name, mapel, finalScore, subjectKktp, asmtList, state.grades, student.id);
    return {
      mapel,
      finalScore,
      predikat: pred.grade,
      label: pred.label,
      tuntas: finalScore !== null && finalScore >= subjectKktp,
      description
    };
  });

  const behaviorLogs = state.behaviorLog
    .filter(l => l.studentId === studentId)
    .sort((a, b) => b.date.localeCompare(a.date));

  const cases = state.cases
    .filter(c => c.studentId === studentId)
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    student,
    cls,
    school,
    attendance: legerRow?.attendance || getStudentAttendanceSummary(state, student.classId, studentId, monthPrefix),
    behaviorPoints: legerRow?.behaviorPoints ?? getStudentBehaviorTotal(state, studentId),
    behaviorLogs,
    subjectRows,
    totalScore: legerRow?.totalScore ?? 0,
    averageScore: legerRow?.averageScore ?? null,
    overallPredikat: legerRow?.predikat ?? '-',
    overallRank: legerRow?.rank ?? null,
    classSize: legerKelas.rows.length,
    cases
  };
}

/**
 * Formats an attendance map into a compact journal summary string like "H:7 T:0 I:1 S:0 A:0".
 */
export function formatAttendanceShort(attMap?: Record<string, AttendanceCell>): string {
  const c = { H: 0, T: 0, I: 0, S: 0, A: 0 };
  if (attMap) {
    for (const cell of Object.values(attMap)) {
      if (cell?.status && cell.status in c) {
        c[cell.status]++;
      }
    }
  }
  return `H:${c.H} T:${c.T} I:${c.I} S:${c.S} A:${c.A}`;
}

export interface GradeDistribution {
  counts: { A: number; B: number; C: number; D: number; ungraded: number };
  total: number;
  remedialCount: number;
  tuntasCount: number;
  tuntasPct: number;
}

/**
 * Summarizes predicate distribution (A/B/C/D) and mastery rate for a subject's Leger rows.
 */
export function buildGradeDistribution(
  rows: Pick<LegerMapelRow, 'finalScore' | 'predikat' | 'tuntas'>[]
): GradeDistribution {
  const counts = { A: 0, B: 0, C: 0, D: 0, ungraded: 0 };
  let tuntasCount = 0;
  let remedialCount = 0;
  for (const r of rows) {
    if (r.finalScore === null) {
      counts.ungraded++;
      continue;
    }
    if (r.predikat === 'A' || r.predikat === 'B' || r.predikat === 'C' || r.predikat === 'D') {
      counts[r.predikat]++;
    }
    if (r.tuntas) tuntasCount++;
    else remedialCount++;
  }
  const graded = tuntasCount + remedialCount;
  return {
    counts,
    total: rows.length,
    remedialCount,
    tuntasCount,
    tuntasPct: graded > 0 ? Math.round((tuntasCount / graded) * 100) : 0
  };
}

/**
 * Adds a number of days to an ISO date string (YYYY-MM-DD) using UTC to avoid DST shifts.
 */
export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export interface BackupReminderStatus {
  isDue: boolean;
  daysSince: number;
  intervalDays: number;
  lastBackupAt: string;
  snoozed: boolean;
}

/**
 * Evaluates whether the teacher should be reminded to download a JSON backup.
 */
export function getBackupReminderStatus(
  settings: Pick<AppSettings, 'lastBackupAt' | 'backupIntervalDays' | 'backupSnoozedUntil'>,
  todayISO = getTodayISO()
): BackupReminderStatus {
  const intervalDays =
    typeof settings.backupIntervalDays === 'number' && Number.isFinite(settings.backupIntervalDays)
      ? settings.backupIntervalDays
      : 7;
  const lastBackupAt = settings.lastBackupAt || '';
  const daysSince = lastBackupAt ? Math.max(0, daysBetweenISO(lastBackupAt, todayISO)) : 999;

  if (intervalDays <= 0) {
    return { isDue: false, daysSince, intervalDays: 0, lastBackupAt, snoozed: false };
  }

  const snoozed = Boolean(settings.backupSnoozedUntil && todayISO < settings.backupSnoozedUntil);
  if (snoozed) {
    return { isDue: false, daysSince, intervalDays, lastBackupAt, snoozed: true };
  }

  const isDue = !lastBackupAt || daysSince >= intervalDays;
  return { isDue, daysSince, intervalDays, lastBackupAt, snoozed: false };
}

/**
 * Suggests the next academic year string (e.g., "2026/2027" -> "2027/2028").
 */
export function suggestNextTahunAjaran(current: string): string {
  const m = (current || '').match(/(\d{4})\s*\/\s*(\d{4})/);
  if (m) return `${Number(m[1]) + 1}/${Number(m[2]) + 1}`;
  const y = new Date().getFullYear();
  return `${y}/${y + 1}`;
}

export interface PromoteYearOptions {
  nextTahunAjaran: string;
  nextSemester: 'Ganjil' | 'Genap';
  saveArchive: boolean;
  /** Map old classId -> existing classId | '__GRADUATE__' | '__NEW__:<name>' */
  classMappings: Record<string, string>;
  resetGrades: boolean;
  resetAttendance: boolean;
  resetJournals: boolean;
  resetBehavior: boolean;
  resetTasks: boolean;
  todayISO?: string;
}

export interface PromoteYearResult {
  nextState: AppState;
  archiveCreated: AcademicYearArchive | null;
  promotedCount: number;
  graduatedCount: number;
  newClassesCreated: number;
}

/**
 * Safely archives the current academic year/semester snapshot and promotes students into new classes for the next year.
 */
export function archiveAndPromoteYear(
  state: AppState,
  options: PromoteYearOptions
): PromoteYearResult {
  const todayISO = options.todayISO || getTodayISO();
  const archiveCreated: AcademicYearArchive | null = options.saveArchive
    ? {
        id: uid('arc'),
        label: `${state.profile.tahunAjaran} · ${state.profile.semester}`,
        tahunAjaran: state.profile.tahunAjaran,
        semester: state.profile.semester,
        archivedAt: todayISO,
        summary: {
          schoolCount: state.schools.length,
          classCount: state.classes.length,
          studentCount: state.students.length,
          assessmentCount: state.assessments.length,
          attendanceDays: Object.keys(state.attendance).length,
          journalCount: state.journals.length,
          behaviorLogCount: state.behaviorLog.length,
          caseCount: state.cases.length,
          taskCount: state.tasks.length
        },
        snapshot: {
          schools: JSON.parse(JSON.stringify(state.schools)),
          classes: JSON.parse(JSON.stringify(state.classes)),
          students: JSON.parse(JSON.stringify(state.students)),
          subjects: [...state.subjects],
          subjectsByClass: JSON.parse(JSON.stringify(state.subjectsByClass)),
          attendance: JSON.parse(JSON.stringify(state.attendance)),
          attendanceBySession: JSON.parse(JSON.stringify(state.attendanceBySession || {})),
          assessments: JSON.parse(JSON.stringify(state.assessments)),
          grades: JSON.parse(JSON.stringify(state.grades)),
          customDesc: JSON.parse(JSON.stringify(state.customDesc)),
          behaviorLog: JSON.parse(JSON.stringify(state.behaviorLog)),
          cases: JSON.parse(JSON.stringify(state.cases)),
          journals: JSON.parse(JSON.stringify(state.journals)),
          tasks: JSON.parse(JSON.stringify(state.tasks)),
          schedules: JSON.parse(JSON.stringify(state.schedules))
        }
      }
    : null;

  // Build destination classes (creating new classes on demand)
  const nextClasses: ClassItem[] = [...state.classes];
  const nextSubjectsByClass: Record<string, string[]> = { ...state.subjectsByClass };
  const resolvedClassTarget: Record<string, string> = {};
  let newClassesCreated = 0;

  for (const oldCls of state.classes) {
    const rawTarget = options.classMappings[oldCls.id] ?? oldCls.id;
    if (rawTarget === '__GRADUATE__') {
      resolvedClassTarget[oldCls.id] = '__GRADUATE__';
      continue;
    }
    if (rawTarget.startsWith('__NEW__:')) {
      const cleanName = rawTarget.slice('__NEW__:'.length).trim();
      if (!cleanName) {
        resolvedClassTarget[oldCls.id] = oldCls.id;
        continue;
      }
      const existing = nextClasses.find(
        c => c.schoolId === oldCls.schoolId && c.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existing) {
        resolvedClassTarget[oldCls.id] = existing.id;
        continue;
      }
      const baseId = cleanName.replace(/^Kelas\s+/i, '').trim() || uid('cls');
      const uniqueId = nextClasses.some(c => c.id === baseId) ? uid('cls') : baseId;
      const newCls: ClassItem = {
        id: uniqueId,
        schoolId: oldCls.schoolId,
        name: cleanName.startsWith('Kelas') ? cleanName : `Kelas ${cleanName}`,
        roleType: oldCls.roleType,
        level: oldCls.level,
        updatedAt: new Date().toISOString()
      };
      nextClasses.push(newCls);
      nextSubjectsByClass[uniqueId] = [...(state.subjectsByClass[oldCls.id] || [state.subjects[0] || 'Matematika'])];
      resolvedClassTarget[oldCls.id] = uniqueId;
      newClassesCreated++;
      continue;
    }
    resolvedClassTarget[oldCls.id] = nextClasses.some(c => c.id === rawTarget) ? rawTarget : oldCls.id;
  }

  // Promote / graduate students
  let promotedCount = 0;
  let graduatedCount = 0;
  const nextStudents: Student[] = [];
  for (const st of state.students) {
    const target = resolvedClassTarget[st.classId] ?? st.classId;
    if (target === '__GRADUATE__') {
      graduatedCount++;
      continue;
    }
    if (target !== st.classId) {
      promotedCount++;
    }
    nextStudents.push({
      ...st,
      classId: target,
      updatedAt: new Date().toISOString()
    });
  }

  const remainingIds = new Set(nextStudents.map(s => s.id));

  // Clear or prune transaction tables cleanly
  const nextGrades: GradeMap = options.resetGrades
    ? {}
    : Object.fromEntries(Object.entries(state.grades).filter(([sid]) => remainingIds.has(sid)));

  const nextBehaviorLinks = options.resetGrades
    ? Object.fromEntries(
        Object.entries(state.behaviorGradeLinks).map(([k, cfg]) => [
          k,
          { ...cfg, enabled: false, assessmentId: '' }
        ])
      )
    : state.behaviorGradeLinks;

  const nextBehaviorLog = options.resetBehavior
    ? []
    : state.behaviorLog.filter(l => remainingIds.has(l.studentId));

  const nextState: AppState = {
    ...state,
    profile: {
      ...state.profile,
      tahunAjaran: options.nextTahunAjaran.trim() || state.profile.tahunAjaran,
      semester: options.nextSemester
    },
    classes: nextClasses,
    subjectsByClass: nextSubjectsByClass,
    students: nextStudents,
    activeClassId: nextClasses.some(c => c.id === state.activeClassId)
      ? state.activeClassId
      : nextClasses[0]?.id || '',
    assessments: options.resetGrades ? [] : state.assessments,
    grades: nextGrades,
    customDesc: options.resetGrades ? {} : state.customDesc,
    behaviorGradeLinks: nextBehaviorLinks,
    attendance: options.resetAttendance ? {} : state.attendance,
    attendanceBySession: options.resetAttendance ? {} : state.attendanceBySession,
    journals: options.resetJournals ? [] : state.journals,
    behaviorLog: nextBehaviorLog,
    tasks: options.resetTasks ? [] : state.tasks,
    archives: archiveCreated ? [archiveCreated, ...(state.archives || [])] : state.archives || []
  };

  return {
    nextState,
    archiveCreated,
    promotedCount,
    graduatedCount,
    newClassesCreated
  };
}

export const LEGACY_DEMO_STUDENT_IDS = new Set([
  'm1', 'm2', 'm3', 'm4', 'm5',
  'b1', 'b2', 'b3', 'b4', 'b5'
]);

export interface UpsertCaseInput {
  studentId: string;
  type: CaseRecord['type'];
  category: string;
  date: string;
  title: string;
  desc: string;
  followup: string;
  status: CaseRecord['status'];
  syncPoints: boolean;
  pointsVal: number;
  photo: string | null;
  parentSign: string | null;
  parentSignAt?: string;
}

/**
 * Pure helper to create or update a Prestasi / Kasus / BK record while keeping any linked
 * behaviorLog entry and synced gradebook column consistent.
 */
export function upsertCaseRecord(
  state: AppState,
  input: UpsertCaseInput,
  editingId?: string,
  nowISO = new Date().toISOString(),
  displaySignDate = new Date().toLocaleDateString('id-ID')
): { nextState: AppState; recordId: string } {
  const existing = editingId ? state.cases.find(c => c.id === editingId) : undefined;
  const recordId = existing ? existing.id : uid('cs');

  const parentSignAt = input.parentSign
    ? existing && existing.parentSign === input.parentSign && existing.parentSignAt
      ? existing.parentSignAt
      : input.parentSignAt || displaySignDate
    : '';

  const record: CaseRecord = {
    id: recordId,
    studentId: input.studentId,
    type: input.type,
    category: input.category,
    date: input.date,
    title: input.title.trim(),
    desc: input.desc,
    followup: input.followup,
    status: input.status,
    syncPoints: Boolean(input.syncPoints),
    pointsVal: Number(input.pointsVal) || 0,
    photo: input.photo,
    parentSign: input.parentSign,
    parentSignAt,
    updatedAt: nowISO
  };

  const nextCases = existing
    ? state.cases.map(c => (c.id === recordId ? record : c))
    : [record, ...state.cases];

  // Replace or remove any previously linked behavior log entry for this caseId
  const withoutOldLink = state.behaviorLog.filter(l => l.caseId !== recordId);
  const nextBehaviorLog: BehaviorLog[] =
    record.syncPoints && record.pointsVal !== 0
      ? [
          {
            id: existing
              ? state.behaviorLog.find(l => l.caseId === recordId)?.id || uid('bl')
              : uid('bl'),
            studentId: record.studentId,
            typeId: 'case_sync',
            name: `${record.type}: ${record.title}`,
            points: record.pointsVal,
            date: record.date,
            note: 'Sinkronisasi dari Kasus & BK',
            caseId: recordId,
            updatedAt: nowISO
          },
          ...withoutOldLink
        ]
      : withoutOldLink;

  const draft: AppState = {
    ...state,
    cases: nextCases,
    behaviorLog: nextBehaviorLog
  };
  const synced = syncBehaviorPointsToGrades(draft);

  return {
    nextState: { ...draft, grades: synced.grades },
    recordId
  };
}

export const PDF_MIN_ZOOM = 0.5;
export const PDF_MAX_ZOOM = 4;

export function clampPdfZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.round(Math.min(PDF_MAX_ZOOM, Math.max(PDF_MIN_ZOOM, zoom)) * 100) / 100;
}

export function clampPdfPage(page: number, totalPages: number): number {
  const max = Math.max(1, Math.floor(totalPages || 1));
  if (!Number.isFinite(page)) return 1;
  return Math.min(max, Math.max(1, Math.floor(page)));
}

export function stepPdfZoom(current: number, delta: number): number {
  return clampPdfZoom(current + delta);
}

/* ==================== Formal Share, Schedule Guru Pengampu & Piket Kelas ==================== */

export const PIKET_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

export function normalizeLetterNumber(raw?: string): string {
  return (raw || '').replace(/\s+/g, ' ').trim();
}

export function addPiketMember(
  piketByClass: Record<string, Record<string, string[]>> | undefined,
  classId: string,
  day: string,
  memberName: string
): Record<string, Record<string, string[]>> {
  const clean = memberName.trim();
  if (!classId || !day || !clean) return { ...(piketByClass || {}) };
  const currentClass = { ...(piketByClass?.[classId] || {}) };
  const list = [...(currentClass[day] || [])];
  if (list.some(item => item.toLowerCase() === clean.toLowerCase())) {
    return { ...(piketByClass || {}) };
  }
  list.push(clean);
  currentClass[day] = list;
  return { ...(piketByClass || {}), [classId]: currentClass };
}

export function removePiketMember(
  piketByClass: Record<string, Record<string, string[]>> | undefined,
  classId: string,
  day: string,
  memberName: string
): Record<string, Record<string, string[]>> {
  if (!piketByClass?.[classId]?.[day]) return { ...(piketByClass || {}) };
  const currentClass = { ...piketByClass[classId] };
  currentClass[day] = currentClass[day].filter(item => item !== memberName);
  return { ...piketByClass, [classId]: currentClass };
}

export function distributePiketEvenly(
  piketByClass: Record<string, Record<string, string[]>> | undefined,
  classId: string,
  studentNames: string[],
  days: readonly string[] = PIKET_DAYS
): Record<string, Record<string, string[]>> {
  const nextClass: Record<string, string[]> = {};
  for (const d of days) nextClass[d] = [];
  const cleanNames = studentNames.map(n => n.trim()).filter(Boolean);
  cleanNames.forEach((name, idx) => {
    const day = days[idx % days.length];
    nextClass[day].push(name);
  });
  return { ...(piketByClass || {}), [classId]: nextClass };
}

export function buildClassPiketRows(
  classId: string,
  piketByClass: Record<string, Record<string, string[]>> | undefined,
  days: readonly string[] = PIKET_DAYS
): string[][] {
  const byDay = piketByClass?.[classId] || {};
  return days.map((day, i) => {
    const members = byDay[day] || [];
    return [String(i + 1), day, members.length > 0 ? members.join(', ') : 'Belum ditentukan', String(members.length)];
  });
}

export function buildScheduleTableRows(
  schedules: ScheduleItem[],
  classes: ClassItem[],
  schools: School[],
  dayOrder: readonly string[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
): { columns: string[]; rows: string[][] } {
  const rankDay = (d: string) => {
    const idx = dayOrder.indexOf(d);
    return idx === -1 ? 99 : idx;
  };
  const sorted = [...schedules].sort((a, b) => {
    const dr = rankDay(a.day) - rankDay(b.day);
    return dr !== 0 ? dr : a.time.localeCompare(b.time);
  });
  const clsMap = new Map(classes.map(c => [c.id, c.name]));
  const schMap = new Map(schools.map(s => [s.id, s.name]));
  return {
    columns: ['No', 'Hari', 'Jam', 'Waktu', 'Kelas', 'Mata Pelajaran', 'Guru Pengampu', 'Ruang / Lembaga'],
    rows: sorted.map((sc, idx) => [
      String(idx + 1),
      sc.day,
      sc.period || '-',
      sc.time || '-',
      clsMap.get(sc.classId) || sc.classId,
      sc.mapel,
      sc.teacher?.trim() || '-',
      [sc.room, schMap.get(sc.schoolId)].filter(Boolean).join(' · ') || '-'
    ])
  };
}

export function buildWhatsAppSummaryText(input: {
  title: string;
  subtitle?: string;
  schoolName?: string;
  tahunAjaran: string;
  semester: string;
  nomorSurat?: string;
  rowCount: number;
  formatLabel: string;
  intro?: string;
  hideBrandFooter?: boolean;
}): string {
  const lines: string[] = [];
  lines.push("Assalamu'alaikum Warahmatullahi Wabarakatuh.");
  if (input.schoolName) lines.push(`*${input.schoolName.toUpperCase()}*`);
  lines.push(`*${input.title}*`);
  const cleanNomor = normalizeLetterNumber(input.nomorSurat);
  if (cleanNomor) lines.push(`Nomor: ${cleanNomor}`);
  if (input.subtitle) lines.push(input.subtitle);
  lines.push(`Tahun Ajaran ${input.tahunAjaran} · Semester ${input.semester}`);
  lines.push('');
  if (input.intro) lines.push(input.intro);
  lines.push(`Format dokumen resmi: *${input.formatLabel}* (${input.rowCount} baris data).`);
  if (!input.hideBrandFooter) {
    lines.push(`Dikirim melalui *${BRAND_CONFIG.appName}*.`);
  }
  lines.push("Wassalamu'alaikum Warahmatullahi Wabarakatuh.");
  return lines.join('\n');
}

/* ==================== Homeroom Duty, Per-Subject/Per-TP KKTP, Class/Subject CRUD & Migration v4 ==================== */

export const LEGACY_DEFAULT_CLASS_IDS = new Set(['VII-A', 'VIII-B']);
export const LEGACY_DEFAULT_ASSESSMENT_IDS = new Set(['as6', 'as7']);
export const LEGACY_DEFAULT_SCHEDULE_IDS = new Set(['sc5', 'sc6']);
export const LEGACY_DEFAULT_JOURNAL_IDS = new Set(['jn2']);

/**
 * Schema v4 migration helper: removes legacy default classes (VII-A, VIII-B) and their demo
 * seed records while preserving user-added classes and records.
 */
export function migrateLegacyDefaultClasses(state: AppState): AppState {
  const nextClasses = (state.classes || []).filter(c => !LEGACY_DEFAULT_CLASS_IDS.has(c.id));
  const safeClasses = nextClasses.length > 0 ? nextClasses : state.classes;

  const nextSubjectsByClass: Record<string, string[]> = {};
  for (const [cid, list] of Object.entries(state.subjectsByClass || {})) {
    if (!LEGACY_DEFAULT_CLASS_IDS.has(cid)) {
      nextSubjectsByClass[cid] = list;
    }
  }

  const nextStudents = (state.students || []).filter(s => !LEGACY_DEFAULT_CLASS_IDS.has(s.classId));
  const validStudentIds = new Set(nextStudents.map(s => s.id));

  const nextAssessments = (state.assessments || []).filter(
    a => !LEGACY_DEFAULT_ASSESSMENT_IDS.has(a.id) && !LEGACY_DEFAULT_CLASS_IDS.has(a.classId)
  );
  const nextSchedules = (state.schedules || []).filter(
    sc => !LEGACY_DEFAULT_SCHEDULE_IDS.has(sc.id) && !LEGACY_DEFAULT_CLASS_IDS.has(sc.classId)
  );
  const nextJournals = (state.journals || []).filter(
    jn => !LEGACY_DEFAULT_JOURNAL_IDS.has(jn.id) && !LEGACY_DEFAULT_CLASS_IDS.has(jn.classId)
  );

  const nextAttendance: AppState['attendance'] = {};
  for (const [dateISO, byCls] of Object.entries(state.attendance || {})) {
    const cleanByCls: Record<string, Record<string, AttendanceCell>> = {};
    for (const [cid, cellMap] of Object.entries(byCls || {})) {
      if (!LEGACY_DEFAULT_CLASS_IDS.has(cid)) {
        cleanByCls[cid] = cellMap;
      }
    }
    if (Object.keys(cleanByCls).length > 0) {
      nextAttendance[dateISO] = cleanByCls;
    }
  }

  const nextGrades: GradeMap = {};
  for (const [sid, map] of Object.entries(state.grades || {})) {
    if (!validStudentIds.has(sid)) continue;
    const cleanMap: Record<string, number | string> = {};
    for (const [aid, val] of Object.entries(map || {})) {
      if (!LEGACY_DEFAULT_ASSESSMENT_IDS.has(aid)) {
        cleanMap[aid] = val;
      }
    }
    nextGrades[sid] = cleanMap;
  }

  const nextActiveClassId = safeClasses.some(c => c.id === state.activeClassId)
    ? state.activeClassId
    : safeClasses[0]?.id || 'V';

  return {
    ...state,
    schemaVersion: 4,
    activeClassId: nextActiveClassId,
    classes: safeClasses,
    subjectsByClass: nextSubjectsByClass,
    students: nextStudents,
    assessments: nextAssessments,
    grades: nextGrades,
    schedules: nextSchedules,
    journals: nextJournals,
    attendance: nextAttendance
  };
}

/** Returns true if the teacher has homeroom duty (`roleType === 'kelas'`) in the given school scope. */
export function hasHomeroomDuty(
  state: Pick<AppState, 'classes'>,
  schoolId: string
): boolean {
  const pool =
    schoolId === 'ALL'
      ? state.classes
      : state.classes.filter(c => c.schoolId === schoolId);
  return pool.some(c => c.roleType === 'kelas');
}

/** Returns the homeroom classes (`roleType === 'kelas'`) for the given school scope. */
export function getHomeroomClasses(
  state: Pick<AppState, 'classes'>,
  schoolId: string
): ClassItem[] {
  const pool =
    schoolId === 'ALL'
      ? state.classes
      : state.classes.filter(c => c.schoolId === schoolId);
  return pool.filter(c => c.roleType === 'kelas');
}

function clampKktp(val: number | undefined | null, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(100, Math.max(1, Math.round(n)));
}

export function getKktpForSubject(
  state: Pick<AppState, 'kktp' | 'subjectKktpByName'>,
  mapel: string
): number {
  const base = clampKktp(state.kktp, 75);
  const custom = state.subjectKktpByName?.[mapel];
  return typeof custom === 'number' && Number.isFinite(custom) && custom > 0
    ? clampKktp(custom, base)
    : base;
}

export function getKktpForTp(
  state: Pick<AppState, 'kktp' | 'subjectKktpByName' | 'tps'>,
  tpId: string | undefined,
  mapel: string
): number {
  const subjKktp = getKktpForSubject(state, mapel);
  if (!tpId) return subjKktp;
  const tp = (state.tps || []).find(t => t.id === tpId);
  if (tp && typeof tp.kktp === 'number' && Number.isFinite(tp.kktp) && tp.kktp > 0) {
    return clampKktp(tp.kktp, subjKktp);
  }
  return subjKktp;
}

export function getKktpForAssessment(
  state: Pick<AppState, 'kktp' | 'subjectKktpByName' | 'tps'>,
  assessment: Pick<Assessment, 'tpId' | 'mapel'>
): number {
  return getKktpForTp(state, assessment.tpId, assessment.mapel);
}

export function getTpsForMapel(
  state: Pick<AppState, 'tps'>,
  mapel: string,
  classId?: string
) {
  return (state.tps || []).filter(t => {
    if (mapel && t.mapel !== mapel) return false;
    if (classId && t.classId && t.classId !== classId) return false;
    return true;
  });
}

export function updateClassInfo(
  state: AppState,
  classId: string,
  updates: Partial<Pick<ClassItem, 'name' | 'schoolId' | 'roleType' | 'level' | 'homeroomTeacher'>>
): AppState {
  const nowISO = new Date().toISOString();
  return {
    ...state,
    classes: state.classes.map(c =>
      c.id === classId ? { ...c, ...updates, updatedAt: nowISO } : c
    )
  };
}

export function renameSubjectWithRefs(
  state: AppState,
  oldName: string,
  newName: string,
  kktp?: number
): AppState {
  const cleanOld = oldName.trim();
  const cleanNew = newName.trim();
  if (!cleanNew) return state;

  const isRename = cleanOld !== cleanNew;
  const existsOther = isRename && state.subjects.some(s => s.toLowerCase() === cleanNew.toLowerCase());
  const nextSubjects = isRename
    ? existsOther
      ? state.subjects.filter(s => s !== cleanOld)
      : state.subjects.map(s => (s === cleanOld ? cleanNew : s))
    : [...state.subjects];

  const nextSubjectsByClass: Record<string, string[]> = {};
  for (const [cid, list] of Object.entries(state.subjectsByClass || {})) {
    const mapped = list.map(s => (s === cleanOld ? cleanNew : s));
    nextSubjectsByClass[cid] = Array.from(new Set(mapped));
  }

  const nextSubjectKktp: Record<string, number> = { ...(state.subjectKktpByName || {}) };
  const inherited = nextSubjectKktp[cleanOld];
  if (isRename && cleanOld in nextSubjectKktp) {
    delete nextSubjectKktp[cleanOld];
  }
  if (typeof kktp === 'number' && Number.isFinite(kktp) && kktp > 0) {
    nextSubjectKktp[cleanNew] = clampKktp(kktp, state.kktp || 75);
  } else if (inherited !== undefined) {
    nextSubjectKktp[cleanNew] = inherited;
  }

  if (!isRename) {
    return {
      ...state,
      subjectKktpByName: nextSubjectKktp
    };
  }

  const mapMapel = <T extends { mapel: string }>(arr: T[]): T[] =>
    arr.map(item => (item.mapel === cleanOld ? { ...item, mapel: cleanNew } : item));

  const nextWeightsByKey: Record<string, Record<string, number>> = {};
  for (const [key, w] of Object.entries(state.catWeightsByKey || {})) {
    if (key.endsWith(`__${cleanOld}`)) {
      nextWeightsByKey[key.slice(0, -(cleanOld.length + 2)) + `__${cleanNew}`] = w;
    } else {
      nextWeightsByKey[key] = w;
    }
  }

  const nextCustomDesc: Record<string, string> = {};
  for (const [key, val] of Object.entries(state.customDesc || {})) {
    const parts = key.split('__');
    if (parts.length === 3 && parts[1] === cleanOld) {
      nextCustomDesc[`${parts[0]}__${cleanNew}__${parts[2]}`] = val;
    } else {
      nextCustomDesc[key] = val;
    }
  }

  const nextLinks: AppState['behaviorGradeLinks'] = {};
  for (const [key, cfg] of Object.entries(state.behaviorGradeLinks || {})) {
    if (cfg.mapel === cleanOld) {
      const nextKey = makeBehaviorLinkKey(cfg.classId, cleanNew);
      nextLinks[nextKey] = { ...cfg, id: nextKey, mapel: cleanNew };
    } else {
      nextLinks[key] = cfg;
    }
  }

  return {
    ...state,
    activeMapel: state.activeMapel === cleanOld ? cleanNew : state.activeMapel,
    subjects: nextSubjects,
    subjectsByClass: nextSubjectsByClass,
    subjectKktpByName: nextSubjectKktp,
    catWeightsByKey: nextWeightsByKey,
    customDesc: nextCustomDesc,
    behaviorGradeLinks: nextLinks,
    assessments: mapMapel(state.assessments),
    schedules: mapMapel(state.schedules),
    journals: mapMapel(state.journals),
    moduls: mapMapel(state.moduls),
    questions: mapMapel(state.questions),
    examPackages: mapMapel(state.examPackages),
    tasks: mapMapel(state.tasks),
    cps: mapMapel(state.cps || []),
    tps: mapMapel(state.tps || []),
    atps: mapMapel(state.atps || [])
  };
}

export function deleteSubjectWithRefs(state: AppState, name: string): AppState {
  const nextSubjects = state.subjects.filter(s => s !== name);
  const nextSubjectsByClass: Record<string, string[]> = {};
  for (const [cid, list] of Object.entries(state.subjectsByClass || {})) {
    nextSubjectsByClass[cid] = list.filter(s => s !== name);
  }
  const nextSubjectKktp = { ...(state.subjectKktpByName || {}) };
  delete nextSubjectKktp[name];

  return {
    ...state,
    activeMapel: state.activeMapel === name ? nextSubjects[0] || '' : state.activeMapel,
    subjects: nextSubjects,
    subjectsByClass: nextSubjectsByClass,
    subjectKktpByName: nextSubjectKktp
  };
}

/* =====================================================================
 * ROLE-BASED ACCESS, SCIENTIFIC CALCULATOR, UNIT CONVERTER & CP/TP/ATP CSV
 * ===================================================================== */

export type ActiveTeacherRole = 'ALL' | 'kelas' | 'mapel';

export function getEffectiveRole(state: Pick<AppState, 'activeRole'>): ActiveTeacherRole {
  return state.activeRole === 'kelas' || state.activeRole === 'mapel' ? state.activeRole : 'ALL';
}

export function shouldShowHomeroomFeatures(
  state: Pick<AppState, 'classes' | 'activeRole'>,
  schoolId: string
): boolean {
  const role = getEffectiveRole(state);
  if (role === 'mapel') return false;
  if (role === 'kelas') return true;
  return hasHomeroomDuty(state, schoolId);
}

export function isMenuVisibleForRole(
  menuId: string,
  role: ActiveTeacherRole,
  hasHomeroom: boolean
): boolean {
  if (menuId === 'wali') return role !== 'mapel' && (role === 'kelas' || hasHomeroom);
  if (menuId === 'kasus') return role !== 'mapel';
  return true;
}

/**
 * Safe recursive-descent scientific expression evaluator (NO eval / NO Function).
 * Supports + - * / ^ %, factorial (!), parentheses, pi, e,
 * sin cos tan asin acos atan log ln sqrt cbrt abs exp.
 */
export function evaluateScientificExpr(raw: string, angleMode: 'DEG' | 'RAD' = 'DEG'): number {
  const input = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/\s+/g, '')
    .toLowerCase();
  if (!input) throw new Error('Ekspresi kosong');
  if (input.length > 180) throw new Error('Ekspresi terlalu panjang');

  let pos = 0;
  const peek = () => input[pos] || '';
  const eat = (ch: string) => {
    if (input[pos] !== ch) throw new Error(`Diharapkan '${ch}'`);
    pos++;
  };

  const toRad = (v: number) => (angleMode === 'DEG' ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (angleMode === 'DEG' ? (v * 180) / Math.PI : v);

  const factorial = (n: number): number => {
    if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) {
      throw new Error('Faktorial hanya untuk bilangan bulat ≥ 0');
    }
    if (n > 170) throw new Error('Hasil terlalu besar');
    let out = 1;
    for (let i = 2; i <= n; i++) out *= i;
    return out;
  };

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = input[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = input[pos++];
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Tidak dapat membagi dengan nol');
        left /= right;
      } else left %= right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek() === '^') {
      pos++;
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePostfix();
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (peek() === '!') {
      pos++;
      val = factorial(val);
    }
    return val;
  };

  const parsePrimary = (): number => {
    if (peek() === '(') {
      eat('(');
      const val = parseExpr();
      eat(')');
      return val;
    }
    if (/[0-9.]/.test(peek())) {
      const start = pos;
      while (/[0-9.]/.test(peek())) pos++;
      const num = Number(input.slice(start, pos));
      if (!Number.isFinite(num)) throw new Error('Angka tidak valid');
      return num;
    }
    if (/[a-z]/.test(peek())) {
      const start = pos;
      while (/[a-z]/.test(peek())) pos++;
      const name = input.slice(start, pos);
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      if (peek() !== '(') throw new Error(`Fungsi tidak dikenal: ${name}`);
      eat('(');
      const arg = parseExpr();
      eat(')');
      switch (name) {
        case 'sin': return Math.sin(toRad(arg));
        case 'cos': return Math.cos(toRad(arg));
        case 'tan': return Math.tan(toRad(arg));
        case 'asin': return fromRad(Math.asin(arg));
        case 'acos': return fromRad(Math.acos(arg));
        case 'atan': return fromRad(Math.atan(arg));
        case 'sqrt': return Math.sqrt(arg);
        case 'cbrt': return Math.cbrt(arg);
        case 'log': return Math.log10(arg);
        case 'ln': return Math.log(arg);
        case 'abs': return Math.abs(arg);
        case 'exp': return Math.exp(arg);
        default: throw new Error(`Fungsi tidak dikenal: ${name}`);
      }
    }
    throw new Error('Sintaks tidak valid');
  };

  const result = parseExpr();
  if (pos < input.length) throw new Error('Tanda tidak terduga di akhir ekspresi');
  if (!Number.isFinite(result)) throw new Error('Hasil tidak terdefinisi');
  return Math.abs(result) < 1e-12 ? 0 : Number(result.toPrecision(12));
}

export type UnitCategory = 'panjang' | 'massa' | 'suhu' | 'waktu' | 'luas' | 'volume' | 'data';

const UNIT_FACTORS: Record<Exclude<UnitCategory, 'suhu'>, Record<string, number>> = {
  panjang: { km: 1000, hm: 100, dam: 10, m: 1, dm: 0.1, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254 },
  massa: { ton: 1000, kw: 100, kg: 1, hg: 0.1, dag: 0.01, g: 0.001, mg: 0.000001, lb: 0.45359237, oz: 0.028349523 },
  waktu: { hari: 86400, jam: 3600, mnt: 60, dtk: 1, ms: 0.001 },
  luas: { 'km²': 1_000_000, ha: 10_000, are: 100, 'm²': 1, 'dm²': 0.01, 'cm²': 0.0001, 'mm²': 0.000001 },
  volume: { 'm³': 1000, kL: 1000, L: 1, dL: 0.1, cL: 0.01, mL: 0.001, 'cm³': 0.001 },
  data: { TB: 1024 ** 4, GB: 1024 ** 3, MB: 1024 ** 2, KB: 1024, B: 1 }
};

export function convertUnitValue(
  category: UnitCategory,
  value: number,
  from: string,
  to: string
): number {
  if (!Number.isFinite(value)) return 0;
  if (from === to) return value;
  if (category === 'suhu') {
    let c = value;
    if (from === 'F') c = (value - 32) * (5 / 9);
    else if (from === 'K') c = value - 273.15;
    else if (from === 'R') c = value * (5 / 4);
    let out = c;
    if (to === 'F') out = c * (9 / 5) + 32;
    else if (to === 'K') out = c + 273.15;
    else if (to === 'R') out = c * (4 / 5);
    return Number(out.toPrecision(10));
  }
  const factors = UNIT_FACTORS[category];
  const fFrom = factors[from];
  const fTo = factors[to];
  if (!fFrom || !fTo) return value;
  return Number(((value * fFrom) / fTo).toPrecision(10));
}

export function gcdTwo(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

export function lcmTwo(a: number, b: number): number {
  const x = Math.abs(Math.round(a));
  const y = Math.abs(Math.round(b));
  if (!x || !y) return 0;
  return (x / gcdTwo(x, y)) * y;
}

export function parseCurriculumCSV(
  text: string,
  kind: 'CP' | 'TP' | 'ATP'
): {
  rows: Record<string, string>[];
  skipped: number;
} {
  const rawRows = parseCSV(text);
  if (rawRows.length < 2) return { rows: [], skipped: 0 };
  const headers = rawRows[0].map(h => h.trim().toLowerCase());
  const rows: Record<string, string>[] = [];
  let skipped = 0;
  for (let i = 1; i < rawRows.length; i++) {
    const r = rawRows[i];
    if (!r.some(c => c.trim())) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] || '').trim();
    });
    const code = obj.kode || obj.code || obj['kode cp'] || obj['kode tp'] || '';
    const mapel = obj.mapel || obj['mata pelajaran'] || obj.subject || '';
    const desc = obj.deskripsi || obj.desc || obj.uraian || obj.catatan || '';
    if (kind === 'ATP' ? !code && !obj['kode tp'] && !obj.tpid : !code && !desc && !mapel) {
      skipped++;
      continue;
    }
    rows.push(obj);
  }
  return { rows, skipped };
}

/* =====================================================================
 * COMBINED ROLE / CLASS / SUBJECT FILTER HELPERS
 * ===================================================================== */

export function getEffectiveClassFilter(
  state: Pick<AppState, 'activeSchoolId' | 'activeClassFilter' | 'classes'>
): string {
  const cf = state.activeClassFilter;
  if (!cf || cf === 'ALL') return 'ALL';
  const schoolClasses = getClassesForSchool(state, state.activeSchoolId);
  return schoolClasses.some(c => c.id === cf) ? cf : 'ALL';
}

export function getEffectiveMapelFilter(
  state: Pick<AppState, 'activeMapelFilter'>
): string {
  const mf = (state.activeMapelFilter || '').trim();
  return mf && mf !== 'ALL' ? mf : 'ALL';
}

export function getActiveFilteredClasses(
  state: Pick<AppState, 'activeSchoolId' | 'activeClassFilter' | 'classes'>
) {
  const schoolClasses = getClassesForSchool(state, state.activeSchoolId);
  const cf = getEffectiveClassFilter(state);
  if (cf === 'ALL') return schoolClasses;
  return schoolClasses.filter(c => c.id === cf);
}

export function getSubjectsForScope(
  state: Pick<AppState, 'classes' | 'subjects' | 'subjectsByClass' | 'activeSchoolId' | 'activeClassFilter'>,
  schoolId = state.activeSchoolId,
  classFilter = state.activeClassFilter || 'ALL'
): string[] {
  const schoolClasses = getClassesForSchool(state, schoolId);
  if (classFilter && classFilter !== 'ALL' && schoolClasses.some(c => c.id === classFilter)) {
    return getSubjectsForClass(state, classFilter);
  }
  if (schoolClasses.length === 0) return [];
  const hasAnyExplicit = schoolClasses.some(c => Array.isArray(state.subjectsByClass[c.id]));
  if (!hasAnyExplicit) {
    return [...state.subjects];
  }
  const set = new Set<string>();
  for (const c of schoolClasses) {
    for (const m of getSubjectsForClass(state, c.id)) set.add(m);
  }
  return Array.from(set);
}

/* =====================================================================
 * SMART CP / TP / ATP CODE SUGGESTION HELPERS
 * ===================================================================== */

const SUBJECT_ABBREV_MAP: Record<string, string> = {
  'matematika': 'MTK',
  'bahasa indonesia': 'BIN',
  'bahasa inggris': 'BIG',
  'bahasa arab': 'BAR',
  'bahasa daerah': 'BDR',
  'bahasa jawa': 'BJW',
  'bahasa sunda': 'BSN',
  'ilmu pengetahuan alam': 'IPA',
  'ipa': 'IPA',
  'ilmu pengetahuan sosial': 'IPS',
  'ips': 'IPS',
  'ipas': 'IPAS',
  'ilmu pengetahuan alam dan sosial': 'IPAS',
  'pendidikan agama islam': 'PAI',
  'pendidikan agama islam dan budi pekerti': 'PAI',
  'pai': 'PAI',
  'pendidikan pancasila': 'PPK',
  'ppkn': 'PPK',
  'pkn': 'PPK',
  'pjok': 'PJOK',
  'penjaskes': 'PJOK',
  'seni budaya': 'SNB',
  'seni dan budaya': 'SNB',
  'seni musik': 'SNM',
  'seni rupa': 'SNR',
  'seni tari': 'SNT',
  'seni teater': 'SNK',
  'informatika': 'INF',
  'tik': 'TIK',
  'prakarya': 'PKY',
  'akidah akhlak': 'AAK',
  'quran hadis': 'QHD',
  "al-qur'an hadis": 'QHD',
  'fikih': 'FIK',
  'fiqih': 'FIK',
  'ski': 'SKI',
  'sejarah kebudayaan islam': 'SKI',
  'sejarah': 'SEJ',
  'fisika': 'FIS',
  'kimia': 'KIM',
  'biologi': 'BIO',
  'ekonomi': 'EKO',
  'geografi': 'GEO',
  'sosiologi': 'SOS',
  'antropologi': 'ANT',
  'bimbingan konseling': 'BK',
  'bk': 'BK'
};

export function getSubjectAbbrev(mapel: string): string {
  const clean = (mapel || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return 'MPL';
  if (SUBJECT_ABBREV_MAP[clean]) return SUBJECT_ABBREV_MAP[clean];
  for (const [key, abbr] of Object.entries(SUBJECT_ABBREV_MAP)) {
    if (clean.includes(key)) return abbr;
  }
  const words = clean.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length >= 3) {
    return words.slice(0, 3).map(w => w[0]).join('').toUpperCase();
  }
  if (words.length === 2) {
    return `${words[0].slice(0, 2)}${words[1].slice(0, 1)}`.toUpperCase();
  }
  const single = words[0] || 'mpl';
  return single.slice(0, 3).toUpperCase().padEnd(2, 'X');
}

function normalizeFaseToken(fase: string): string {
  const clean = (fase || 'C').trim().toUpperCase();
  const m = clean.match(/([A-F])\+?$/);
  if (m) return clean.endsWith('+') ? `${m[1]}+` : m[1];
  const bare = clean.replace(/[^A-Z0-9]/g, '');
  return bare.slice(0, 2) || 'C';
}

function parseTrailingNumber(code: string): number {
  const m = (code || '').trim().match(/(\d+)\s*$/);
  return m ? Number(m[1]) : 0;
}

export function suggestNextCpCode(
  cps: Pick<CpItem, 'code' | 'mapel' | 'fase'>[],
  mapel: string,
  fase: string
): string {
  const abbr = getSubjectAbbrev(mapel);
  const f = normalizeFaseToken(fase);
  const normMapel = (mapel || '').trim().toLowerCase();
  const normFase = (fase || '').trim().toUpperCase();
  const matching = cps.filter(
    c => (c.mapel || '').trim().toLowerCase() === normMapel && (c.fase || '').trim().toUpperCase() === normFase
  );
  let maxNum = 0;
  for (const c of matching) {
    const n = parseTrailingNumber(c.code);
    if (n > maxNum) maxNum = n;
  }
  if (maxNum === 0 && matching.length > 0) {
    maxNum = matching.length;
  }
  const next = String(maxNum + 1).padStart(2, '0');
  return `CP-${abbr}-${f}-${next}`;
}

export function suggestNextTpCode(
  tps: Pick<TpItem, 'code' | 'mapel' | 'cpId'>[],
  cps: Pick<CpItem, 'id' | 'code' | 'mapel' | 'fase'>[],
  mapel: string,
  cpId?: string
): string {
  const abbr = getSubjectAbbrev(mapel);
  const parentCp = cpId ? cps.find(c => c.id === cpId) : undefined;

  if (parentCp) {
    const baseCode = (parentCp.code || `CP-${abbr}-${normalizeFaseToken(parentCp.fase)}-01`)
      .trim()
      .replace(/^CP-/i, 'TP-');
    const siblingTps = tps.filter(t => t.cpId === parentCp.id);
    let maxSub = 0;
    for (const t of siblingTps) {
      const m = (t.code || '').trim().match(/\.(\d+)\s*$/);
      const n = m ? Number(m[1]) : parseTrailingNumber(t.code);
      if (n > maxSub) maxSub = n;
    }
    if (maxSub === 0 && siblingTps.length > 0) maxSub = siblingTps.length;
    return `${baseCode}.${maxSub + 1}`;
  }

  const normMapel = (mapel || '').trim().toLowerCase();
  const matching = tps.filter(t => (t.mapel || '').trim().toLowerCase() === normMapel);
  let maxNum = 0;
  for (const t of matching) {
    const n = parseTrailingNumber(t.code);
    if (n > maxNum) maxNum = n;
  }
  if (maxNum === 0 && matching.length > 0) maxNum = matching.length;
  return `TP-${abbr}-${String(maxNum + 1).padStart(2, '0')}`;
}

export function suggestNextAtpOrder(
  atps: Pick<AtpItem, 'order' | 'mapel' | 'classId'>[],
  mapel: string,
  classId?: string
): number {
  const normMapel = (mapel || '').trim().toLowerCase();
  const matching = atps.filter(a => {
    if ((a.mapel || '').trim().toLowerCase() !== normMapel) return false;
    if (classId && a.classId && a.classId !== classId) return false;
    return true;
  });
  let maxOrder = 0;
  for (const a of matching) {
    const n = Number(a.order || 0);
    if (n > maxOrder) maxOrder = n;
  }
  return maxOrder + 1;
}

export function getRoleFilterTriggerLabel(
  state: Pick<AppState, 'activeRole' | 'activeSchoolId' | 'activeClassFilter' | 'activeMapelFilter' | 'classes'>
): string {
  const role = getEffectiveRole(state);
  const cf = getEffectiveClassFilter(state);
  const mf = getEffectiveMapelFilter(state);
  const clsName = cf !== 'ALL' ? state.classes.find(c => c.id === cf)?.name || cf : '';

  const parts: string[] = [];
  if (role === 'kelas') parts.push('Wali');
  else if (role === 'mapel') parts.push('Mapel');
  if (clsName) parts.push(clsName);
  if (mf !== 'ALL') parts.push(mf);

  if (parts.length === 0) return 'Semua Peran';
  if (parts.length === 1) {
    if (role === 'kelas') return 'Wali Kelas';
    if (role === 'mapel') return 'Guru Mapel';
    return parts[0];
  }
  return parts.join(' · ');
}

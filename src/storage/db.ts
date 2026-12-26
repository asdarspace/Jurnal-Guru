import Dexie, { Table } from 'dexie';
import { BRAND_CONFIG } from '../config/brand';
import { DEFAULT_POINT_TYPES, DEFAULT_SUBJECTS, DEFAULT_WEIGHTS } from '../constants';
import { createDefaultAppAccess, readKnownAccountsFromStorage } from '../domain/supporter';
import { AccentThemeId, AppAccessState, AppState, ClassItem, ExportHeaderStyle, KnownAccount, School } from '../types';
import { getDefaultState } from './seed';

interface KVRecord {
  key: string;
  value: AppState;
  updatedAt: string;
}

class EduSpaceIDDB extends Dexie {
  kv!: Table<KVRecord, string>;

  constructor() {
    super(BRAND_CONFIG.indexedDbName);
    this.version(1).stores({
      kv: 'key'
    });
  }
}

export const db = new EduSpaceIDDB();
const STATE_KEY = BRAND_CONFIG.indexedDbKey;

/**
 * Menormalkan file cadangan JSON (v1 maupun v2/terbaru) tanpa ketergantungan
 * pada database atau data bawaan aplikasi sebelumnya.
 */
export function normalizeState(raw: unknown): AppState {
  const def = getDefaultState();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Record<string, unknown>;

  let schools: School[] = Array.isArray(r.schools) && r.schools.length > 0
    ? (r.schools as School[])
    : def.schools;

  let classes: ClassItem[] = [];
  if (Array.isArray(r.classes)) {
    classes = r.classes as ClassItem[];
  } else if (r.classes && typeof r.classes === 'object') {
    const legacyProfile = (r.profile || {}) as Record<string, string>;
    const schA: School = {
      id: 'sch_1',
      name: legacyProfile.sekolahKelas || 'Sekolah / Madrasah 1',
      type: 'sekolah',
      level: 'SD',
      headmaster: legacyProfile.kepalaSekolah || 'Kepala Sekolah',
      city: legacyProfile.kota || 'Kota Anda',
      roleDefault: 'kelas'
    };
    const schB: School = {
      id: 'sch_2',
      name: legacyProfile.sekolahMapel || 'Sekolah / Madrasah 2',
      type: 'madrasah',
      level: 'MTs',
      headmaster: legacyProfile.kepalaSekolah || 'Kepala Madrasah',
      city: legacyProfile.kota || 'Kota Anda',
      roleDefault: 'mapel'
    };
    schools = [schA, schB];
    const legCls = r.classes as { kelas?: { id: string; name: string }[]; mapel?: { id: string; name: string }[] };
    for (const c of legCls.kelas || []) {
      classes.push({ id: c.id, schoolId: schA.id, name: c.name, roleType: 'kelas', level: 'SD' });
    }
    for (const c of legCls.mapel || []) {
      classes.push({ id: c.id, schoolId: schB.id, name: c.name, roleType: 'mapel', level: 'MTs' });
    }
  }
  if (classes.length === 0) classes = def.classes;

  const schoolIds = new Set(schools.map(s => s.id));
  classes = classes.map(c => ({
    ...c,
    schoolId: schoolIds.has(c.schoolId) ? c.schoolId : schools[0].id
  }));

  const rawProfile = (r.profile || {}) as Record<string, unknown>;
  const rawSettings = (r.settings || {}) as Record<string, unknown>;

  const activeClassId =
    typeof r.activeClassId === 'string' && classes.some(c => c.id === r.activeClassId)
      ? r.activeClassId
      : classes[0].id;

  const subjects =
    Array.isArray(r.subjects) && r.subjects.length > 0 ? (r.subjects as string[]) : [...DEFAULT_SUBJECTS];

  const classIdToSchool = new Map(classes.map(c => [c.id, c.schoolId]));

  const rawSchedules = Array.isArray(r.schedules) ? (r.schedules as Record<string, unknown>[]) : def.schedules;
  const schedules = rawSchedules.map((sc) => ({
    ...sc,
    id: String(sc.id || ''),
    schoolId: schoolIds.has(String(sc.schoolId || ''))
      ? String(sc.schoolId)
      : classIdToSchool.get(String(sc.classId || '')) || schools[0].id,
    classId: String(sc.classId || classes[0].id),
    mapel: String(sc.mapel || subjects[0]),
    day: String(sc.day || 'Senin'),
    time: String(sc.time || '07:30–08:40'),
    period: String(sc.period || '1–2'),
    room: String(sc.room || ''),
    teacher: sc.teacher ? String(sc.teacher) : undefined,
    groupId: sc.groupId ? String(sc.groupId) : undefined
  }));

  const rawJournals = Array.isArray(r.journals) ? (r.journals as Record<string, unknown>[]) : def.journals;
  const journals = rawJournals.map((jn) => ({
    ...jn,
    id: String(jn.id || ''),
    schoolId: schoolIds.has(String(jn.schoolId || ''))
      ? String(jn.schoolId)
      : classIdToSchool.get(String(jn.classId || '')) || schools[0].id,
    classId: String(jn.classId || classes[0].id),
    mapel: String(jn.mapel || subjects[0]),
    date: String(jn.date || ''),
    period: String(jn.period || ''),
    topic: String(jn.topic || ''),
    method: String(jn.method || ''),
    att: String(jn.att || ''),
    reflection: String(jn.reflection || ''),
    followup: String(jn.followup || ''),
    photo: (jn.photo as string | null) ?? null
  }));

  return {
    schemaVersion: Math.max(4, Number(r.schemaVersion || 4)),
    theme: r.theme === 'dark' ? 'dark' : 'light',
    kktp: Number(r.kktp || 75),
    activeSchoolId:
      typeof r.activeSchoolId === 'string' && (r.activeSchoolId === 'ALL' || schoolIds.has(r.activeSchoolId))
        ? r.activeSchoolId
        : 'ALL',
    activeRole:
      r.activeRole === 'kelas' || r.activeRole === 'mapel' ? r.activeRole : 'ALL',
    activeClassFilter:
      typeof r.activeClassFilter === 'string' &&
      (r.activeClassFilter === 'ALL' || classes.some(c => c.id === r.activeClassFilter))
        ? r.activeClassFilter
        : 'ALL',
    activeMapelFilter:
      typeof r.activeMapelFilter === 'string' && r.activeMapelFilter.trim()
        ? r.activeMapelFilter
        : 'ALL',
    activeClassId,
    activeMapel: typeof r.activeMapel === 'string' && r.activeMapel ? r.activeMapel : subjects[0],
    settings: {
      pinHash: String(rawSettings.pinHash || ''),
      pinSalt: String(rawSettings.pinSalt || ''),
      lockKasus: Boolean(rawSettings.lockKasus),
      lastBackupAt: String(rawSettings.lastBackupAt || ''),
      backupIntervalDays:
        typeof rawSettings.backupIntervalDays === 'number' && Number.isFinite(rawSettings.backupIntervalDays)
          ? rawSettings.backupIntervalDays
          : 7,
      backupSnoozedUntil: rawSettings.backupSnoozedUntil ? String(rawSettings.backupSnoozedUntil) : '',
      schedReminder: rawSettings.schedReminder !== false,
      largeText: Boolean(rawSettings.largeText),
      desktopFrame: rawSettings.desktopFrame === 'phone' ? 'phone' : 'full'
    },
    profile: {
      nama: String(rawProfile.nama || def.profile.nama),
      nip: String(rawProfile.nip ?? def.profile.nip),
      status: String(rawProfile.status || def.profile.status),
      kota: String(rawProfile.kota || def.profile.kota),
      tahunAjaran: String(rawProfile.tahunAjaran || def.profile.tahunAjaran),
      semester: rawProfile.semester === 'Genap' ? 'Genap' : 'Ganjil',
      photoDataUrl: (rawProfile.photoDataUrl as string | null) ?? null,
      logoDataUrl: (rawProfile.logoDataUrl as string | null) ?? null
    },
    schools,
    classes,
    subjects,
    subjectsByClass:
      r.subjectsByClass && typeof r.subjectsByClass === 'object'
        ? (r.subjectsByClass as Record<string, string[]>)
        : def.subjectsByClass,
    catWeights: { ...DEFAULT_WEIGHTS, ...((r.catWeights as Record<string, number>) || {}) },
    catWeightsByKey:
      r.catWeightsByKey && typeof r.catWeightsByKey === 'object'
        ? (r.catWeightsByKey as Record<string, Record<string, number>>)
        : {},
    customTypes: Array.isArray(r.customTypes) ? (r.customTypes as string[]) : [],
    customDesc:
      r.customDesc && typeof r.customDesc === 'object' ? (r.customDesc as Record<string, string>) : {},
    savedGroups:
      r.savedGroups && typeof r.savedGroups === 'object' ? (r.savedGroups as AppState['savedGroups']) : {},
    behaviorGradeLinks:
      r.behaviorGradeLinks && typeof r.behaviorGradeLinks === 'object'
        ? (r.behaviorGradeLinks as AppState['behaviorGradeLinks'])
        : {},
    students: Array.isArray(r.students) ? (r.students as AppState['students']) : def.students,
    attendance:
      r.attendance && typeof r.attendance === 'object' ? (r.attendance as AppState['attendance']) : def.attendance,
    attendanceBySession:
      r.attendanceBySession && typeof r.attendanceBySession === 'object'
        ? (r.attendanceBySession as AppState['attendanceBySession'])
        : {},
    assessments: Array.isArray(r.assessments) ? (r.assessments as AppState['assessments']) : def.assessments,
    grades: r.grades && typeof r.grades === 'object' ? (r.grades as AppState['grades']) : def.grades,
    pointTypes: Array.isArray(r.pointTypes) ? (r.pointTypes as AppState['pointTypes']) : DEFAULT_POINT_TYPES.map(p => ({ ...p })),
    behaviorLog: Array.isArray(r.behaviorLog) ? (r.behaviorLog as AppState['behaviorLog']) : def.behaviorLog,
    cases: Array.isArray(r.cases) ? (r.cases as AppState['cases']) : def.cases,
    schedules,
    agendas: Array.isArray(r.agendas) ? (r.agendas as AppState['agendas']) : def.agendas,
    journals,
    moduls: Array.isArray(r.moduls) ? (r.moduls as AppState['moduls']) : def.moduls,
    questions: Array.isArray(r.questions) ? (r.questions as AppState['questions']) : def.questions,
    examPackages: Array.isArray(r.examPackages) ? (r.examPackages as AppState['examPackages']) : def.examPackages,
    tasks: Array.isArray(r.tasks) ? (r.tasks as AppState['tasks']) : def.tasks,
    archives: Array.isArray(r.archives) ? (r.archives as AppState['archives']) : [],
    piketByClass:
      r.piketByClass && typeof r.piketByClass === 'object'
        ? (r.piketByClass as AppState['piketByClass'])
        : {},
    subjectKktpByName:
      r.subjectKktpByName && typeof r.subjectKktpByName === 'object'
        ? (r.subjectKktpByName as Record<string, number>)
        : {},
    cps: Array.isArray(r.cps) ? (r.cps as AppState['cps']) : def.cps,
    tps: Array.isArray(r.tps) ? (r.tps as AppState['tps']) : def.tps,
    atps: Array.isArray(r.atps) ? (r.atps as AppState['atps']) : def.atps,
    appAccess: normalizeAppAccess(r.appAccess),
    changelog: Array.isArray(r.changelog)
      ? (r.changelog as unknown[])
          .filter(item => item && typeof item === 'object')
          .map((item, idx) => {
            const e = item as Record<string, unknown>;
            return {
              id: typeof e.id === 'string' && e.id ? e.id : `log_${idx}`,
              version: String(e.version || '').trim(),
              date: String(e.date || '').trim(),
              notes: Array.isArray(e.notes) ? e.notes.map(n => String(n || '').trim()).filter(Boolean) : []
            };
          })
          .filter(e => e.version)
      : undefined
  };
}

function normalizeAppAccess(raw: unknown): AppAccessState {
  const def = createDefaultAppAccess();
  if (!raw || typeof raw !== 'object') {
    return {
      ...def,
      knownAccounts: readKnownAccountsFromStorage(),
    };
  }
  const a = raw as Record<string, unknown>;
  const linkedEmail = typeof a.linkedEmail === 'string' ? a.linkedEmail.trim().toLowerCase() : '';
  const rawTheme = String(a.accentTheme || 'emerald');
  const accentTheme: AccentThemeId =
    rawTheme === 'ocean' || rawTheme === 'slate' || rawTheme === 'amber' ? rawTheme : 'emerald';
  const rawHeader = String(a.exportHeaderStyle || 'classic');
  const exportHeaderStyle: ExportHeaderStyle =
    rawHeader === 'minimal' || rawHeader === 'academic' ? rawHeader : 'classic';
  const knownFromState = Array.isArray(a.knownAccounts)
    ? (a.knownAccounts as KnownAccount[]).filter(
        it => it && typeof it === 'object' && typeof it.email === 'string' && it.email.includes('@')
      )
    : [];
  const mergedMap = new Map<string, KnownAccount>();
  for (const item of [...knownFromState, ...readKnownAccountsFromStorage()]) {
    const key = item.email.trim().toLowerCase();
    if (!mergedMap.has(key)) {
      mergedMap.set(key, {
        email: key,
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : undefined,
        lastLoginAt: typeof item.lastLoginAt === 'string' && item.lastLoginAt ? item.lastLoginAt : new Date().toISOString(),
      });
    }
  }
  return {
    mode: 'semi-online',
    linkedEmail,
    registeredAt: typeof a.registeredAt === 'string' && a.registeredAt ? a.registeredAt : undefined,
    disclaimerAcceptedAt:
      typeof a.disclaimerAcceptedAt === 'string' && a.disclaimerAcceptedAt ? a.disclaimerAcceptedAt : undefined,
    knownAccounts: Array.from(mergedMap.values()).slice(0, 10),
    accentTheme,
    exportHeaderStyle,
    hideBrandFooter: Boolean(a.hideBrandFooter),
    lastDriveSyncAt: typeof a.lastDriveSyncAt === 'string' && a.lastDriveSyncAt ? a.lastDriveSyncAt : undefined,
    driveFileId: typeof a.driveFileId === 'string' && a.driveFileId ? a.driveFileId : undefined,
    driveAccountEmail: typeof a.driveAccountEmail === 'string' && a.driveAccountEmail ? a.driveAccountEmail : undefined,
    localDirtyAt: typeof a.localDirtyAt === 'string' && a.localDirtyAt ? a.localDirtyAt : undefined,
  };
}

export async function loadAppState(): Promise<AppState> {
  try {
    const rec = await db.kv.get(STATE_KEY);
    if (rec?.value) {
      return normalizeState(rec.value);
    }
  } catch (err) {
    console.warn('IndexedDB load fallback to default:', err);
  }
  const initial = getDefaultState();
  await saveAppState(initial);
  return initial;
}

export async function saveAppState(state: AppState): Promise<void> {
  try {
    await db.kv.put({
      key: STATE_KEY,
      value: state,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    console.warn('IndexedDB save failed:', err);
  }
}

export async function resetAppDatabase(): Promise<AppState> {
  try {
    await db.kv.clear();
  } catch (err) {
    console.warn('IndexedDB clear failed:', err);
  }
  const fresh = getDefaultState();
  await saveAppState(fresh);
  return fresh;
}

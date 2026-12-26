export type SchoolType = 'madrasah' | 'sekolah';
export type RoleType = 'kelas' | 'mapel';
export type SyncStatus = 'local' | 'pending' | 'synced';
export type AttendanceStatus = 'H' | 'T' | 'I' | 'S' | 'A';
export type QuestionType = 'PG' | 'PGK' | 'BS' | 'Isian' | 'Uraian' | 'Menjodohkan' | 'Urutan';
export type TaskStatus = 'Belum' | 'Dikumpulkan' | 'Terlambat' | 'Dinilai';

export type ViewId =
  | 'beranda'
  | 'presensi'
  | 'nilai'
  | 'jurnal'
  | 'modul'
  | 'jadwal'
  | 'poin'
  | 'kasus'
  | 'soal'
  | 'alat'
  | 'wali'
  | 'cptpatp'
  | 'notifikasi'
  | 'profil'
  | 'donasi';

export interface SyncMeta {
  updatedAt?: string;
  deletedAt?: string | null;
  syncStatus?: SyncStatus;
}

/**
 * Multi-institution workplace: supports unlimited Madrasah & Sekolah
 */
export interface School extends SyncMeta {
  id: string;
  name: string;
  type: SchoolType;
  level: string; // e.g., MI, MTs, MA, SD, SMP, SMA, SMK
  headmaster: string;
  headmasterNip?: string;
  npsn?: string;
  city: string;
  address?: string;
  roleDefault: RoleType; // 'kelas' (wali kelas) or 'mapel' (guru mapel)
  logoDataUrl?: string | null;
}

export interface ClassItem extends SyncMeta {
  id: string;
  schoolId: string;
  name: string;
  roleType: RoleType;
  level?: string;
  homeroomTeacher?: string;
}

export interface Student extends SyncMeta {
  id: string;
  classId: string;
  nisn: string;
  name: string;
  gender: 'L' | 'P';
  parent: string;
  wa: string;
  status?: 'Aktif' | 'Tidak Aktif';
  nik?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
}

export interface AttendanceCell {
  status: AttendanceStatus;
  note: string;
}

// attendance[dateISO][classId][studentId]
export type AttendanceMap = Record<string, Record<string, Record<string, AttendanceCell>>>;

export interface Assessment extends SyncMeta {
  id: string;
  classId: string;
  mapel: string;
  name: string;
  type: string;
  date: string;
  maxScore: number;
  tp: string;
  tpId?: string;
  isBehaviorLinked?: boolean;
}

// grades[studentId][assessmentId] = score number | ''
export type GradeMap = Record<string, Record<string, number | string>>;

export interface BehaviorPointType {
  id: string;
  name: string;
  type: 'pos' | 'neg';
  points: number;
  icon: string;
}

export interface BehaviorLog extends SyncMeta {
  id: string;
  studentId: string;
  typeId: string;
  name: string;
  points: number;
  date: string;
  note: string;
  caseId?: string;
}

/**
 * Opt-in linkage from Poin Perilaku to a specific Buku Nilai column per class+mapel.
 * Avoids corrupting academic PH/SAS averages by using baseScore + clamped(totalPoints * scale).
 */
export interface BehaviorGradeLinkConfig {
  id: string; // `${classId}__${mapel}`
  classId: string;
  mapel: string;
  enabled: boolean;
  assessmentId: string;
  columnName: string;
  assessmentType: string;
  baseScore: number; // default 80
  pointScale: number; // default 1 (1 perilaku poin = 1 nilai)
  maxScore: number; // default 100
  minScore: number; // default 0
  updatedAt?: string;
}

export interface CaseRecord extends SyncMeta {
  id: string;
  studentId: string;
  type: 'Prestasi' | 'Kasus / Pelanggaran' | 'Bimbingan / Konseling';
  category: string;
  date: string;
  title: string;
  desc: string;
  followup: string;
  status: 'Proses' | 'Selesai' | 'Pantau';
  syncPoints: boolean;
  pointsVal: number;
  photo: string | null; // data URL or idb:<key>
  parentSign: string | null; // data URL or idb:<key>
  parentSignAt: string;
}

export interface ScheduleItem extends SyncMeta {
  id: string;
  schoolId: string;
  classId: string;
  mapel: string;
  day: string;
  time: string;
  period: string;
  room: string;
  teacher?: string; // Optional Guru Pengampu
  groupId?: string; // shared id when user adds a multi-class / multi-mapel schedule at once
}

export interface AgendaItem extends SyncMeta {
  id: string;
  date: string;
  title: string;
  place: string;
  note: string;
  schoolId?: string;
}

export interface JournalItem extends SyncMeta {
  id: string;
  schoolId: string;
  classId: string;
  mapel: string;
  date: string;
  period: string;
  topic: string;
  method: string;
  att: string;
  reflection: string;
  followup: string;
  photo: string | null;
  tpId?: string;
}

export interface ModulItem extends SyncMeta {
  id: string;
  kind: 'Materi' | 'RPM';
  classId: string;
  mapel: string;
  alokasi: string;
  title: string;
  tujuan: string;
  tpId?: string;
  isi: string;
  refLink: string;
  asesmen: string;
  attachmentName: string;
  attachmentData: string | null;
}

export interface BSItem {
  s: string;
  a: 'B' | 'S';
}

export interface MatchPair {
  l: string;
  r: string;
}

export interface QuestionItem extends SyncMeta {
  id: string;
  type: QuestionType;
  mapel: string;
  classId: string;
  tp: string;
  tpId?: string;
  score: number;
  level: 'Mudah' | 'Sedang' | 'Sukar';
  hots: boolean;
  isArabic: boolean;
  stimulus: string;
  text: string;
  options?: string[];
  answer: string | string[];
  altKeys?: string;
  items?: BSItem[];
  pairs?: MatchPair[];
  steps?: string[];
  explanation: string;
  image: string | null;
}

export interface ExamPackage extends SyncMeta {
  id: string;
  title: string;
  mapel: string;
  classId: string;
  duration: number;
  instructions: string;
  questionIds: string[];
}

export interface TaskSubmission {
  st: TaskStatus;
  score: number | '';
}

export interface TaskItem extends SyncMeta {
  id: string;
  classId: string;
  mapel: string;
  title: string;
  category: string;
  tp: string;
  tpId?: string;
  instruction: string;
  submissionType: string;
  rubric: string;
  refLink: string;
  startDate: string;
  deadline: string;
  duration: string;
  priority: 'Tinggi' | 'Sedang' | 'Rendah';
  maxScore: number;
  mode: 'Individu' | 'Kelompok';
  groupSize: number;
  targetType: 'all' | 'selected';
  targetIds: string[];
  allowLate: boolean;
  notifyParent: boolean;
  linkAssessmentId: string;
  submissions: Record<string, TaskSubmission>;
}

export interface TeacherProfile {
  nama: string;
  nip: string;
  status: string;
  kota: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  photoDataUrl: string | null;
  logoDataUrl: string | null;
}

export interface AppSettings {
  pinHash: string;
  pinSalt: string;
  lockKasus: boolean;
  lastBackupAt: string;
  backupIntervalDays?: number; // 0 = off, default 7
  backupSnoozedUntil?: string; // ISO date string
  schedReminder: boolean;
  largeText: boolean;
  desktopFrame: 'full' | 'phone';
}

export interface AcademicYearArchive {
  id: string;
  label: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  archivedAt: string;
  summary: {
    schoolCount: number;
    classCount: number;
    studentCount: number;
    assessmentCount: number;
    attendanceDays: number;
    journalCount: number;
    behaviorLogCount: number;
    caseCount: number;
    taskCount: number;
  };
  snapshot: {
    schools: School[];
    classes: ClassItem[];
    students: Student[];
    subjects: string[];
    subjectsByClass: Record<string, string[]>;
    attendance: AttendanceMap;
    attendanceBySession?: Record<string, Record<string, AttendanceCell>>;
    assessments: Assessment[];
    grades: GradeMap;
    customDesc: Record<string, string>;
    behaviorLog: BehaviorLog[];
    cases: CaseRecord[];
    journals: JournalItem[];
    tasks: TaskItem[];
    schedules: ScheduleItem[];
  };
}

export interface SavedGroupSet {
  title: string;
  groups: string[][];
}

export interface AppState {
  schemaVersion: number;
  theme: 'light' | 'dark';
  kktp: number;
  activeSchoolId: string; // 'ALL' or specific schoolId
  activeRole?: 'ALL' | 'kelas' | 'mapel';
  activeClassFilter?: string; // 'ALL' or specific classId
  activeMapelFilter?: string; // 'ALL' or specific subject name
  activeClassId: string;
  activeMapel: string;
  settings: AppSettings;
  profile: TeacherProfile;
  schools: School[];
  classes: ClassItem[];
  subjects: string[];
  subjectsByClass: Record<string, string[]>;
  catWeights: Record<string, number>;
  catWeightsByKey: Record<string, Record<string, number>>;
  customTypes: string[];
  customDesc: Record<string, string>;
  savedGroups: Record<string, SavedGroupSet>;
  behaviorGradeLinks: Record<string, BehaviorGradeLinkConfig>;
  students: Student[];
  attendance: AttendanceMap;
  /** Optional per-subject/period attendance keyed by `${date}__${classId}__${mapel}__${period}` */
  attendanceBySession?: Record<string, Record<string, AttendanceCell>>;
  assessments: Assessment[];
  grades: GradeMap;
  pointTypes: BehaviorPointType[];
  behaviorLog: BehaviorLog[];
  cases: CaseRecord[];
  schedules: ScheduleItem[];
  agendas: AgendaItem[];
  journals: JournalItem[];
  moduls: ModulItem[];
  questions: QuestionItem[];
  examPackages: ExamPackage[];
  tasks: TaskItem[];
  archives?: AcademicYearArchive[];
  /** Daftar petugas piket kelas per kelas & hari: piketByClass[classId][day] = string[] */
  piketByClass?: Record<string, Record<string, string[]>>;
  /** KKTP per mata pelajaran (dipindahkan ke form Tambah/Edit Mata Pelajaran) */
  subjectKktpByName?: Record<string, number>;
  /** Capaian Pembelajaran (CP) */
  cps?: CpItem[];
  /** Tujuan Pembelajaran (TP) dengan opsi KKTP per TP */
  tps?: TpItem[];
  /** Alur Tujuan Pembelajaran (ATP) */
  atps?: AtpItem[];
  /** Status mode kerja, donasi, apresiasi pendukung & preferensi tampilan/ekspor */
  appAccess?: AppAccessState;
  /** Catatan rilis kustom yang dapat ditambah, diubah, dan dihapus pengguna */
  changelog?: { id?: string; version: string; date: string; notes: string[] }[];
}

export type AccentThemeId = 'emerald' | 'ocean' | 'slate' | 'amber';
export type ExportHeaderStyle = 'classic' | 'minimal' | 'academic';
export type AppAccessMode = 'offline' | 'semi-online';
export type DonationStatus = 'none' | 'pending' | 'verified';

export interface DonationRecord {
  id: string;
  amount: number;
  method: string;
  email: string;
  requestCode: string;
  createdAt: string;
  status: DonationStatus;
  note?: string;
}

export interface KnownAccount {
  email: string;
  name?: string;
  lastLoginAt: string;
}

export interface AppAccessState {
  mode: AppAccessMode;
  linkedEmail: string;
  registeredAt?: string;
  disclaimerAcceptedAt?: string;
  knownAccounts?: KnownAccount[];
  activationRequestCode?: string;
  donationStatus?: DonationStatus;
  accentTheme: AccentThemeId;
  exportHeaderStyle: ExportHeaderStyle;
  hideBrandFooter: boolean;
  donationHistory?: DonationRecord[];
  muteDonationPrompt?: boolean;
  lastDriveSyncAt?: string;
  driveFileId?: string;
  driveAccountEmail?: string;
  localDirtyAt?: string;
}

export interface CpItem extends SyncMeta {
  id: string;
  code: string;
  mapel: string;
  fase: string;
  classId?: string;
  semester?: 'Ganjil' | 'Genap' | 'Semua';
  desc: string;
}

export interface TpItem extends SyncMeta {
  id: string;
  cpId?: string;
  code: string;
  mapel: string;
  classId?: string;
  semester?: 'Ganjil' | 'Genap' | 'Semua';
  desc: string;
  kktp?: number;
}

export interface AtpItem extends SyncMeta {
  id: string;
  tpId: string;
  mapel: string;
  classId?: string;
  semester?: 'Ganjil' | 'Genap' | 'Semua';
  order: number;
  alokasiJP: number;
  notes?: string;
}

export interface MediaPreview {
  src: string;
  title: string;
  subtitle?: string;
  filename?: string;
  kind?: 'image' | 'pdf';
}

export interface ToastMessage {
  id: string;
  text: string;
  type?: 'ok' | 'err' | 'info' | 'warn';
  undoLabel?: string;
  onUndo?: () => void;
}

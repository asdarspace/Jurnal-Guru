import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronDown,
  Download,
  FileQuestion,
  FileText,
  GraduationCap,
  HeartHandshake,
  Maximize2,
  NotebookPen,
  School as SchoolIcon,
  Settings2,
  Share2,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Users
} from 'lucide-react';
import {
  addDaysISO,
  buildScheduleTableRows,
  getActiveFilteredClasses,
  getBackupReminderStatus,
  getClassesForSchool,
  getEffectiveClassFilter,
  getEffectiveMapelFilter,
  getEffectiveRole,
  getRoleFilterTriggerLabel,
  getSubjectsForClass,
  getSubjectsForScope,
  hasHomeroomDuty,
  isMenuVisibleForRole,
  shouldShowHomeroomFeatures,
  type ActiveTeacherRole
} from '../domain/calculations';
import { BRAND_CONFIG } from '../config/brand';
import { isSemiOnlineActive } from '../domain/supporter';
import heroEduBg from '../assets/images/eduspace_hero_bg.jpg';
import { ViewId } from '../types';
import { downloadTextFile, fmtDate, getActiveSchedDay, getTodayISO } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { ViewProps } from './viewTypes';

const ROLE_OPTIONS: { id: ActiveTeacherRole; label: string; short: string; desc: string }[] = [
  { id: 'ALL', label: 'Semua Peran', short: 'Semua Peran', desc: 'Tampilkan seluruh fasilitas yang relevan' },
  { id: 'kelas', label: 'Wali Kelas', short: 'Wali Kelas', desc: 'Fokus presensi harian, piket, Kasus & BK' },
  { id: 'mapel', label: 'Guru Mata Pelajaran', short: 'Guru Mapel', desc: 'Fokus jam mapel, materi, nilai & soal' }
];

const MENU_ITEMS: { id: ViewId; label: string; desc: string; icon: typeof CheckSquare; color: string }[] = [
  { id: 'presensi', label: 'Presensi & Murid', desc: 'Harian, semester, CSV', icon: CheckSquare, color: 'bg-teal-50/90 text-[#0D6A56] ring-1 ring-teal-200/70 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800/60' },
  { id: 'nilai', label: 'Nilai & Leger', desc: 'KKTP mapel & leger', icon: GraduationCap, color: 'bg-amber-50/90 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/50' },
  { id: 'jurnal', label: 'Jurnal Mengajar', desc: 'Catatan & foto KBM', icon: NotebookPen, color: 'bg-sky-50/90 text-sky-700 ring-1 ring-sky-200/70 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/60' },
  { id: 'modul', label: 'Materi & RPM', desc: 'Materi, RPM, CP/TP/ATP', icon: BookOpen, color: 'bg-indigo-50/90 text-indigo-700 ring-1 ring-indigo-200/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/60' },
  { id: 'jadwal', label: 'Jadwal & Agenda', desc: 'Kelas, agenda & piket', icon: CalendarClock, color: 'bg-cyan-50/90 text-cyan-700 ring-1 ring-cyan-200/70 dark:bg-cyan-950/60 dark:text-cyan-300 dark:ring-cyan-800/60' },
  { id: 'poin', label: 'Poin Perilaku', desc: 'Sync otomatis ke nilai', icon: Award, color: 'bg-emerald-50/90 text-emerald-700 ring-1 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60' },
  { id: 'kasus', label: 'Kasus & BK', desc: 'PIN privasi & TTD wali', icon: ShieldAlert, color: 'bg-rose-50/90 text-rose-700 ring-1 ring-rose-200/70 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/60' },
  { id: 'soal', label: 'Tugas & Bank Soal', desc: '7 tipe & Word .docx', icon: FileQuestion, color: 'bg-slate-100/90 text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800/80 dark:text-slate-200 dark:ring-slate-700/60' },
  { id: 'alat', label: 'Alat & Simulasi', desc: '13 alat & kalkulator', icon: Sparkles, color: 'bg-orange-50/90 text-orange-700 ring-1 ring-orange-200/70 dark:bg-orange-950/50 dark:text-orange-300 dark:ring-orange-800/50' }
];

export function BerandaView({ state, updateState, navigate, openMedia, openShare, toast }: ViewProps) {
  const [schoolMenuOpen, setSchoolMenuOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const schoolMenuRef = useRef<HTMLDivElement | null>(null);
  const roleMenuRef = useRef<HTMLDivElement | null>(null);
  const today = getTodayISO();
  const activeDay = getActiveSchedDay();
  const schoolClasses = getClassesForSchool(state, state.activeSchoolId);
  const activeClassFilter = getEffectiveClassFilter(state);
  const activeMapelFilter = getEffectiveMapelFilter(state);
  const filteredClasses = getActiveFilteredClasses(state);
  const classIds = new Set(filteredClasses.map(c => c.id));
  const studentCount = state.students.filter(s => classIds.has(s.classId)).length;
  const activeSchool = state.schools.find(s => s.id === state.activeSchoolId);
  const activeRole = getEffectiveRole(state);
  const homeroomActive = hasHomeroomDuty(state, state.activeSchoolId);
  const showHomeroom = shouldShowHomeroomFeatures(state, state.activeSchoolId);
  const scopeSubjects = getSubjectsForScope(state, state.activeSchoolId, activeClassFilter);
  const roleTriggerLabel = getRoleFilterTriggerLabel(state);
  const hasAnyRoleDropdownFilter =
    activeRole !== 'ALL' || activeClassFilter !== 'ALL' || activeMapelFilter !== 'ALL';

  useEffect(() => {
    if (!schoolMenuOpen && !roleMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (schoolMenuRef.current && !schoolMenuRef.current.contains(e.target as Node)) {
        setSchoolMenuOpen(false);
      }
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSchoolMenuOpen(false);
        setRoleMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [schoolMenuOpen, roleMenuOpen]);

  const todayScheds = state.schedules
    .filter(sc => {
      if (sc.day !== activeDay) return false;
      if (state.activeSchoolId !== 'ALL' && sc.schoolId !== state.activeSchoolId) return false;
      if (activeClassFilter !== 'ALL' && sc.classId !== activeClassFilter) return false;
      if (activeMapelFilter !== 'ALL' && sc.mapel !== activeMapelFilter) return false;
      return true;
    })
    .sort((a, b) => a.time.localeCompare(b.time));

  // Attendance today
  const attToday = state.attendance[today] || {};
  let hCount = 0;
  let totalAtt = 0;
  for (const cid of classIds) {
    const map = attToday[cid];
    if (!map) continue;
    for (const cell of Object.values(map)) {
      totalAtt++;
      if (cell.status === 'H' || cell.status === 'T') hCount++;
    }
  }
  const attPct = totalAtt > 0 ? Math.round((hCount / totalAtt) * 100) : 0;

  const backupStatus = getBackupReminderStatus(state.settings, today);

  const handleQuickBackup = () => {
    const stamped = {
      ...state,
      settings: { ...state.settings, lastBackupAt: today, backupSnoozedUntil: '' }
    };
    downloadTextFile(
      `${BRAND_CONFIG.backupFilePrefix}-${today}.json`,
      JSON.stringify(stamped, null, 2),
      'application/json'
    );
    updateState(prev => ({
      ...prev,
      settings: { ...prev.settings, lastBackupAt: today, backupSnoozedUntil: '' }
    }));
    toast('Backup JSON berhasil diunduh!');
  };

  const handleSnoozeBackup = () => {
    const until = addDaysISO(today, 3);
    updateState(prev => ({
      ...prev,
      settings: { ...prev.settings, backupSnoozedUntil: until }
    }));
    toast('Pengingat backup ditunda 3 hari', 'info');
  };

  const handleSchoolSelect = (schoolId: string) => {
    updateState(prev => {
      const nextClasses = getClassesForSchool(prev, schoolId);
      const nextCls = nextClasses.some(c => c.id === prev.activeClassId)
        ? prev.activeClassId
        : nextClasses[0]?.id || prev.activeClassId;
      const nextClassFilter =
        prev.activeClassFilter && prev.activeClassFilter !== 'ALL' && nextClasses.some(c => c.id === prev.activeClassFilter)
          ? prev.activeClassFilter
          : 'ALL';
      return {
        ...prev,
        activeSchoolId: schoolId,
        activeClassId: nextCls,
        activeClassFilter: nextClassFilter
      };
    });
    setSchoolMenuOpen(false);
  };

  const handleRoleSelect = (role: ActiveTeacherRole) => {
    if (role === 'ALL') {
      updateState(prev => ({
        ...prev,
        activeRole: 'ALL',
        activeClassFilter: 'ALL',
        activeMapelFilter: 'ALL'
      }));
      toast('Mode aktif: Semua Peran, Semua Kelas & Semua Mata Pelajaran', 'info');
      return;
    }
    updateState(prev => ({ ...prev, activeRole: role }));
    const label = ROLE_OPTIONS.find(r => r.id === role)?.label || 'Semua Peran';
    toast(`Mode peran aktif: ${label}`, 'info');
  };

  const handleClassFilterSelect = (classId: string) => {
    if (classId === 'ALL') {
      updateState(prev => ({ ...prev, activeClassFilter: 'ALL' }));
      toast('Filter kelas: Semua Kelas', 'info');
      return;
    }
    const cls = state.classes.find(c => c.id === classId);
    updateState(prev => {
      const clsSubjects = getSubjectsForClass(prev, classId);
      const keepMapelFilter =
        prev.activeMapelFilter && prev.activeMapelFilter !== 'ALL' && clsSubjects.includes(prev.activeMapelFilter)
          ? prev.activeMapelFilter
          : 'ALL';
      const nextActiveMapel = clsSubjects.includes(prev.activeMapel)
        ? prev.activeMapel
        : clsSubjects[0] || prev.activeMapel;
      return {
        ...prev,
        activeClassFilter: classId,
        activeClassId: classId,
        activeMapelFilter: keepMapelFilter,
        activeMapel: keepMapelFilter !== 'ALL' ? keepMapelFilter : nextActiveMapel
      };
    });
    toast(`Filter kelas aktif: ${cls?.name || classId}`, 'info');
  };

  const handleMapelFilterSelect = (mapel: string) => {
    if (mapel === 'ALL') {
      updateState(prev => ({ ...prev, activeMapelFilter: 'ALL' }));
      toast('Filter mata pelajaran: Semua Mapel', 'info');
      return;
    }
    updateState(prev => ({
      ...prev,
      activeMapelFilter: mapel,
      activeMapel: mapel
    }));
    toast(`Filter mapel aktif: ${mapel}`, 'info');
  };

  const handleResetCombinedFilter = () => {
    updateState(prev => ({
      ...prev,
      activeRole: 'ALL',
      activeClassFilter: 'ALL',
      activeMapelFilter: 'ALL'
    }));
    setRoleMenuOpen(false);
    toast('Filter peran, kelas & mapel direset', 'info');
  };

  return (
    <div className="space-y-4">
      {/* Backup Reminder Banner */}
      {backupStatus.isDue && (
        <div
          data-testid="beranda-backup-banner"
          className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 space-y-2.5"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                Pengingat Backup Data Offline (Setiap {backupStatus.intervalDays} Hari)
              </div>
              <div className="text-[11px] text-amber-800/85 dark:text-amber-300/85 mt-0.5">
                {backupStatus.lastBackupAt
                  ? `Backup terakhir ${backupStatus.daysSince} hari lalu (${backupStatus.lastBackupAt}).`
                  : 'Belum pernah melakukan backup data JSON.'}{' '}
                Simpan salinan agar data tetap aman jika HP hilang atau browser dibersihkan.
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-8">
            <button
              type="button"
              data-testid="beranda-backup-now"
              onClick={handleQuickBackup}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Backup Sekarang
            </button>
            <button
              type="button"
              data-testid="beranda-backup-snooze"
              onClick={handleSnoozeBackup}
              className="px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white/70 dark:bg-slate-900/50 text-amber-900 dark:text-amber-200 text-[11px] font-semibold hover:bg-white transition-colors"
            >
              Tunda 3 Hari
            </button>
            <button
              type="button"
              onClick={() => navigate('profil')}
              className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline ml-auto"
            >
              Atur Jadwal
            </button>
          </div>
        </div>
      )}

      {/* Hero Teacher Card — Formal, elegant, futuristic education surface */}
      <section className={`relative rounded-3xl hero-futuristic text-white p-4 sm:p-6 ${schoolMenuOpen || roleMenuOpen ? 'z-50' : 'z-10'}`}>
        {/* Background visual layer */}
        <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
          <img
            src={heroEduBg}
            alt=""
            aria-hidden="true"
            className="w-full h-full object-cover object-right opacity-80 scale-[1.01]"
          />
          <div className="absolute inset-0 bg-gradient-to-b sm:bg-gradient-to-r from-[#04241E]/95 via-[#06382E]/82 to-[#062C38]/52" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F5E08E]/70 to-transparent" />
          <div className="absolute -left-10 -bottom-14 w-52 h-52 rounded-full bg-emerald-400/18 blur-3xl" />
          <div className="absolute right-4 -top-12 w-56 h-40 rounded-full bg-cyan-300/16 blur-3xl" />
        </div>

        {/* Offline-only Donasi shortcut at top-right of Hero card */}
        {!isSemiOnlineActive(state.appAccess) && (
          <button
            type="button"
            data-testid="hero-donasi-btn"
            onClick={() => navigate('donasi')}
            className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-slate-950/45 hover:bg-slate-950/65 backdrop-blur-md border border-[#F5E08E]/55 text-[#F7E59D] text-xs font-bold shadow-lg transition-colors whitespace-nowrap"
            aria-label="Donasi"
          >
            <HeartHandshake className="w-4 h-4 text-[#F2D371] shrink-0" />
            <span>Donasi</span>
          </button>
        )}

        <div className={`relative z-10 teacher-hero-layout ${!isSemiOnlineActive(state.appAccess) ? 'pt-7 sm:pt-0 sm:pr-28' : ''}`}>
          {/* Teacher Avatar with futuristic crisp gold-cyan frame */}
          <div className="relative shrink-0 mx-auto sm:mx-0">
            <div className="absolute -inset-1.5 rounded-[26px] bg-gradient-to-br from-[#F5E08E]/65 via-teal-300/35 to-cyan-400/45 blur-[6px] opacity-80 pointer-events-none" />
            {state.profile.photoDataUrl ? (
              <button
                type="button"
                data-testid="hero-teacher-avatar"
                onClick={() =>
                  openMedia({
                    src: state.profile.photoDataUrl!,
                    title: state.profile.nama,
                    subtitle: state.profile.nip ? `NIP. ${state.profile.nip}` : state.profile.status,
                    filename: 'foto-profil-guru.jpg'
                  })
                }
                className="hero-avatar-box group relative block w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 rounded-[22px] overflow-hidden border-2 border-[#F5E08E]/90 shadow-2xl ring-2 ring-cyan-200/25 focus:outline-none focus:ring-2 focus:ring-white"
                title="Ketuk untuk memperbesar foto"
              >
                <img
                  src={state.profile.photoDataUrl}
                  alt={state.profile.nama}
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-1.5 right-1.5 p-1 rounded-lg bg-slate-950/75 backdrop-blur-sm text-white border border-white/15 opacity-90 group-hover:opacity-100">
                  <Maximize2 className="w-3.5 h-3.5" />
                </span>
              </button>
            ) : (
              <div
                data-testid="hero-teacher-avatar"
                className="hero-avatar-box relative w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 rounded-[22px] bg-slate-950/40 backdrop-blur-md border-2 border-[#F5E08E]/85 ring-2 ring-cyan-200/25 flex flex-col items-center justify-center shadow-2xl"
              >
                <UserCheck className="w-10 h-10 sm:w-12 sm:h-12 text-[#F5E08E]" />
                <span className="text-[10px] mt-1 font-semibold tracking-widest text-teal-100/90">GURU</span>
              </div>
            )}
          </div>

          <div className="teacher-hero-meta flex-1 min-w-0">
            <h1
              data-testid="hero-teacher-name"
              className="font-teacher-name font-bold text-white max-w-full drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]"
            >
              {state.profile.nama}
            </h1>
            {state.profile.nip && (
              <div className="text-[11px] sm:text-[13px] font-mono-num tracking-[0.06em] text-cyan-50/90 mt-1 break-all sm:break-normal">
                NIP. {state.profile.nip}
              </div>
            )}
            <div className="text-[11px] sm:text-xs text-teal-50/90 mt-1 leading-relaxed break-words max-w-full font-medium">
              {state.profile.status}
            </div>
            <div
              data-testid="hero-tahun-ajaran"
              className="text-[11px] sm:text-xs text-[#F7E59D] mt-0.5 leading-relaxed break-words max-w-full font-semibold"
            >
              Tahun Ajaran {state.profile.tahunAjaran} · Semester {state.profile.semester}
            </div>

            {/* Dual Filter Row: School Dropdown + Role Dropdown (stacked on narrow phone, side-by-side on tablet/desktop) */}
            <div className="mt-3.5 w-full flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 max-w-full sm:max-w-[640px]">
              {/* School Dropdown */}
              <div ref={schoolMenuRef} className="relative flex-1 min-w-0 sm:min-w-[230px] text-left">
                <button
                  type="button"
                  data-testid="school-dropdown-trigger"
                  aria-haspopup="listbox"
                  aria-expanded={schoolMenuOpen}
                  onClick={() => {
                    setRoleMenuOpen(false);
                    setSchoolMenuOpen(o => !o);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-slate-950/38 hover:bg-slate-950/52 backdrop-blur-md border border-white/25 hover:border-[#F5E08E]/60 text-white flex items-center justify-between gap-2 transition-all shadow-lg focus:outline-none focus:ring-2 focus:ring-[#F5E08E]"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#F2D371] to-[#C69C22] text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
                      <SchoolIcon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-bold truncate">
                      {activeSchool
                        ? `${activeSchool.level} · ${activeSchool.name}`
                        : `Semua Lembaga (${state.schools.length})`}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#F5D66B] shrink-0 transition-transform duration-150 ${
                      schoolMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {schoolMenuOpen && (
                  <div
                    role="listbox"
                    data-testid="school-dropdown-menu"
                    className="absolute left-0 right-0 sm:right-auto sm:w-[320px] mt-2 z-40 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-sheet"
                  >
                    <div className="p-1.5 max-h-72 overflow-y-auto thin-scroll space-y-0.5">
                      <button
                        type="button"
                        role="option"
                        aria-selected={state.activeSchoolId === 'ALL'}
                        onClick={() => handleSchoolSelect('ALL')}
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                          state.activeSchoolId === 'ALL'
                            ? 'bg-[#E6F4EF] dark:bg-emerald-950/70 text-[#0A6C4F] dark:text-emerald-300'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold">Semua Tempat Mengajar</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {state.schools.length} lembaga · {state.classes.length} kelas
                          </div>
                        </div>
                        {state.activeSchoolId === 'ALL' && <Check className="w-4 h-4 shrink-0" />}
                      </button>

                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                      {state.schools.map(sch => {
                        const active = state.activeSchoolId === sch.id;
                        const clsCount = state.classes.filter(c => c.schoolId === sch.id).length;
                        return (
                          <button
                            key={sch.id}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => handleSchoolSelect(sch.id)}
                            className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                              active
                                ? 'bg-[#E6F4EF] dark:bg-emerald-950/70 text-[#0A6C4F] dark:text-emerald-300'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{sch.name}</div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {sch.type === 'madrasah' ? 'Madrasah' : 'Sekolah'} · {sch.level} · {clsCount} kelas
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSchoolMenuOpen(false);
                          navigate('profil');
                        }}
                        className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-[#0A6C4F] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Settings2 className="w-3.5 h-3.5" /> Kelola Tempat Mengajar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Combined Role / Class / Subject Dropdown */}
              <div ref={roleMenuRef} className="relative sm:flex-1 sm:max-w-[270px] sm:min-w-[205px] text-left">
                <button
                  type="button"
                  data-testid="role-dropdown-trigger"
                  aria-haspopup="listbox"
                  aria-expanded={roleMenuOpen}
                  onClick={() => {
                    setSchoolMenuOpen(false);
                    setRoleMenuOpen(o => !o);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-slate-950/38 hover:bg-slate-950/52 backdrop-blur-md border border-cyan-200/35 hover:border-cyan-200/70 text-white flex items-center justify-between gap-2 transition-all shadow-lg focus:outline-none focus:ring-2 focus:ring-cyan-200"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-cyan-300 to-teal-400 text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
                      <UserCheck className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-bold truncate" data-testid="role-dropdown-label">
                      {roleTriggerLabel}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-cyan-200 shrink-0 transition-transform duration-150 ${
                      roleMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {roleMenuOpen && (
                  <div
                    role="listbox"
                    data-testid="role-dropdown-menu"
                    className="absolute left-0 right-0 sm:left-auto sm:right-0 sm:w-[320px] mt-2 z-50 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-sheet"
                  >
                    <div className="p-2 max-h-[min(34vh,280px)] sm:max-h-[min(54vh,430px)] overflow-y-auto thin-scroll space-y-2.5">
                      {/* Section 1: Peran */}
                      <div>
                        <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          Peran Mengajar
                        </div>
                        <div className="space-y-0.5">
                          {ROLE_OPTIONS.map(opt => {
                            const active = activeRole === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                role="option"
                                data-testid={`role-option-${opt.id}`}
                                aria-selected={active}
                                onClick={() => handleRoleSelect(opt.id)}
                                className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                                  active
                                    ? 'bg-[#E6F4EF] dark:bg-emerald-950/70 text-[#0A6C4F] dark:text-emerald-300'
                                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-bold">{opt.label}</div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                                    {opt.desc}
                                  </div>
                                </div>
                                {active && <Check className="w-4 h-4 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="border-t border-slate-100 dark:border-slate-800" />

                      {/* Section 2: Filter Kelas */}
                      <div>
                        <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          Filter Kelas
                        </div>
                        <div className="space-y-0.5">
                          <button
                            type="button"
                            role="option"
                            data-testid="class-filter-option-ALL"
                            aria-selected={activeClassFilter === 'ALL'}
                            onClick={() => handleClassFilterSelect('ALL')}
                            className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                              activeClassFilter === 'ALL'
                                ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-bold'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                            }`}
                          >
                            <span>Semua Kelas ({schoolClasses.length})</span>
                            {activeClassFilter === 'ALL' && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                          <div className="grid grid-cols-2 gap-1 pt-0.5">
                            {schoolClasses.map(cls => {
                              const active = activeClassFilter === cls.id;
                              const sch = state.schools.find(s => s.id === cls.schoolId);
                              return (
                                <button
                                  key={cls.id}
                                  type="button"
                                  role="option"
                                  data-testid={`class-filter-option-${cls.id}`}
                                  aria-selected={active}
                                  onClick={() => handleClassFilterSelect(cls.id)}
                                  className={`px-2.5 py-2 rounded-xl text-left border transition-colors min-w-0 ${
                                    active
                                      ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-300'
                                      : 'border-slate-200/70 dark:border-slate-700/70 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <div className="text-xs font-bold truncate flex items-center justify-between gap-1">
                                    <span className="truncate">{cls.name}</span>
                                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                                  </div>
                                  {state.activeSchoolId === 'ALL' && sch && (
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                      {sch.level}
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-slate-100 dark:border-slate-800" />

                      {/* Section 3: Filter Mata Pelajaran */}
                      <div>
                        <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          Filter Mata Pelajaran
                        </div>
                        <div className="space-y-0.5">
                          <button
                            type="button"
                            role="option"
                            data-testid="mapel-filter-option-ALL"
                            aria-selected={activeMapelFilter === 'ALL'}
                            onClick={() => handleMapelFilterSelect('ALL')}
                            className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                              activeMapelFilter === 'ALL'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                            }`}
                          >
                            <span>Semua Mata Pelajaran ({scopeSubjects.length})</span>
                            {activeMapelFilter === 'ALL' && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                          <div className="max-h-40 overflow-y-auto thin-scroll space-y-0.5 pt-0.5">
                            {scopeSubjects.map(m => {
                              const active = activeMapelFilter === m;
                              return (
                                <button
                                  key={m}
                                  type="button"
                                  role="option"
                                  data-testid={`mapel-filter-option-${m.replace(/\s+/g, '-')}`}
                                  aria-selected={active}
                                  onClick={() => handleMapelFilterSelect(m)}
                                  className={`w-full px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                                    active
                                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold'
                                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="truncate">{m}</span>
                                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-1.5 flex items-center gap-1.5">
                      {hasAnyRoleDropdownFilter && (
                        <button
                          type="button"
                          data-testid="role-filter-reset"
                          onClick={handleResetCombinedFilter}
                          className="flex-1 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                        >
                          Reset Filter
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setRoleMenuOpen(false)}
                        className="flex-1 px-3 py-2 rounded-xl text-xs font-semibold bg-[#0A6C4F] text-white hover:bg-[#085A42] transition-colors"
                      >
                        Selesai
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Summary Stats — soft distinct pastel colors */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3" data-testid="beranda-stat-cards">
        <div className="p-3 sm:p-3.5 rounded-2xl stat-card-mint min-w-0" data-testid="stat-card-schools">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-emerald-900/80 dark:text-emerald-200 font-medium">
            <span className="truncate">Tempat Mengajar</span>
            <SchoolIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num mt-1 text-emerald-950 dark:text-white">{state.schools.length}</div>
          <div className="text-[10px] sm:text-[11px] text-emerald-800/75 dark:text-emerald-300/80 leading-snug break-words">
            {state.schools.filter(s => s.type === 'madrasah').length} madrasah · {state.schools.filter(s => s.type === 'sekolah').length} sekolah
          </div>
        </div>
        <div className="p-3 sm:p-3.5 rounded-2xl stat-card-sky min-w-0" data-testid="stat-card-students">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-sky-900/80 dark:text-sky-200 font-medium">
            <span className="truncate">Kelas & Murid</span>
            <Users className="w-4 h-4 text-sky-700 dark:text-sky-300 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num mt-1 text-sky-950 dark:text-white" data-testid="stat-student-count">{studentCount}</div>
          <div className="text-[10px] sm:text-[11px] text-sky-800/75 dark:text-sky-300/80 leading-snug">
            {activeClassFilter !== 'ALL'
              ? `Kelas ${filteredClasses[0]?.name || activeClassFilter}`
              : `${filteredClasses.length} kelas terfilter`}
          </div>
        </div>
        <div className="p-3 sm:p-3.5 rounded-2xl stat-card-violet min-w-0" data-testid="stat-card-attendance">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-indigo-900/80 dark:text-indigo-200 font-medium">
            <span className="truncate">Kehadiran</span>
            <CheckSquare className="w-4 h-4 text-indigo-700 dark:text-indigo-300 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num mt-1 text-indigo-950 dark:text-white">{attPct}%</div>
          <div className="text-[10px] sm:text-[11px] text-indigo-800/75 dark:text-indigo-300/80 leading-snug">{hCount}/{totalAtt} hadir/telat</div>
        </div>
        <div className="p-3 sm:p-3.5 rounded-2xl stat-card-amber min-w-0" data-testid="stat-card-schedule">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-amber-900/85 dark:text-amber-200 font-medium">
            <span className="truncate">Jadwal {activeDay}</span>
            <FileText className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold font-mono-num mt-1 text-amber-950 dark:text-white">{todayScheds.length}</div>
          <div className="text-[10px] sm:text-[11px] text-amber-800/75 dark:text-amber-300/80 leading-snug truncate">
            {activeMapelFilter !== 'ALL' ? activeMapelFilter : `${scopeSubjects.length} mapel terdaftar`}
          </div>
        </div>
      </section>

      {/* Main Menu Grid — adapts cleanly across narrow phone portrait, tablet & landscape */}
      <section>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">Menu Utama</h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{fmtDate(today)}</span>
        </div>
        <div className="grid grid-cols-2 min-[380px]:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
          {MENU_ITEMS.filter(item => isMenuVisibleForRole(item.id, activeRole, homeroomActive)).map(item => {
            const Icon = item.icon;
            const descText =
              item.id === 'jadwal'
                ? showHomeroom
                  ? 'Kelas, agenda & piket'
                  : 'Jadwal & agenda kelas'
                : item.desc;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                data-testid={`menu-${item.id}`}
                className="group p-3 sm:p-4 rounded-2xl surface-soft hover:border-[#0D6A56]/55 dark:hover:border-teal-400/50 hover:shadow-md active:scale-[0.99] transition-all text-center flex flex-col items-center justify-center min-h-[108px] min-w-0"
              >
                <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center mb-2 transition-transform group-hover:scale-105 shrink-0 ${item.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="text-[11px] sm:text-xs font-bold leading-tight text-slate-900 dark:text-slate-100 break-words max-w-full">
                  {item.label}
                </div>
                <div className="text-[10px] sm:text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug line-clamp-2 max-w-full">
                  {descText}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Today's Schedule across Schools */}
      <section className="p-3.5 sm:p-4 rounded-2xl surface-soft">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Jadwal Mengajar ({activeDay})</h2>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="beranda-share-wa"
              onClick={() => {
                const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
                  const pool = todayScheds.filter(sc => {
                    if (sel.schoolIds.length > 0 && !sel.schoolIds.includes(sc.schoolId)) return false;
                    if (sel.classIds.length > 0 && !sel.classIds.includes(sc.classId)) return false;
                    if (sel.subjects.length > 0 && !sel.subjects.includes(sc.mapel)) return false;
                    if (sel.itemIds.length > 0 && !sel.itemIds.includes(sc.id)) return false;
                    return true;
                  });
                  const tbl = buildScheduleTableRows(pool, state.classes, state.schools);
                  const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSchool;
                  return {
                    title: `Jadwal Mengajar Hari ${activeDay}`,
                    subtitle: targetSch ? targetSch.name : `Semua Tempat Mengajar (${state.schools.length})`,
                    school: targetSch,
                    profile: state.profile,
                    meta: [
                      { label: 'Hari / Tanggal', value: fmtDate(today) },
                      { label: 'Kehadiran Hari Ini', value: `${attPct}% (${hCount}/${totalAtt})` },
                      { label: 'Jumlah Murid', value: `${studentCount} murid` },
                      { label: 'Total Sesi', value: `${pool.length} sesi` }
                    ],
                    columns: tbl.columns,
                    rows: tbl.rows,
                    fileBaseName: `jadwal-${activeDay}-${today}`,
                    whatsappIntro: `Berikut ringkasan jadwal mengajar hari ${fmtDate(today)}.`
                  };
                };
                openShare({
                  ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
                  scopeConfig: {
                    allowModes: ['all', 'sekolah', 'kelas'],
                    schools: state.schools.map(s => ({ id: s.id, label: s.name })),
                    classes: filteredClasses.map(c => ({ id: c.id, label: c.name })),
                    subjects: Array.from(new Set(todayScheds.map(s => s.mapel))).map(m => ({ id: m, label: m })),
                    itemsLabel: 'Per Satuan Jadwal',
                    items: todayScheds.map(sc => ({ id: sc.id, label: `${sc.mapel} (${sc.time})`, sub: state.classes.find(c => c.id === sc.classId)?.name }))
                  },
                  dynamicBuilder: buildDoc
                });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl bg-[#0D8A52] hover:bg-[#0A6C41] text-white text-[11px] font-bold transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" /> Bagikan
            </button>
            <button
              type="button"
              onClick={() => navigate('jadwal')}
              className="text-xs font-semibold text-[#0D6A56] dark:text-teal-300 hover:underline shrink-0"
            >
              Kelola Jadwal
            </button>
          </div>
        </div>
        {todayScheds.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            Belum ada jadwal untuk hari {activeDay} pada filter sekolah/kelas/mapel ini.
          </p>
        ) : (
          <div className="space-y-2">
            {todayScheds.map(sc => {
              const sch = state.schools.find(s => s.id === sc.schoolId);
              const cls = state.classes.find(c => c.id === sc.classId);
              return (
                <div
                  key={sc.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-3 rounded-xl bg-slate-50/85 dark:bg-slate-800/55 border border-slate-200/60 dark:border-slate-700/50"
                >
                  <div className="flex items-center justify-between sm:block sm:w-28 shrink-0">
                    <div className="text-xs font-mono-num font-bold text-[#0D6A56] dark:text-teal-300">
                      {sc.time}
                    </div>
                    <div className="text-[10px] font-sans font-medium text-slate-500 dark:text-slate-400">
                      Jam {sc.period}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">{sc.mapel}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 break-words">
                      {cls?.name || sc.classId} · {sch?.name || '-'} {sc.room ? `(${sc.room})` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      updateState(prev => ({
                        ...prev,
                        activeClassId: sc.classId,
                        activeMapel: sc.mapel
                      }));
                      navigate('jurnal');
                    }}
                    className="self-start sm:self-center px-3 py-2 min-h-[38px] rounded-xl text-[11px] font-semibold bg-teal-50 text-[#0D6A56] border border-teal-200/70 hover:bg-teal-100/80 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800/60 shrink-0 transition-colors"
                  >
                    Isi Jurnal
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

    </div>
  );
}

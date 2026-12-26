import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Clock,
  Download,
  Edit3,
  Plus,
  Printer,
  Share2,
  Trash2,
  NotebookPen
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PrintHeader, PrintSignature } from '../components/PrintHeader';
import { SCHED_DAYS } from '../constants';
import {
  buildScheduleTableRows,
  buildTeachingHoursRecap,
  ensureSubjectsSynced,
  findScheduleConflicts,
  getEffectiveClassFilter,
  getEffectiveMapelFilter,
  getSubjectsForClass,
  shouldShowHomeroomFeatures
} from '../domain/calculations';
import { AgendaItem, ScheduleItem } from '../types';
import { csvCell, downloadTextFile, getTodayISO, uid } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { WaliKelasView } from './WaliKelasView';
import { ViewProps } from './viewTypes';

type JadwalMode = 'list' | 'matrix' | 'rekap' | 'agenda' | 'piket';

/**
 * JadwalView:
 * Multi-school/class/subject schedule manager, teaching hours recap, agenda CRUD,
 * and integrated Piket & Kelas tab for homeroom teachers.
 */
export function JadwalView(props: ViewProps & { defaultMode?: JadwalMode }) {
  const { state, updateState, navigate, openShare, toast, defaultMode } = props;
  const showHomeroom = shouldShowHomeroomFeatures(state, state.activeSchoolId);
  const [mode, setMode] = useState<JadwalMode>(
    defaultMode === 'piket' && !showHomeroom ? 'list' : defaultMode || 'list'
  );
  const [targetJP, setTargetJP] = useState(24);
  const globalClassFilter = getEffectiveClassFilter(state);
  const globalMapelFilter = getEffectiveMapelFilter(state);
  const [classFilter, setClassFilter] = useState<string>(globalClassFilter);
  const [schedModal, setSchedModal] = useState<{ open: boolean; editing?: ScheduleItem }>({ open: false });
  const [agendaModal, setAgendaModal] = useState(false);
  const [editingAgendaId, setEditingAgendaId] = useState<string | null>(null);

  // Multi-select form state for Schedule creation
  const [day, setDay] = useState('Senin');
  const [time, setTime] = useState('07:30–08:40');
  const [period, setPeriod] = useState('1–2');
  const [room, setRoom] = useState('');
  const [teacher, setTeacher] = useState('');
  const [selectedSchoolIds, setSelectedSchoolIds] = useState<string[]>([state.schools[0]?.id || '']);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([state.activeClassId]);
  const [selectedMapels, setSelectedMapels] = useState<string[]>([state.activeMapel]);
  const [customMapel, setCustomMapel] = useState('');
  const [pendingEntries, setPendingEntries] = useState<ScheduleItem[] | null>(null);
  const [conflicts, setConflicts] = useState<ScheduleItem[]>([]);

  // Agenda form
  const [agTitle, setAgTitle] = useState('');
  const [agDate, setAgDate] = useState(getTodayISO());
  const [agPlace, setAgPlace] = useState('');
  const [agNote, setAgNote] = useState('');

  useEffect(() => {
    if (defaultMode) {
      setMode(defaultMode === 'piket' && !showHomeroom ? 'list' : defaultMode);
    }
  }, [defaultMode, showHomeroom]);

  useEffect(() => {
    if (mode === 'piket' && !showHomeroom) setMode('list');
  }, [mode, showHomeroom]);

  useEffect(() => {
    setClassFilter(globalClassFilter);
  }, [globalClassFilter]);

  const schoolClasses = useMemo(
    () => state.classes.filter(c => state.activeSchoolId === 'ALL' || c.schoolId === state.activeSchoolId),
    [state.classes, state.activeSchoolId]
  );

  const filteredSchedules = useMemo(
    () =>
      state.schedules.filter(
        sc =>
          (state.activeSchoolId === 'ALL' || sc.schoolId === state.activeSchoolId) &&
          (classFilter === 'ALL' || sc.classId === classFilter) &&
          (globalMapelFilter === 'ALL' || sc.mapel === globalMapelFilter)
      ),
    [state.schedules, state.activeSchoolId, classFilter, globalMapelFilter]
  );

  const hoursRecap = useMemo(
    () => buildTeachingHoursRecap(state, targetJP),
    [state.schools, state.classes, state.schedules, targetJP]
  );

  const exportHoursCSV = () => {
    const header = ['Sekolah / Madrasah', 'Jenjang', 'Mata Pelajaran', 'Jumlah Slot', 'Total JP / Minggu', 'Total Menit / Minggu'];
    const lines = [header.map(csvCell).join(',')];
    for (const s of hoursRecap.bySchool) {
      if (s.bySubject.length === 0) {
        lines.push([s.school.name, s.school.level, '-', 0, 0, 0].map(csvCell).join(','));
      } else {
        for (const row of s.bySubject) {
          lines.push([s.school.name, s.school.level, row.mapel, row.slots, row.jp, row.minutes].map(csvCell).join(','));
        }
      }
    }
    lines.push(['TOTAL KESELURUHAN', '', '', hoursRecap.totalSlots, hoursRecap.totalJP, hoursRecap.totalMinutes].map(csvCell).join(','));
    downloadTextFile('rekap-jam-mengajar.csv', lines.join('\n'), 'text/csv;charset=utf-8');
    toast('Rekap Jam Mengajar (CSV) diunduh');
  };

  // Classes matching selected schools inside the modal
  const modalAvailableClasses = useMemo(
    () => state.classes.filter(c => selectedSchoolIds.includes(c.schoolId)),
    [state.classes, selectedSchoolIds]
  );

  // Subjects strictly configured for selected classes (no phantom unselected subjects)
  const modalAvailableSubjects = useMemo(() => {
    if (selectedClassIds.length === 0) return [];
    const s = new Set<string>();
    for (const cid of selectedClassIds) {
      for (const m of getSubjectsForClass(state, cid)) s.add(m);
    }
    for (const m of selectedMapels) {
      if (m) s.add(m);
    }
    return Array.from(s);
  }, [state, selectedClassIds, selectedMapels]);

  const toggleArr = (arr: string[], val: string, setter: (v: string[]) => void) => {
    if (arr.includes(val)) {
      setter(arr.filter(x => x !== val));
    } else {
      setter([...arr, val]);
    }
  };

  const openAddSchedule = () => {
    const defaultSch = state.activeSchoolId !== 'ALL' ? [state.activeSchoolId] : [state.schools[0]?.id || ''];
    const schClasses = state.classes.filter(c => defaultSch.includes(c.schoolId));
    setDay('Senin');
    setTime('07:30–08:40');
    setPeriod('1–2');
    setRoom('');
    setTeacher('');
    setSelectedSchoolIds(defaultSch);
    const targetClassIds =
      classFilter !== 'ALL' && state.classes.some(c => c.id === classFilter)
        ? [classFilter]
        : schClasses[0]
          ? [schClasses[0].id]
          : [];
    setSelectedClassIds(targetClassIds);
    const clsSubjects = targetClassIds[0] ? getSubjectsForClass(state, targetClassIds[0]) : [];
    const initMapel = clsSubjects.includes(state.activeMapel) ? state.activeMapel : clsSubjects[0] || '';
    setSelectedMapels(initMapel ? [initMapel] : []);
    setCustomMapel('');
    setSchedModal({ open: true });
  };

  const openEditSchedule = (sc: ScheduleItem) => {
    setDay(sc.day);
    setTime(sc.time);
    setPeriod(sc.period);
    setRoom(sc.room);
    setTeacher(sc.teacher || '');
    setSelectedSchoolIds([sc.schoolId]);
    setSelectedClassIds([sc.classId]);
    setSelectedMapels([sc.mapel]);
    setCustomMapel('');
    setSchedModal({ open: true, editing: sc });
  };

  const commitEntries = (entries: ScheduleItem[], editingId?: string) => {
    updateState(prev => {
      const nextWithSched = {
        ...prev,
        schedules: editingId
          ? prev.schedules.map(s => (s.id === editingId ? entries[0] : s))
          : [...prev.schedules, ...entries]
      };
      // Automatically register any newly added subject(s) into Profil & selected classes
      const byClassMap = new Map<string, string[]>();
      for (const en of entries) {
        const list = byClassMap.get(en.mapel) || [];
        if (!list.includes(en.classId)) list.push(en.classId);
        byClassMap.set(en.mapel, list);
      }
      let synced = nextWithSched;
      for (const [mapel, classIds] of byClassMap.entries()) {
        synced = ensureSubjectsSynced(synced, [mapel], classIds);
      }
      return synced;
    });
    setSchedModal({ open: false });
    setPendingEntries(null);
    setConflicts([]);
    toast(
      editingId
        ? 'Jadwal diperbarui & mapel tersinkron ke semua menu'
        : `${entries.length} slot jadwal ditambahkan & mapel tersinkron ke Profil`
    );
  };

  const handleSaveSchedule = () => {
    const mapels = [...selectedMapels];
    if (customMapel.trim() && !mapels.includes(customMapel.trim())) {
      mapels.push(customMapel.trim());
    }
    if (selectedClassIds.length === 0 || mapels.length === 0) {
      toast('Pilih minimal 1 kelas dan 1 mata pelajaran', 'warn');
      return;
    }

    const groupId = selectedClassIds.length * mapels.length > 1 ? uid('grp') : undefined;
    const entries: ScheduleItem[] = [];
    for (const cid of selectedClassIds) {
      const cls = state.classes.find(c => c.id === cid);
      if (!cls) continue;
      for (const mp of mapels) {
        entries.push({
          id: schedModal.editing?.id || uid('sc'),
          schoolId: cls.schoolId,
          classId: cid,
          mapel: mp,
          day,
          time: time.trim(),
          period: period.trim(),
          room: room.trim() || cls?.name || cid,
          teacher: teacher.trim() || undefined,
          groupId,
          updatedAt: new Date().toISOString(),
          syncStatus: 'local'
        });
      }
    }

    const foundConflicts = findScheduleConflicts(state.schedules, {
      day,
      time: time.trim(),
      excludeId: schedModal.editing?.id,
      teacher: teacher.trim() || undefined,
      classId: selectedClassIds.length === 1 ? selectedClassIds[0] : undefined
    });

    if (foundConflicts.length > 0) {
      setConflicts(foundConflicts);
      setPendingEntries(entries);
      return;
    }
    commitEntries(entries, schedModal.editing?.id);
  };

  const deleteSchedule = (id: string) => {
    updateState(prev => ({
      ...prev,
      schedules: prev.schedules.filter(s => s.id !== id)
    }));
    toast('Slot jadwal dihapus', 'info');
  };

  const openAddAgenda = () => {
    setEditingAgendaId(null);
    setAgDate(getTodayISO());
    setAgTitle('');
    setAgPlace('');
    setAgNote('');
    setAgendaModal(true);
  };

  const openEditAgenda = (ag: AgendaItem) => {
    setEditingAgendaId(ag.id);
    setAgDate(ag.date);
    setAgTitle(ag.title);
    setAgPlace(ag.place || '');
    setAgNote(ag.note || '');
    setAgendaModal(true);
  };

  const saveAgenda = () => {
    if (!agTitle.trim()) return toast('Judul agenda wajib diisi', 'warn');
    const nowISO = new Date().toISOString();
    if (editingAgendaId) {
      updateState(prev => ({
        ...prev,
        agendas: prev.agendas.map(a =>
          a.id === editingAgendaId
            ? {
                ...a,
                date: agDate,
                title: agTitle.trim(),
                place: agPlace.trim(),
                note: agNote.trim(),
                updatedAt: nowISO
              }
            : a
        )
      }));
      toast('Agenda diperbarui');
    } else {
      updateState(prev => ({
        ...prev,
        agendas: [
          ...prev.agendas,
          {
            id: uid('ag'),
            date: agDate,
            title: agTitle.trim(),
            place: agPlace.trim(),
            note: agNote.trim(),
            schoolId: state.activeSchoolId !== 'ALL' ? state.activeSchoolId : undefined,
            updatedAt: nowISO
          }
        ]
      }));
      toast('Agenda ditambahkan');
    }
    setAgendaModal(false);
    setEditingAgendaId(null);
    setAgTitle('');
    setAgPlace('');
    setAgNote('');
  };

  const activeSchool = state.schools.find(s => s.id === state.activeSchoolId);

  return (
    <div className="space-y-4">
      <PrintHeader
        school={mode === 'rekap' ? undefined : activeSchool}
        profile={state.profile}
        title={mode === 'rekap' ? 'Rekapitulasi Jam Mengajar per Sekolah' : 'Jadwal Mengajar & Agenda'}
        subtitle={
          mode === 'rekap'
            ? `Total ${hoursRecap.totalJP} JP/minggu (${Math.round((hoursRecap.totalMinutes / 60) * 10) / 10} jam) di ${state.schools.length} tempat mengajar`
            : activeSchool
            ? activeSchool.name
            : `Gabungan ${state.schools.length} Tempat Mengajar`
        }
      />

      {/* Top controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {mode !== 'rekap' && mode !== 'piket' && (
            <>
              <select
                value={state.activeSchoolId}
                onChange={e => {
                  setClassFilter('ALL');
                  updateState(prev => ({ ...prev, activeSchoolId: e.target.value }));
                }}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="ALL">Semua Sekolah/Madrasah</option>
                {state.schools.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.level} · {s.name}
                  </option>
                ))}
              </select>
              <select
                data-testid="jadwal-class-filter"
                value={classFilter}
                onChange={e => setClassFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="ALL">Semua Kelas</option>
                {schoolClasses.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </>
          )}
          <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {[
              { id: 'list', label: 'Daftar' },
              { id: 'matrix', label: 'Matriks' },
              { id: 'rekap', label: 'Rekap Jam' },
              { id: 'agenda', label: 'Agenda' },
              ...(showHomeroom ? [{ id: 'piket', label: 'Piket & Kelas' }] : [])
            ].map(t => (
              <button
                key={t.id}
                type="button"
                data-testid={`jadwal-tab-${t.id}`}
                onClick={() => setMode(t.id as JadwalMode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  mode === t.id ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {mode !== 'piket' && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="btn-share-jadwal-wa"
            onClick={() => {
              if (mode === 'rekap') {
                const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
                  const rows: (string | number)[][] = [];
                  let no = 1;
                  for (const s of hoursRecap.bySchool) {
                    if (sel.schoolIds.length > 0 && !sel.schoolIds.includes(s.school.id)) continue;
                    for (const row of s.bySubject) {
                      if (sel.subjects.length > 0 && !sel.subjects.includes(row.mapel)) continue;
                      rows.push([no++, s.school.name, row.mapel, row.slots, row.jp, `${row.minutes} mnt`]);
                    }
                  }
                  return {
                    title: 'Rekapitulasi Jam Mengajar per Lembaga',
                    subtitle: `${rows.length} baris · Tahun Ajaran ${state.profile.tahunAjaran}`,
                    profile: state.profile,
                    columns: ['No', 'Lembaga', 'Mata Pelajaran', 'Sesi', 'JP', 'Durasi'],
                    rows,
                    fileBaseName: 'rekap-jam-mengajar',
                    whatsappIntro: 'Berikut rekapitulasi beban jam mengajar mingguan.'
                  };
                };
                openShare({
                  ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
                  scopeConfig: {
                    allowModes: ['all', 'sekolah'],
                    schools: state.schools.map(s => ({ id: s.id, label: s.name })),
                    subjects: Array.from(new Set(state.schedules.map(s => s.mapel))).map(m => ({ id: m, label: m }))
                  },
                  dynamicBuilder: buildDoc
                });
              } else if (mode === 'agenda') {
                const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
                  const pool = state.agendas.filter(a => {
                    if (sel.schoolIds.length > 0 && a.schoolId && !sel.schoolIds.includes(a.schoolId)) return false;
                    if (sel.themes.length > 0 && !sel.themes.includes(a.date)) return false;
                    if (sel.itemIds.length > 0 && !sel.itemIds.includes(a.id)) return false;
                    return true;
                  });
                  const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSchool;
                  return {
                    title: 'Agenda Sekolah & Madrasah',
                    subtitle: `${targetSch?.name || 'Semua Tempat Mengajar'} · ${pool.length} agenda`,
                    school: targetSch,
                    profile: state.profile,
                    columns: ['No', 'Tanggal', 'Judul Agenda', 'Tempat', 'Catatan'],
                    rows: pool.map((a, i) => [i + 1, a.date, a.title, a.place || '-', a.note || '-']),
                    fileBaseName: 'agenda-lembaga',
                    whatsappIntro: `Berikut agenda kegiatan sekolah/madrasah (${pool.length} agenda).`
                  };
                };
                openShare({
                  ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
                  scopeConfig: {
                    allowModes: ['all', 'sekolah'],
                    schools: state.schools.map(s => ({ id: s.id, label: s.name })),
                    themesLabel: 'Per Tanggal Agenda',
                    themes: Array.from(new Set(state.agendas.map(a => a.date))).map(d => ({ id: d, label: d })),
                    itemsLabel: 'Per Satuan Agenda',
                    items: state.agendas.map(a => ({ id: a.id, label: a.title, sub: a.date }))
                  },
                  dynamicBuilder: buildDoc
                });
              } else {
                const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
                  const pool = state.schedules.filter(sc => {
                    if (sel.schoolIds.length > 0 && !sel.schoolIds.includes(sc.schoolId)) return false;
                    if (sel.classIds.length > 0 && !sel.classIds.includes(sc.classId)) return false;
                    if (sel.subjects.length > 0 && !sel.subjects.includes(sc.mapel)) return false;
                    if (sel.themes.length > 0 && !sel.themes.includes(sc.day)) return false;
                    if (sel.itemIds.length > 0 && !sel.itemIds.includes(sc.id)) return false;
                    return true;
                  });
                  const tbl = buildScheduleTableRows(pool, state.classes, state.schools);
                  const oneCls = sel.classIds.length === 1 ? state.classes.find(c => c.id === sel.classIds[0]) : undefined;
                  const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSchool;
                  return {
                    title: oneCls ? `Jadwal Pelajaran Lengkap ${oneCls.name}` : 'Jadwal Pelajaran Lengkap',
                    subtitle: `${targetSch?.name || 'Semua Sekolah/Madrasah'} · ${pool.length} sesi`,
                    school: targetSch,
                    profile: state.profile,
                    columns: tbl.columns,
                    rows: tbl.rows,
                    fileBaseName: oneCls ? `jadwal-${oneCls.id}` : 'jadwal-pelajaran-lengkap',
                    whatsappIntro: 'Berikut jadwal pelajaran lengkap beserta keterangan guru pengampu.'
                  };
                };
                openShare({
                  ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: classFilter !== 'ALL' ? [classFilter] : [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
                  scopeConfig: {
                    allowModes: ['all', 'sekolah', 'kelas'],
                    schools: state.schools.map(s => ({ id: s.id, label: s.name })),
                    classes: state.classes.map(c => ({ id: c.id, label: c.name })),
                    defaultClassIds: classFilter !== 'ALL' ? [classFilter] : [],
                    subjects: Array.from(new Set(state.schedules.map(s => s.mapel))).map(m => ({ id: m, label: m })),
                    themesLabel: 'Per Hari',
                    themes: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map(d => ({ id: d, label: d })),
                    itemsLabel: 'Per Satuan Jadwal',
                    items: state.schedules.map(sc => ({ id: sc.id, label: `${sc.day} · ${sc.mapel} (${sc.time})`, sub: state.classes.find(c => c.id === sc.classId)?.name }))
                  },
                  dynamicBuilder: buildDoc
                });
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#0D8A52] hover:bg-[#0A6C41] text-white text-xs font-bold"
          >
            <Share2 className="w-4 h-4" /> Bagikan
          </button>
          {mode === 'agenda' ? (
            <button
              type="button"
              data-testid="btn-add-agenda"
              onClick={openAddAgenda}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <CalendarPlus className="w-4 h-4" /> Tambah Agenda
            </button>
          ) : (
            <button
              type="button"
              onClick={openAddSchedule}
              data-testid="btn-add-schedule"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Tambah Jadwal
            </button>
          )}
        </div>
        )}
      </div>

      {/* Integrated Petugas Piket & Kelas View */}
      {mode === 'piket' && showHomeroom && <WaliKelasView {...props} />}

      {/* List View */}
      {mode === 'list' && (
        <div className="space-y-3">
          {SCHED_DAYS.map(d => {
            const items = filteredSchedules
              .filter(s => s.day === d)
              .sort((a, b) => a.time.localeCompare(b.time));
            if (items.length === 0) return null;
            return (
              <div
                key={d}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <div className="px-4 py-2 bg-[#E6F4EF] dark:bg-emerald-950/50 text-xs font-bold text-[#0A6C4F] dark:text-emerald-300">
                  {d} ({items.length} slot)
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map(sc => {
                    const sch = state.schools.find(s => s.id === sc.schoolId);
                    const cls = state.classes.find(c => c.id === sc.classId);
                    return (
                      <div key={sc.id} className="p-3.5 flex flex-wrap items-center gap-3">
                        <div className="w-24 shrink-0">
                          <div className="text-xs font-mono-num font-bold text-[#0A6C4F] dark:text-emerald-400">
                            {sc.time}
                          </div>
                          <div className="text-[10px] text-slate-500">Jam {sc.period}</div>
                        </div>
                        <div className="flex-1 min-w-[160px]">
                          <div className="font-bold text-sm">
                            {sc.mapel}
                            {sc.groupId && (
                              <span className="ml-2 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                                (multi-slot)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {cls?.name || sc.classId} · {sch?.name || '-'} · {sc.room}
                          </div>
                          {sc.teacher && (
                            <div className="text-[11px] font-medium text-[#0D6A56] dark:text-teal-300 mt-0.5">
                              Guru Pengampu: {sc.teacher}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 no-print">
                          <button
                            type="button"
                            onClick={() => {
                              updateState(prev => ({
                                ...prev,
                                activeSchoolId: sc.schoolId,
                                activeClassId: sc.classId,
                                activeMapel: sc.mapel
                              }));
                              navigate('jurnal');
                            }}
                            className="p-2 rounded-lg text-[#0A6C4F] hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                            title="Buka Jurnal"
                          >
                            <NotebookPen className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditSchedule(sc)}
                            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Edit jadwal"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSchedule(sc.id)}
                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            title="Hapus jadwal"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {filteredSchedules.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-500 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              Belum ada jadwal mengajar terdaftar.
            </div>
          )}
        </div>
      )}

      {/* Weekly Matrix */}
      {mode === 'matrix' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 print-landscape thin-scroll">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800">
              <tr>
                {SCHED_DAYS.map(d => (
                  <th key={d} className="p-2.5 text-left font-bold min-w-[155px] border-r last:border-r-0 border-slate-200 dark:border-slate-700">
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="align-top">
                {SCHED_DAYS.map(d => {
                  const list = filteredSchedules.filter(s => s.day === d).sort((a, b) => a.time.localeCompare(b.time));
                  return (
                    <td key={d} className="p-2 space-y-2 border-r last:border-r-0 border-slate-100 dark:border-slate-800">
                      {list.length === 0 ? (
                        <div className="text-[11px] text-slate-400 italic py-4 text-center">Kosong</div>
                      ) : (
                        list.map(sc => {
                          const sch = state.schools.find(s => s.id === sc.schoolId);
                          return (
                            <div
                              key={sc.id}
                              className="p-2 rounded-xl bg-[#E6F4EF]/70 dark:bg-emerald-950/40 border border-[#0A6C4F]/20"
                            >
                              <div className="font-mono-num text-[10px] font-bold text-[#0A6C4F] dark:text-emerald-300">
                                {sc.time}
                              </div>
                              <div className="font-bold text-xs mt-0.5">{sc.mapel}</div>
                              <div className="text-[10px] text-slate-600 dark:text-slate-300">
                                {sc.classId} · {sch?.level || ''}
                              </div>
                              {sc.teacher && (
                                <div className="text-[10px] text-[#0D6A56] dark:text-teal-300 font-medium truncate mt-0.5">
                                  {sc.teacher}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Teaching Hours Recap per School */}
      {mode === 'rekap' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#0A6C4F] dark:text-emerald-400 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" /> Beban Kerja Mingguan (Gabungan Semua Sekolah/Madrasah)
                </div>
                <div className="text-2xl font-extrabold font-mono-num mt-0.5 leading-tight">
                  {hoursRecap.totalJP} JP <span className="text-sm font-bold text-slate-500 dark:text-slate-400">/ minggu</span>
                </div>
                <div className="text-xs text-slate-500 font-mono-num mt-0.5">
                  {Math.round((hoursRecap.totalMinutes / 60) * 10) / 10} jam · {hoursRecap.totalSlots} sesi mengajar
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 no-print">
                <label className="text-xs font-semibold flex items-center gap-1.5">
                  Target JP:
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={targetJP}
                    onChange={e => setTargetJP(Math.max(1, Number(e.target.value) || 24))}
                    className="w-16 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num text-center"
                  />
                </label>
                <button
                  type="button"
                  data-testid="export-hours-csv"
                  onClick={exportHoursCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
                >
                  <Download className="w-4 h-4" /> Ekspor CSV
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <Printer className="w-4 h-4" /> Cetak A4
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] font-semibold">
                <span>
                  {hoursRecap.meetsCertification
                    ? `Target ${hoursRecap.targetJP} JP/minggu terpenuhi`
                    : `Kurang ${hoursRecap.shortfallJP} JP dari target ${hoursRecap.targetJP} JP/minggu`}
                </span>
                <span className="font-mono-num">{hoursRecap.pctOfTarget}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all rounded-full ${hoursRecap.meetsCertification ? 'bg-[#0A6C4F]' : 'bg-[#C9A227]'}`}
                  style={{ width: `${hoursRecap.pctOfTarget}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {hoursRecap.bySchool.map(item => (
              <section
                key={item.school.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 break-inside-avoid"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-[#0A6C4F] dark:text-emerald-400">
                      {item.school.type === 'madrasah' ? 'Madrasah' : 'Sekolah'} · {item.school.level}
                    </div>
                    <h3 className="font-bold text-sm mt-0.5">{item.school.name}</h3>
                    <div className="text-[11px] text-slate-500">
                      {item.classes.length > 0 ? item.classes.join(', ') : 'Belum ada jadwal kelas'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xl font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-400">
                      {item.totalJP} JP
                    </div>
                    <div className="text-[10px] font-mono-num text-slate-500">
                      {item.totalMinutes} menit · {item.slotsCount} sesi
                    </div>
                  </div>
                </div>

                {item.bySubject.length > 0 ? (
                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                    <table className="w-full text-[11px]">
                      <thead className="bg-slate-50 dark:bg-slate-800">
                        <tr>
                          <th className="p-2 text-left">Mata Pelajaran</th>
                          <th className="p-2 text-center w-14">Sesi</th>
                          <th className="p-2 text-center w-14">JP</th>
                          <th className="p-2 text-right w-20">Durasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {item.bySubject.map(row => (
                          <tr key={row.mapel}>
                            <td className="p-2 font-medium">{row.mapel}</td>
                            <td className="p-2 text-center font-mono-num">{row.slots}</td>
                            <td className="p-2 text-center font-mono-num font-bold">{row.jp}</td>
                            <td className="p-2 text-right font-mono-num text-slate-500">{row.minutes} mnt</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-500 text-center">
                    Belum ada jadwal terdaftar di lembaga ini.
                  </div>
                )}

                {item.days.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    {SCHED_DAYS.filter(d => item.byDay[d]).map(d => (
                      <span key={d} className="px-2 py-0.5 rounded-lg bg-[#E6F4EF] dark:bg-emerald-950/60 text-[#0A6C4F] dark:text-emerald-300 font-semibold font-mono-num">
                        {d}: {item.byDay[d]} JP
                      </span>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      )}

      {/* Agenda View */}
      {mode === 'agenda' && (
        <div className="space-y-2.5">
          {state.agendas.map(ag => (
            <div
              key={ag.id}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
            >
              <div>
                <div className="text-xs font-mono-num text-[#0A6C4F] font-bold">{ag.date}</div>
                <div className="font-bold text-sm mt-0.5">{ag.title}</div>
                <div className="text-xs text-slate-500">{ag.place || 'Tempat belum diisi'}</div>
                {ag.note && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{ag.note}</p>}
              </div>
              <div className="flex items-center gap-1 shrink-0 no-print">
                <button
                  type="button"
                  data-testid={`edit-agenda-${ag.id}`}
                  onClick={() => openEditAgenda(ag)}
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Edit agenda"
                  aria-label="Edit agenda"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openShare({
                      title: `Agenda: ${ag.title}`,
                      subtitle: `${ag.date} · ${ag.place || '-'}`,
                      school: state.schools.find(s => s.id === ag.schoolId) || activeSchool,
                      profile: state.profile,
                      columns: ['Komponen', 'Keterangan'],
                      rows: [
                        ['Tanggal', ag.date],
                        ['Judul Agenda', ag.title],
                        ['Tempat', ag.place || '-'],
                        ['Catatan', ag.note || '-']
                      ],
                      fileBaseName: `agenda-${ag.date}-${ag.title}`,
                      whatsappIntro: `Undangan / informasi agenda *${ag.title}* pada ${ag.date}.`
                    })
                  }
                  className="p-2 rounded-lg text-[#0D8A52] hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                  title="Bagikan agenda ke WA"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => updateState(prev => ({ ...prev, agendas: prev.agendas.filter(a => a.id !== ag.id) }))}
                  className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <PrintSignature school={activeSchool} profile={state.profile} />

      {/* Multi-school / Multi-class / Multi-mapel Add Schedule Modal */}
      <Modal
        open={schedModal.open}
        title={schedModal.editing ? 'Edit Jadwal Mengajar' : 'Tambah Jadwal (Multi-Sekolah / Kelas / Mapel)'}
        subtitle={
          schedModal.editing
            ? 'Ubah rincian slot jadwal'
            : `Akan membuat ${selectedClassIds.length * (selectedMapels.length + (customMapel.trim() ? 1 : 0))} slot jadwal terpisah yang tetap mudah diedit.`
        }
        onClose={() => setSchedModal({ open: false })}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSchedModal({ open: false })}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveSchedule}
              data-testid="btn-save-schedule"
              className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              Simpan Jadwal
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Hari</label>
              <select
                value={day}
                onChange={e => setDay(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {SCHED_DAYS.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Waktu (HH:MM–HH:MM)</label>
              <input
                value={time}
                onChange={e => setTime(e.target.value)}
                placeholder="07:30–08:40"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Jam Ke- & Ruang</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={period}
                  onChange={e => setPeriod(e.target.value)}
                  placeholder="1–2"
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  value={room}
                  onChange={e => setRoom(e.target.value)}
                  placeholder="Ruang"
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">Guru Pengampu (opsional)</label>
            <input
              data-testid="schedule-teacher-input"
              value={teacher}
              onChange={e => setTeacher(e.target.value)}
              placeholder={`Contoh: ${state.profile.nama}`}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          {/* 1. Schools multi-select */}
          <div>
            <label className="block font-bold mb-1.5">
              1. Pilih Tempat Mengajar (bisa lebih dari satu madrasah/sekolah)
            </label>
            <div className="flex flex-wrap gap-2">
              {state.schools.map(s => {
                const active = selectedSchoolIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={Boolean(schedModal.editing)}
                    onClick={() => {
                      const nextSchools = active
                        ? selectedSchoolIds.filter(id => id !== s.id)
                        : [...selectedSchoolIds, s.id];
                      setSelectedSchoolIds(nextSchools);
                      setSelectedClassIds(prev =>
                        prev.filter(cid => {
                          const cls = state.classes.find(c => c.id === cid);
                          return cls && nextSchools.includes(cls.schoolId);
                        })
                      );
                    }}
                    className={`px-3 py-2 rounded-xl border font-semibold transition-colors ${
                      active
                        ? 'bg-[#0A6C4F] text-white border-[#0A6C4F]'
                        : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {s.level} · {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Classes multi-select */}
          <div>
            <label className="block font-bold mb-1.5">
              2. Pilih Kelas (bisa multi-kelas untuk kelas paralel / gabungan)
            </label>
            {modalAvailableClasses.length === 0 ? (
              <p className="text-slate-500">Pilih tempat mengajar terlebih dahulu.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {modalAvailableClasses.map(c => {
                  const sch = state.schools.find(s => s.id === c.schoolId);
                  const active = selectedClassIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={Boolean(schedModal.editing)}
                      onClick={() => toggleArr(selectedClassIds, c.id, setSelectedClassIds)}
                      className={`px-3 py-1.5 rounded-xl border font-semibold ${
                        active
                          ? 'bg-[#C9A227] text-slate-950 border-[#C9A227]'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {c.name} <span className="opacity-70">({sch?.level})</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Subjects multi-select */}
          <div>
            <label className="block font-bold mb-1.5">
              3. Pilih Mata Pelajaran (bisa lebih dari satu mapel)
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
              {modalAvailableSubjects.map(m => {
                const active = selectedMapels.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      if (schedModal.editing) setSelectedMapels([m]);
                      else toggleArr(selectedMapels, m, setSelectedMapels);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                      active
                        ? 'bg-[#0A6C4F] text-white border-[#0A6C4F]'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
            {!schedModal.editing && (
              <input
                value={customMapel}
                onChange={e => setCustomMapel(e.target.value)}
                placeholder="Atau ketik mapel lain (opsional)..."
                className="mt-2 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            )}
          </div>
        </div>
      </Modal>

      {/* Cross-school Conflict Modal */}
      <Modal
        open={Boolean(pendingEntries)}
        title="Peringatan Bentrok Jadwal Lintas Sekolah"
        onClose={() => { setPendingEntries(null); setConflicts([]); }}
        footer={
          <>
            <button
              type="button"
              onClick={() => { setPendingEntries(null); setConflicts([]); }}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Perbaiki Waktu
            </button>
            <button
              type="button"
              onClick={() => pendingEntries && commitEntries(pendingEntries, schedModal.editing?.id)}
              className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold"
            >
              Tetap Simpan
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              Jam <strong>{time}</strong> pada hari <strong>{day}</strong> bertabrakan dengan jadwal lain yang sudah ada.
              Pastikan memang disengaja (mis. kelas gabungan / rangkap).
            </div>
          </div>
          <div className="space-y-1.5">
            {conflicts.map(c => {
              const sch = state.schools.find(s => s.id === c.schoolId);
              return (
                <div key={c.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                  <strong>{c.mapel}</strong> · {c.classId} ({sch?.name || '-'}) · {c.time}
                </div>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* Agenda Modal */}
      <Modal
        open={agendaModal}
        title={editingAgendaId ? 'Edit Agenda Sekolah / Madrasah' : 'Tambah Agenda Sekolah / Madrasah'}
        onClose={() => { setAgendaModal(false); setEditingAgendaId(null); }}
        footer={
          <button
            type="button"
            data-testid="btn-save-agenda"
            onClick={saveAgenda}
            className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
          >
            {editingAgendaId ? 'Simpan Perubahan' : 'Simpan Agenda'}
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Tanggal</label>
            <input
              type="date"
              value={agDate}
              onChange={e => setAgDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Judul Agenda *</label>
            <input
              value={agTitle}
              onChange={e => setAgTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Tempat / Lokasi</label>
            <input
              value={agPlace}
              onChange={e => setAgPlace(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Catatan</label>
            <textarea
              value={agNote}
              onChange={e => setAgNote(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

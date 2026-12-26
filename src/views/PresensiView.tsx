import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  MessageCircle,
  Edit3,
  Copy,
  FileText,
  Share2
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PrintHeader, PrintSignature } from '../components/PrintHeader';
import { StudentReportModal } from '../components/StudentReportModal';
import {
  getClassesForSchool,
  getEffectiveMapelFilter,
  getSchoolForClass,
  getSemesterMonthPrefixes,
  getStudentAttendanceSummary,
  getStudentBehaviorTotal,
  getStudentsInClass,
  getSubjectsForClass
} from '../domain/calculations';
import { AttendanceStatus, Student } from '../types';
import { csvCell, downloadTextFile, getTodayISO, normalizeWA, parseCSV, uid } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { ViewProps } from './viewTypes';

const STATUS_META: { code: AttendanceStatus; label: string; active: string }[] = [
  { code: 'H', label: 'Hadir', active: 'bg-[#0A6C4F] text-white' },
  { code: 'T', label: 'Telat', active: 'bg-amber-500 text-white' },
  { code: 'I', label: 'Izin', active: 'bg-sky-600 text-white' },
  { code: 'S', label: 'Sakit', active: 'bg-purple-600 text-white' },
  { code: 'A', label: 'Alfa', active: 'bg-rose-600 text-white' }
];

export function PresensiView({ state, updateState, navigate, toast, kasusUnlocked, openShare }: ViewProps) {
  const [tab, setTab] = useState<'harian' | 'rekap' | 'murid'>('harian');
  const [date, setDate] = useState(getTodayISO());
  const [attMode, setAttMode] = useState<'harian' | 'sesi'>(
    state.activeRole === 'mapel' ? 'sesi' : 'harian'
  );
  const [rekapScope, setRekapScope] = useState<'month' | 'Ganjil' | 'Genap'>('month');
  const [rekapSource, setRekapSource] = useState<'daily' | 'session'>('daily');
  const globalMapelFilter = getEffectiveMapelFilter(state);
  const [sessionMapel, setSessionMapel] = useState(
    globalMapelFilter !== 'ALL' ? globalMapelFilter : state.activeMapel
  );
  useEffect(() => {
    if (globalMapelFilter !== 'ALL') {
      setSessionMapel(globalMapelFilter);
    }
  }, [globalMapelFilter]);
  const [sessionPeriod, setSessionPeriod] = useState('1-2');
  const [month, setMonth] = useState(getTodayISO().slice(0, 7));
  const [search, setSearch] = useState('');
  const [studentModal, setStudentModal] = useState<{ open: boolean; editing?: Student }>({ open: false });
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState<Student | null>(null);
  const [detailStudent, setDetailStudent] = useState<Student | null>(null);
  const [reportStudentId, setReportStudentId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    nisn: '',
    gender: 'L' as 'L' | 'P',
    parent: '',
    wa: '',
    status: 'Aktif' as 'Aktif' | 'Tidak Aktif',
    nik: '',
    tempatLahir: '',
    tanggalLahir: '',
    classId: ''
  });

  const classes = getClassesForSchool(state, state.activeSchoolId);
  const activeClassId = classes.some(c => c.id === state.activeClassId)
    ? state.activeClassId
    : classes[0]?.id || state.classes[0]?.id;
  const activeClass = state.classes.find(c => c.id === activeClassId);
  const activeSchool = getSchoolForClass(state, activeClassId);
  const classSubjects = getSubjectsForClass(state, activeClassId);
  const effectiveMapel = classSubjects.includes(sessionMapel)
    ? sessionMapel
    : classSubjects[0] || '';
  const sessionKey = `${date}__${activeClassId}__${effectiveMapel}__${sessionPeriod.trim() || '1'}`;

  const students = useMemo(() => {
    const base = getStudentsInClass(state, activeClassId);
    if (!search.trim()) return base;
    const q = search.toLowerCase();
    return base.filter(s => s.name.toLowerCase().includes(q) || s.nisn.includes(q));
  }, [state, activeClassId, search]);

  const attMap = attMode === 'sesi'
    ? (state.attendanceBySession?.[sessionKey] || {})
    : (state.attendance[date]?.[activeClassId] || {});

  const setAtt = (studentId: string, status: AttendanceStatus) => {
    if (attMode === 'sesi') {
      updateState(prev => ({
        ...prev,
        attendanceBySession: {
          ...(prev.attendanceBySession || {}),
          [sessionKey]: {
            ...(prev.attendanceBySession?.[sessionKey] || {}),
            [studentId]: {
              status,
              note: prev.attendanceBySession?.[sessionKey]?.[studentId]?.note || ''
            }
          }
        }
      }));
      return;
    }
    updateState(prev => ({
      ...prev,
      attendance: {
        ...prev.attendance,
        [date]: {
          ...(prev.attendance[date] || {}),
          [activeClassId]: {
            ...(prev.attendance[date]?.[activeClassId] || {}),
            [studentId]: {
              status,
              note: prev.attendance[date]?.[activeClassId]?.[studentId]?.note || ''
            }
          }
        }
      }
    }));
  };

  const setNote = (studentId: string, note: string) => {
    if (attMode === 'sesi') {
      updateState(prev => ({
        ...prev,
        attendanceBySession: {
          ...(prev.attendanceBySession || {}),
          [sessionKey]: {
            ...(prev.attendanceBySession?.[sessionKey] || {}),
            [studentId]: {
              status: prev.attendanceBySession?.[sessionKey]?.[studentId]?.status || 'H',
              note
            }
          }
        }
      }));
      return;
    }
    updateState(prev => ({
      ...prev,
      attendance: {
        ...prev.attendance,
        [date]: {
          ...(prev.attendance[date] || {}),
          [activeClassId]: {
            ...(prev.attendance[date]?.[activeClassId] || {}),
            [studentId]: {
              status: prev.attendance[date]?.[activeClassId]?.[studentId]?.status || 'H',
              note
            }
          }
        }
      }
    }));
  };

  const markAllPresent = () => {
    if (attMode === 'sesi') {
      updateState(prev => {
        const nextSession = { ...(prev.attendanceBySession?.[sessionKey] || {}) };
        for (const s of getStudentsInClass(prev, activeClassId)) {
          nextSession[s.id] = { status: 'H', note: nextSession[s.id]?.note || '' };
        }
        return {
          ...prev,
          attendanceBySession: { ...(prev.attendanceBySession || {}), [sessionKey]: nextSession }
        };
      });
      toast(`Semua murid ditandai Hadir (${effectiveMapel}, Jam ${sessionPeriod || '1'})`);
      return;
    }
    updateState(prev => {
      const nextDay = { ...(prev.attendance[date]?.[activeClassId] || {}) };
      for (const s of getStudentsInClass(prev, activeClassId)) {
        nextDay[s.id] = { status: 'H', note: nextDay[s.id]?.note || '' };
      }
      return {
        ...prev,
        attendance: {
          ...prev.attendance,
          [date]: { ...(prev.attendance[date] || {}), [activeClassId]: nextDay }
        }
      };
    });
    toast('Semua murid ditandai Hadir');
  };

  const copyFromDaily = () => {
    const daily = state.attendance[date]?.[activeClassId];
    if (!daily || Object.keys(daily).length === 0) {
      toast('Presensi harian tanggal ini belum diisi', 'warn');
      return;
    }
    updateState(prev => ({
      ...prev,
      attendanceBySession: {
        ...(prev.attendanceBySession || {}),
        [sessionKey]: { ...daily }
      }
    }));
    toast('Data presensi disalin dari Harian Kelas');
  };

  const openAddStudent = () => {
    setForm({
      name: '',
      nisn: '',
      gender: 'L',
      parent: '',
      wa: '',
      status: 'Aktif',
      nik: '',
      tempatLahir: '',
      tanggalLahir: '',
      classId: activeClassId
    });
    setStudentModal({ open: true });
  };

  const openEditStudent = (st: Student) => {
    setForm({
      name: st.name,
      nisn: st.nisn,
      gender: st.gender,
      parent: st.parent,
      wa: st.wa,
      status: st.status || 'Aktif',
      nik: st.nik || '',
      tempatLahir: st.tempatLahir || '',
      tanggalLahir: st.tanggalLahir || '',
      classId: st.classId
    });
    setStudentModal({ open: true, editing: st });
  };

  const saveStudent = () => {
    if (!form.name.trim()) {
      toast('Nama murid wajib diisi', 'warn');
      return;
    }
    const cleanWA = normalizeWA(form.wa);
    const targetClassId = form.classId || activeClassId;
    if (studentModal.editing) {
      const id = studentModal.editing.id;
      updateState(prev => ({
        ...prev,
        students: prev.students.map(s =>
          s.id === id
            ? {
                ...s,
                ...form,
                classId: targetClassId,
                name: form.name.trim(),
                wa: cleanWA,
                updatedAt: new Date().toISOString()
              }
            : s
        )
      }));
      toast('Data murid diperbarui');
    } else {
      updateState(prev => ({
        ...prev,
        students: [
          ...prev.students,
          {
            id: uid('st'),
            ...form,
            classId: targetClassId,
            name: form.name.trim(),
            wa: cleanWA,
            updatedAt: new Date().toISOString(),
            syncStatus: 'local'
          }
        ]
      }));
      toast('Murid baru ditambahkan');
    }
    setStudentModal({ open: false });
  };

  const confirmDelete = () => {
    const st = confirmDeleteStudent;
    if (!st) return;
    updateState(prev => {
      const nextGrades = { ...prev.grades };
      delete nextGrades[st.id];
      return {
        ...prev,
        students: prev.students.filter(s => s.id !== st.id),
        grades: nextGrades,
        behaviorLog: prev.behaviorLog.filter(l => l.studentId !== st.id),
        cases: prev.cases.filter(c => c.studentId !== st.id)
      };
    });
    setConfirmDeleteStudent(null);
    toast(`Murid ${st.name} dihapus`, 'info');
  };

  const handleImportCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const rows = parseCSV(text);
    if (rows.length < 2) {
      toast('CSV kosong atau tidak memiliki data murid', 'warn');
      return;
    }
    const head = rows[0].map(h => h.toLowerCase());
    const idxName = head.findIndex(h => h.includes('nama'));
    const idxNisn = head.findIndex(h => h.includes('nisn') || h.includes('nis'));
    const idxGender = head.findIndex(h => h === 'jk' || h.includes('kelamin') || h === 'l/p' || h.includes('gender'));
    const idxParent = head.findIndex(h => h.includes('wali') || h.includes('orang') || h.includes('ayah') || h.includes('ibu'));
    const idxWa = head.findIndex(h => h.includes('wa') || h.includes('hp') || h.includes('telp'));

    const nameCol = idxName >= 0 ? idxName : 1;
    const added: Student[] = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const name = (r[nameCol] || '').trim();
      if (!name) continue;
      const gRaw = (idxGender >= 0 ? r[idxGender] : 'L').toUpperCase();
      added.push({
        id: uid('st'),
        classId: activeClassId,
        nisn: idxNisn >= 0 ? r[idxNisn] || '' : '',
        name,
        gender: gRaw.startsWith('P') ? 'P' : 'L',
        parent: idxParent >= 0 ? r[idxParent] || '' : '',
        wa: normalizeWA(idxWa >= 0 ? r[idxWa] : ''),
        updatedAt: new Date().toISOString(),
        syncStatus: 'local'
      });
    }
    if (added.length === 0) {
      toast('Tidak ada baris nama murid yang valid ditemukan', 'warn');
      return;
    }
    updateState(prev => ({ ...prev, students: [...prev.students, ...added] }));
    toast(`${added.length} murid diimpor dari CSV`);
  };

  const rekapMonthPrefixes = useMemo(
    () =>
      rekapScope === 'month'
        ? undefined
        : getSemesterMonthPrefixes(state.profile.tahunAjaran, rekapScope),
    [rekapScope, state.profile.tahunAjaran]
  );

  const rekapPeriodLabel =
    rekapScope === 'month'
      ? month
      : `Semester ${rekapScope} (${state.profile.tahunAjaran})`;

  const exportRekapCSV = () => {
    const header = ['No', 'NISN', 'Nama', 'L/P', 'Hadir', 'Telat', 'Izin', 'Sakit', 'Alfa', '% Hadir'];
    const lines = [header.map(csvCell).join(',')];
    getStudentsInClass(state, activeClassId).forEach((s, i) => {
      const sm = getStudentAttendanceSummary(
        state,
        activeClassId,
        s.id,
        rekapScope === 'month' ? month : undefined,
        { source: rekapSource, monthPrefixes: rekapMonthPrefixes }
      );
      lines.push([i + 1, s.nisn, s.name, s.gender, sm.H, sm.T, sm.I, sm.S, sm.A, `${sm.pctHadir}%`].map(csvCell).join(','));
    });
    downloadTextFile(
      `rekap-presensi-${activeClassId}-${rekapScope === 'month' ? month : `sem-${rekapScope}`}-${rekapSource}.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8'
    );
    toast(`Rekap CSV (${rekapPeriodLabel}) diunduh`);
  };

  const sharePresensi = () => {
    const classStudents = getStudentsInClass(state, activeClassId);
    const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
      const targetClasses = state.classes.filter(c => {
        if (sel.schoolIds.length > 0 && !sel.schoolIds.includes(c.schoolId)) return false;
        if (sel.classIds.length > 0 && !sel.classIds.includes(c.id)) return false;
        if (sel.scopeLevel === 'kelas' || sel.scopeLevel === 'murid') return sel.classIds.length ? sel.classIds.includes(c.id) : c.id === activeClassId;
        return sel.schoolIds.length > 0 ? true : c.id === activeClassId;
      });
      const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSchool;
      const poolStudents = targetClasses.flatMap(c =>
        getStudentsInClass(state, c.id).filter(s => {
          if (sel.studentIds.length > 0 && !sel.studentIds.includes(s.id)) return false;
          if (sel.itemIds.length > 0 && !sel.itemIds.includes(s.id)) return false;
          return true;
        })
      );

      if (tab === 'harian') {
        const labelMode = attMode === 'sesi' ? `${effectiveMapel} (Jam ${sessionPeriod || '1'})` : 'Harian Kelas';
        const labelMap: Record<string, string> = { H: 'Hadir', T: 'Telat', I: 'Izin', S: 'Sakit', A: 'Alfa', '-': 'Belum' };
        const counts = { H: 0, T: 0, I: 0, S: 0, A: 0 };
        const rows = poolStudents.map((s, i) => {
          const cell = state.attendance[date]?.[s.classId]?.[s.id];
          const statusCode = cell?.status || '-';
          if (cell?.status) counts[cell.status] += 1;
          return [i + 1, s.classId, s.nisn || '-', s.name, s.gender, labelMap[statusCode] || statusCode, cell?.note || '-'];
        });
        return {
          title: `Daftar Presensi ${labelMode}`,
          subtitle: `${targetClasses.length === 1 ? targetClasses[0].name : `${targetClasses.length} Kelas`} · Tanggal ${date}`,
          school: targetSch,
          profile: state.profile,
          meta: [
            { label: 'Cakupan', value: `${poolStudents.length} murid` },
            { label: 'Tanggal', value: date },
            { label: 'Ringkasan', value: `H:${counts.H} T:${counts.T} I:${counts.I} S:${counts.S} A:${counts.A}` }
          ],
          columns: ['No', 'Kelas', 'NISN', 'Nama Murid', 'L/P', 'Status', 'Catatan'],
          rows,
          fileBaseName: `presensi-${activeClassId}-${date}`,
          whatsappIntro: `Berikut laporan presensi ${labelMode} (${poolStudents.length} murid) tanggal ${date}.`,
          includeSignatures: true
        };
      }

      if (tab === 'rekap') {
        const rows = poolStudents.map((s, i) => {
          const sm = getStudentAttendanceSummary(state, s.classId, s.id, month);
          return [i + 1, s.classId, s.nisn || '-', s.name, s.gender, sm.H, sm.T, sm.I, sm.S, sm.A, `${sm.pctHadir}%`];
        });
        return {
          title: 'Rekapitulasi Presensi Bulanan',
          subtitle: `${targetClasses.length === 1 ? targetClasses[0].name : `${targetClasses.length} Kelas`} · Periode ${month}`,
          school: targetSch,
          profile: state.profile,
          meta: [
            { label: 'Bulan', value: month },
            { label: 'Jumlah Murid', value: String(poolStudents.length) }
          ],
          columns: ['No', 'Kelas', 'NISN', 'Nama Murid', 'L/P', 'H', 'T', 'I', 'S', 'A', '% Hadir'],
          rows,
          fileBaseName: `rekap-presensi-${activeClassId}-${month}`,
          whatsappIntro: `Berikut rekapitulasi presensi bulanan (${month}) untuk ${poolStudents.length} murid.`,
          includeSignatures: true
        };
      }

      return {
        title: 'Daftar Data Murid',
        subtitle: `${targetClasses.length === 1 ? targetClasses[0].name : `${targetClasses.length} Kelas`} · ${targetSch?.name || ''}`,
        school: targetSch,
        profile: state.profile,
        meta: [{ label: 'Total Murid', value: String(poolStudents.length) }],
        columns: ['No', 'Kelas', 'NISN', 'Nama Murid', 'L/P', 'Nama Wali', 'No. WA', 'Saldo Poin'],
        rows: poolStudents.map((s, i) => {
          const pts = getStudentBehaviorTotal(state, s.id);
          return [i + 1, s.classId, s.nisn || '-', s.name, s.gender, s.parent || '-', s.wa || '-', pts >= 0 ? `+${pts}` : pts];
        }),
        fileBaseName: `data-murid-${activeClassId}`,
        whatsappIntro: `Berikut daftar data murid (${poolStudents.length} murid).`,
        includeSignatures: true
      };
    };

    openShare({
      ...buildDoc({ scopeLevel: 'kelas', schoolIds: [], classIds: [activeClassId], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
      scopeConfig: {
        allowModes: ['kelas', 'murid', 'sekolah'],
        defaultMode: 'kelas',
        schools: state.schools.map(s => ({ id: s.id, label: s.name })),
        classes: state.classes.map(c => ({ id: c.id, label: c.name })),
        defaultClassIds: [activeClassId],
        students: classStudents.map(s => ({ id: s.id, label: s.name, sub: s.nisn })),
        itemsLabel: 'Per Satuan Murid',
        items: classStudents.map(s => ({ id: s.id, label: s.name, sub: s.nisn || s.classId }))
      },
      dynamicBuilder: buildDoc
    });
  };

  const daysInMonth = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const total = new Date(y, m, 0).getDate();
    return Array.from({ length: total }, (_, i) => i + 1);
  }, [month]);

  return (
    <div className="space-y-4">
      <PrintHeader
        school={activeSchool}
        profile={state.profile}
        title={`Rekap Presensi — ${activeClass?.name || activeClassId}`}
        subtitle={`Periode: ${tab === 'harian' ? date : month}`}
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={state.activeSchoolId}
            onChange={e => {
              const sid = e.target.value;
              const nextList = getClassesForSchool(state, sid);
              updateState(prev => ({
                ...prev,
                activeSchoolId: sid,
                activeClassId: nextList[0]?.id || prev.activeClassId
              }));
            }}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="ALL">Semua Sekolah/Madrasah</option>
            {state.schools.map(sc => (
              <option key={sc.id} value={sc.id}>
                {sc.type === 'madrasah' ? 'Madrasah' : 'Sekolah'}: {sc.name}
              </option>
            ))}
          </select>
          <select
            value={activeClassId}
            onChange={e => updateState(prev => ({ ...prev, activeClassId: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            {classes.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {[
            { id: 'harian', label: 'Harian' },
            { id: 'rekap', label: 'Rekap & Semester' },
            { id: 'murid', label: `Murid (${getStudentsInClass(state, activeClassId).length})` }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'harian' | 'rekap' | 'murid')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === t.id ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Harian / Per Mapel Tab */}
      {tab === 'harian' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  data-testid="att-mode-harian"
                  onClick={() => setAttMode('harian')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    attMode === 'harian' ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Harian Kelas
                </button>
                <button
                  type="button"
                  data-testid="att-mode-sesi"
                  onClick={() => setAttMode('sesi')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    attMode === 'sesi' ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Per Mapel / Jam
                </button>
              </div>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              />
              {attMode === 'sesi' && classSubjects.length > 0 && (
                <>
                  <select
                    value={effectiveMapel}
                    onChange={e => setSessionMapel(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                  >
                    {classSubjects.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <input
                    value={sessionPeriod}
                    onChange={e => setSessionPeriod(e.target.value)}
                    placeholder="Jam ke- (1-2)"
                    className="w-24 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                    title="Jam pelajaran ke-"
                  />
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {attMode === 'sesi' && classSubjects.length > 0 && (
                <button
                  type="button"
                  onClick={copyFromDaily}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <Copy className="w-3.5 h-3.5 text-[#0A6C4F]" /> Salin dari Harian
                </button>
              )}
              <button
                type="button"
                onClick={markAllPresent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold hover:bg-[#085c43]"
              >
                <CheckCircle2 className="w-4 h-4" /> Tandai Semua Hadir
              </button>
              <button
                type="button"
                data-testid="presensi-share-wa"
                onClick={sharePresensi}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <Share2 className="w-3.5 h-3.5" /> Bagikan
              </button>
            </div>
          </div>

          {attMode === 'sesi' && classSubjects.length === 0 ? (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5 text-xs">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                Belum ada mata pelajaran aktif untuk kelas ini.
              </p>
              <p className="text-slate-500">
                Pilih atau tambahkan mata pelajaran terlebih dahulu di menu Profil agar presensi per mapel dapat digunakan.
              </p>
              <button
                type="button"
                onClick={() => navigate('profil')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold"
              >
                Buka Profil &amp; Mapel
              </button>
            </div>
          ) : attMode === 'sesi' && (
            <div className="text-[11px] font-semibold text-[#0A6C4F] dark:text-emerald-400 px-1">
              Sesi Aktif: {effectiveMapel} · Jam ke-{sessionPeriod || '1'} · {date}
            </div>
          )}

          <div className="space-y-2">
            {students.map((st, idx) => {
              const cell = attMap[st.id];
              return (
                <div
                  key={st.id}
                  className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2.5"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono-num text-slate-400 w-5">{idx + 1}.</span>
                      <button
                        type="button"
                        onClick={() => setDetailStudent(st)}
                        className="font-bold text-sm text-left hover:text-[#0A6C4F] truncate"
                      >
                        {st.name}
                      </button>
                      <span className="text-[10px] font-semibold text-slate-500">({st.gender})</span>
                      {st.status === 'Tidak Aktif' && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold shrink-0">
                          Tidak Aktif
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={cell?.note || ''}
                      onChange={e => setNote(st.id, e.target.value)}
                      placeholder="Catatan singkat (opsional)..."
                      className="mt-1 ml-7 w-[calc(100%-1.75rem)] px-2 py-1 text-xs rounded-lg border border-transparent hover:border-slate-200 focus:border-[#0A6C4F] bg-transparent focus:outline-none no-print"
                    />
                  </div>
                  <div className="flex gap-1 shrink-0 ml-7 sm:ml-0">
                    {STATUS_META.map(m => (
                      <button
                        key={m.code}
                        type="button"
                        onClick={() => setAtt(st.id, m.code)}
                        className={`min-w-[38px] min-h-[38px] rounded-xl text-xs font-bold border transition-all ${
                          cell?.status === m.code
                            ? `${m.active} border-transparent shadow-sm`
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                        title={m.label}
                      >
                        {m.code}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rekap Tab */}
      {tab === 'rekap' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {(
                  [
                    { id: 'month', label: 'Bulanan' },
                    { id: 'Ganjil', label: 'Sem. Ganjil' },
                    { id: 'Genap', label: 'Sem. Genap' }
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`rekap-scope-${opt.id}`}
                    onClick={() => setRekapScope(opt.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                      rekapScope === opt.id ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {rekapScope === 'month' && (
                <input
                  type="month"
                  value={month}
                  onChange={e => setMonth(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                />
              )}
              <select
                data-testid="rekap-source-select"
                value={rekapSource}
                onChange={e => setRekapSource(e.target.value as 'daily' | 'session')}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="daily">Sumber: Harian Kelas</option>
                <option value="session">Sumber: Per Mapel / Jam</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="presensi-rekap-share-wa"
                onClick={sharePresensi}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <Share2 className="w-4 h-4" /> Bagikan
              </button>
              <button
                type="button"
                onClick={exportRekapCSV}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
              >
                <Download className="w-4 h-4" /> Ekspor CSV
              </button>
            </div>
          </div>
          {rekapScope !== 'month' && (
            <div className="text-[11px] font-semibold text-[#0D6A56] dark:text-teal-300 px-1">
              Periode aktif: {rekapPeriodLabel} · Sumber: {rekapSource === 'session' ? 'Presensi Per Mapel / Jam' : 'Presensi Harian Kelas'}
            </div>
          )}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 thin-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="p-2.5 text-left sticky left-0 bg-slate-50 dark:bg-slate-800">Nama Murid</th>
                  <th className="p-2 text-center">H</th>
                  <th className="p-2 text-center">T</th>
                  <th className="p-2 text-center">I</th>
                  <th className="p-2 text-center">S</th>
                  <th className="p-2 text-center">A</th>
                  <th className="p-2 text-center">Total</th>
                  <th className="p-2 text-center">%</th>
                  {rekapScope === 'month' && rekapSource === 'daily' && daysInMonth.map(d => (
                    <th key={d} className="p-1.5 text-center font-mono-num min-w-[26px] text-[10px]">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {getStudentsInClass(state, activeClassId).map(s => {
                  const sm = getStudentAttendanceSummary(
                    state,
                    activeClassId,
                    s.id,
                    rekapScope === 'month' ? month : undefined,
                    { source: rekapSource, monthPrefixes: rekapMonthPrefixes }
                  );
                  return (
                    <tr key={s.id}>
                      <td className="p-2.5 font-semibold sticky left-0 bg-white dark:bg-slate-900 whitespace-nowrap">
                        {s.name}
                      </td>
                      <td className="p-2 text-center font-mono-num text-emerald-700 dark:text-emerald-400 font-bold">{sm.H}</td>
                      <td className="p-2 text-center font-mono-num text-amber-600">{sm.T}</td>
                      <td className="p-2 text-center font-mono-num text-sky-600">{sm.I}</td>
                      <td className="p-2 text-center font-mono-num text-purple-600">{sm.S}</td>
                      <td className="p-2 text-center font-mono-num text-rose-600 font-bold">{sm.A}</td>
                      <td className="p-2 text-center font-mono-num text-slate-600 dark:text-slate-300">{sm.total}</td>
                      <td className="p-2 text-center font-mono-num font-bold">{sm.pctHadir}%</td>
                      {rekapScope === 'month' && rekapSource === 'daily' && daysInMonth.map(d => {
                        const iso = `${month}-${String(d).padStart(2, '0')}`;
                        const st = state.attendance[iso]?.[activeClassId]?.[s.id]?.status || '';
                        return (
                          <td
                            key={d}
                            className={`p-1 text-center font-mono-num text-[10px] font-bold ${
                              st === 'A'
                                ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/30'
                                : st === 'S'
                                ? 'text-purple-600'
                                : st === 'I'
                                ? 'text-sky-600'
                                : st === 'T'
                                ? 'text-amber-600'
                                : st === 'H'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-300'
                            }`}
                          >
                            {st || '·'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Data Murid Tab */}
      {tab === 'murid' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari nama atau NISN..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50">
                <Upload className="w-4 h-4 text-[#0A6C4F]" /> Impor CSV
                <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportCSV} />
              </label>
              <button
                type="button"
                data-testid="presensi-murid-share-wa"
                onClick={sharePresensi}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <Share2 className="w-4 h-4" /> Bagikan
              </button>
              <button
                type="button"
                onClick={openAddStudent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
              >
                <UserPlus className="w-4 h-4" /> Tambah Murid
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            {students.map(st => {
              const pts = getStudentBehaviorTotal(state, st.id);
              const wa = normalizeWA(st.wa);
              return (
                <div
                  key={st.id}
                  className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3"
                >
                  <div className="w-10 h-10 rounded-full bg-[#E6F4EF] dark:bg-emerald-950 text-[#0A6C4F] dark:text-emerald-300 font-bold text-sm flex items-center justify-center shrink-0">
                    {st.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setDetailStudent(st)}
                        className="font-bold text-sm hover:text-[#0A6C4F] truncate block text-left"
                      >
                        {st.name}
                      </button>
                      {st.status === 'Tidak Aktif' && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold shrink-0">
                          Tidak Aktif
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      NISN {st.nisn || '-'} · {st.gender} · Wali: {st.parent || '-'}
                    </div>
                    <div className="text-[11px] font-semibold mt-0.5 text-slate-600 dark:text-slate-300">
                      Saldo Poin: <span className={pts >= 0 ? 'text-emerald-600' : 'text-rose-600'}>{pts >= 0 ? `+${pts}` : pts}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 no-print">
                    {wa && (
                      <a
                        href={`https://wa.me/${wa}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                        title="Chat WhatsApp Wali"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditStudent(st)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Edit murid"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteStudent(st)}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Hapus murid"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <PrintSignature school={activeSchool} profile={state.profile} />

      {/* Add/Edit Student Modal */}
      <Modal
        open={studentModal.open}
        title={studentModal.editing ? 'Edit Data Murid' : 'Tambah Murid Baru'}
        subtitle={`${activeSchool?.name || ''} · ${activeClass?.name || ''}`}
        onClose={() => setStudentModal({ open: false })}
        footer={
          <>
            <button
              type="button"
              onClick={() => setStudentModal({ open: false })}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={saveStudent}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Simpan
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold mb-1">Nama Lengkap *</label>
            <input
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">NISN</label>
              <input
                value={form.nisn}
                onChange={e => setForm({ ...form, nisn: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Jenis Kelamin</label>
              <select
                value={form.gender}
                onChange={e => setForm({ ...form, gender: e.target.value as 'L' | 'P' })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="L">Laki-laki (L)</option>
                <option value="P">Perempuan (P)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Wali / Ortu</label>
              <input
                value={form.parent}
                onChange={e => setForm({ ...form, parent: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">No. WhatsApp Wali</label>
              <input
                value={form.wa}
                onChange={e => setForm({ ...form, wa: e.target.value })}
                placeholder="0812..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Kelas (Pindah Kelas)</label>
              <select
                data-testid="student-form-class"
                value={form.classId || activeClassId}
                onChange={e => setForm({ ...form, classId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {state.classes.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status Murid</label>
              <select
                data-testid="student-form-status"
                value={form.status}
                onChange={e => setForm({ ...form, status: e.target.value as 'Aktif' | 'Tidak Aktif' })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Aktif">Aktif</option>
                <option value="Tidak Aktif">Tidak Aktif</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">NIK</label>
              <input
                data-testid="student-form-nik"
                value={form.nik}
                onChange={e => setForm({ ...form, nik: e.target.value })}
                placeholder="16 digit NIK"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tempat Lahir</label>
              <input
                data-testid="student-form-birthplace"
                value={form.tempatLahir}
                onChange={e => setForm({ ...form, tempatLahir: e.target.value })}
                placeholder="Kota/desa"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Tanggal Lahir</label>
            <input
              type="date"
              data-testid="student-form-birthdate"
              value={form.tanggalLahir}
              onChange={e => setForm({ ...form, tanggalLahir: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmDeleteStudent)}
        title="Hapus Data Murid?"
        size="sm"
        onClose={() => setConfirmDeleteStudent(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmDeleteStudent(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              data-testid="confirm-delete-student-btn"
              onClick={confirmDelete}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
            >
              Ya, Hapus
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Murid <strong>{confirmDeleteStudent?.name}</strong> beserta riwayat nilai, poin perilaku, dan catatan kasus/BK miliknya akan dihapus permanen.
        </p>
      </Modal>

      {/* Unified Student Profile Modal */}
      <Modal
        open={Boolean(detailStudent)}
        title={detailStudent?.name || ''}
        subtitle={`NISN ${detailStudent?.nisn || '-'} · ${activeClass?.name || ''} · ${activeSchool?.name || ''}`}
        onClose={() => setDetailStudent(null)}
        footer={
          detailStudent ? (
            <button
              type="button"
              data-testid="btn-open-student-report"
              onClick={() => {
                const sid = detailStudent.id;
                setDetailStudent(null);
                setReportStudentId(sid);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold hover:bg-[#085c43]"
            >
              <FileText className="w-4 h-4" /> Laporan Individual A4 / PDF
            </button>
          ) : undefined
        }
      >
        {detailStudent && (() => {
          const sum = getStudentAttendanceSummary(state, detailStudent.classId, detailStudent.id);
          const pts = getStudentBehaviorTotal(state, detailStudent.id);
          const stCases = state.cases.filter(c => c.studentId === detailStudent.id);
          const locked = state.settings.lockKasus && !kasusUnlocked;
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                  <div className="text-lg font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-300">{sum.pctHadir}%</div>
                  <div className="text-[11px] text-slate-500">Kehadiran</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                  <div className={`text-lg font-extrabold font-mono-num ${pts >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {pts >= 0 ? `+${pts}` : pts}
                  </div>
                  <div className="text-[11px] text-slate-500">Saldo Poin</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <div className="text-lg font-extrabold font-mono-num">{stCases.length}</div>
                  <div className="text-[11px] text-slate-500">Catatan BK</div>
                </div>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                {detailStudent.status && (
                  <div>
                    <strong>Status:</strong>{' '}
                    <span className={detailStudent.status === 'Tidak Aktif' ? 'text-rose-600 font-bold' : 'text-emerald-600 font-semibold'}>
                      {detailStudent.status}
                    </span>
                  </div>
                )}
                {detailStudent.nik && (
                  <div><strong>NIK:</strong> <span className="font-mono-num">{detailStudent.nik}</span></div>
                )}
                {(detailStudent.tempatLahir || detailStudent.tanggalLahir) && (
                  <div><strong>TTL:</strong> {detailStudent.tempatLahir || '-'}{detailStudent.tanggalLahir ? `, ${detailStudent.tanggalLahir}` : ''}</div>
                )}
                <div><strong>Wali / Ortu:</strong> {detailStudent.parent || '-'}</div>
                <div><strong>No. WA:</strong> {detailStudent.wa || '-'}</div>
                <div><strong>Rekap Presensi:</strong> H:{sum.H} · T:{sum.T} · I:{sum.I} · S:{sum.S} · A:{sum.A}</div>
              </div>
              <div>
                <div className="font-bold mb-1.5">Catatan Kasus / Prestasi</div>
                {locked ? (
                  <p className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500">
                    Detail Kasus/BK terkunci PIN privasi. Buka kunci di menu Kasus & BK untuk melihat.
                  </p>
                ) : stCases.length === 0 ? (
                  <p className="text-slate-500">Belum ada catatan kasus atau prestasi.</p>
                ) : (
                  <div className="space-y-1.5">
                    {stCases.map(c => (
                      <div key={c.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                        <div className="font-bold">{c.type}: {c.title}</div>
                        <div className="text-slate-500">{c.date} · {c.status}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      <StudentReportModal
        open={Boolean(reportStudentId)}
        studentId={reportStudentId}
        state={state}
        kasusUnlocked={kasusUnlocked}
        onClose={() => setReportStudentId(null)}
        toast={toast}
      />
    </div>
  );
}

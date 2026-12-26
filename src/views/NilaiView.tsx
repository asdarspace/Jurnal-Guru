import { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Link2,
  Plus,
  Printer,
  Share2,
  SlidersHorizontal,
  Trash2,
  Upload
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PrintHeader, PrintSignature } from '../components/PrintHeader';
import { StudentReportModal } from '../components/StudentReportModal';
import { ASSESSMENT_TYPES } from '../constants';
import {
  buildGradeDistribution,
  buildLegerKelas,
  buildLegerMapel,
  getClassesForSchool,
  getKktpForSubject,
  getKktpForTp,
  getSchoolForClass,
  getSubjectsForClass,
  getTpsForMapel,
  getWeightsForKey,
  makeBehaviorLinkKey,
  parseGradesCSV
} from '../domain/calculations';
import { clampScore, csvCell, downloadTextFile, getTodayISO, uid } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { ViewProps } from './viewTypes';

type NilaiTab = 'input' | 'leger-mapel' | 'leger-kelas' | 'deskripsi';

export function NilaiView({ state, updateState, navigate, toast, kasusUnlocked, openShare }: ViewProps) {
  const [tab, setTab] = useState<NilaiTab>('input');
  const [addModal, setAddModal] = useState(false);
  const [weightModal, setWeightModal] = useState(false);
  const [importModal, setImportModal] = useState(false);
  const [importTargetAsmtId, setImportTargetAsmtId] = useState('');
  const [reportStudentId, setReportStudentId] = useState<string | null>(null);
  const [legerMonth, setLegerMonth] = useState('');

  // New assessment form
  const [asName, setAsName] = useState('');
  const [asType, setAsType] = useState(ASSESSMENT_TYPES[0]);
  const [asCustomType, setAsCustomType] = useState('');
  const [asDate, setAsDate] = useState(getTodayISO());
  const [asMax, setAsMax] = useState(100);
  const [asTp, setAsTp] = useState('');
  const [asTpId, setAsTpId] = useState('');

  const classes = getClassesForSchool(state, state.activeSchoolId);
  const activeClassId = classes.some(c => c.id === state.activeClassId)
    ? state.activeClassId
    : classes[0]?.id || state.classes[0]?.id;
  const activeClass = state.classes.find(c => c.id === activeClassId);
  const activeSchool = getSchoolForClass(state, activeClassId);

  const classSubjects = getSubjectsForClass(state, activeClassId);
  const activeMapel = classSubjects.includes(state.activeMapel)
    ? state.activeMapel
    : classSubjects[0] || '';
  const activeMapelKktp = getKktpForSubject(state, activeMapel);

  const legerMapel = useMemo(
    () => buildLegerMapel(state, activeClassId, activeMapel),
    [state, activeClassId, activeMapel]
  );

  const legerKelas = useMemo(
    () => buildLegerKelas(state, activeClassId, legerMonth || undefined),
    [state, activeClassId, legerMonth]
  );

  const gradeDist = useMemo(
    () => buildGradeDistribution(legerMapel.rows),
    [legerMapel.rows]
  );

  const remedialRows = useMemo(
    () =>
      legerMapel.rows
        .filter(r => r.finalScore !== null && !r.tuntas)
        .sort((a, b) => (a.finalScore ?? 0) - (b.finalScore ?? 0)),
    [legerMapel.rows]
  );

  const linkCfg = state.behaviorGradeLinks[makeBehaviorLinkKey(activeClassId, activeMapel)];
  const currentWeights = getWeightsForKey(state, activeClassId, activeMapel);
  const [draftWeights, setDraftWeights] = useState<Record<string, number>>(currentWeights);

  const setGrade = (studentId: string, assessmentId: string, rawVal: string, maxScore: number) => {
    const val = rawVal === '' ? '' : clampScore(rawVal, maxScore, 0);
    updateState(prev => ({
      ...prev,
      grades: {
        ...prev.grades,
        [studentId]: {
          ...(prev.grades[studentId] || {}),
          [assessmentId]: val
        }
      }
    }));
  };

  const handleAddAssessment = () => {
    const finalType = asType === '__custom__' ? asCustomType.trim() : asType;
    if (!asName.trim() || !finalType) {
      toast('Nama dan jenis penilaian wajib diisi', 'warn');
      return;
    }
    updateState(prev => ({
      ...prev,
      customTypes:
        asType === '__custom__' && !prev.customTypes.includes(finalType)
          ? [...prev.customTypes, finalType]
          : prev.customTypes,
      assessments: [
        ...prev.assessments,
        {
          id: uid('as'),
          classId: activeClassId,
          mapel: activeMapel,
          name: asName.trim(),
          type: finalType,
          date: asDate,
          maxScore: Number(asMax) || 100,
          tp: asTp.trim(),
          tpId: asTpId || undefined,
          updatedAt: new Date().toISOString()
        }
      ]
    }));
    setAddModal(false);
    setAsName('');
    setAsCustomType('');
    setAsTp('');
    setAsTpId('');
    toast('Kolom penilaian ditambahkan');
  };

  const deleteAssessment = (id: string) => {
    updateState(prev => {
      const nextGrades = { ...prev.grades };
      for (const sid of Object.keys(nextGrades)) {
        if (nextGrades[sid]?.[id] !== undefined) {
          nextGrades[sid] = { ...nextGrades[sid] };
          delete nextGrades[sid][id];
        }
      }
      // Disable any behavior link pointing to this column
      const nextLinks = { ...prev.behaviorGradeLinks };
      for (const [k, cfg] of Object.entries(nextLinks)) {
        if (cfg.assessmentId === id) {
          nextLinks[k] = { ...cfg, enabled: false, assessmentId: '' };
        }
      }
      return {
        ...prev,
        assessments: prev.assessments.filter(a => a.id !== id),
        grades: nextGrades,
        behaviorGradeLinks: nextLinks
      };
    });
    toast('Kolom penilaian dihapus', 'info');
  };

  const saveWeights = () => {
    const key = `${activeClassId}__${activeMapel}`;
    updateState(prev => ({
      ...prev,
      catWeightsByKey: {
        ...prev.catWeightsByKey,
        [key]: { ...draftWeights }
      }
    }));
    setWeightModal(false);
    toast('Bobot penilaian disimpan');
  };

  const exportLegerMapelCSV = () => {
    const cols = [
      'Rank',
      'NISN',
      'Nama Murid',
      ...legerMapel.assessments.map(a => `${a.name} (${a.type})`),
      'Nilai Akhir',
      'Predikat',
      'Status',
      'Poin Perilaku',
      'Deskripsi Rapor'
    ];
    const lines = [cols.map(csvCell).join(',')];
    for (const r of legerMapel.rows) {
      lines.push(
        [
          r.rank ?? '-',
          r.student.nisn,
          r.student.name,
          ...legerMapel.assessments.map(a => r.scoresByAssessment[a.id] ?? ''),
          r.finalScore ?? '',
          r.predikat,
          r.tuntas ? 'Tuntas' : 'Belum',
          r.behaviorPoints,
          r.description
        ]
          .map(csvCell)
          .join(',')
      );
    }
    downloadTextFile(
      `leger-mapel-${activeClassId}-${activeMapel.replace(/\s+/g, '_')}.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8'
    );
    toast('Leger per Mapel (CSV) diunduh');
  };

  const exportRdmCSV = () => {
    const cols = ['NISN', 'Nama Murid', 'Nilai Akhir', 'Predikat', 'Deskripsi'];
    const lines = [cols.map(csvCell).join(',')];
    for (const r of legerMapel.rows) {
      const desc = state.customDesc[`${activeClassId}__${activeMapel}__${r.student.id}`] ?? r.description;
      lines.push(
        [r.student.nisn, r.student.name, r.finalScore ?? '', r.predikat, desc]
          .map(csvCell)
          .join(',')
      );
    }
    downloadTextFile(
      `rdm-${activeClassId}-${activeMapel.replace(/\s+/g, '_')}.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8'
    );
    toast('Format CSV RDM berhasil diunduh');
  };

  const downloadGradeTemplateCSV = () => {
    const lines = ['NISN,Nama Murid,Nilai'];
    for (const r of legerMapel.rows) {
      lines.push([r.student.nisn, r.student.name, ''].map(csvCell).join(','));
    }
    downloadTextFile(
      `template-nilai-${activeClassId}-${activeMapel.replace(/\s+/g, '_')}.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8'
    );
    toast('Template CSV nilai diunduh');
  };

  const handleImportGradesCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetId = importTargetAsmtId || legerMapel.assessments[0]?.id;
    const target = legerMapel.assessments.find(a => a.id === targetId);
    if (!target) {
      toast('Pilih kolom penilaian tujuan terlebih dahulu', 'warn');
      return;
    }
    const text = await file.text();
    const students = legerMapel.rows.map(r => r.student);
    const { matched, unmatched } = parseGradesCSV(text, students, target.maxScore);
    const count = Object.keys(matched).length;
    if (count === 0) {
      toast('Tidak ada nilai murid yang cocok ditemukan di CSV', 'warn');
      return;
    }
    updateState(prev => {
      const nextGrades = { ...prev.grades };
      for (const [sid, val] of Object.entries(matched)) {
        nextGrades[sid] = { ...(nextGrades[sid] || {}), [target.id]: val };
      }
      return { ...prev, grades: nextGrades };
    });
    setImportModal(false);
    toast(
      unmatched.length > 0
        ? `${count} nilai diimpor ke "${target.name}" (${unmatched.length} baris tidak cocok)`
        : `${count} nilai berhasil diimpor ke "${target.name}"`
    );
  };

  const exportLegerKelasCSV = () => {
    const cols = [
      'Rank',
      'NISN',
      'Nama Murid',
      ...legerKelas.subjects,
      'Jumlah Nilai',
      'Rata-rata',
      'Predikat',
      'Hadir',
      'Telat',
      'Izin',
      'Sakit',
      'Alfa',
      'Saldo Poin'
    ];
    const lines = [cols.map(csvCell).join(',')];
    for (const r of legerKelas.rows) {
      lines.push(
        [
          r.rank ?? '-',
          r.student.nisn,
          r.student.name,
          ...legerKelas.subjects.map(m => r.scoresBySubject[m] ?? ''),
          r.totalScore,
          r.averageScore ?? '',
          r.predikat,
          r.attendance.H,
          r.attendance.T,
          r.attendance.I,
          r.attendance.S,
          r.attendance.A,
          r.behaviorPoints
        ]
          .map(csvCell)
          .join(',')
      );
    }
    downloadTextFile(
      `leger-kelas-${activeClassId}.csv`,
      lines.join('\n'),
      'text/csv;charset=utf-8'
    );
    toast('Leger per Kelas (CSV) diunduh');
  };

  const shareNilai = () => {
    const subjKktp = getKktpForSubject(state, activeMapel);
    const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
      const targetClasses = state.classes.filter(c => {
        if (sel.schoolIds.length > 0 && !sel.schoolIds.includes(c.schoolId)) return false;
        if (sel.classIds.length > 0 && !sel.classIds.includes(c.id)) return false;
        if (sel.scopeLevel === 'kelas' || sel.scopeLevel === 'murid') return sel.classIds.length ? sel.classIds.includes(c.id) : c.id === activeClassId;
        return sel.schoolIds.length > 0 ? true : c.id === activeClassId;
      });
      const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSchool;

      if (tab === 'leger-kelas') {
        const subjUnion = sel.subjects.length > 0 ? sel.subjects : legerKelas.subjects;
        const rows: (string | number)[][] = [];
        for (const cls of targetClasses) {
          const lk = buildLegerKelas(state, cls.id, legerMonth || undefined);
          const sorted = [...lk.rows]
            .filter(r => sel.studentIds.length === 0 || sel.studentIds.includes(r.student.id))
            .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
          for (const r of sorted) {
            rows.push([
              r.rank ?? '-',
              cls.name,
              r.student.name,
              ...subjUnion.map(m => r.scoresBySubject[m] ?? '-'),
              r.gradedSubjectCount > 0 ? r.totalScore : '-',
              r.averageScore ?? '-',
              `${r.attendance.H + r.attendance.T}/${r.attendance.I}/${r.attendance.S}/${r.attendance.A}`,
              r.behaviorPoints >= 0 ? `+${r.behaviorPoints}` : r.behaviorPoints
            ]);
          }
        }
        return {
          title: `Leger Nilai — ${targetClasses.length === 1 ? targetClasses[0].name : `${targetClasses.length} Kelas`}`,
          subtitle: `Semester ${state.profile.semester} · Tahun Ajaran ${state.profile.tahunAjaran}`,
          school: targetSch,
          profile: state.profile,
          meta: [
            { label: 'Cakupan', value: sel.scopeLevel === 'murid' ? 'Per Murid' : sel.scopeLevel === 'sekolah' ? 'Per Sekolah' : 'Per Kelas' },
            { label: 'Jumlah Baris', value: `${rows.length} murid` }
          ],
          columns: ['Rank', 'Kelas', 'Nama Murid', ...subjUnion, 'Jml', 'Rata-rata', 'H/I/S/A', 'Poin'],
          rows,
          fileBaseName: `leger-kelas-${activeClassId}`,
          whatsappIntro: `Berikut leger nilai resmi (${rows.length} murid, Tahun Ajaran ${state.profile.tahunAjaran}).`,
          includeSignatures: true
        };
      }

      const targetMapel = sel.subjects.length === 1 ? sel.subjects[0] : activeMapel;
      const effKktp = getKktpForSubject(state, targetMapel);
      const clsForMapel = targetClasses[0] || activeClass || state.classes[0];
      const lm = buildLegerMapel(state, clsForMapel.id, targetMapel);
      const filteredAsmts = lm.assessments.filter(a => {
        if (sel.themes.length > 0 && !sel.themes.includes(a.type) && !sel.themes.includes(a.tp || '')) return false;
        if (sel.itemIds.length > 0 && !sel.itemIds.includes(a.id)) return false;
        return true;
      });
      const asmtCols = filteredAsmts.length > 0 ? filteredAsmts : lm.assessments;
      const rows = [...lm.rows]
        .filter(r => sel.studentIds.length === 0 || sel.studentIds.includes(r.student.id))
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
        .map(r => [
          r.rank ?? '-',
          r.student.nisn || '-',
          r.student.name,
          ...asmtCols.map(a => r.scoresByAssessment[a.id] ?? '-'),
          r.finalScore ?? '-',
          r.predikat,
          r.finalScore === null ? '-' : r.tuntas ? 'Tuntas' : 'Remedial'
        ]);
      return {
        title: `Leger Nilai ${targetMapel}`,
        subtitle: `${clsForMapel.name} · KKTP ${effKktp} · Semester ${state.profile.semester} · TA ${state.profile.tahunAjaran}`,
        school: targetSch,
        profile: state.profile,
        meta: [
          { label: 'Mata Pelajaran', value: targetMapel },
          { label: 'Kelas', value: clsForMapel.name },
          { label: 'KKTP Mapel', value: String(effKktp) },
          { label: 'Jumlah Murid', value: String(rows.length) }
        ],
        columns: ['Rank', 'NISN', 'Nama Murid', ...asmtCols.map(a => a.name), 'NA', 'Pred', 'Status'],
        rows,
        fileBaseName: `leger-${clsForMapel.id}-${targetMapel}`,
        whatsappIntro: `Berikut leger nilai resmi ${targetMapel} kelas ${clsForMapel.name} (KKTP ${effKktp}).`,
        includeSignatures: true
      };
    };

    const classStudents = legerMapel.rows.map(r => r.student);
    const themesSet = Array.from(new Set(legerMapel.assessments.flatMap(a => [a.type, a.tp].filter(Boolean))));
    openShare({
      ...buildDoc({ scopeLevel: 'kelas', schoolIds: [], classIds: [activeClassId], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
      scopeConfig: {
        allowModes: ['kelas', 'murid', 'sekolah'],
        defaultMode: 'kelas',
        schools: state.schools.map(s => ({ id: s.id, label: s.name })),
        classes: state.classes.map(c => ({ id: c.id, label: c.name })),
        defaultClassIds: [activeClassId],
        students: classStudents.map(s => ({ id: s.id, label: s.name, sub: s.nisn })),
        subjects: getSubjectsForClass(state, activeClassId).map(m => ({ id: m, label: m, sub: `KKTP ${getKktpForSubject(state, m)}` })),
        themesLabel: 'Per Jenis / Tema Penilaian',
        themes: themesSet.map(t => ({ id: t, label: t })),
        itemsLabel: 'Per Satuan Kolom Penilaian',
        items: legerMapel.assessments.map(a => ({ id: a.id, label: a.name, sub: `KKTP ${getKktpForTp(state, a.tpId, a.mapel)}` }))
      },
      dynamicBuilder: buildDoc
    });
    void subjKktp;
  };

  const allTypes = [...ASSESSMENT_TYPES, ...state.customTypes];

  return (
    <div className="space-y-4">
      <PrintHeader
        school={activeSchool}
        profile={state.profile}
        title={
          tab === 'leger-kelas'
            ? `Leger Nilai per Kelas — ${activeClass?.name || activeClassId}`
            : tab === 'leger-mapel'
            ? `Leger Nilai per Mapel — ${activeMapel} (${activeClass?.name || activeClassId})`
            : `Buku Nilai — ${activeMapel} (${activeClass?.name || activeClassId})`
        }
        subtitle={
          tab === 'leger-kelas'
            ? `KKTP Sesuai Mapel/TP · Semester ${state.profile.semester} TA ${state.profile.tahunAjaran}`
            : `KKTP ${activeMapel}: ${activeMapelKktp} · Semester ${state.profile.semester} TA ${state.profile.tahunAjaran}`
        }
      />

      {/* Filter Header */}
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
            className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="ALL">Semua Sekolah</option>
            {state.schools.map(s => (
              <option key={s.id} value={s.id}>{s.level} · {s.name}</option>
            ))}
          </select>

          <select
            value={activeClassId}
            onChange={e => updateState(prev => ({ ...prev, activeClassId: e.target.value }))}
            className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          {tab !== 'leger-kelas' && classSubjects.length > 0 && (
            <select
              value={activeMapel}
              onChange={e => updateState(prev => ({ ...prev, activeMapel: e.target.value }))}
              className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
            >
              {classSubjects.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
        </div>

        <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {[
            { id: 'input', label: 'Buku Nilai' },
            { id: 'leger-mapel', label: 'Leger Mapel' },
            { id: 'leger-kelas', label: 'Leger Kelas' },
            { id: 'deskripsi', label: 'Deskripsi' }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              data-testid={`tab-nilai-${t.id}`}
              onClick={() => setTab(t.id as NilaiTab)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                tab === t.id ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Behavior Link Indicator */}
      {tab !== 'leger-kelas' && linkCfg?.enabled && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs no-print">
          <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
            <Link2 className="w-4 h-4 shrink-0" />
            <span>
              Kolom <strong>{linkCfg.columnName}</strong> terhubung otomatis ke <strong>Poin Perilaku</strong>{' '}
              (dasar {linkCfg.baseScore} + poin × {linkCfg.pointScale}, rentang {linkCfg.minScore}–{linkCfg.maxScore}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('poin')}
            className="font-bold text-[#0A6C4F] dark:text-emerald-300 hover:underline shrink-0"
          >
            Atur
          </button>
        </div>
      )}

      {/* Empty Mapel Guard */}
      {tab !== 'leger-kelas' && classSubjects.length === 0 && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5 text-xs">
          <p className="font-bold text-sm text-slate-800 dark:text-slate-100">
            Belum ada mata pelajaran aktif di {activeClass?.name || 'kelas ini'}
          </p>
          <p className="text-slate-500 max-w-md mx-auto">
            Pilih atau tambahkan mata pelajaran terlebih dahulu melalui menu Profil agar Buku Nilai, Leger Mapel, dan Deskripsi otomatis tersedia.
          </p>
          <button
            type="button"
            onClick={() => navigate('profil')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold"
          >
            Atur Mapel di Profil
          </button>
        </div>
      )}

      {/* TAB 1: BUKU NILAI INLINE */}
      {tab === 'input' && classSubjects.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Kolom Penilaian
              </button>
              <button
                type="button"
                onClick={() => { setDraftWeights(currentWeights); setWeightModal(true); }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <SlidersHorizontal className="w-4 h-4" /> Bobot
              </button>
              <button
                type="button"
                data-testid="open-import-grades"
                onClick={() => {
                  setImportTargetAsmtId(legerMapel.assessments.find(a => !a.isBehaviorLinked)?.id || legerMapel.assessments[0]?.id || '');
                  setImportModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <Upload className="w-4 h-4 text-[#0A6C4F]" /> Impor Nilai CSV
              </button>
              <button
                type="button"
                data-testid="nilai-input-share-wa"
                onClick={shareNilai}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <Share2 className="w-4 h-4" /> Bagikan
              </button>
            </div>
            <div className="text-xs text-slate-500">
              KKTP: <strong data-testid="nilai-active-kktp" className="font-mono-num text-slate-800 dark:text-slate-100">{activeMapelKktp}</strong> ·{' '}
              Rata-rata: <strong className="font-mono-num text-[#0A6C4F] dark:text-emerald-400">{legerMapel.classAverage ?? '-'}</strong>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 thin-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="p-2.5 text-left sticky left-0 bg-slate-50 dark:bg-slate-800 z-10 min-w-[170px]">
                    Nama Murid
                  </th>
                  {legerMapel.assessments.map(a => (
                    <th key={a.id} className="p-2 text-center min-w-[105px] align-top">
                      <div className="font-bold leading-tight">
                        {a.name}
                        {a.isBehaviorLinked && <span className="ml-1 text-emerald-600" title="Terhubung Poin Perilaku">🔗</span>}
                      </div>
                      <div className="text-[10px] font-normal text-slate-500">{a.type}</div>
                      <button
                        type="button"
                        onClick={() => deleteAssessment(a.id)}
                        className="mt-1 text-[10px] text-rose-500 hover:underline no-print inline-flex items-center gap-0.5"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus
                      </button>
                    </th>
                  ))}
                  <th className="p-2.5 text-center bg-emerald-50/70 dark:bg-emerald-950/30 min-w-[70px]">NA</th>
                  <th className="p-2.5 text-center min-w-[54px]">Pred</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {legerMapel.rows.map(row => (
                  <tr key={row.student.id}>
                    <td className="p-2.5 font-semibold sticky left-0 bg-white dark:bg-slate-900 whitespace-nowrap">
                      {row.student.name}
                    </td>
                    {legerMapel.assessments.map(a => {
                      const rawVal = state.grades[row.student.id]?.[a.id] ?? '';
                      return (
                        <td key={a.id} className="p-1.5 text-center">
                          <input
                            type="number"
                            min={0}
                            max={a.maxScore}
                            value={rawVal}
                            disabled={Boolean(a.isBehaviorLinked && linkCfg?.enabled && linkCfg.assessmentId === a.id)}
                            onChange={e => setGrade(row.student.id, a.id, e.target.value, a.maxScore)}
                            className={`w-16 px-2 py-1.5 text-center font-mono-num rounded-lg border text-xs ${
                              a.isBehaviorLinked
                                ? 'bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 font-bold text-[#0A6C4F] dark:text-emerald-300'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                            }`}
                          />
                        </td>
                      );
                    })}
                    <td
                      className={`p-2 text-center font-mono-num font-bold bg-emerald-50/40 dark:bg-emerald-950/20 ${
                        row.finalScore !== null && !row.tuntas
                          ? 'text-rose-600'
                          : 'text-[#0A6C4F] dark:text-emerald-400'
                      }`}
                    >
                      {row.finalScore ?? '-'}
                    </td>
                    <td className="p-2 text-center font-bold">{row.predikat}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {legerMapel.assessments.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada kolom penilaian untuk {activeMapel}. Klik <strong>+ Kolom Penilaian</strong> untuk memulai.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LEGER NILAI PER MAPEL (Improvement #6) */}
      {tab === 'leger-mapel' && classSubjects.length > 0 && (
        <div className="space-y-3 print-landscape">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Rata-rata Kelas</div>
              <div className="text-xl font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-400">{legerMapel.classAverage ?? '-'}</div>
            </div>
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Nilai Tertinggi</div>
              <div className="text-xl font-extrabold font-mono-num">{legerMapel.highest ?? '-'}</div>
            </div>
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Nilai Terendah</div>
              <div className="text-xl font-extrabold font-mono-num">{legerMapel.lowest ?? '-'}</div>
            </div>
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Ketuntasan (≥ {activeMapelKktp})</div>
              <div className="text-xl font-extrabold font-mono-num">
                {legerMapel.tuntasCount}/{legerMapel.totalGraded}
              </div>
            </div>
          </div>

          {/* Distribusi Predikat & Daftar Remedial */}
          <div
            data-testid="grade-dist-card"
            className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-100">Distribusi Predikat</span>
                <span className="font-mono-num font-semibold text-[#0A6C4F] dark:text-emerald-400">
                  Ketuntasan {gradeDist.tuntasPct}%
                </span>
              </div>
              {(
                [
                  { key: 'A', label: 'A (Sangat Baik)', color: 'bg-[#0A6C4F]' },
                  { key: 'B', label: 'B (Baik)', color: 'bg-sky-600' },
                  { key: 'C', label: 'C (Cukup)', color: 'bg-[#C9A227]' },
                  { key: 'D', label: 'D (Perlu Bimbingan)', color: 'bg-rose-500' }
                ] as const
              ).map(item => {
                const count = gradeDist.counts[item.key];
                const graded = gradeDist.tuntasCount + gradeDist.remedialCount;
                const pct = graded > 0 ? Math.round((count / graded) * 100) : 0;
                return (
                  <div key={item.key} className="space-y-0.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">{item.label}</span>
                      <span className="font-mono-num text-slate-700 dark:text-slate-200 font-semibold">
                        {count} murid ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.color} transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {gradeDist.counts.ungraded > 0 && (
                <div className="text-[11px] text-slate-400 pt-0.5">
                  Belum dinilai: <span className="font-mono-num font-semibold">{gradeDist.counts.ungraded}</span> murid
                </div>
              )}
            </div>

            <div className="space-y-2 md:border-l md:border-slate-100 dark:md:border-slate-800 md:pl-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Murid Perlu Remedial (&lt; {activeMapelKktp})
                </span>
                <span
                  className={`font-mono-num font-bold ${
                    remedialRows.length > 0 ? 'text-rose-600' : 'text-[#0A6C4F] dark:text-emerald-400'
                  }`}
                >
                  {remedialRows.length}
                </span>
              </div>
              {remedialRows.length === 0 ? (
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-200">
                  Seluruh murid yang dinilai telah mencapai KKTP.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto thin-scroll pr-1">
                  {remedialRows.map(r => (
                    <div
                      key={r.student.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setReportStudentId(r.student.id)}
                        className="font-semibold text-slate-800 dark:text-slate-100 hover:text-rose-700 dark:hover:text-rose-300 hover:underline text-left truncate"
                      >
                        {r.student.name}
                      </button>
                      <span className="font-mono-num font-bold text-rose-600 shrink-0">
                        {r.finalScore} (kurang {Math.max(0, Number((activeMapelKktp - (r.finalScore ?? 0)).toFixed(1)))})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 no-print">
            <button
              type="button"
              data-testid="export-rdm-csv"
              onClick={exportRdmCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C9A227] text-slate-950 text-xs font-bold"
            >
              <FileSpreadsheet className="w-4 h-4" /> Ekspor CSV RDM
            </button>
            <button
              type="button"
              onClick={exportLegerMapelCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <Download className="w-4 h-4" /> Ekspor Leger Mapel (CSV)
            </button>
            <button
              type="button"
              data-testid="nilai-leger-mapel-share-wa"
              onClick={shareNilai}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              <Share2 className="w-4 h-4" /> Bagikan
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <Printer className="w-4 h-4" /> Cetak A4
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 thin-scroll">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="p-2 text-center w-12">Rank</th>
                  <th className="p-2 text-left">NISN</th>
                  <th className="p-2 text-left sticky left-0 bg-slate-50 dark:bg-slate-800 min-w-[160px]">Nama Murid</th>
                  {legerMapel.assessments.map(a => (
                    <th key={a.id} className="p-2 text-center min-w-[82px]">
                      <div>{a.name}</div>
                      <div className="text-[10px] font-normal text-slate-500">{a.type.split(' ')[0]}</div>
                    </th>
                  ))}
                  <th className="p-2 text-center bg-emerald-50 dark:bg-emerald-950/40">Nilai Akhir</th>
                  <th className="p-2 text-center">Pred</th>
                  <th className="p-2 text-center">Status</th>
                  <th className="p-2 text-center">Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...legerMapel.rows]
                  .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
                  .map(r => (
                    <tr key={r.student.id}>
                      <td className="p-2 text-center font-mono-num font-bold">
                        {r.rank === 1 ? '🥇 1' : r.rank === 2 ? '🥈 2' : r.rank === 3 ? '🥉 3' : r.rank ?? '-'}
                      </td>
                      <td className="p-2 font-mono-num text-slate-500">{r.student.nisn}</td>
                      <td className="p-2 font-semibold sticky left-0 bg-white dark:bg-slate-900 whitespace-nowrap">
                        {r.student.name}
                      </td>
                      {legerMapel.assessments.map(a => (
                        <td key={a.id} className="p-2 text-center font-mono-num">
                          {r.scoresByAssessment[a.id] ?? '-'}
                        </td>
                      ))}
                      <td className="p-2 text-center font-mono-num font-extrabold bg-emerald-50/40 dark:bg-emerald-950/20">
                        {r.finalScore ?? '-'}
                      </td>
                      <td className="p-2 text-center font-bold">{r.predikat}</td>
                      <td className={`p-2 text-center font-semibold ${r.tuntas ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {r.finalScore === null ? '-' : r.tuntas ? 'Tuntas' : 'Remedial'}
                      </td>
                      <td className={`p-2 text-center font-mono-num ${r.behaviorPoints >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {r.behaviorPoints >= 0 ? `+${r.behaviorPoints}` : r.behaviorPoints}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: LEGER NILAI PER KELAS (Improvement #6) */}
      {tab === 'leger-kelas' && (
        <div className="space-y-3 print-landscape">
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 text-xs">
              <FileSpreadsheet className="w-4 h-4 text-[#0A6C4F]" />
              <span>Filter bulan presensi (opsional):</span>
              <input
                type="month"
                value={legerMonth}
                onChange={e => setLegerMonth(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              {legerMonth && (
                <button type="button" onClick={() => setLegerMonth('')} className="text-rose-600 font-semibold">
                  Semua Bulan
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={exportLegerKelasCSV}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
              >
                <Download className="w-4 h-4" /> Ekspor Leger Kelas (CSV)
              </button>
              <button
                type="button"
                data-testid="nilai-leger-kelas-share-wa"
                onClick={shareNilai}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <Share2 className="w-4 h-4" /> Bagikan
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <Printer className="w-4 h-4" /> Cetak A4
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 thin-scroll">
            <table className="w-full text-[11px] sm:text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="px-1.5 py-2 text-center w-11">Rank</th>
                  <th className="px-2 py-2 text-left sticky left-0 bg-slate-50 dark:bg-slate-800 min-w-[150px]">Nama Murid</th>
                  {legerKelas.subjects.map(m => (
                    <th key={m} className="px-1.5 py-2 text-center min-w-[64px] leading-tight text-[11px]">
                      {m}
                    </th>
                  ))}
                  <th className="px-1.5 py-2 text-center bg-slate-100 dark:bg-slate-700/60 min-w-[54px]">Jml</th>
                  <th className="px-1.5 py-2 text-center bg-emerald-50 dark:bg-emerald-950/40 min-w-[56px]">Rata</th>
                  <th className="px-1.5 py-2 text-center min-w-[62px]">H/I/S/A</th>
                  <th className="px-1.5 py-2 text-center min-w-[46px]">Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...legerKelas.rows]
                  .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
                  .map(r => (
                    <tr key={r.student.id}>
                      <td className="p-2 text-center font-mono-num font-bold">
                        {r.rank === 1 ? '🥇 1' : r.rank === 2 ? '🥈 2' : r.rank === 3 ? '🥉 3' : r.rank ?? '-'}
                      </td>
                      <td className="p-2 font-semibold sticky left-0 bg-white dark:bg-slate-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setReportStudentId(r.student.id)}
                          className="hover:text-[#0A6C4F] dark:hover:text-emerald-400 hover:underline text-left"
                          title="Buka Laporan Individual A4 / PDF"
                        >
                          {r.student.name}
                        </button>
                      </td>
                      {legerKelas.subjects.map(m => {
                        const sc = r.scoresBySubject[m];
                        const mKktp = getKktpForSubject(state, m);
                        return (
                          <td
                            key={m}
                            className={`p-2 text-center font-mono-num ${
                              sc !== null && sc < mKktp ? 'text-rose-600 font-bold' : ''
                            }`}
                          >
                            {sc ?? '-'}
                          </td>
                        );
                      })}
                      <td className="p-2 text-center font-mono-num font-bold bg-slate-50/70 dark:bg-slate-800/40">
                        {r.gradedSubjectCount > 0 ? r.totalScore : '-'}
                      </td>
                      <td className="p-2 text-center font-mono-num font-extrabold text-[#0A6C4F] dark:text-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20">
                        {r.averageScore ?? '-'}
                      </td>
                      <td className="p-2 text-center font-mono-num text-[11px] whitespace-nowrap">
                        {r.attendance.H + r.attendance.T}/{r.attendance.I}/{r.attendance.S}/{r.attendance.A}
                      </td>
                      <td className={`p-2 text-center font-mono-num font-semibold ${r.behaviorPoints >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {r.behaviorPoints >= 0 ? `+${r.behaviorPoints}` : r.behaviorPoints}
                      </td>
                    </tr>
                  ))}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-slate-800 font-bold">
                <tr>
                  <td colSpan={2} className="p-2 text-right">Rata-rata Kelas:</td>
                  {legerKelas.subjects.map(m => (
                    <td key={m} className="p-2 text-center font-mono-num">
                      {legerKelas.subjectAverages[m] ?? '-'}
                    </td>
                  ))}
                  <td className="p-2 text-center">-</td>
                  <td className="p-2 text-center font-mono-num text-[#0A6C4F] dark:text-emerald-400">
                    {legerKelas.overallAverage ?? '-'}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DESKRIPSI RAPOR */}
      {tab === 'deskripsi' && classSubjects.length > 0 && (
        <div className="space-y-2.5">
          {legerMapel.rows.map(r => {
            const key = `${activeClassId}__${activeMapel}__${r.student.id}`;
            return (
              <div key={r.student.id} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-sm">{r.student.name}</div>
                  <div className="text-xs font-mono-num font-bold text-[#0A6C4F] dark:text-emerald-400">
                    NA: {r.finalScore ?? '-'} ({r.predikat})
                  </div>
                </div>
                <textarea
                  value={state.customDesc[key] ?? r.description}
                  onChange={e =>
                    updateState(prev => ({
                      ...prev,
                      customDesc: { ...prev.customDesc, [key]: e.target.value }
                    }))
                  }
                  rows={2}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs"
                />
              </div>
            );
          })}
        </div>
      )}

      <PrintSignature school={activeSchool} profile={state.profile} />

      {/* Add Assessment Modal */}
      <Modal
        open={addModal}
        title="Tambah Kolom Penilaian"
        subtitle={`${activeClass?.name || activeClassId} · ${activeMapel}`}
        onClose={() => setAddModal(false)}
        footer={
          <button
            type="button"
            onClick={handleAddAssessment}
            className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
          >
            Simpan Kolom
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Nama Penilaian *</label>
            <input
              value={asName}
              onChange={e => setAsName(e.target.value)}
              placeholder="Mis. PH 2 Bangun Datar"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Jenis Penilaian</label>
              <select
                value={asType}
                onChange={e => setAsType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {allTypes.map(t => <option key={t} value={t}>{t}</option>)}
                <option value="__custom__">+ Jenis Kustom Baru...</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Skor Maksimal</label>
              <input
                type="number"
                value={asMax}
                onChange={e => setAsMax(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
          </div>
          {asType === '__custom__' && (
            <div>
              <label className="block font-semibold mb-1">Nama Jenis Penilaian Kustom</label>
              <input
                value={asCustomType}
                onChange={e => setAsCustomType(e.target.value)}
                placeholder="Mis. Hafalan Surah Pendek"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          )}
          <div>
            <label className="block font-semibold mb-1">Tanggal</label>
            <input
              type="date"
              value={asDate}
              onChange={e => setAsDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Tautkan ke TP (CP, TP, &amp; ATP) — opsional</label>
            <select
              data-testid="select-assessment-tp"
              value={asTpId}
              onChange={e => {
                const id = e.target.value;
                setAsTpId(id);
                const found = (state.tps || []).find(t => t.id === id);
                if (found) setAsTp(found.desc);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">— Tanpa tautan TP (pakai KKTP Mapel: {getKktpForSubject(state, activeMapel)}) —</option>
              {getTpsForMapel(state, activeMapel, activeClassId).map(t => (
                <option key={t.id} value={t.id}>
                  {t.code} — {t.desc.slice(0, 55)} (KKTP {getKktpForTp(state, t.id, activeMapel)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Tujuan Pembelajaran (TP)</label>
            <input
              value={asTp}
              onChange={e => setAsTp(e.target.value)}
              placeholder="Untuk deskripsi rapor otomatis"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="text-[10.5px] text-[#0D6A56] dark:text-teal-300 font-semibold mt-1">
              KKTP berlaku: {getKktpForTp(state, asTpId || undefined, activeMapel)}{asTpId ? ' (mengikuti TP)' : ' (mengikuti Mapel)'}
            </div>
          </div>
        </div>
      </Modal>

      {/* Weight Settings Modal */}
      <Modal
        open={weightModal}
        title="Pengaturan Bobot Penilaian"
        subtitle={`${activeClass?.name || activeClassId} · ${activeMapel} (otomatis dinormalisasi jika total ≠ 100)`}
        onClose={() => setWeightModal(false)}
        footer={
          <button
            type="button"
            onClick={saveWeights}
            className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
          >
            Simpan Bobot
          </button>
        }
      >
        <div className="space-y-2 text-xs">
          {allTypes.filter(t => t !== 'Remedial').map(t => (
            <div key={t} className="flex items-center justify-between gap-3 py-1">
              <span className="font-medium">{t}</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draftWeights[t] ?? 0}
                  onChange={e => setDraftWeights({ ...draftWeights, [t]: Number(e.target.value) })}
                  className="w-20 px-2.5 py-1.5 text-center font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <span>%</span>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Bulk Grade CSV Import Modal */}
      <Modal
        open={importModal}
        title="Impor Nilai Massal dari CSV"
        subtitle={`${activeClass?.name || activeClassId} · ${activeMapel}`}
        onClose={() => setImportModal(false)}
      >
        <div className="space-y-4 text-xs">
          {legerMapel.assessments.length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
              Belum ada kolom penilaian untuk {activeMapel}. Silakan tambah kolom penilaian terlebih dahulu.
            </div>
          ) : (
            <>
              <div>
                <label className="block font-semibold mb-1">Kolom Penilaian Tujuan</label>
                <select
                  value={importTargetAsmtId}
                  onChange={e => setImportTargetAsmtId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {legerMapel.assessments.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.type}, maks {a.maxScore}){a.isBehaviorLinked ? ' [Poin Perilaku]' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-slate-500 leading-relaxed">
                CSV dicocokkan berdasarkan kolom <strong>NISN</strong> terlebih dahulu, lalu <strong>Nama Murid</strong>.
                Mendukung pemisah koma (<code>,</code>) maupun titik koma (<code>;</code>).
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadGradeTemplateCSV}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  <Download className="w-4 h-4 text-[#0A6C4F]" /> Unduh Template CSV
                </button>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold">
                  <Upload className="w-4 h-4" /> Pilih File CSV Nilai
                  <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportGradesCSV} />
                </label>
              </div>
            </>
          )}
        </div>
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

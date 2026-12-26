import { useState } from 'react';
import {
  Award,
  Download,
  Link2,
  Plus,
  RefreshCw,
  Trash2,
  MessageCircle,
  Share2,
  Users
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { ASSESSMENT_TYPES } from '../constants';
import {
  computeBehaviorLinkedScore,
  getClassesForSchool,
  getSchoolForClass,
  getStudentBehaviorTotal,
  getStudentsInClass,
  getSubjectsForClass,
  makeBehaviorLinkKey,
  syncBehaviorPointsToGrades
} from '../domain/calculations';
import { csvCell, downloadTextFile, getTodayISO, normalizeWA, uid } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { ViewProps } from './viewTypes';

/**
 * PoinView (Improvement #2):
 * Includes opt-in automatic synchronization of behavior points to a chosen/created Buku Nilai column
 * with configurable base score, scale, and min/max clamping so academic grades stay fair.
 */
export function PoinView({ state, updateState, navigate, toast, openShare }: ViewProps) {
  const [tab, setTab] = useState<'ranking' | 'log' | 'jenis' | 'sync'>('ranking');
  const [bulkModal, setBulkModal] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedTypeId, setSelectedTypeId] = useState(state.pointTypes[0]?.id || '');
  const [note, setNote] = useState('');

  // New point type
  const [ptName, setPtName] = useState('');
  const [ptKind, setPtKind] = useState<'pos' | 'neg'>('pos');
  const [ptVal, setPtVal] = useState(5);

  // History filter
  const [logSearch, setLogSearch] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | 'pos' | 'neg'>('all');

  const classes = getClassesForSchool(state, state.activeSchoolId);
  const activeClassId = classes.some(c => c.id === state.activeClassId)
    ? state.activeClassId
    : classes[0]?.id || state.classes[0]?.id;
  const students = getStudentsInClass(state, activeClassId);
  const classSubjects = getSubjectsForClass(state, activeClassId);
  const activeMapel = classSubjects.includes(state.activeMapel)
    ? state.activeMapel
    : classSubjects[0] || '';

  const linkKey = makeBehaviorLinkKey(activeClassId, activeMapel);
  const existingLink = state.behaviorGradeLinks[linkKey];

  const [linkBase, setLinkBase] = useState(existingLink?.baseScore ?? 80);
  const [linkScale, setLinkScale] = useState(existingLink?.pointScale ?? 1);
  const [linkColName, setLinkColName] = useState(existingLink?.columnName || 'Sikap / Poin Perilaku');
  const [linkType, setLinkType] = useState(existingLink?.assessmentType || 'Observasi / Sikap');
  const [linkEnabled, setLinkEnabled] = useState(existingLink?.enabled ?? false);

  const ranked = [...students]
    .map(st => ({ st, total: getStudentBehaviorTotal(state, st.id) }))
    .sort((a, b) => b.total - a.total);

  const applyBehaviorSync = (
    updater: (prev: typeof state) => typeof state,
    msg: string
  ) => {
    updateState(prev => {
      const next = updater(prev);
      const synced = syncBehaviorPointsToGrades(next);
      return { ...next, grades: synced.grades };
    });
    toast(msg);
  };

  const addPointToStudents = (ids: string[], typeId: string, logNote: string) => {
    const pt = state.pointTypes.find(p => p.id === typeId);
    if (!pt || ids.length === 0) return toast('Pilih murid dan jenis poin', 'warn');
    const today = getTodayISO();
    const logs = ids.map(sid => ({
      id: uid('bl'),
      studentId: sid,
      typeId: pt.id,
      name: pt.name,
      points: pt.points,
      date: today,
      note: logNote.trim(),
      updatedAt: new Date().toISOString()
    }));
    applyBehaviorSync(
      prev => ({ ...prev, behaviorLog: [...logs, ...prev.behaviorLog] }),
      `Poin ${pt.points > 0 ? '+' : ''}${pt.points} ditambahkan ke ${ids.length} murid`
    );
    setBulkModal(false);
    setSelectedStudentIds([]);
    setNote('');
  };

  const deleteLog = (id: string) => {
    applyBehaviorSync(
      prev => ({ ...prev, behaviorLog: prev.behaviorLog.filter(l => l.id !== id) }),
      'Log poin dihapus & nilai terhubung diperbarui'
    );
  };

  const addPointType = () => {
    if (!ptName.trim()) return toast('Nama jenis poin wajib diisi', 'warn');
    const signed = ptKind === 'neg' ? -Math.abs(ptVal) : Math.abs(ptVal);
    updateState(prev => ({
      ...prev,
      pointTypes: [
        ...prev.pointTypes,
        { id: uid('pt'), name: ptName.trim(), type: ptKind, points: signed, icon: ptKind === 'pos' ? '⭐' : '⚠️' }
      ]
    }));
    setPtName('');
    toast('Jenis poin baru ditambahkan');
  };

  const deletePointType = (id: string) => {
    updateState(prev => ({
      ...prev,
      pointTypes: prev.pointTypes.filter(p => p.id !== id)
    }));
    toast('Jenis poin dihapus', 'info');
  };

  const filteredLogs = state.behaviorLog.filter(l => {
    if (!students.some(s => s.id === l.studentId)) return false;
    if (logFilter === 'pos' && l.points < 0) return false;
    if (logFilter === 'neg' && l.points >= 0) return false;
    if (!logSearch.trim()) return true;
    const stName = state.students.find(s => s.id === l.studentId)?.name || '';
    const q = logSearch.toLowerCase();
    return stName.toLowerCase().includes(q) || l.name.toLowerCase().includes(q) || l.note.toLowerCase().includes(q);
  });

  const exportBehaviorCSV = () => {
    const header = ['Tanggal', 'Kelas', 'Nama Murid', 'Perilaku / Prestasi', 'Poin', 'Catatan'];
    const lines = [header.map(csvCell).join(',')];
    for (const l of filteredLogs) {
      const stName = state.students.find(s => s.id === l.studentId)?.name || l.studentId;
      lines.push([l.date, activeClassId, stName, l.name, l.points, l.note].map(csvCell).join(','));
    }
    downloadTextFile(`poin-perilaku-${activeClassId}-${getTodayISO()}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
    toast('Riwayat Poin Perilaku (CSV) diunduh');
  };

  const sharePoin = () => {
    const sch = getSchoolForClass(state, activeClassId);
    const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
      const targetClasses = state.classes.filter(c => {
        if (sel.schoolIds.length > 0 && !sel.schoolIds.includes(c.schoolId)) return false;
        if (sel.classIds.length > 0 && !sel.classIds.includes(c.id)) return false;
        if (sel.scopeLevel === 'kelas' || sel.scopeLevel === 'murid') return sel.classIds.length ? sel.classIds.includes(c.id) : c.id === activeClassId;
        return sel.schoolIds.length > 0 ? true : c.id === activeClassId;
      });
      const clsIds = new Set(targetClasses.map(c => c.id));
      const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : sch;
      const poolStudents = state.students.filter(s => {
        if (!clsIds.has(s.classId)) return false;
        if (sel.studentIds.length > 0 && !sel.studentIds.includes(s.id)) return false;
        return true;
      });
      const stuIds = new Set(poolStudents.map(s => s.id));

      if (tab === 'log') {
        const logs = state.behaviorLog.filter(l => {
          if (!stuIds.has(l.studentId)) return false;
          if (sel.kinds.length > 0) {
            const k = l.points >= 0 ? 'pos' : 'neg';
            if (!sel.kinds.includes(k)) return false;
          }
          if (sel.itemIds.length > 0 && !sel.itemIds.includes(l.id)) return false;
          return true;
        });
        return {
          title: 'Riwayat Poin Perilaku Murid',
          subtitle: `${targetClasses.length === 1 ? targetClasses[0].name : `${targetClasses.length} Kelas`} · ${logs.length} catatan`,
          school: targetSch,
          profile: state.profile,
          meta: [{ label: 'Total Catatan', value: String(logs.length) }],
          columns: ['Tanggal', 'Kelas', 'Nama Murid', 'Perilaku / Prestasi', 'Poin', 'Catatan'],
          rows: logs.map(l => {
            const st = state.students.find(s => s.id === l.studentId);
            return [l.date, st?.classId || '-', st?.name || l.studentId, l.name, l.points >= 0 ? `+${l.points}` : l.points, l.note || '-'];
          }),
          fileBaseName: `riwayat-poin-${activeClassId}`,
          whatsappIntro: `Berikut riwayat poin perilaku murid (${logs.length} catatan).`,
          includeSignatures: true
        };
      }

      const poolRanked = poolStudents
        .filter(s => sel.itemIds.length === 0 || sel.itemIds.includes(s.id))
        .map(st => ({ st, total: getStudentBehaviorTotal(state, st.id) }))
        .sort((a, b) => b.total - a.total);
      return {
        title: 'Rekap Saldo Poin Perilaku Murid',
        subtitle: `${targetClasses.length === 1 ? targetClasses[0].name : `${targetClasses.length} Kelas`} · ${targetSch?.name || ''}`,
        school: targetSch,
        profile: state.profile,
        meta: [{ label: 'Jumlah Murid', value: String(poolRanked.length) }],
        columns: ['Rank', 'Kelas', 'NISN', 'Nama Murid', 'Saldo Poin', 'Konversi Nilai'],
        rows: poolRanked.map(({ st, total }, idx) => [
          idx + 1,
          st.classId,
          st.nisn || '-',
          st.name,
          total >= 0 ? `+${total}` : total,
          existingLink?.enabled ? computeBehaviorLinkedScore(total, existingLink) : '-'
        ]),
        fileBaseName: `saldo-poin-${activeClassId}`,
        whatsappIntro: `Berikut rekap saldo poin perilaku murid (${poolRanked.length} murid).`,
        includeSignatures: true
      };
    };

    const classStudents = getStudentsInClass(state, activeClassId);
    openShare({
      ...buildDoc({ scopeLevel: 'kelas', schoolIds: [], classIds: [activeClassId], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
      scopeConfig: {
        allowModes: ['kelas', 'murid', 'sekolah'],
        defaultMode: 'kelas',
        schools: state.schools.map(s => ({ id: s.id, label: s.name })),
        classes: state.classes.map(c => ({ id: c.id, label: c.name })),
        defaultClassIds: [activeClassId],
        students: classStudents.map(s => ({ id: s.id, label: s.name, sub: s.nisn })),
        kindsLabel: 'Jenis Poin (Opsional)',
        kinds: [
          { id: 'pos', label: 'Poin Positif (+)' },
          { id: 'neg', label: 'Poin Negatif (−)' }
        ],
        itemsLabel: tab === 'log' ? 'Per Satuan Catatan Poin' : 'Per Satuan Murid',
        items:
          tab === 'log'
            ? filteredLogs.map(l => ({ id: l.id, label: l.name, sub: `${state.students.find(s => s.id === l.studentId)?.name || '-'} (${l.points})` }))
            : classStudents.map(s => ({ id: s.id, label: s.name, sub: s.nisn || s.classId }))
      },
      dynamicBuilder: buildDoc
    });
  };

  const saveBehaviorGradeLink = (enableFlag: boolean) => {
    updateState(prev => {
      let assessId = prev.behaviorGradeLinks[linkKey]?.assessmentId || '';
      let nextAssessments = [...prev.assessments];

      if (enableFlag) {
        const exists = assessId && nextAssessments.some(a => a.id === assessId);
        if (!exists) {
          assessId = uid('as_beh');
          nextAssessments.push({
            id: assessId,
            classId: activeClassId,
            mapel: activeMapel,
            name: linkColName.trim() || 'Sikap / Poin Perilaku',
            type: linkType,
            date: getTodayISO(),
            maxScore: 100,
            tp: 'Integrasi otomatis dari saldo poin perilaku',
            isBehaviorLinked: true,
            updatedAt: new Date().toISOString()
          });
        } else {
          nextAssessments = nextAssessments.map(a =>
            a.id === assessId
              ? { ...a, name: linkColName.trim() || a.name, type: linkType, isBehaviorLinked: true }
              : a
          );
        }
      }

      const nextLinks = {
        ...prev.behaviorGradeLinks,
        [linkKey]: {
          id: linkKey,
          classId: activeClassId,
          mapel: activeMapel,
          enabled: enableFlag,
          assessmentId: assessId,
          columnName: linkColName.trim() || 'Sikap / Poin Perilaku',
          assessmentType: linkType,
          baseScore: Number(linkBase) || 0,
          pointScale: Number(linkScale) || 1,
          minScore: 0,
          maxScore: 100,
          updatedAt: new Date().toISOString()
        }
      };

      const draft = { ...prev, assessments: nextAssessments, behaviorGradeLinks: nextLinks };
      const synced = syncBehaviorPointsToGrades(draft);
      return { ...draft, grades: synced.grades };
    });
    setLinkEnabled(enableFlag);
    toast(
      enableFlag
        ? `Poin perilaku otomatis tersinkron ke kolom "${linkColName}" (${activeMapel})`
        : 'Sinkronisasi otomatis ke Buku Nilai dinonaktifkan'
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeClassId}
            onChange={e => updateState(prev => ({ ...prev, activeClassId: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {[
              { id: 'ranking', label: 'Ranking' },
              { id: 'log', label: 'Riwayat' },
              { id: 'sync', label: 'Ke Buku Nilai' },
              { id: 'jenis', label: 'Jenis Poin' }
            ].map(t => (
              <button
                key={t.id}
                type="button"
                data-testid={`tab-poin-${t.id}`}
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                  tab === t.id ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="poin-share-wa"
            onClick={sharePoin}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Share2 className="w-4 h-4" /> Bagikan
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedStudentIds(students[0] ? [students[0].id] : []);
              setBulkModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Input Poin
          </button>
        </div>
      </div>

      {/* Ranking */}
      {tab === 'ranking' && (
        <div className="space-y-2">
          {ranked.map(({ st, total }, idx) => {
            const wa = normalizeWA(st.wa);
            const linkedScore = existingLink?.enabled
              ? computeBehaviorLinkedScore(total, existingLink)
              : null;
            return (
              <div
                key={st.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3"
              >
                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-bold shrink-0">
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm truncate">{st.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {linkedScore !== null
                      ? `Konversi Buku Nilai (${existingLink.mapel}): ${linkedScore}`
                      : `NISN ${st.nisn || '-'}`}
                  </div>
                </div>
                <div className={`text-base font-extrabold font-mono-num ${total >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {total >= 0 ? `+${total}` : total}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudentIds([st.id]);
                    setBulkModal(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#E6F4EF] dark:bg-emerald-950/60 text-[#0A6C4F] dark:text-emerald-300 text-xs font-bold shrink-0"
                  title="Tambah poin untuk murid ini"
                >
                  + Poin
                </button>
                {wa && (
                  <a
                    href={`https://wa.me/${wa}?text=${encodeURIComponent(`Assalamu'alaikum, info saldo poin perilaku ${st.name}: ${total >= 0 ? '+' : ''}${total} poin.`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                    title="Kirim info ke WA Wali"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Log */}
      {tab === 'log' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
            <input
              value={logSearch}
              onChange={e => setLogSearch(e.target.value)}
              placeholder="Cari murid atau catatan..."
              className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'pos', label: 'Positif' },
                  { id: 'neg', label: 'Negatif' }
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLogFilter(f.id as typeof logFilter)}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      logFilter === f.id ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-testid="export-poin-csv"
                onClick={exportBehaviorCSV}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
              >
                <Download className="w-3.5 h-3.5 text-[#0A6C4F]" /> CSV
              </button>
            </div>
          </div>

          {filteredLogs.map(l => {
            const st = state.students.find(s => s.id === l.studentId);
            return (
              <div
                key={l.id}
                className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3"
              >
                <Award className={`w-5 h-5 shrink-0 ${l.points >= 0 ? 'text-emerald-600' : 'text-rose-600'}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold truncate">{st?.name || l.studentId} — {l.name}</div>
                  <div className="text-[11px] text-slate-500">{l.date} {l.note ? `· ${l.note}` : ''}</div>
                </div>
                <div className={`font-mono-num font-bold text-sm ${l.points >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {l.points >= 0 ? `+${l.points}` : l.points}
                </div>
                <button
                  type="button"
                  onClick={() => deleteLog(l.id)}
                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
          {filteredLogs.length === 0 && (
            <div className="p-6 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
              Tidak ada riwayat poin yang sesuai filter.
            </div>
          )}
        </div>
      )}

      {/* SYNC TO GRADEBOOK (Improvement #2) */}
      {tab === 'sync' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E6F4EF] dark:bg-emerald-950 flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5 text-[#0A6C4F] dark:text-emerald-300" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Hubungkan Poin Perilaku ke Buku Nilai (Otomatis)</h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Agar tidak merusak rata-rata nilai akademik (PH/SAS), sistem memakai rumus terkontrol:{' '}
                <strong>Nilai = Clamp(Nilai Dasar + Saldo Poin × Skala, 0..100)</strong>.
                Secara bawaan masuk kategori <em>Observasi / Sikap</em> (bobot awal 0% — silakan ubah bobot di menu Nilai jika ingin ikut memengaruhi NA).
              </p>
            </div>
          </div>

          {classSubjects.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2 text-xs">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                Belum ada mata pelajaran aktif untuk kelas ini.
              </p>
              <button
                type="button"
                onClick={() => navigate('profil')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold"
              >
                Atur Mapel di Profil
              </button>
            </div>
          ) : (
            <>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Mata Pelajaran Tujuan</label>
              <select
                value={activeMapel}
                onChange={e => updateState(prev => ({ ...prev, activeMapel: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {classSubjects.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Nama Kolom di Buku Nilai</label>
              <input
                value={linkColName}
                onChange={e => setLinkColName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Kategori / Jenis Kolom</label>
              <select
                value={linkType}
                onChange={e => setLinkType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {ASSESSMENT_TYPES.filter(t => t !== 'Remedial').map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Nilai Dasar (0–100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={linkBase}
                  onChange={e => setLinkBase(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Pengali / Skala</label>
                <input
                  type="number"
                  step="0.5"
                  value={linkScale}
                  onChange={e => setLinkScale(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
                />
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
            <div className="font-bold">Pratinjau Hasil Konversi di {activeMapel}:</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ranked.slice(0, 6).map(({ st, total }) => (
                <div key={st.id} className="flex justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <span className="truncate">{st.name.split(' ')[0]} ({total >= 0 ? `+${total}` : total})</span>
                  <strong className="font-mono-num text-[#0A6C4F] dark:text-emerald-400">
                    {computeBehaviorLinkedScore(total, { baseScore: linkBase, pointScale: linkScale, minScore: 0, maxScore: 100 })}
                  </strong>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="btn-enable-behavior-sync"
              onClick={() => saveBehaviorGradeLink(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <RefreshCw className="w-4 h-4" /> Aktifkan & Sinkronkan Sekarang
            </button>
            {(existingLink?.enabled || linkEnabled) && (
              <button
                type="button"
                onClick={() => saveBehaviorGradeLink(false)}
                className="px-4 py-2.5 rounded-xl border border-rose-300 text-rose-600 text-xs font-semibold"
              >
                Nonaktifkan Tautan
              </button>
            )}
          </div>
          </>
          )}
        </div>
      )}

      {/* Jenis Poin */}
      {tab === 'jenis' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 items-end text-xs">
            <div className="flex-1 min-w-[160px]">
              <label className="block font-semibold mb-1">Nama Perilaku / Prestasi</label>
              <input
                value={ptName}
                onChange={e => setPtName(e.target.value)}
                placeholder="Mis. Khatam Juz 30"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Jenis</label>
              <select
                value={ptKind}
                onChange={e => setPtKind(e.target.value as 'pos' | 'neg')}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="pos">Positif (+)</option>
                <option value="neg">Pelanggaran (−)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Poin</label>
              <input
                type="number"
                value={ptVal}
                onChange={e => setPtVal(Number(e.target.value))}
                className="w-20 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <button
              type="button"
              onClick={addPointType}
              className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold"
            >
              Tambah
            </button>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {state.pointTypes.map(pt => (
              <div
                key={pt.id}
                className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{pt.icon}</span>
                  <span className="font-semibold">{pt.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`font-mono-num font-bold ${pt.points >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {pt.points >= 0 ? `+${pt.points}` : pt.points}
                  </span>
                  <button
                    type="button"
                    onClick={() => deletePointType(pt.id)}
                    className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    title="Hapus jenis poin"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bulk Input Modal */}
      <Modal
        open={bulkModal}
        title="Input Poin Perilaku (Individu / Massal)"
        onClose={() => setBulkModal(false)}
        footer={
          <button
            type="button"
            onClick={() => addPointToStudents(selectedStudentIds, selectedTypeId, note)}
            className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
          >
            Simpan Poin ({selectedStudentIds.length} murid)
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Jenis Poin</label>
            <select
              value={selectedTypeId}
              onChange={e => setSelectedTypeId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {state.pointTypes.map(pt => (
                <option key={pt.id} value={pt.id}>
                  {pt.icon} {pt.name} ({pt.points >= 0 ? `+${pt.points}` : pt.points})
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5" /> Pilih Murid
              </label>
              <button
                type="button"
                onClick={() =>
                  setSelectedStudentIds(
                    selectedStudentIds.length === students.length ? [] : students.map(s => s.id)
                  )
                }
                className="text-[#0A6C4F] font-semibold"
              >
                {selectedStudentIds.length === students.length ? 'Kosongkan' : 'Pilih Semua'}
              </button>
            </div>
            <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
              {students.map(s => {
                const checked = selectedStudentIds.includes(s.id);
                return (
                  <label key={s.id} className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedStudentIds(prev =>
                          checked ? prev.filter(id => id !== s.id) : [...prev, s.id]
                        )
                      }
                    />
                    <span className="truncate">{s.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Catatan (opsional)</label>
            <input
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Mis. Tertib saat apel pagi"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

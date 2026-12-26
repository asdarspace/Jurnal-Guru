import { useEffect, useMemo, useState } from 'react';
import { Archive, ArrowRight, GraduationCap } from 'lucide-react';
import { Modal } from './Modal';
import { archiveAndPromoteYear, suggestNextTahunAjaran } from '../domain/calculations';
import { AppState } from '../types';

interface ArchivePromoteModalProps {
  open: boolean;
  state: AppState;
  onClose: () => void;
  onConfirm: (nextState: AppState, summaryText: string) => void;
}

/**
 * Interactive wizard to archive the current academic year/semester and promote or graduate classes cleanly.
 */
export function ArchivePromoteModal({ open, state, onClose, onConfirm }: ArchivePromoteModalProps) {
  const [nextTA, setNextTA] = useState(suggestNextTahunAjaran(state.profile.tahunAjaran));
  const [nextSemester, setNextSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [saveArchive, setSaveArchive] = useState(true);
  const [classChoice, setClassChoice] = useState<Record<string, string>>({});
  const [newClassNames, setNewClassNames] = useState<Record<string, string>>({});

  const [resetGrades, setResetGrades] = useState(true);
  const [resetAttendance, setResetAttendance] = useState(true);
  const [resetJournals, setResetJournals] = useState(true);
  const [resetBehavior, setResetBehavior] = useState(true);
  const [resetTasks, setResetTasks] = useState(true);

  useEffect(() => {
    if (!open) return;
    setNextTA(suggestNextTahunAjaran(state.profile.tahunAjaran));
    setNextSemester('Ganjil');
    setSaveArchive(true);
    const defaults: Record<string, string> = {};
    for (const c of state.classes) {
      defaults[c.id] = c.id;
    }
    setClassChoice(defaults);
    setNewClassNames({});
    setResetGrades(true);
    setResetAttendance(true);
    setResetJournals(true);
    setResetBehavior(true);
    setResetTasks(true);
  }, [open, state.profile.tahunAjaran, state.classes]);

  const previewCounts = useMemo(() => {
    let stay = 0;
    let promoted = 0;
    let graduated = 0;
    for (const st of state.students) {
      const ch = classChoice[st.classId] ?? st.classId;
      if (ch === '__GRADUATE__') graduated++;
      else if (ch === '__NEW__') promoted++;
      else if (ch !== st.classId) promoted++;
      else stay++;
    }
    return { stay, promoted, graduated };
  }, [state.students, classChoice]);

  const handleSubmit = () => {
    const cleanTA = nextTA.trim();
    if (!cleanTA) return;

    const resolvedMappings: Record<string, string> = {};
    for (const c of state.classes) {
      const ch = classChoice[c.id] ?? c.id;
      if (ch === '__NEW__') {
        const nm = (newClassNames[c.id] || '').trim();
        resolvedMappings[c.id] = nm ? `__NEW__:${nm}` : c.id;
      } else {
        resolvedMappings[c.id] = ch;
      }
    }

    const res = archiveAndPromoteYear(state, {
      nextTahunAjaran: cleanTA,
      nextSemester,
      saveArchive,
      classMappings: resolvedMappings,
      resetGrades,
      resetAttendance,
      resetJournals,
      resetBehavior,
      resetTasks
    });

    const parts = [
      `TA baru ${cleanTA} (${nextSemester}) aktif`,
      res.archiveCreated ? 'arsip tersimpan' : null,
      res.promotedCount > 0 ? `${res.promotedCount} murid naik/pindah` : null,
      res.graduatedCount > 0 ? `${res.graduatedCount} murid lulus` : null
    ].filter(Boolean);

    onConfirm(res.nextState, parts.join(' · '));
  };

  return (
    <Modal
      open={open}
      title="Arsip & Naik Kelas (Tahun Ajaran Baru)"
      subtitle={`Dari TA ${state.profile.tahunAjaran} (${state.profile.semester})`}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            Batal
          </button>
          <button
            type="button"
            data-testid="confirm-promote-btn"
            onClick={handleSubmit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-bold hover:bg-[#085840]"
          >
            <GraduationCap className="w-4 h-4" /> Jalankan &amp; Arsipkan
          </button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Step 1: New TA & Semester */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Tahun Ajaran Baru</label>
            <input
              data-testid="promote-next-ta"
              value={nextTA}
              onChange={e => setNextTA(e.target.value)}
              placeholder="Mis. 2027/2028"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Semester Baru</label>
            <select
              data-testid="promote-next-semester"
              value={nextSemester}
              onChange={e => setNextSemester(e.target.value as 'Ganjil' | 'Genap')}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
        </div>

        {/* Step 2: Class Mapping */}
        <div className="space-y-2">
          <div className="font-bold text-slate-800 dark:text-slate-100">Pemetaan Kenaikan Kelas</div>
          <div className="space-y-2 max-h-56 overflow-y-auto thin-scroll pr-1">
            {state.classes.map(cls => {
              const sch = state.schools.find(s => s.id === cls.schoolId);
              const count = state.students.filter(s => s.classId === cls.id).length;
              const selected = classChoice[cls.id] ?? cls.id;
              return (
                <div
                  key={cls.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold truncate">{cls.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {sch?.level} · {count} murid
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 hidden sm:block shrink-0" />
                    <select
                      value={selected}
                      onChange={e => setClassChoice(prev => ({ ...prev, [cls.id]: e.target.value }))}
                      className="w-full sm:w-48 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold"
                    >
                      <option value={cls.id}>Tetap di {cls.name}</option>
                      {state.classes
                        .filter(o => o.id !== cls.id && o.schoolId === cls.schoolId)
                        .map(o => (
                          <option key={o.id} value={o.id}>
                            Pindah ke {o.name}
                          </option>
                        ))}
                      <option value="__NEW__">+ Buat kelas baru...</option>
                      <option value="__GRADUATE__">Luluskan / Alumni</option>
                    </select>
                  </div>
                  {selected === '__NEW__' && (
                    <input
                      value={newClassNames[cls.id] || ''}
                      onChange={e => setNewClassNames(prev => ({ ...prev, [cls.id]: e.target.value }))}
                      placeholder="Nama kelas tujuan baru (mis. Kelas VI-A)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#0A6C4F]/40 bg-white dark:bg-slate-900 text-xs"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Step 3: Archive & Reset Checkboxes */}
        <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-2">
          <label className="flex items-start gap-2 font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer">
            <input
              type="checkbox"
              checked={saveArchive}
              onChange={e => setSaveArchive(e.target.checked)}
              className="mt-0.5"
            />
            <span className="inline-flex items-center gap-1.5">
              <Archive className="w-3.5 h-3.5 shrink-0" />
              Simpan Arsip Lengkap TA {state.profile.tahunAjaran} ({state.profile.semester})
            </span>
          </label>
          <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 pl-5">
            Direkomendasikan agar nilai, presensi, jurnal, poin, dan data alumni tetap dapat diunduh kapan saja.
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="font-bold text-slate-800 dark:text-slate-100">Bersihkan Data Transaksi untuk TA Baru:</div>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { label: 'Nilai & Kolom Penilaian', checked: resetGrades, set: setResetGrades },
              { label: 'Presensi Harian', checked: resetAttendance, set: setResetAttendance },
              { label: 'Jurnal Mengajar', checked: resetJournals, set: setResetJournals },
              { label: 'Poin Perilaku', checked: resetBehavior, set: setResetBehavior },
              { label: 'Tugas Murid', checked: resetTasks, set: setResetTasks }
            ].map(item => (
              <label key={item.label} className="flex items-center gap-2 cursor-pointer text-[11px]">
                <input type="checkbox" checked={item.checked} onChange={e => item.set(e.target.checked)} />
                <span>{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Summary Preview */}
        <div
          data-testid="promote-preview"
          className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            Ringkasan: <strong>{previewCounts.promoted}</strong> naik/pindah ·{' '}
            <strong>{previewCounts.stay}</strong> tetap ·{' '}
            <strong>{previewCounts.graduated}</strong> lulus
          </span>
          <span className="text-[#0A6C4F] dark:text-emerald-400">
            {saveArchive ? 'Arsip disimpan' : 'Tanpa arsip'}
          </span>
        </div>
      </div>
    </Modal>
  );
}

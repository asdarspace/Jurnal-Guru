import React, { useState } from 'react';
import {
  Edit3,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Plus,
  Share2,
  ShieldCheck,
  Trash2,
  Unlock,
  X
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { SignaturePad } from '../components/SignaturePad';
import { CASE_CATS } from '../constants';
import {
  getActiveFilteredClasses,
  getSchoolForClass,
  syncBehaviorPointsToGrades,
  upsertCaseRecord
} from '../domain/calculations';
import { CaseRecord } from '../types';
import { compressImage, getTodayISO, hashPin } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { ViewProps } from './viewTypes';

export function KasusView({ state, updateState, toast, openMedia, kasusUnlocked, setKasusUnlocked, openShare }: ViewProps) {
  const [pinInput, setPinInput] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState<CaseRecord | null>(null);
  const [formKey, setFormKey] = useState(0);
  const emptyForm = () => ({
    studentId: state.students[0]?.id || '',
    type: 'Bimbingan / Konseling' as CaseRecord['type'],
    category: CASE_CATS['Bimbingan / Konseling'][0],
    date: getTodayISO(),
    title: '',
    desc: '',
    followup: '',
    status: 'Proses' as CaseRecord['status'],
    syncPoints: false,
    pointsVal: 0,
    photo: null as string | null,
    parentSign: null as string | null
  });
  const [form, setForm] = useState(emptyForm);

  const filteredClasses = getActiveFilteredClasses(state);
  const filteredClassIds = new Set(filteredClasses.map(c => c.id));
  const filteredStudents = state.students.filter(s => filteredClassIds.has(s.classId));
  const filteredCases = state.cases.filter(cs => {
    const st = state.students.find(s => s.id === cs.studentId);
    if (!st) return state.activeSchoolId === 'ALL' && (!state.activeClassFilter || state.activeClassFilter === 'ALL');
    return filteredClassIds.has(st.classId);
  });

  const isLocked = state.settings.lockKasus && state.settings.pinHash && !kasusUnlocked;

  const tryUnlock = async () => {
    const h = await hashPin(pinInput.trim(), state.settings.pinSalt);
    if (h === state.settings.pinHash) {
      setKasusUnlocked(true);
      setPinInput('');
      toast('Kunci privasi Kasus & BK dibuka');
    } else {
      toast('PIN salah!', 'err');
    }
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, 1280, 0.82);
      setForm(f => ({ ...f, photo: dataUrl }));
    } catch {
      toast('Gagal memproses foto', 'err');
    }
  };

  const openAddCase = () => {
    setEditingCase(null);
    setForm(emptyForm());
    setFormKey(k => k + 1);
    setModalOpen(true);
  };

  const openEditCase = (cs: CaseRecord) => {
    setEditingCase(cs);
    setForm({
      studentId: cs.studentId,
      type: cs.type,
      category: cs.category,
      date: cs.date,
      title: cs.title,
      desc: cs.desc,
      followup: cs.followup,
      status: cs.status,
      syncPoints: Boolean(cs.syncPoints),
      pointsVal: Number(cs.pointsVal) || 0,
      photo: cs.photo || null,
      parentSign: cs.parentSign || null
    });
    setFormKey(k => k + 1);
    setModalOpen(true);
  };

  const saveCase = () => {
    if (!form.studentId || !form.title.trim()) {
      return toast('Pilih murid dan isi judul catatan', 'warn');
    }
    const isEditing = Boolean(editingCase);
    updateState(prev => upsertCaseRecord(prev, form, editingCase?.id).nextState);
    setModalOpen(false);
    setEditingCase(null);
    setForm(emptyForm());
    toast(isEditing ? 'Catatan Prestasi / Kasus / BK diperbarui' : 'Catatan Kasus / BK disimpan');
  };

  const deleteCase = (c: CaseRecord) => {
    updateState(prev => {
      const draft = {
        ...prev,
        cases: prev.cases.filter(x => x.id !== c.id),
        behaviorLog: prev.behaviorLog.filter(l => l.caseId !== c.id)
      };
      const synced = syncBehaviorPointsToGrades(draft);
      return { ...draft, grades: synced.grades };
    });
    toast('Catatan dihapus', 'info');
  };

  const shareSingleCase = (cs: CaseRecord) => {
    const st = state.students.find(s => s.id === cs.studentId);
    const cls = st ? state.classes.find(c => c.id === st.classId) : undefined;
    const sch = cls ? getSchoolForClass(state, cls.id) : getSchoolForClass(state, state.activeClassId);
    openShare({
      title: `Laporan ${cs.type} — ${st?.name || 'Murid'}`,
      subtitle: `${cs.title} · ${cls?.name || ''} · ${cs.date}`,
      school: sch,
      profile: state.profile,
      meta: [
        { label: 'Nama Murid', value: st?.name || '-' },
        { label: 'NISN / Kelas', value: `${st?.nisn || '-'} / ${cls?.name || '-'}` },
        { label: 'Jenis / Kategori', value: `${cs.type} · ${cs.category}` },
        { label: 'Status / Tanggal', value: `${cs.status} · ${cs.date}` }
      ],
      sections: [
        { heading: 'Uraian', text: cs.desc || '-' },
        { heading: 'Tindak Lanjut', text: cs.followup || '-' },
        ...(cs.syncPoints && cs.pointsVal !== 0
          ? [{ heading: 'Poin Perilaku', text: cs.pointsVal > 0 ? `+${cs.pointsVal}` : String(cs.pointsVal) }]
          : [])
      ],
      columns: ['Komponen', 'Keterangan'],
      rows: [
        ['Nama Murid', st?.name || '-'],
        ['Kelas', cls?.name || '-'],
        ['Jenis', cs.type],
        ['Kategori', cs.category],
        ['Judul', cs.title],
        ['Status', cs.status],
        ['Tindak Lanjut', cs.followup || '-']
      ],
      fileBaseName: `kasus-${cs.id}-${st?.name || 'murid'}`,
      whatsappIntro: `Berikut laporan ${cs.type} untuk murid *${st?.name || '-'}* (${cs.title}).`,
      includeSignatures: true
    });
  };

  const shareKasus = () => {
    const defaultSch = getSchoolForClass(state, state.activeClassId);
    const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
      const pool = state.cases.filter(cs => {
        const st = state.students.find(s => s.id === cs.studentId);
        const cls = st ? state.classes.find(c => c.id === st.classId) : undefined;
        if (sel.kinds.length > 0 && !sel.kinds.includes(cs.type)) return false;
        if (sel.themes.length > 0 && !sel.themes.includes(cs.category)) return false;
        if (sel.itemIds.length > 0 && !sel.itemIds.includes(cs.id)) return false;
        if (sel.schoolIds.length > 0 && (!cls || !sel.schoolIds.includes(cls.schoolId))) return false;
        if (sel.classIds.length > 0 && (!st || !sel.classIds.includes(st.classId))) return false;
        if (sel.studentIds.length > 0 && !sel.studentIds.includes(cs.studentId)) return false;
        return true;
      });
      const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : defaultSch;
      const kindsLabel = sel.kinds.length > 0 ? sel.kinds.join(', ') : 'Prestasi, Kasus & BK';
      return {
        title: `Laporan ${kindsLabel}`,
        subtitle: `Tahun Ajaran ${state.profile.tahunAjaran} · ${pool.length} catatan`,
        school: targetSch,
        profile: state.profile,
        meta: [
          { label: 'Total Catatan', value: String(pool.length) },
          { label: 'Semester', value: state.profile.semester }
        ],
        columns: ['Tanggal', 'Murid', 'Kelas', 'Jenis', 'Kategori', 'Judul', 'Status', 'Tindak Lanjut'],
        rows: pool.map(cs => {
          const st = state.students.find(s => s.id === cs.studentId);
          const cls = st ? state.classes.find(c => c.id === st.classId) : undefined;
          return [cs.date, st?.name || '-', cls?.name || '-', cs.type, cs.category, cs.title, cs.status, cs.followup || '-'];
        }),
        fileBaseName: `laporan-bk-kasus-${getTodayISO()}`,
        whatsappIntro: `Berikut rekap laporan ${kindsLabel} (${pool.length} catatan).`,
        includeSignatures: true
      };
    };
    const uniqueCats = Array.from(new Set(state.cases.map(c => c.category).filter(Boolean)));
    const studentIdsInCases = new Set(state.cases.map(c => c.studentId));
    openShare({
      ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
      scopeConfig: {
        allowModes: ['all', 'sekolah', 'kelas', 'murid'],
        kindsLabel: 'Jenis Catatan (Opsional)',
        kinds: [
          { id: 'Prestasi', label: 'Prestasi' },
          { id: 'Kasus / Pelanggaran', label: 'Kasus / Pelanggaran' },
          { id: 'Bimbingan / Konseling', label: 'Bimbingan / Konseling (BK)' }
        ],
        schools: state.schools.map(s => ({ id: s.id, label: s.name })),
        classes: state.classes.map(c => ({ id: c.id, label: c.name })),
        students: state.students
          .filter(s => studentIdsInCases.has(s.id))
          .map(s => ({ id: s.id, label: s.name, sub: state.classes.find(c => c.id === s.classId)?.name })),
        themesLabel: 'Per Kategori / Tema',
        themes: uniqueCats.map(cat => ({ id: cat, label: cat })),
        itemsLabel: 'Per Satuan Kasus / Catatan',
        items: state.cases.map(cs => ({
          id: cs.id,
          label: `${cs.title}`,
          sub: `${state.students.find(s => s.id === cs.studentId)?.name || '-'} · ${cs.type}`
        }))
      },
      dynamicBuilder: buildDoc
    });
  };

  if (isLocked) {
    return (
      <div className="max-w-sm mx-auto mt-8 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <div>
          <h2 className="font-bold text-base">Kasus & BK Terkunci PIN</h2>
          <p className="text-xs text-slate-500 mt-1">
            Masukkan PIN privasi untuk membuka catatan konseling, bukti foto, dan tanda tangan wali.
          </p>
        </div>
        <input
          type="password"
          inputMode="numeric"
          value={pinInput}
          onChange={e => setPinInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && tryUnlock()}
          placeholder="Masukkan PIN..."
          className="w-full px-4 py-2.5 text-center font-mono-num tracking-widest rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        />
        <button
          type="button"
          onClick={tryUnlock}
          className="w-full py-2.5 rounded-xl bg-[#0A6C4F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
        >
          <Unlock className="w-4 h-4" /> Buka Kunci
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-[#0A6C4F]" />
          <span>{filteredCases.length} catatan prestasi, kasus & BK</span>
        </div>
        <div className="flex gap-2">
          {state.settings.lockKasus && (
            <button
              type="button"
              onClick={() => setKasusUnlocked(false)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              <Lock className="w-3.5 h-3.5" /> Kunci Lagi
            </button>
          )}
          <button
            type="button"
            data-testid="kasus-share-wa"
            onClick={shareKasus}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Share2 className="w-4 h-4" /> Bagikan
          </button>
          <button
            type="button"
            data-testid="btn-add-case"
            onClick={openAddCase}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Tambah Catatan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {filteredCases.map(cs => {
          const st = state.students.find(s => s.id === cs.studentId);
          return (
            <article
              key={cs.id}
              data-testid={`case-card-${cs.id}`}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 min-w-0"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-[#0A6C4F] dark:text-emerald-400 break-words">
                    {cs.type} · {cs.category} · {cs.status} · {cs.date}
                  </div>
                  <h3 className="font-bold text-sm mt-0.5 break-words">{st?.name || '-'} — {cs.title}</h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-testid={`share-case-${cs.id}`}
                    onClick={() => shareSingleCase(cs)}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[#0D8A52] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                    title="Bagikan kasus ini"
                    aria-label="Bagikan kasus ini"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-testid={`edit-case-${cs.id}`}
                    onClick={() => openEditCase(cs)}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-[#0A6C4F] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                    title="Edit catatan"
                    aria-label="Edit catatan"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    data-testid={`delete-case-${cs.id}`}
                    onClick={() => deleteCase(cs)}
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    title="Hapus catatan"
                    aria-label="Hapus catatan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 break-words leading-relaxed">{cs.desc}</p>
              {cs.followup && (
                <div className="text-xs text-slate-500 dark:text-slate-400 break-words">
                  <strong>Tindak lanjut:</strong> {cs.followup}
                </div>
              )}
              {cs.syncPoints && Number(cs.pointsVal) !== 0 && (
                <div className="text-[11px] font-semibold font-mono-num text-slate-600 dark:text-slate-300">
                  Poin perilaku: <span className={cs.pointsVal > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                    {cs.pointsVal > 0 ? `+${cs.pointsVal}` : cs.pointsVal}
                  </span>
                </div>
              )}
              <div className="flex flex-wrap gap-3 pt-1">
                {cs.photo && (
                  <button
                    type="button"
                    onClick={() =>
                      openMedia({
                        src: cs.photo!,
                        title: `Bukti: ${cs.title}`,
                        subtitle: `${st?.name || ''} · ${cs.date}`
                      })
                    }
                    className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700"
                  >
                    <img src={cs.photo} alt={cs.title} className="w-28 h-20 object-cover" />
                    <span className="absolute bottom-1 right-1 p-1 rounded bg-slate-900/70 text-white">
                      <Maximize2 className="w-3 h-3" />
                    </span>
                  </button>
                )}
                {cs.parentSign && (
                  <button
                    type="button"
                    onClick={() =>
                      openMedia({
                        src: cs.parentSign!,
                        title: `TTD Wali: ${st?.name || ''}`,
                        subtitle: `Ditandatangani ${cs.parentSignAt}`
                      })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white text-slate-900 text-xs inline-flex items-center gap-2"
                  >
                    <img src={cs.parentSign} alt="TTD Wali" className="h-10 object-contain" />
                    <Maximize2 className="w-3.5 h-3.5 text-[#0A6C4F]" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
        {filteredCases.length === 0 && (
          <div className="lg:col-span-2 p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
            Belum ada catatan prestasi, kasus, atau bimbingan konseling pada filter ini. Klik <strong>Tambah Catatan</strong> untuk menambahkan.
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editingCase ? 'Edit Catatan Prestasi / Kasus / BK' : 'Tambah Catatan Prestasi / Kasus / BK'}
        size="lg"
        onClose={() => {
          setModalOpen(false);
          setEditingCase(null);
        }}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingCase(null);
              }}
              className="px-4 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              data-testid="btn-save-case"
              onClick={saveCase}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              {editingCase ? 'Simpan Perubahan' : 'Simpan Catatan'}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Murid *</label>
              <select
                value={form.studentId}
                onChange={e => setForm({ ...form, studentId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {filteredStudents.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.classId})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Jenis Catatan</label>
              <select
                value={form.type}
                onChange={e => {
                  const t = e.target.value as CaseRecord['type'];
                  setForm({ ...form, type: t, category: CASE_CATS[t][0] });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {Object.keys(CASE_CATS).map(k => <option key={k} value={k}>{k}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Kategori</label>
              <select
                value={form.category}
                onChange={e => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {(CASE_CATS[form.type] || []).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Status & Tanggal</label>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={form.status}
                  onChange={e => setForm({ ...form, status: e.target.value as CaseRecord['status'] })}
                  className="px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Proses">Proses</option>
                  <option value="Pantau">Pantau</option>
                  <option value="Selesai">Selesai</option>
                </select>
                <input
                  type="date"
                  value={form.date}
                  onChange={e => setForm({ ...form, date: e.target.value })}
                  className="px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
          </div>
          <input
            value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })}
            placeholder="Judul singkat catatan *"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <textarea
            value={form.desc}
            onChange={e => setForm({ ...form, desc: e.target.value })}
            rows={2}
            placeholder="Kronologi / uraian..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <input
            value={form.followup}
            onChange={e => setForm({ ...form, followup: e.target.value })}
            placeholder="Tindak lanjut..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={form.syncPoints}
                onChange={e => setForm({ ...form, syncPoints: e.target.checked })}
              />
              Hubungkan ke Saldo Poin Perilaku
            </label>
            {form.syncPoints && (
              <input
                type="number"
                value={form.pointsVal}
                onChange={e => setForm({ ...form, pointsVal: Number(e.target.value) })}
                placeholder="+15 / -5"
                className="w-24 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-num"
              />
            )}
          </div>
          <div>
            <label className="block font-semibold mb-1">Bukti Foto (opsional, bisa diperbesar layar penuh)</label>
            <div className="flex flex-wrap items-center gap-3">
              {form.photo && (
                <div className="relative inline-block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                  <img src={form.photo} alt="Pratinjau bukti" className="w-24 h-16 object-cover" />
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, photo: null }))}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                    title="Hapus foto bukti"
                    aria-label="Hapus foto bukti"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 font-semibold">
                <ImageIcon className="w-4 h-4 text-[#0A6C4F]" /> {form.photo ? 'Ganti Foto Bukti' : 'Pilih Foto Bukti'}
                <input type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
              </label>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Tanda Tangan Digital Wali / Ortu (opsional)</label>
            <SignaturePad
              key={`sig_${formKey}`}
              initialDataUrl={form.parentSign}
              onChange={v => setForm(f => ({ ...f, parentSign: v }))}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

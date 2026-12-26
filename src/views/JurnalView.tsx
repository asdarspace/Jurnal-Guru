import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Image as ImageIcon,
  Maximize2,
  Plus,
  Printer,
  Share2,
  Trash2,
  Users
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PrintHeader, PrintSignature } from '../components/PrintHeader';
import {
  formatAttendanceShort,
  getClassesForSchool,
  getEffectiveClassFilter,
  getEffectiveMapelFilter,
  getSchoolForClass,
  getSubjectsForClass,
  getTpsForMapel
} from '../domain/calculations';
import { JournalItem } from '../types';
import { compressImage, csvCell, downloadTextFile, getTodayISO, uid } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { ViewProps } from './viewTypes';

export function JurnalView({ state, updateState, toast, openMedia, openShare }: ViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JournalItem | null>(null);
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const globalClassFilter = getEffectiveClassFilter(state);
  const globalMapelFilter = getEffectiveMapelFilter(state);
  const [classFilter, setClassFilter] = useState(globalClassFilter);
  useEffect(() => {
    setClassFilter(globalClassFilter);
  }, [globalClassFilter]);
  const [form, setForm] = useState({
    classId: state.activeClassId,
    mapel: state.activeMapel,
    date: getTodayISO(),
    period: '1–2',
    topic: '',
    method: '',
    att: '',
    reflection: '',
    followup: '',
    photo: null as string | null,
    tpId: ''
  });

  const classes = getClassesForSchool(state, state.activeSchoolId);
  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return state.journals
      .filter(jn => {
        if (state.activeSchoolId !== 'ALL' && jn.schoolId !== state.activeSchoolId) return false;
        if (classFilter !== 'ALL' && jn.classId !== classFilter) return false;
        if (globalMapelFilter !== 'ALL' && jn.mapel !== globalMapelFilter) return false;
        if (monthFilter && !jn.date.startsWith(monthFilter)) return false;
        if (!q) return true;
        return (
          jn.topic.toLowerCase().includes(q) ||
          jn.mapel.toLowerCase().includes(q) ||
          jn.classId.toLowerCase().includes(q) ||
          (jn.method || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.journals, state.activeSchoolId, classFilter, globalMapelFilter, monthFilter, search]);

  const openNew = () => {
    setEditing(null);
    const defaultCid = classes[0]?.id || state.activeClassId;
    const subs = getSubjectsForClass(state, defaultCid);
    setForm({
      classId: defaultCid,
      mapel: subs.includes(state.activeMapel) ? state.activeMapel : subs[0] || state.activeMapel,
      date: getTodayISO(),
      period: '1–2',
      topic: '',
      method: '',
      att: '',
      reflection: '',
      followup: '',
      photo: null,
      tpId: ''
    });
    setModalOpen(true);
  };

  const openEdit = (jn: JournalItem) => {
    setEditing(jn);
    setForm({
      classId: jn.classId,
      mapel: jn.mapel,
      date: jn.date,
      period: jn.period,
      topic: jn.topic,
      method: jn.method,
      att: jn.att,
      reflection: jn.reflection,
      followup: jn.followup,
      photo: jn.photo,
      tpId: jn.tpId || ''
    });
    setModalOpen(true);
  };

  const pullAttendanceSummary = () => {
    const dayMap = state.attendance[form.date]?.[form.classId];
    if (!dayMap || Object.keys(dayMap).length === 0) {
      toast('Belum ada presensi tersimpan untuk tanggal & kelas ini', 'warn');
      return;
    }
    const short = formatAttendanceShort(dayMap);
    setForm(f => ({ ...f, att: short }));
    toast(`Kehadiran diambil otomatis: ${short}`);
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

  const saveJournal = () => {
    if (!form.topic.trim()) return toast('Materi / topik pembelajaran wajib diisi', 'warn');
    const cls = state.classes.find(c => c.id === form.classId);
    const schoolId = cls?.schoolId || state.schools[0]?.id || '';
    if (editing) {
      updateState(prev => ({
        ...prev,
        journals: prev.journals.map(j =>
          j.id === editing.id
            ? {
                ...j,
                schoolId,
                ...form,
                topic: form.topic.trim(),
                updatedAt: new Date().toISOString()
              }
            : j
        )
      }));
      toast('Jurnal mengajar diperbarui');
    } else {
      updateState(prev => ({
        ...prev,
        journals: [
          {
            id: uid('jn'),
            schoolId,
            ...form,
            topic: form.topic.trim(),
            updatedAt: new Date().toISOString()
          },
          ...prev.journals
        ]
      }));
      toast('Jurnal mengajar disimpan');
    }
    setModalOpen(false);
  };

  const exportCSV = () => {
    const head = ['Tanggal', 'Sekolah', 'Kelas', 'Mapel', 'Jam', 'Topik', 'Metode', 'Kehadiran', 'Refleksi', 'Tindak Lanjut'];
    const lines = [head.map(csvCell).join(',')];
    for (const j of filtered) {
      const sch = state.schools.find(s => s.id === j.schoolId)?.name || '';
      lines.push(
        [j.date, sch, j.classId, j.mapel, j.period, j.topic, j.method, j.att, j.reflection, j.followup]
          .map(csvCell)
          .join(',')
      );
    }
    downloadTextFile(`jurnal-mengajar-${monthFilter || getTodayISO()}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
    toast('Jurnal CSV diunduh');
  };

  const activeSchool = getSchoolForClass(state, classFilter !== 'ALL' ? classFilter : state.activeClassId);

  const shareJurnal = () => {
    const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
      const pool = state.journals
        .filter(j => {
          if (sel.schoolIds.length > 0 && !sel.schoolIds.includes(j.schoolId)) return false;
          if (sel.classIds.length > 0 && !sel.classIds.includes(j.classId)) return false;
          if (sel.subjects.length > 0 && !sel.subjects.includes(j.mapel)) return false;
          if (sel.themes.length > 0 && !sel.themes.includes(j.topic)) return false;
          if (sel.itemIds.length > 0 && !sel.itemIds.includes(j.id)) return false;
          return true;
        })
        .sort((a, b) => b.date.localeCompare(a.date));
      const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSchool;
      return {
        title: 'Laporan Jurnal Mengajar Harian',
        subtitle: `${monthFilter ? `Periode ${monthFilter}` : 'Semua Periode'} · ${pool.length} entri`,
        school: targetSch,
        profile: state.profile,
        meta: [
          { label: 'Total Entri', value: `${pool.length} jurnal` },
          { label: 'Cakupan', value: sel.classIds.length ? sel.classIds.join(', ') : 'Semua Kelas' }
        ],
        columns: ['Tanggal', 'Kelas', 'Mapel', 'Jam', 'Topik / Materi', 'Metode', 'Kehadiran', 'Refleksi'],
        rows: pool.map(j => [j.date, j.classId, j.mapel, j.period, j.topic, j.method || '-', j.att || '-', j.reflection || '-']),
        fileBaseName: `jurnal-mengajar-${monthFilter || getTodayISO()}`,
        whatsappIntro: `Berikut rekap jurnal mengajar harian (${pool.length} entri).`,
        includeSignatures: true
      };
    };
    openShare({
      ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
      scopeConfig: {
        allowModes: ['all', 'sekolah', 'kelas'],
        schools: state.schools.map(s => ({ id: s.id, label: s.name })),
        classes: state.classes.map(c => ({ id: c.id, label: c.name })),
        subjects: Array.from(new Set(state.journals.map(j => j.mapel))).map(m => ({ id: m, label: m })),
        themesLabel: 'Per Topik / Tema',
        themes: Array.from(new Set(state.journals.map(j => j.topic).filter(Boolean))).map(t => ({ id: t, label: t })),
        itemsLabel: 'Per Satuan Jurnal',
        items: state.journals.map(j => ({ id: j.id, label: `${j.date} · ${j.topic}`, sub: `${j.classId} · ${j.mapel}` }))
      },
      dynamicBuilder: buildDoc
    });
  };

  return (
    <div className="space-y-4">
      <PrintHeader
        school={activeSchool}
        profile={state.profile}
        title="Jurnal Mengajar Harian"
        subtitle={`Total ${filtered.length} entri jurnal${monthFilter ? ` · Periode ${monthFilter}` : ''}${classFilter !== 'ALL' ? ` · Kelas ${classFilter}` : ''}`}
      />

      <div className="space-y-2.5 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Cari materi, metode, mapel, atau kelas..."
            className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
          />
          <select
            value={classFilter}
            onChange={e => setClassFilter(e.target.value)}
            className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <input
            type="month"
            value={monthFilter}
            onChange={e => setMonthFilter(e.target.value)}
            className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            title="Filter bulan"
          />
          {monthFilter && (
            <button type="button" onClick={() => setMonthFilter('')} className="text-xs font-semibold text-rose-600">
              Reset
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">Menampilkan {filtered.length} catatan jurnal</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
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
            <button
              type="button"
              data-testid="jurnal-share-wa"
              onClick={shareJurnal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              <Share2 className="w-4 h-4" /> Bagikan
            </button>
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Tambah Jurnal
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map(jn => {
          const sch = state.schools.find(s => s.id === jn.schoolId);
          return (
            <article
              key={jn.id}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 break-inside-avoid"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono-num text-[#0A6C4F] dark:text-emerald-400 font-bold">
                    {jn.date} · Jam {jn.period} · {jn.classId} ({sch?.level || ''})
                  </div>
                  <h3 className="font-bold text-sm mt-0.5">{jn.mapel}: {jn.topic}</h3>
                </div>
                <div className="flex items-center gap-1 no-print shrink-0">
                  <button
                    type="button"
                    data-testid={`edit-jurnal-${jn.id}`}
                    onClick={() => openEdit(jn)}
                    className="p-1.5 rounded-lg text-[#0A6C4F] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                    title="Edit jurnal"
                    aria-label="Edit jurnal"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateState(prev => ({ ...prev, journals: prev.journals.filter(x => x.id !== jn.id) }))}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    title="Hapus jurnal"
                    aria-label="Hapus jurnal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                {jn.method && <div><strong>Metode:</strong> {jn.method}</div>}
                {jn.att && <div><strong>Kehadiran:</strong> {jn.att}</div>}
                {jn.reflection && <div><strong>Refleksi:</strong> {jn.reflection}</div>}
                {jn.followup && <div><strong>Tindak lanjut:</strong> {jn.followup}</div>}
              </div>
              {jn.photo && (
                <button
                  type="button"
                  onClick={() =>
                    openMedia({
                      src: jn.photo!,
                      title: `Foto KBM: ${jn.topic}`,
                      subtitle: `${jn.date} · ${jn.classId} · ${jn.mapel}`,
                      filename: `jurnal-${jn.id}.jpg`
                    })
                  }
                  className="group relative inline-block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700"
                >
                  <img src={jn.photo} alt={jn.topic} className="w-40 h-28 object-cover" />
                  <span className="absolute bottom-1.5 right-1.5 px-2 py-1 rounded-lg bg-slate-900/75 text-white text-[10px] font-semibold inline-flex items-center gap-1 no-print">
                    <Maximize2 className="w-3 h-3" /> Perbesar
                  </span>
                </button>
              )}
            </article>
          );
        })}
        {filtered.length === 0 && (
          <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
            Tidak ada jurnal yang sesuai filter. Klik <strong>+ Tambah Jurnal</strong> untuk mencatat KBM baru.
          </div>
        )}
      </div>

      <PrintSignature school={activeSchool} profile={state.profile} />

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Jurnal Mengajar' : 'Tambah Jurnal Mengajar'}
        onClose={() => setModalOpen(false)}
        footer={
          <button
            type="button"
            onClick={saveJournal}
            className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
          >
            Simpan Jurnal
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Tanggal</label>
              <input
                type="date"
                value={form.date}
                onChange={e => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Jam Ke-</label>
              <input
                value={form.period}
                onChange={e => setForm({ ...form, period: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Kelas</label>
              <select
                value={form.classId}
                onChange={e => {
                  const cid = e.target.value;
                  const subs = getSubjectsForClass(state, cid);
                  setForm({ ...form, classId: cid, mapel: subs.includes(form.mapel) ? form.mapel : subs[0] || form.mapel });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {state.classes.map(c => {
                  const s = state.schools.find(x => x.id === c.schoolId);
                  return <option key={c.id} value={c.id}>{c.name} ({s?.level})</option>;
                })}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Mata Pelajaran</label>
              <select
                value={form.mapel}
                onChange={e => setForm({ ...form, mapel: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {getSubjectsForClass(state, form.classId).map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Ambil Topik dari TP (opsional)</label>
            <select
              value={form.tpId}
              onChange={e => {
                const tpId = e.target.value;
                const found = (state.tps || []).find(t => t.id === tpId);
                setForm(f => ({ ...f, tpId, topic: found ? found.desc : f.topic }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">— Tulis topik manual —</option>
              {getTpsForMapel(state, form.mapel, form.classId).map(t => (
                <option key={t.id} value={t.id}>{t.code} — {t.desc.slice(0, 65)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Materi / Topik *</label>
            <input
              value={form.topic}
              onChange={e => setForm({ ...form, topic: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Metode / Model Pembelajaran</label>
              <input
                value={form.method}
                onChange={e => setForm({ ...form, method: e.target.value })}
                placeholder="Mis. Diskusi kelompok, LKPD"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold">Ringkas Kehadiran</label>
                <button
                  type="button"
                  data-testid="btn-pull-att"
                  onClick={pullAttendanceSummary}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A6C4F] dark:text-emerald-400 hover:underline"
                >
                  <Users className="w-3 h-3" /> Ambil dari Presensi
                </button>
              </div>
              <input
                value={form.att}
                onChange={e => setForm({ ...form, att: e.target.value })}
                placeholder="H:7 T:0 I:0 S:1 A:0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Refleksi KBM</label>
            <textarea
              value={form.reflection}
              onChange={e => setForm({ ...form, reflection: e.target.value })}
              rows={2}
              placeholder="Catatan pencapaian murid atau kendala di kelas..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Tindak Lanjut / Remedial / PR</label>
            <input
              value={form.followup}
              onChange={e => setForm({ ...form, followup: e.target.value })}
              placeholder="Mis. Pengayaan soal HOTS atau pendampingan 2 murid..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Dokumentasi Foto (bisa diperbesar layar penuh)</label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold">
                <ImageIcon className="w-4 h-4 text-[#0A6C4F]" /> Pilih Foto
                <input type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
              </label>
              {form.photo && (
                <>
                  <button
                    type="button"
                    onClick={() => openMedia({ src: form.photo!, title: 'Pratinjau Foto Jurnal' })}
                    className="text-[#0A6C4F] font-semibold inline-flex items-center gap-1"
                  >
                    <Maximize2 className="w-3.5 h-3.5" /> Lihat Penuh
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, photo: null }))}
                    className="text-rose-600 font-semibold"
                  >
                    Hapus Foto
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

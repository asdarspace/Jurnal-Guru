import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Copy, Edit3, FileText, Maximize2, Paperclip, Plus, Printer, RotateCcw, Search, Share2, Target, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { PrintHeader, PrintSignature } from '../components/PrintHeader';
import { RichTextDisplay, RichTextEditor } from '../components/RichTextEditor';
import {
  ensureSubjectsSynced,
  getClassesForSchool,
  getEffectiveClassFilter,
  getEffectiveMapelFilter,
  getSchoolForClass,
  getSubjectsForClass,
  getSubjectsForScope,
  getTpsForMapel
} from '../domain/calculations';
import { ModulItem } from '../types';
import { compressImage, isPdfDataUrl, readFileAsDataURL, uid } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { CpTpAtpView } from './CpTpAtpView';
import { ViewProps } from './viewTypes';

export function ModulView(props: ViewProps & { defaultSection?: 'modul' | 'cptpatp' }) {
  const { state, updateState, toast, openMedia, openShare, defaultSection } = props;
  const [section, setSection] = useState<'modul' | 'cptpatp'>(defaultSection || 'modul');
  const [modalOpen, setModalOpen] = useState(false);
  const [kindFilter, setKindFilter] = useState<'ALL' | 'Materi' | 'RPM'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const globalClassFilter = getEffectiveClassFilter(state);
  const globalMapelFilter = getEffectiveMapelFilter(state);
  const [schoolFilter, setSchoolFilter] = useState<string>(state.activeSchoolId || 'ALL');
  const [classFilter, setClassFilter] = useState<string>(globalClassFilter);
  const [mapelFilter, setMapelFilter] = useState<string>(globalMapelFilter);
  const [editing, setEditing] = useState<ModulItem | null>(null);
  const [printModulId, setPrintModulId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<ModulItem, 'id'>>({
    kind: 'Materi',
    classId: state.activeClassId,
    mapel: state.activeMapel,
    alokasi: '2 x 35 menit',
    title: '',
    tujuan: '',
    tpId: '',
    isi: '',
    refLink: '',
    asesmen: '',
    attachmentName: '',
    attachmentData: null
  });

  useEffect(() => {
    if (defaultSection) setSection(defaultSection);
  }, [defaultSection]);

  useEffect(() => {
    setSchoolFilter(state.activeSchoolId || 'ALL');
    setClassFilter(globalClassFilter);
    setMapelFilter(globalMapelFilter);
  }, [state.activeSchoolId, globalClassFilter, globalMapelFilter]);

  const filterClasses = useMemo(
    () => getClassesForSchool(state, schoolFilter),
    [state, schoolFilter]
  );

  const filterSubjects = useMemo(() => {
    return getSubjectsForScope(state, schoolFilter, classFilter);
  }, [state, schoolFilter, classFilter]);

  const q = searchQuery.trim().toLowerCase();
  const filtered = state.moduls.filter(m => {
    if (kindFilter !== 'ALL' && m.kind !== kindFilter) return false;
    if (schoolFilter !== 'ALL') {
      const cls = state.classes.find(c => c.id === m.classId);
      if (!cls || cls.schoolId !== schoolFilter) return false;
    }
    if (classFilter !== 'ALL' && m.classId !== classFilter) return false;
    if (mapelFilter !== 'ALL' && m.mapel !== mapelFilter) return false;
    if (q) {
      const hay = `${m.title} ${m.mapel} ${m.tujuan} ${m.isi} ${m.asesmen} ${m.attachmentName || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const hasActiveFilter = Boolean(q || schoolFilter !== 'ALL' || classFilter !== 'ALL' || mapelFilter !== 'ALL' || kindFilter !== 'ALL');
  const printModul = printModulId ? state.moduls.find(m => m.id === printModulId) : null;
  const printSchool = printModul ? getSchoolForClass(state, printModul.classId) : undefined;

  const openNew = () => {
    setEditing(null);
    setForm({
      kind: 'Materi',
      classId: state.activeClassId,
      mapel: state.activeMapel,
      alokasi: '2 x 35 menit',
      title: '',
      tujuan: '',
      tpId: '',
      isi: '',
      refLink: '',
      asesmen: '',
      attachmentName: '',
      attachmentData: null
    });
    setModalOpen(true);
  };

  const openEdit = (m: ModulItem) => {
    setEditing(m);
    setForm({
      kind: m.kind,
      classId: m.classId,
      mapel: m.mapel,
      alokasi: m.alokasi,
      title: m.title,
      tujuan: m.tujuan,
      tpId: m.tpId || '',
      isi: m.isi,
      refLink: m.refLink,
      asesmen: m.asesmen,
      attachmentName: m.attachmentName,
      attachmentData: m.attachmentData
    });
    setModalOpen(true);
  };

  const handlePrintSingle = (id: string) => {
    setPrintModulId(id);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => setPrintModulId(null), 500);
    }, 120);
  };

  const handleAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = file.type.startsWith('image/')
        ? await compressImage(file, 1400, 0.85)
        : await readFileAsDataURL(file);
      setForm(f => ({ ...f, attachmentName: file.name, attachmentData: dataUrl }));
      toast(`Lampiran "${file.name}" dimuat`);
    } catch {
      toast('Gagal membaca lampiran', 'err');
    }
  };

  const handleOpenLocalPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataURL(file);
      openMedia({
        src: dataUrl,
        title: file.name,
        subtitle: 'Pratinjau Dokumen PDF',
        filename: file.name,
        kind: 'pdf'
      });
    } catch {
      toast('Gagal membuka file PDF', 'err');
    }
  };

  const saveModul = () => {
    if (!form.title.trim()) return toast('Judul materi/RPM wajib diisi', 'warn');
    if (editing) {
      updateState(prev =>
        ensureSubjectsSynced(
          {
            ...prev,
            moduls: prev.moduls.map(m => (m.id === editing.id ? { ...editing, ...form, updatedAt: new Date().toISOString() } : m))
          },
          form.mapel ? [form.mapel] : [],
          form.classId ? [form.classId] : []
        )
      );
      toast('Dokumen diperbarui');
    } else {
      updateState(prev =>
        ensureSubjectsSynced(
          {
            ...prev,
            moduls: [{ id: uid('md'), ...form, updatedAt: new Date().toISOString() }, ...prev.moduls]
          },
          form.mapel ? [form.mapel] : [],
          form.classId ? [form.classId] : []
        )
      );
      toast('Dokumen baru ditambahkan');
    }
    setModalOpen(false);
  };

  const copyModul = async (m: ModulItem) => {
    const txt = `${m.title}\nKelas: ${m.classId} | Mapel: ${m.mapel} | Alokasi: ${m.alokasi}\n\nTujuan:\n${m.tujuan}\n\nIsi:\n${m.isi}\n\nAsesmen:\n${m.asesmen}`;
    try {
      await navigator.clipboard.writeText(txt);
      toast('Dokumen disalin!');
    } catch {
      toast('Tidak dapat menyalin otomatis', 'warn');
    }
  };

  const shareSingleModul = (m: ModulItem) => {
    const sch = getSchoolForClass(state, m.classId);
    const sections: { heading: string; text: string }[] = [];
    if (m.tujuan) sections.push({ heading: 'Tujuan Pembelajaran', text: m.tujuan });
    if (m.isi) sections.push({ heading: 'Materi / Langkah Pembelajaran', text: m.isi });
    if (m.asesmen) sections.push({ heading: 'Rencana Asesmen', text: m.asesmen });
    if (m.refLink) sections.push({ heading: 'Referensi', text: m.refLink });
    openShare({
      title: `${m.kind}: ${m.title}`,
      subtitle: `Kelas ${m.classId} · ${m.mapel} · Alokasi ${m.alokasi}`,
      school: sch,
      profile: state.profile,
      meta: [
        { label: 'Jenis', value: m.kind },
        { label: 'Kelas', value: m.classId },
        { label: 'Mata Pelajaran', value: m.mapel },
        { label: 'Alokasi Waktu', value: m.alokasi }
      ],
      sections,
      columns: ['Komponen', 'Keterangan'],
      rows: [
        ['Jenis Dokumen', m.kind],
        ['Kelas / Mapel', `${m.classId} / ${m.mapel}`],
        ['Alokasi Waktu', m.alokasi],
        ['Lampiran', m.attachmentName || '-']
      ],
      fileBaseName: `${m.kind}-${m.classId}-${m.title}`,
      whatsappIntro: `Berikut dokumen ${m.kind} "${m.title}" (${m.mapel}, kelas ${m.classId}).`,
      includeSignatures: true
    });
  };

  const shareModulList = () => {
    const activeSch = getSchoolForClass(state, state.activeClassId);
    const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
      const pool = state.moduls.filter(m => {
        const cls = state.classes.find(c => c.id === m.classId);
        if (sel.kinds.length > 0 && !sel.kinds.includes(m.kind)) return false;
        if (sel.subjects.length > 0 && !sel.subjects.includes(m.mapel)) return false;
        if (sel.classIds.length > 0 && !sel.classIds.includes(m.classId)) return false;
        if (sel.schoolIds.length > 0 && (!cls || !sel.schoolIds.includes(cls.schoolId))) return false;
        if (sel.themes.length > 0 && !sel.themes.includes(m.title)) return false;
        if (sel.itemIds.length > 0 && !sel.itemIds.includes(m.id)) return false;
        return true;
      });
      const kindTitle = sel.kinds.length === 1 ? sel.kinds[0] : 'Materi Ajar & RPM';
      const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSch;
      return {
        title: `Daftar ${kindTitle}`,
        subtitle: `${sel.subjects.length ? sel.subjects.join(', ') : 'Semua Mapel'} · ${sel.classIds.length ? sel.classIds.join(', ') : 'Semua Kelas'}`,
        school: targetSch,
        profile: state.profile,
        meta: [
          { label: 'Jenis', value: sel.kinds.length ? sel.kinds.join(' & ') : 'Materi & RPM' },
          { label: 'Total Dokumen', value: String(pool.length) }
        ],
        columns: ['No', 'Jenis', 'Kelas', 'Mapel', 'Judul Dokumen', 'Alokasi', 'Tujuan'],
        rows: pool.map((m, i) => [i + 1, m.kind, m.classId, m.mapel, m.title, m.alokasi, (m.tujuan || '-').slice(0, 90)]),
        fileBaseName: `daftar-${kindTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        whatsappIntro: `Berikut daftar ${pool.length} dokumen ${kindTitle}.`,
        includeSignatures: true
      };
    };
    const defaultKinds = kindFilter === 'ALL' ? [] : [kindFilter];
    openShare({
      ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: defaultKinds, themes: [], itemIds: [] }),
      scopeConfig: {
        allowModes: ['all', 'sekolah', 'kelas'],
        kindsLabel: 'Pilih Terpisah: Materi / RPM',
        kinds: [
          { id: 'Materi', label: 'Materi Ajar' },
          { id: 'RPM', label: 'RPM (Rencana Pembelajaran Mendalam)' }
        ],
        defaultKinds,
        schools: state.schools.map(s => ({ id: s.id, label: s.name })),
        classes: state.classes.map(c => ({ id: c.id, label: c.name })),
        subjects: Array.from(new Set(state.moduls.map(m => m.mapel))).map(mp => ({ id: mp, label: mp })),
        themesLabel: 'Per Tema / Judul',
        themes: Array.from(new Set(state.moduls.map(m => m.title))).map(t => ({ id: t, label: t })),
        itemsLabel: 'Per Satuan Dokumen',
        items: state.moduls.map(m => ({ id: m.id, label: `${m.kind}: ${m.title}`, sub: `${m.mapel} · Kelas ${m.classId}` }))
      },
      dynamicBuilder: buildDoc
    });
  };

  return (
    <div className="space-y-4">
      {printModul && (
        <div className="print-only space-y-4 text-sm text-slate-900">
          <PrintHeader
            school={printSchool}
            profile={state.profile}
            title={`${printModul.kind}: ${printModul.title}`}
            subtitle={`Kelas ${printModul.classId} · ${printModul.mapel} · Alokasi ${printModul.alokasi}`}
          />
          {printModul.tujuan && (
            <section className="space-y-1">
              <h4 className="font-bold uppercase text-xs tracking-wide border-b border-slate-300 pb-0.5">
                Tujuan Pembelajaran
              </h4>
              <div className="whitespace-pre-line text-xs leading-relaxed">{printModul.tujuan}</div>
            </section>
          )}
          <section className="space-y-1">
            <h4 className="font-bold uppercase text-xs tracking-wide border-b border-slate-300 pb-0.5">
              Materi / Langkah Pembelajaran
            </h4>
            <RichTextDisplay text={printModul.isi} />
          </section>
          {printModul.asesmen && (
            <section className="space-y-1">
              <h4 className="font-bold uppercase text-xs tracking-wide border-b border-slate-300 pb-0.5">
                Rencana Asesmen
              </h4>
              <div className="text-xs leading-relaxed">{printModul.asesmen}</div>
            </section>
          )}
          {printModul.refLink && (
            <section className="text-xs text-slate-600">
              <strong>Referensi:</strong> {printModul.refLink}
            </section>
          )}
          <PrintSignature school={printSchool} profile={state.profile} />
        </div>
      )}

      {/* Top Section Switcher: Materi & RPM | CP, TP, & ATP */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 no-print">
        <button
          type="button"
          data-testid="modul-section-modul"
          onClick={() => setSection('modul')}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold transition-all ${
            section === 'modul'
              ? 'bg-[#0A6C4F] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Materi &amp; RPM ({state.moduls.length})
        </button>
        <button
          type="button"
          data-testid="modul-section-cptpatp"
          onClick={() => setSection('cptpatp')}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs font-bold transition-all ${
            section === 'cptpatp'
              ? 'bg-[#0A6C4F] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Target className="w-4 h-4" />
          CP, TP, &amp; ATP ({(state.cps || []).length + (state.tps || []).length + (state.atps || []).length})
        </button>
      </div>

      {section === 'cptpatp' ? (
        <CpTpAtpView {...props} />
      ) : (
        <>
          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 no-print">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                {(['ALL', 'Materi', 'RPM'] as const).map(k => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKindFilter(k)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      kindFilter === k ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {k === 'ALL' ? 'Semua' : k}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label
                  data-testid="btn-open-local-pdf"
                  className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-[#0D6A56]/35 bg-teal-50/70 dark:bg-teal-950/50 text-[#0D6A56] dark:text-teal-300 text-xs font-semibold hover:bg-teal-100/70 transition-colors"
                >
                  <FileText className="w-4 h-4" /> Buka PDF
                  <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={handleOpenLocalPdf} />
                </label>
                <button
                  type="button"
                  data-testid="modul-share-wa"
                  onClick={shareModulList}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <Share2 className="w-4 h-4" /> Bagikan
                </button>
                <button
                  type="button"
                  onClick={openNew}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" /> Buat Materi / RPM
                </button>
              </div>
            </div>

            {/* Inline search & School/Class/Mapel filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  data-testid="modul-search-input"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Cari judul, tujuan, isi..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800"
                />
              </div>
              <select
                data-testid="modul-filter-school"
                value={schoolFilter}
                onChange={e => {
                  setSchoolFilter(e.target.value);
                  setClassFilter('ALL');
                }}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
              >
                <option value="ALL">Semua Lembaga</option>
                {state.schools.map(s => (
                  <option key={s.id} value={s.id}>{s.level} · {s.name}</option>
                ))}
              </select>
              <select
                data-testid="modul-filter-class"
                value={classFilter}
                onChange={e => setClassFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
              >
                <option value="ALL">Semua Kelas</option>
                {filterClasses.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <div className="flex gap-1.5">
                <select
                  data-testid="modul-filter-mapel"
                  value={mapelFilter}
                  onChange={e => setMapelFilter(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
                >
                  <option value="ALL">Semua Mapel</option>
                  {filterSubjects.map(mp => (
                    <option key={mp} value={mp}>{mp}</option>
                  ))}
                </select>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setKindFilter('ALL');
                      setSearchQuery('');
                      setSchoolFilter('ALL');
                      setClassFilter('ALL');
                      setMapelFilter('ALL');
                    }}
                    title="Reset filter"
                    aria-label="Reset filter"
                    className="px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className={`space-y-3 ${printModul ? 'no-print' : ''}`}>
        {filtered.map(m => (
          <article
            key={m.id}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#0A6C4F] dark:text-emerald-400">
                  {m.kind} · {m.classId} · {m.mapel} · {m.alokasi}
                </div>
                <h3 className="font-bold text-base mt-0.5">{m.title}</h3>
              </div>
              <div className="flex items-center gap-1 no-print shrink-0">
                <button
                  type="button"
                  data-testid={`edit-modul-${m.id}`}
                  onClick={() => openEdit(m)}
                  className="p-2 rounded-lg text-[#0A6C4F] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                  title="Edit dokumen"
                  aria-label="Edit dokumen"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-testid={`print-modul-${m.id}`}
                  onClick={() => handlePrintSingle(m.id)}
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Cetak A4 dokumen ini"
                  aria-label="Cetak A4 dokumen ini"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shareSingleModul(m)}
                  className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                  title="Bagikan (5 format resmi)"
                  aria-label="Bagikan"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => copyModul(m)}
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Salin teks dokumen"
                  aria-label="Salin teks dokumen"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => updateState(prev => ({ ...prev, moduls: prev.moduls.filter(x => x.id !== m.id) }))}
                  className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Hapus dokumen"
                  aria-label="Hapus dokumen"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            {m.tujuan && (
              <div className="text-xs bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl">
                <strong>Tujuan:</strong>
                <div className="whitespace-pre-line mt-0.5">{m.tujuan}</div>
              </div>
            )}
            <RichTextDisplay text={m.isi} />
            {m.asesmen && (
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <strong>Asesmen:</strong> {m.asesmen}
              </div>
            )}
            {m.attachmentData && (
              <button
                type="button"
                onClick={() =>
                  openMedia({
                    src: m.attachmentData!,
                    title: m.attachmentName || m.title,
                    subtitle: `${m.kind} · ${m.mapel}`,
                    filename: m.attachmentName || 'lampiran',
                    kind: isPdfDataUrl(m.attachmentData) ? 'pdf' : 'image'
                  })
                }
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#E6F4EF] dark:bg-emerald-950/60 text-[#0A6C4F] dark:text-emerald-300 text-xs font-semibold"
              >
                <FileText className="w-4 h-4" />
                <span>{m.attachmentName || 'Lihat Lampiran'}</span>
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
          </article>
        ))}
        {filtered.length === 0 && (
          <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
            {hasActiveFilter
              ? 'Tidak ada dokumen yang sesuai filter pencarian.'
              : <>Belum ada dokumen {kindFilter === 'ALL' ? 'Materi atau RPM' : kindFilter}. Klik <strong>+ Buat Materi / RPM</strong> untuk menambahkan.</>}
          </div>
        )}
      </div>
        </>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Dokumen' : 'Buat Materi Ajar / RPM'}
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={
          <button
            type="button"
            onClick={saveModul}
            className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
          >
            Simpan Dokumen
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              value={form.kind}
              onChange={e => setForm({ ...form, kind: e.target.value as 'Materi' | 'RPM' })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="Materi">Materi</option>
              <option value="RPM">RPM</option>
            </select>
            <select
              value={form.classId}
              onChange={e => setForm({ ...form, classId: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {state.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={form.mapel}
              onChange={e => setForm({ ...form, mapel: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {getSubjectsForClass(state, form.classId).map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <input
              value={form.alokasi}
              onChange={e => setForm({ ...form, alokasi: e.target.value })}
              placeholder="2 x 35 menit"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <input
            value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })}
            placeholder="Judul Materi / RPM *"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <div>
            <label className="block font-semibold mb-1">Ambil dari TP (opsional, sinkron CP/TP/ATP)</label>
            <select
              value={form.tpId || ''}
              onChange={e => {
                const tpId = e.target.value;
                const found = (state.tps || []).find(t => t.id === tpId);
                setForm(f => ({ ...f, tpId, tujuan: found ? found.desc : f.tujuan }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">— Tulis tujuan manual —</option>
              {getTpsForMapel(state, form.mapel, form.classId).map(t => (
                <option key={t.id} value={t.id}>{t.code} — {t.desc.slice(0, 70)}</option>
              ))}
            </select>
          </div>
          <textarea
            value={form.tujuan}
            onChange={e => setForm({ ...form, tujuan: e.target.value })}
            rows={2}
            placeholder="Tujuan pembelajaran..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <RichTextEditor
            value={form.isi}
            onChange={isi => setForm({ ...form, isi })}
            placeholder="Tulis isi materi (gunakan [AR]...[/AR] untuk teks Arab RTL)..."
          />
          <input
            value={form.asesmen}
            onChange={e => setForm({ ...form, asesmen: e.target.value })}
            placeholder="Rencana asesmen..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold">
              <Paperclip className="w-4 h-4 text-[#0A6C4F]" /> Lampirkan Gambar / PDF
              <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleAttachment} />
            </label>
            {form.attachmentName && (
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{form.attachmentName}</span>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

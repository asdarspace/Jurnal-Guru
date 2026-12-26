import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Image as ImageIcon,
  Loader2,
  Presentation,
  Share2
} from 'lucide-react';
import {
  generateOfficialBlob,
  OfficialDocumentData,
  ShareFilterSelection,
  ShareFormat,
  ShareOptionItem,
  shareOfficialDocument,
  SharePlatform,
  triggerBlobDownload
} from '../utils/officialExport';
import { BRAND_CONFIG } from '../config/brand';
import { getAccentPalette, isSemiOnlineActive, isSupporterUnlocked, shouldHideBrandFooter } from '../domain/supporter';
import { AppAccessState } from '../types';
import { Logo } from './Logo';
import { Modal } from './Modal';

interface ShareModalProps {
  doc: OfficialDocumentData | null;
  onClose: () => void;
  toast: (text: string, type?: 'ok' | 'err' | 'info' | 'warn') => void;
  appAccess?: AppAccessState;
  onOpenDonation?: () => void;
  onMuteDonationPrompt?: () => void;
}

const FORMAT_OPTIONS: {
  id: ShareFormat;
  label: string;
  ext: string;
  desc: string;
  icon: typeof FileText;
  accent: string;
}[] = [
  {
    id: 'png',
    label: 'Gambar',
    ext: '.PNG',
    desc: 'Cocok dikirim cepat ke grup WA',
    icon: ImageIcon,
    accent: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/70'
  },
  {
    id: 'pdf',
    label: 'PDF Resmi',
    ext: '.PDF',
    desc: 'Siap cetak A4 & arsip formal',
    icon: FileText,
    accent: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70'
  },
  {
    id: 'docx',
    label: 'Word',
    ext: '.DOCX',
    desc: 'Mudah diedit ulang di MS Word',
    icon: FileText,
    accent: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/70'
  },
  {
    id: 'xlsx',
    label: 'Excel',
    ext: '.XLSX',
    desc: 'Tabel data rapi siap diolah',
    icon: FileSpreadsheet,
    accent: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70'
  },
  {
    id: 'pptx',
    label: 'PowerPoint',
    ext: '.PPTX',
    desc: 'Slide presentasi rapat / sosialisasi',
    icon: Presentation,
    accent: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70'
  }
];

const MODE_LABELS: Record<ShareFilterSelection['scopeLevel'], string> = {
  all: 'Semua',
  sekolah: 'Per Sekolah',
  kelas: 'Per Kelas',
  murid: 'Per Murid'
};

function makeInitialSelection(doc: OfficialDocumentData | null): ShareFilterSelection {
  const cfg = doc?.scopeConfig;
  const allowModes = cfg?.allowModes || ['all'];
  return {
    scopeLevel: cfg?.defaultMode || allowModes[0] || 'all',
    schoolIds: cfg?.defaultSchoolIds ? [...cfg.defaultSchoolIds] : [],
    classIds: cfg?.defaultClassIds ? [...cfg.defaultClassIds] : [],
    studentIds: cfg?.defaultStudentIds ? [...cfg.defaultStudentIds] : [],
    subjects: cfg?.defaultSubjects ? [...cfg.defaultSubjects] : [],
    kinds: cfg?.defaultKinds ? [...cfg.defaultKinds] : [],
    themes: cfg?.defaultThemes ? [...cfg.defaultThemes] : [],
    itemIds: cfg?.defaultItemIds ? [...cfg.defaultItemIds] : []
  };
}

function CheckboxGroup({
  label,
  items,
  selected,
  onToggle,
  onSelectAll,
  onClear,
  searchable
}: {
  label: string;
  items: ShareOptionItem[];
  selected: string[];
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClear: () => void;
  searchable?: boolean;
}) {
  const [q, setQ] = useState('');
  const filtered = q.trim()
    ? items.filter(it => `${it.label} ${it.sub || ''}`.toLowerCase().includes(q.toLowerCase()))
    : items;

  if (items.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-[11px] text-slate-700 dark:text-slate-200">
          {label} {selected.length > 0 ? <span className="text-[#0D6A56] dark:text-teal-300">({selected.length} dipilih)</span> : <span className="text-slate-400 font-normal">(opsional, kosong = semua)</span>}
        </span>
        <div className="flex items-center gap-2 text-[10px]">
          <button type="button" onClick={onSelectAll} className="font-semibold text-[#0D6A56] dark:text-teal-300 hover:underline">
            Pilih Semua
          </button>
          {selected.length > 0 && (
            <button type="button" onClick={onClear} className="font-semibold text-slate-500 hover:underline">
              Reset
            </button>
          )}
        </div>
      </div>
      {searchable && items.length > 6 && (
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder={`Cari ${label.toLowerCase()}...`}
          className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        />
      )}
      <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
        {filtered.map(it => {
          const checked = selected.includes(it.id);
          return (
            <label
              key={it.id}
              className={`flex items-start gap-2 px-2 py-1.5 rounded-lg border cursor-pointer text-[11px] transition-colors ${
                checked
                  ? 'border-[#0D6A56]/50 bg-teal-50/70 dark:bg-teal-950/40 text-slate-900 dark:text-teal-100'
                  : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(it.id)}
                className="mt-0.5 shrink-0"
              />
              <span className="min-w-0">
                <span className="block font-semibold leading-snug break-words">{it.label}</span>
                {it.sub && <span className="block text-[9.5px] text-slate-500 dark:text-slate-400 leading-tight break-words">{it.sub}</span>}
              </span>
            </label>
          );
        })}
        {filtered.length === 0 && (
          <div className="col-span-full text-center text-[10.5px] text-slate-400 py-2">Tidak ditemukan</div>
        )}
      </div>
    </div>
  );
}

export function ShareModal({ doc, onClose, toast, appAccess, onOpenDonation, onMuteDonationPrompt }: ShareModalProps) {
  const [selectedFormat, setSelectedFormat] = useState<ShareFormat>('pdf');
  const [nomorSurat, setNomorSurat] = useState('');
  const [includeLetterhead, setIncludeLetterhead] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(true);
  const [recipientPhone, setRecipientPhone] = useState('');
  const [busy, setBusy] = useState<'wa' | 'dl' | null>(null);
  const [showFilters, setShowFilters] = useState(true);
  const [postExportTipVisible, setPostExportTipVisible] = useState(false);
  const [localHideFooter, setLocalHideFooter] = useState(false);
  const [selection, setSelection] = useState<ShareFilterSelection>(() => makeInitialSelection(doc));

  const semiOnline = isSemiOnlineActive(appAccess);
  const supporter = isSupporterUnlocked(appAccess);
  const activeAccent = getAccentPalette(supporter ? appAccess?.accentTheme : 'emerald');
  const activeHeaderStyle = supporter ? appAccess?.exportHeaderStyle || 'classic' : 'classic';
  const effectiveHideFooter = semiOnline || (supporter && (localHideFooter || shouldHideBrandFooter(appAccess)));

  useEffect(() => {
    setSelection(makeInitialSelection(doc));
    setNomorSurat('');
    setShowFilters(true);
    setPostExportTipVisible(false);
    setLocalHideFooter(shouldHideBrandFooter(appAccess));
  }, [doc, appAccess]);

  const effectiveDoc = useMemo(() => {
    if (!doc) return null;
    if (doc.scopeConfig && doc.dynamicBuilder) {
      return doc.dynamicBuilder(selection);
    }
    return doc;
  }, [doc, selection]);

  if (!doc || !effectiveDoc) return null;

  const cfg = doc.scopeConfig;
  const hasFilters = Boolean(
    cfg &&
      doc.dynamicBuilder &&
      ((cfg.allowModes && cfg.allowModes.length > 1) ||
        (cfg.schools && cfg.schools.length > 0) ||
        (cfg.classes && cfg.classes.length > 0) ||
        (cfg.students && cfg.students.length > 0) ||
        (cfg.subjects && cfg.subjects.length > 0) ||
        (cfg.kinds && cfg.kinds.length > 0) ||
        (cfg.themes && cfg.themes.length > 0) ||
        (cfg.items && cfg.items.length > 0))
  );

  const toggleId = (
    field: 'schoolIds' | 'classIds' | 'studentIds' | 'subjects' | 'kinds' | 'themes' | 'itemIds',
    id: string
  ) => {
    setSelection(prev => {
      const list = prev[field];
      return {
        ...prev,
        [field]: list.includes(id) ? list.filter(x => x !== id) : [...list, id]
      };
    });
  };

  const setFieldAll = (
    field: 'schoolIds' | 'classIds' | 'studentIds' | 'subjects' | 'kinds' | 'themes' | 'itemIds',
    ids: string[]
  ) => {
    setSelection(prev => ({ ...prev, [field]: ids }));
  };

  const opts = {
    nomorSurat: nomorSurat.trim(),
    includeLetterhead,
    includeSignatures: includeSignatures && effectiveDoc.includeSignatures !== false,
    recipientPhone: recipientPhone.trim(),
    accentTheme: supporter ? appAccess?.accentTheme || 'emerald' : 'emerald',
    headerStyle: activeHeaderStyle,
    hideBrandFooter: effectiveHideFooter
  };

  const handleDownloadOnly = async () => {
    setBusy('dl');
    try {
      const { blob, filename } = await generateOfficialBlob(effectiveDoc, selectedFormat, opts);
      triggerBlobDownload(blob, filename);
      toast(`Dokumen ${filename} berhasil diunduh`);
      if (!supporter && !appAccess?.muteDonationPrompt) {
        setPostExportTipVisible(true);
      }
    } catch (err) {
      console.error('Export error:', err);
      toast('Gagal membuat file dokumen. Coba format lain.', 'err');
    } finally {
      setBusy(null);
    }
  };

  const handleShare = async (platform: SharePlatform) => {
    setBusy('wa');
    try {
      const result = await shareOfficialDocument(effectiveDoc, selectedFormat, opts, platform);
      if (result === 'shared-file') {
        toast('Menu berbagi perangkat dibuka');
      } else if (result === 'downloaded-wa-link') {
        toast('File diunduh & WhatsApp dibuka. Silakan lampirkan file tersebut.', 'info');
      } else if (result === 'downloaded-telegram') {
        toast('File diunduh & Telegram dibuka. Silakan lampirkan file tersebut.', 'info');
      } else if (result === 'downloaded-email') {
        toast('File diunduh & aplikasi Email dibuka. Silakan lampirkan file tersebut.', 'info');
      } else if (result === 'downloaded-copied') {
        toast('File diunduh & ringkasan teks disalin. Siap tempel di platform mana saja.');
      } else {
        toast('File resmi diunduh dan siap dibagikan ke platform pilihan Anda.', 'info');
      }
      onClose();
    } catch (err) {
      console.error('Share error:', err);
      toast('Gagal menyiapkan dokumen untuk dibagikan', 'err');
    } finally {
      setBusy(null);
    }
  };

  const logoSrc = effectiveDoc.school?.logoDataUrl || effectiveDoc.profile.logoDataUrl;
  const activeFilterCount =
    selection.schoolIds.length +
    selection.classIds.length +
    selection.studentIds.length +
    selection.subjects.length +
    selection.kinds.length +
    selection.themes.length +
    selection.itemIds.length;

  return (
    <Modal
      open={Boolean(doc)}
      title="Bagikan Dokumen (Format Resmi)"
      subtitle="Pilih cakupan data, format dokumen, dan bagikan ke berbagai platform (WhatsApp, Telegram, Email, Drive, atau aplikasi lain)."
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2 w-full">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDownloadOnly}
            data-testid="share-download-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50"
          >
            {busy === 'dl' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Unduh Saja
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleShare('system')}
            data-testid="share-wa-submit-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#0D8A52] hover:bg-[#0A6C41] text-white text-xs font-bold shadow-sm disabled:opacity-50"
          >
            {busy === 'wa' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
            Bagikan
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-xs" data-testid="share-modal-body">
        {/* Live Mini Official Letterhead Preview */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
          {includeLetterhead && (
            <div
              className={`flex items-center gap-3 ${
                activeHeaderStyle === 'academic'
                  ? 'p-2.5 rounded-xl border-b-2'
                  : activeHeaderStyle === 'minimal'
                    ? 'pb-2 border-b'
                    : 'pb-2 border-b-2 border-double'
              }`}
              style={{
                borderColor: activeAccent.primaryHex,
                backgroundColor: activeHeaderStyle === 'academic' ? activeAccent.softHex : undefined
              }}
            >
              <Logo size={42} customDataUrl={logoSrc} rounded="xl" />
              <div className="min-w-0 flex-1 text-center">
                <div
                  className="text-[9px] font-bold tracking-widest uppercase"
                  style={{ color: activeAccent.primaryHex }}
                >
                  {effectiveDoc.school?.type === 'madrasah'
                    ? 'Satuan Pendidikan Madrasah'
                    : effectiveDoc.school?.type === 'sekolah'
                      ? 'Satuan Pendidikan Sekolah'
                      : BRAND_CONFIG.organizationFallback}
                </div>
                <div className="text-xs font-extrabold uppercase text-slate-900 dark:text-white truncate">
                  {effectiveDoc.school?.name || BRAND_CONFIG.appName}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  Tahun Ajaran {effectiveDoc.profile.tahunAjaran} · Semester {effectiveDoc.profile.semester}
                </div>
              </div>
            </div>
          )}
          <div className="text-center">
            <div className="text-xs font-bold uppercase text-slate-900 dark:text-white break-words">
              {effectiveDoc.title}
            </div>
            {nomorSurat.trim() && (
              <div className="text-[11px] font-medium text-[#0D6A56] dark:text-teal-300 mt-0.5">
                Nomor: {nomorSurat.trim()}
              </div>
            )}
            {effectiveDoc.subtitle && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                {effectiveDoc.subtitle}
              </div>
            )}
          </div>
          <div className="text-[10px] text-center text-slate-500 dark:text-slate-400" data-testid="share-preview-count">
            {effectiveDoc.columns.length} kolom · {effectiveDoc.rows.length} baris data
          </div>
        </div>

        {/* Optional Scoped Checklists (Per Sekolah / Per Kelas / Per Murid / Per Mapel / Jenis / Tema / Per Satuan) */}
        {hasFilters && cfg && (
          <div className="rounded-2xl border border-teal-200/80 dark:border-teal-900/70 bg-teal-50/40 dark:bg-teal-950/20 overflow-hidden" data-testid="share-scope-panel">
            <button
              type="button"
              onClick={() => setShowFilters(v => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-teal-50/80 dark:hover:bg-teal-950/40 transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-bold text-[#0D6A56] dark:text-teal-300">
                <Filter className="w-3.5 h-3.5" />
                Cakupan &amp; Filter Bagikan (Opsional)
                {activeFilterCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#0D6A56] text-white font-mono-num">
                    {activeFilterCount} filter aktif
                  </span>
                )}
              </span>
              {showFilters ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
            </button>

            {showFilters && (
              <div className="p-3.5 pt-1 space-y-3 border-t border-teal-100 dark:border-teal-900/50">
                {cfg.allowModes && cfg.allowModes.length > 1 && (
                  <div className="space-y-1.5">
                    <span className="block font-bold text-[11px] text-slate-700 dark:text-slate-200">
                      Lingkup Rekap
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {cfg.allowModes.map(mode => {
                        const active = selection.scopeLevel === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            data-testid={`share-mode-${mode}`}
                            onClick={() => setSelection(prev => ({ ...prev, scopeLevel: mode }))}
                            className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-colors ${
                              active
                                ? 'bg-[#0D6A56] border-[#0D6A56] text-white'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {MODE_LABELS[mode]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {cfg.kinds && cfg.kinds.length > 0 && (
                  <CheckboxGroup
                    label={cfg.kindsLabel || 'Jenis Dokumen'}
                    items={cfg.kinds}
                    selected={selection.kinds}
                    onToggle={id => toggleId('kinds', id)}
                    onSelectAll={() => setFieldAll('kinds', cfg.kinds!.map(x => x.id))}
                    onClear={() => setFieldAll('kinds', [])}
                  />
                )}

                {cfg.schools && cfg.schools.length > 0 && (selection.scopeLevel === 'sekolah' || selection.scopeLevel === 'all') && (
                  <CheckboxGroup
                    label="Per Sekolah / Lembaga"
                    items={cfg.schools}
                    selected={selection.schoolIds}
                    onToggle={id => toggleId('schoolIds', id)}
                    onSelectAll={() => setFieldAll('schoolIds', cfg.schools!.map(x => x.id))}
                    onClear={() => setFieldAll('schoolIds', [])}
                  />
                )}

                {cfg.classes && cfg.classes.length > 0 && (selection.scopeLevel === 'kelas' || selection.scopeLevel === 'murid' || selection.scopeLevel === 'all') && (
                  <CheckboxGroup
                    label="Per Kelas"
                    items={cfg.classes}
                    selected={selection.classIds}
                    onToggle={id => toggleId('classIds', id)}
                    onSelectAll={() => setFieldAll('classIds', cfg.classes!.map(x => x.id))}
                    onClear={() => setFieldAll('classIds', [])}
                  />
                )}

                {cfg.subjects && cfg.subjects.length > 0 && (
                  <CheckboxGroup
                    label="Per Mata Pelajaran"
                    items={cfg.subjects}
                    selected={selection.subjects}
                    onToggle={id => toggleId('subjects', id)}
                    onSelectAll={() => setFieldAll('subjects', cfg.subjects!.map(x => x.id))}
                    onClear={() => setFieldAll('subjects', [])}
                    searchable
                  />
                )}

                {cfg.students && cfg.students.length > 0 && (selection.scopeLevel === 'murid' || selection.scopeLevel === 'all') && (
                  <CheckboxGroup
                    label="Per Murid"
                    items={cfg.students}
                    selected={selection.studentIds}
                    onToggle={id => toggleId('studentIds', id)}
                    onSelectAll={() => setFieldAll('studentIds', cfg.students!.map(x => x.id))}
                    onClear={() => setFieldAll('studentIds', [])}
                    searchable
                  />
                )}

                {cfg.themes && cfg.themes.length > 0 && (
                  <CheckboxGroup
                    label={cfg.themesLabel || 'Per Bagian / Per Tema'}
                    items={cfg.themes}
                    selected={selection.themes}
                    onToggle={id => toggleId('themes', id)}
                    onSelectAll={() => setFieldAll('themes', cfg.themes!.map(x => x.id))}
                    onClear={() => setFieldAll('themes', [])}
                    searchable
                  />
                )}

                {cfg.items && cfg.items.length > 0 && (
                  <CheckboxGroup
                    label={cfg.itemsLabel || 'Per Satuan (Item Spesifik)'}
                    items={cfg.items}
                    selected={selection.itemIds}
                    onToggle={id => toggleId('itemIds', id)}
                    onSelectAll={() => setFieldAll('itemIds', cfg.items!.map(x => x.id))}
                    onClear={() => setFieldAll('itemIds', [])}
                    searchable
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* 5 Format Selector */}
        <div>
          <label className="block font-bold mb-2 text-slate-800 dark:text-slate-100">
            Pilih Format Dokumen
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {FORMAT_OPTIONS.map(opt => {
              const Icon = opt.icon;
              const active = selectedFormat === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`share-format-${opt.id}`}
                  onClick={() => setSelectedFormat(opt.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-1 min-h-[78px] ${
                    active
                      ? `${opt.accent} ring-2 ring-[#0D6A56]/50 shadow-sm`
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-[9px] font-mono-num font-bold opacity-80">{opt.ext}</span>
                  </div>
                  <div className="font-bold text-[11px] leading-tight mt-0.5">{opt.label}</div>
                  <div className="text-[9.5px] opacity-75 leading-snug line-clamp-2">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Formal Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Nomor Surat (opsional)</label>
            <input
              data-testid="share-nomor-surat"
              value={nomorSurat}
              onChange={e => setNomorSurat(e.target.value)}
              placeholder="Mis. 012/MIS-AE/VIII/2026"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">No. Tujuan WhatsApp (opsional)</label>
            <input
              data-testid="share-wa-phone"
              value={recipientPhone}
              onChange={e => setRecipientPhone(e.target.value)}
              placeholder="Kosongkan untuk pilih kontak/grup"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
            />
          </div>
        </div>

        {/* Quick Multi-Platform Share Targets */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Bagikan Cepat ke Platform Tertentu (mengunduh file + membuka platform)
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'whatsapp' as SharePlatform, label: 'WhatsApp' },
              { id: 'telegram' as SharePlatform, label: 'Telegram' },
              { id: 'email' as SharePlatform, label: 'Email' },
              { id: 'copy' as SharePlatform, label: 'Salin Ringkasan' }
            ].map(p => (
              <button
                key={p.id}
                type="button"
                disabled={busy !== null}
                data-testid={`share-platform-${p.id}`}
                onClick={() => void handleShare(p.id)}
                className="px-3 py-1.5 min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 font-semibold text-[11px] text-slate-700 dark:text-slate-200 disabled:opacity-50"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-4 pt-0.5">
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={includeLetterhead}
              onChange={e => setIncludeLetterhead(e.target.checked)}
            />
            Sertakan Kop Surat Resmi &amp; Logo
          </label>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={includeSignatures}
              onChange={e => setIncludeSignatures(e.target.checked)}
            />
            Sertakan Kolom Tanda Tangan
          </label>
          {!semiOnline && supporter && (
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={localHideFooter}
                onChange={e => setLocalHideFooter(e.target.checked)}
              />
              Hapus catatan kaki nama aplikasi
            </label>
          )}
        </div>

        {semiOnline && (
          <div
            data-testid="share-semi-online-footer-note"
            className="text-[11px] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-700"
          >
            Mode Semi Online aktif · Catatan kaki nama aplikasi dihapus otomatis pada setiap file hasil unduhan &amp; bagikan.
          </div>
        )}

        {postExportTipVisible && !supporter && onOpenDonation && (
          <div
            data-testid="share-post-export-tip"
            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-200"
          >
            <span>
              Ingin menghapus catatan kaki nama aplikasi di file unduhan &amp; sinkron lintas perangkat?
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDonation();
                }}
                className="font-bold text-[#0D6A56] dark:text-teal-300 hover:underline"
              >
                Pusat Saran &amp; Donasi
              </button>
              {onMuteDonationPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    onMuteDonationPrompt();
                    setPostExportTipVisible(false);
                  }}
                  className="text-slate-500 hover:underline"
                >
                  Jangan tampilkan lagi
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

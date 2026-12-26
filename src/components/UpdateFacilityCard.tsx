import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { APP_BUILD_DATE, APP_CHANGELOG, APP_VERSION, ChangelogEntry } from '../version';
import { Modal } from './Modal';

export interface EditableChangelogEntry extends ChangelogEntry {
  id?: string;
}

interface UpdateFacilityCardProps {
  onBackup: () => void;
  toast: (text: string, type?: 'ok' | 'err' | 'info' | 'warn') => void;
  changelog?: EditableChangelogEntry[];
  onUpdateChangelog?: (next: EditableChangelogEntry[]) => void;
}

export function UpdateFacilityCard({
  onBackup,
  toast,
  changelog,
  onUpdateChangelog
}: UpdateFacilityCardProps) {
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [statusNote, setStatusNote] = useState<string>('');
  const [showLog, setShowLog] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [formVersion, setFormVersion] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formNotesText, setFormNotesText] = useState('');

  const entries: EditableChangelogEntry[] =
    changelog !== undefined ? changelog : APP_CHANGELOG.map((e, i) => ({ ...e, id: `def_${i}_${e.version}` }));
  const canEditLog = Boolean(onUpdateChangelog);

  const openAddNote = () => {
    setEditingIndex(null);
    setFormVersion('');
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormNotesText('');
    setEditorOpen(true);
    setShowLog(true);
  };

  const openEditNote = (idx: number) => {
    const target = entries[idx];
    if (!target) return;
    setEditingIndex(idx);
    setFormVersion(target.version);
    setFormDate(target.date);
    setFormNotesText(target.notes.join('\n'));
    setEditorOpen(true);
  };

  const saveReleaseNote = () => {
    if (!onUpdateChangelog) return;
    const version = formVersion.trim().replace(/^v/i, '');
    const date = formDate.trim() || new Date().toISOString().slice(0, 10);
    const notes = formNotesText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);

    if (!version) {
      toast('Isi nomor versi catatan rilis terlebih dahulu.', 'warn');
      return;
    }
    if (notes.length === 0) {
      toast('Tuliskan minimal satu poin catatan rilis.', 'warn');
      return;
    }

    if (editingIndex !== null && entries[editingIndex]) {
      const next = entries.map((item, idx) =>
        idx === editingIndex ? { ...item, version, date, notes } : item
      );
      onUpdateChangelog(next);
      toast(`Catatan rilis v${version} diperbarui`);
    } else {
      const newEntry: EditableChangelogEntry = {
        id: `log_${Date.now()}`,
        version,
        date,
        notes
      };
      onUpdateChangelog([newEntry, ...entries]);
      toast(`Catatan rilis v${version} ditambahkan`);
    }

    setEditorOpen(false);
    setEditingIndex(null);
  };

  const deleteReleaseNote = (idx: number) => {
    if (!onUpdateChangelog) return;
    const target = entries[idx];
    const next = entries.filter((_, i) => i !== idx);
    onUpdateChangelog(next);
    toast(`Catatan rilis v${target?.version || ''} dihapus`, 'info');
  };

  const resetReleaseNotes = () => {
    if (!onUpdateChangelog) return;
    onUpdateChangelog(APP_CHANGELOG.map((e, i) => ({ ...e, id: `def_${i}_${e.version}` })));
    toast('Catatan rilis dikembalikan ke bawaan', 'info');
  };

  const checkForUpdate = async () => {
    setChecking(true);
    setStatusNote('');
    try {
      if (!('serviceWorker' in navigator)) {
        setStatusNote('Peramban ini belum mendukung pembaruan otomatis. Anda tetap bisa memuat ulang halaman dengan aman.');
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        setStatusNote(`Versi aktif v${APP_VERSION} (${APP_BUILD_DATE}). Aplikasi berjalan dalam mode peramban biasa.`);
        return;
      }
      await reg.update();
      if (reg.waiting) {
        setUpdateReady(true);
        setStatusNote('Pembaruan baru sudah siap diterapkan. Data murid & nilai tetap aman.');
      } else {
        setUpdateReady(false);
        setStatusNote(`Aplikasi sudah menggunakan versi terbaru (v${APP_VERSION}).`);
      }
    } catch {
      setStatusNote('Tidak dapat memeriksa pembaruan saat offline. Semua data lokal tetap aman.');
    } finally {
      setChecking(false);
    }
  };

  const applySafeUpdate = async () => {
    setApplying(true);
    try {
      // Clear ONLY Service Worker asset caches — NEVER touch IndexedDB or localStorage!
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      toast('Tampilan aplikasi diperbarui. Memuat ulang...');
      setTimeout(() => {
        window.location.reload();
      }, 450);
    } catch {
      toast('Gagal menerapkan pembaruan. Coba muat ulang halaman.', 'err');
      setApplying(false);
    }
  };

  return (
    <div className="glass-card rounded-2xl p-4 space-y-3" data-testid="update-facility-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-[#0D6A56]" />
            Fasilitas Pembaruan Aplikasi
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Perbarui versi aplikasi dengan aman tanpa menghapus data murid, nilai, presensi, atau arsip di perangkat ini.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-mono-num font-bold text-[#0D6A56] dark:text-teal-300 self-start sm:self-auto">
          v{APP_VERSION} · {APP_BUILD_DATE}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={checkForUpdate}
          disabled={checking || applying}
          data-testid="update-check-btn"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0D6A56] hover:bg-[#0A5545] text-white text-xs font-bold disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Memeriksa...' : 'Periksa Pembaruan'}
        </button>

        <button
          type="button"
          onClick={applySafeUpdate}
          disabled={applying}
          data-testid="update-apply-btn"
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold border disabled:opacity-50 ${
            updateReady
              ? 'bg-amber-500 hover:bg-amber-600 border-amber-500 text-white'
              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${applying ? 'animate-spin' : ''}`} />
          {updateReady ? 'Terapkan Pembaruan Baru' : 'Segarkan Tampilan Aplikasi'}
        </button>

        <button
          type="button"
          onClick={onBackup}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700"
        >
          <Download className="w-3.5 h-3.5" />
          Simpan Cadangan
        </button>
      </div>

      {statusNote && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] flex items-start gap-2 text-slate-700 dark:text-slate-200">
          <CheckCircle2 className="w-4 h-4 text-[#0D6A56] shrink-0 mt-0.5" />
          <span>{statusNote}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          Data murid, nilai &amp; arsip tetap aman saat pembaruan.
        </span>
        <button
          type="button"
          data-testid="toggle-changelog-btn"
          onClick={() => setShowLog(v => !v)}
          className="inline-flex items-center gap-1 font-semibold text-[#0D6A56] dark:text-teal-300 hover:underline"
        >
          Catatan Rilis ({entries.length})
          {showLog ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {showLog && (
        <div className="space-y-2.5 pt-2.5 border-t border-slate-200 dark:border-slate-700 text-[11px]">
          {canEditLog && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                data-testid="changelog-add-btn"
                onClick={openAddNote}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0D6A56] text-white font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Catatan Rilis
              </button>
              <button
                type="button"
                onClick={resetReleaseNotes}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3 h-3" /> Reset Bawaan
              </button>
            </div>
          )}

          {entries.length === 0 ? (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500">
              Belum ada catatan rilis.
            </div>
          ) : (
            entries.map((entry, idx) => (
              <div
                key={entry.id || `${entry.version}-${idx}`}
                data-testid={`changelog-item-${idx}`}
                className="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-100">
                    v{entry.version} <span className="font-normal text-slate-500">({entry.date})</span>
                  </div>
                  {canEditLog && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid={`changelog-edit-${idx}`}
                        onClick={() => openEditNote(idx)}
                        className="p-1 rounded-lg text-[#0D6A56] dark:text-teal-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                        title="Edit catatan rilis"
                        aria-label="Edit catatan rilis"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        data-testid={`changelog-delete-${idx}`}
                        onClick={() => deleteReleaseNote(idx)}
                        className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                        title="Hapus catatan rilis"
                        aria-label="Hapus catatan rilis"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
                  {entry.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      )}

      <Modal
        open={editorOpen}
        title={editingIndex !== null ? 'Edit Catatan Rilis' : 'Tambah Catatan Rilis'}
        onClose={() => setEditorOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              data-testid="changelog-save-btn"
              onClick={saveReleaseNote}
              className="px-4 py-2 rounded-xl bg-[#0D6A56] text-white text-xs font-bold"
            >
              Simpan
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Versi *</label>
              <input
                data-testid="changelog-input-version"
                value={formVersion}
                onChange={e => setFormVersion(e.target.value)}
                placeholder="Mis. 1.2.0"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Tanggal</label>
              <input
                type="date"
                data-testid="changelog-input-date"
                value={formDate}
                onChange={e => setFormDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Poin Perubahan (satu baris per poin) *</label>
            <textarea
              rows={5}
              data-testid="changelog-input-notes"
              value={formNotesText}
              onChange={e => setFormNotesText(e.target.value)}
              placeholder={'Contoh:\nMenambahkan fitur bagikan ke berbagai platform.\nPerbaikan tampilan profil dan sinkronisasi.'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

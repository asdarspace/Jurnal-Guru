import { AlertTriangle, Bell, CheckCircle2, Download, Info, Share2 } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { addDaysISO, buildNotifications, getSchoolForClass } from '../domain/calculations';
import { downloadTextFile, getTodayISO } from '../utils/core';
import { ViewProps } from './viewTypes';

export function NotifikasiView({ state, updateState, navigate, toast, kasusUnlocked, openShare }: ViewProps) {
  const today = getTodayISO();
  const items = buildNotifications(state, kasusUnlocked, today);

  const handleQuickBackup = () => {
    const stamped = {
      ...state,
      settings: { ...state.settings, lastBackupAt: today, backupSnoozedUntil: '' }
    };
    downloadTextFile(
      `${BRAND_CONFIG.backupFilePrefix}-${today}.json`,
      JSON.stringify(stamped, null, 2),
      'application/json'
    );
    updateState(prev => ({
      ...prev,
      settings: { ...prev.settings, lastBackupAt: today, backupSnoozedUntil: '' }
    }));
    toast('Backup JSON berhasil diunduh!');
  };

  const handleSnooze = () => {
    updateState(prev => ({
      ...prev,
      settings: { ...prev.settings, backupSnoozedUntil: addDaysISO(today, 3) }
    }));
    toast('Pengingat backup ditunda 3 hari', 'info');
  };

  return (
    <div className="space-y-3">
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E6F4EF] dark:bg-emerald-950 text-[#0A6C4F] dark:text-emerald-300 flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-sm">Notifikasi & Pengingat</h2>
            <p className="text-xs text-slate-500">
              {items.length} item memerlukan perhatian (catatan Kasus/BK otomatis terlindungi saat terkunci PIN).
            </p>
          </div>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            data-testid="notif-share-wa"
            onClick={() =>
              openShare({
                title: 'Ringkasan Notifikasi & Pengingat',
                subtitle: `Per tanggal ${today} · ${items.length} item`,
                school: getSchoolForClass(state, state.activeClassId),
                profile: state.profile,
                meta: [{ label: 'Tanggal', value: today }, { label: 'Jumlah Item', value: String(items.length) }],
                columns: ['No', 'Judul', 'Keterangan'],
                rows: items.map((n, i) => [i + 1, n.title, n.desc]),
                fileBaseName: `pengingat-eduspaceid-${today}`,
                whatsappIntro: `Berikut ringkasan pengingat & tindak lanjut per ${today}.`,
                includeSignatures: false
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Share2 className="w-4 h-4" /> Bagikan
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          Semua beres! Tidak ada pengingat mendesak saat ini.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map(n => (
            <div
              key={n.id}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0A6C4F] transition-colors space-y-2.5"
            >
              <button
                type="button"
                onClick={() => navigate(n.view)}
                className="w-full text-left flex items-start gap-3"
              >
                {n.level === 'warn' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                ) : n.level === 'ok' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm">{n.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{n.desc}</div>
                </div>
              </button>
              {n.id === 'n_backup' && (
                <div className="flex flex-wrap gap-2 pl-8">
                  <button
                    type="button"
                    data-testid="notif-backup-now"
                    onClick={handleQuickBackup}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> Backup Sekarang
                  </button>
                  <button
                    type="button"
                    onClick={handleSnooze}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-[11px] font-semibold"
                  >
                    Tunda 3 Hari
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

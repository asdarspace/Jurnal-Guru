import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, MessageCircle, Printer } from 'lucide-react';
import { buildStudentIndividualReport } from '../domain/calculations';
import { AppState } from '../types';
import { normalizeWA } from '../utils/core';
import { Modal } from './Modal';
import { PrintHeader, PrintSignature } from './PrintHeader';

interface StudentReportModalProps {
  open: boolean;
  studentId: string | null;
  state: AppState;
  kasusUnlocked: boolean;
  onClose: () => void;
  toast?: (text: string, type?: 'ok' | 'err' | 'info' | 'warn') => void;
}

/**
 * Reusable Individual Student Report (Rapor Bayangan / Portofolio Murid) modal.
 * Prints cleanly to A4 / Save as PDF via a dedicated document.body portal.
 */
export function StudentReportModal({
  open,
  studentId,
  state,
  kasusUnlocked,
  onClose,
  toast
}: StudentReportModalProps) {
  const [monthFilter, setMonthFilter] = useState('');
  const [includeNote, setIncludeNote] = useState('');

  const report = useMemo(() => {
    if (!open || !studentId) return null;
    return buildStudentIndividualReport(state, studentId, monthFilter || undefined);
  }, [open, studentId, state, monthFilter]);

  const locked = state.settings.lockKasus && !kasusUnlocked;

  const handlePrintPdf = () => {
    document.body.classList.add('print-report-active');
    const cleanup = () => {
      document.body.classList.remove('print-report-active');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 100);
  };

  const handleSendWA = () => {
    if (!report) return;
    const wa = normalizeWA(report.student.wa);
    if (!wa) {
      toast?.('Nomor WhatsApp wali murid belum diisi', 'warn');
      return;
    }
    const graded = report.subjectRows.filter(r => r.finalScore !== null);
    const lines = [
      `Assalamu'alaikum Bapak/Ibu ${report.student.parent || 'Wali Murid'},`,
      `Berikut ringkasan perkembangan belajar *${report.student.name}* (${report.cls?.name || report.student.classId} — ${report.school?.name || ''}):`,
      `• Rata-rata Nilai: ${report.averageScore ?? '-'} (Predikat ${report.overallPredikat}${report.overallRank ? `, Peringkat ${report.overallRank}/${report.classSize}` : ''})`,
      `• Kehadiran: ${report.attendance.pctHadir}% (H:${report.attendance.H}, T:${report.attendance.T}, I:${report.attendance.I}, S:${report.attendance.S}, A:${report.attendance.A})`,
      `• Saldo Poin Perilaku: ${report.behaviorPoints >= 0 ? `+${report.behaviorPoints}` : report.behaviorPoints}`,
      ...(graded.slice(0, 6).map(r => `  - ${r.mapel}: ${r.finalScore} (${r.predikat})`)),
      ...(includeNote.trim() ? [`Catatan Guru: ${includeNote.trim()}`] : []),
      `Terima kasih atas kerja sama Bapak/Ibu.`,
      `— ${state.profile.nama}`
    ];
    const url = `https://wa.me/${wa}?text=${encodeURIComponent(lines.join('\n'))}`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const renderReportSheet = (isPrint: boolean) => {
    if (!report) return null;
    const { student, cls, school, attendance, behaviorPoints, behaviorLogs, subjectRows, cases } = report;
    const gradedCount = subjectRows.filter(r => r.finalScore !== null).length;

    return (
      <div className={isPrint ? 'space-y-4 text-slate-900 text-xs' : 'space-y-4 text-xs'}>
        {isPrint && (
          <PrintHeader
            school={school}
            profile={state.profile}
            title="Laporan Perkembangan Belajar Murid"
            subtitle={`${cls?.name || student.classId} · TA ${state.profile.tahunAjaran} Semester ${state.profile.semester}${monthFilter ? ` · Presensi Bulan ${monthFilter}` : ''}`}
          />
        )}

        {/* Identitas Murid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60">
          <div className="flex gap-2">
            <span className="text-slate-500 w-28 shrink-0">Nama Lengkap</span>
            <span className="font-bold">: {student.name}</span>
          </div>
          <div className="flex gap-2">
            <span className="text-slate-500 w-28 shrink-0">Sekolah / Mad.</span>
            <span className="font-semibold">: {school?.name || '-'}</span>
          </div>
          <div className="flex gap-2">
            <span className="text-slate-500 w-28 shrink-0">NISN / JK</span>
            <span className="font-mono-num">: {student.nisn || '-'} ({student.gender})</span>
          </div>
          <div className="flex gap-2">
            <span className="text-slate-500 w-28 shrink-0">Kelas</span>
            <span>: {cls?.name || student.classId}</span>
          </div>
          <div className="flex gap-2">
            <span className="text-slate-500 w-28 shrink-0">Orang Tua / Wali</span>
            <span>: {student.parent || '-'}</span>
          </div>
          <div className="flex gap-2">
            <span className="text-slate-500 w-28 shrink-0">KKTP / Semester</span>
            <span className="font-mono-num">: Sesuai Mapel/TP / {state.profile.semester}</span>
          </div>
        </section>

        {/* Ringkasan KPI */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30">
            <div className="text-[10px] text-slate-600 dark:text-slate-300 font-semibold">Rata-rata Nilai</div>
            <div className="text-lg font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-300">
              {report.averageScore ?? '-'}
            </div>
            <div className="text-[10px] text-slate-500">
              {gradedCount}/{subjectRows.length} mapel dinilai
            </div>
          </div>
          <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <div className="text-[10px] text-slate-500 font-semibold">Peringkat Kelas</div>
            <div className="text-lg font-extrabold font-mono-num">
              {report.overallRank ? `${report.overallRank}/${report.classSize}` : '-'}
            </div>
            <div className="text-[10px] text-slate-500">Predikat: {report.overallPredikat}</div>
          </div>
          <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <div className="text-[10px] text-slate-500 font-semibold">Kehadiran</div>
            <div className="text-lg font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-300">
              {attendance.pctHadir}%
            </div>
            <div className="text-[10px] font-mono-num text-slate-500">
              H:{attendance.H} I:{attendance.I} S:{attendance.S} A:{attendance.A}
            </div>
          </div>
          <div className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <div className="text-[10px] text-slate-500 font-semibold">Poin Perilaku</div>
            <div className={`text-lg font-extrabold font-mono-num ${behaviorPoints >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}`}>
              {behaviorPoints >= 0 ? `+${behaviorPoints}` : behaviorPoints}
            </div>
            <div className="text-[10px] text-slate-500">{behaviorLogs.length} catatan</div>
          </div>
        </section>

        {/* Tabel Nilai & Capaian */}
        <section className="space-y-1.5">
          <h4 className="font-bold text-xs uppercase tracking-wide text-[#0A6C4F] dark:text-emerald-400">
            A. Capaian Hasil Belajar per Mata Pelajaran
          </h4>
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="p-2 text-center w-9">No</th>
                  <th className="p-2 text-left min-w-[130px]">Mata Pelajaran</th>
                  <th className="p-2 text-center w-14">Nilai</th>
                  <th className="p-2 text-center w-12">Pred</th>
                  <th className="p-2 text-left">Deskripsi Capaian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {subjectRows.map((row, idx) => (
                  <tr key={row.mapel}>
                    <td className="p-2 text-center font-mono-num">{idx + 1}</td>
                    <td className="p-2 font-semibold">{row.mapel}</td>
                    <td className={`p-2 text-center font-mono-num font-bold ${row.finalScore !== null && !row.tuntas ? 'text-rose-600' : ''}`}>
                      {row.finalScore ?? '-'}
                    </td>
                    <td className="p-2 text-center font-bold">{row.predikat}</td>
                    <td className="p-2 text-slate-600 dark:text-slate-300 leading-snug">{row.description}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 dark:bg-slate-800 font-bold">
                <tr>
                  <td colSpan={2} className="p-2 text-right">Jumlah / Rata-rata:</td>
                  <td className="p-2 text-center font-mono-num">{report.averageScore ?? '-'}</td>
                  <td className="p-2 text-center">{report.overallPredikat}</td>
                  <td className="p-2 text-[10px] font-normal text-slate-500">
                    Total skor {gradedCount} mapel dinilai: {report.totalScore}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* Presensi & Perilaku */}
        <section className="grid sm:grid-cols-2 gap-3">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
            <h4 className="font-bold text-xs uppercase tracking-wide text-[#0A6C4F] dark:text-emerald-400">
              B. Ringkasan Kehadiran
            </h4>
            <div className="grid grid-cols-5 gap-1 text-center text-[11px] font-mono-num">
              <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40"><div className="font-bold text-emerald-700">{attendance.H}</div><div className="text-[9px] text-slate-500">Hadir</div></div>
              <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40"><div className="font-bold text-amber-700">{attendance.T}</div><div className="text-[9px] text-slate-500">Telat</div></div>
              <div className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40"><div className="font-bold text-sky-700">{attendance.I}</div><div className="text-[9px] text-slate-500">Izin</div></div>
              <div className="p-1.5 rounded-lg bg-purple-50 dark:bg-purple-950/40"><div className="font-bold text-purple-700">{attendance.S}</div><div className="text-[9px] text-slate-500">Sakit</div></div>
              <div className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40"><div className="font-bold text-rose-700">{attendance.A}</div><div className="text-[9px] text-slate-500">Alfa</div></div>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
            <h4 className="font-bold text-xs uppercase tracking-wide text-[#0A6C4F] dark:text-emerald-400">
              C. Catatan Perilaku Terbaru
            </h4>
            {behaviorLogs.length === 0 ? (
              <p className="text-[11px] text-slate-500">Tidak ada catatan perilaku tercatat.</p>
            ) : (
              <ul className="space-y-1 text-[11px]">
                {behaviorLogs.slice(0, 4).map(log => (
                  <li key={log.id} className="flex justify-between gap-2">
                    <span className="truncate">{log.date} · {log.name}</span>
                    <span className={`font-mono-num font-bold shrink-0 ${log.points >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {log.points >= 0 ? `+${log.points}` : log.points}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Kasus & BK (Respect PIN privacy lock) */}
        <section className="space-y-1">
          <h4 className="font-bold text-xs uppercase tracking-wide text-[#0A6C4F] dark:text-emerald-400">
            D. Catatan Pembinaan / Prestasi (BK)
          </h4>
          {locked ? (
            <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              Detail catatan BK disembunyikan karena kunci PIN privasi sedang aktif.
            </div>
          ) : cases.length === 0 ? (
            <p className="text-[11px] text-slate-500">Belum ada catatan kasus atau prestasi khusus.</p>
          ) : (
            <div className="space-y-1">
              {cases.map(c => (
                <div key={c.id} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px]">
                  <strong>{c.type}: {c.title}</strong> ({c.date} · {c.status})
                  {c.followup && <div className="text-slate-500 mt-0.5">Tindak lanjut: {c.followup}</div>}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Catatan Wali Kelas / Guru */}
        {includeNote.trim() && (
          <section className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
            <h4 className="font-bold text-xs uppercase tracking-wide text-[#0A6C4F] dark:text-emerald-400">
              E. Catatan Guru / Wali Kelas
            </h4>
            <p className="whitespace-pre-line text-[11px] leading-relaxed">{includeNote.trim()}</p>
          </section>
        )}

        {isPrint && <PrintSignature school={school} profile={state.profile} />}
      </div>
    );
  };

  return (
    <>
      <Modal
        open={Boolean(open && report)}
        title={report ? `Laporan Murid — ${report.student.name}` : 'Laporan Murid'}
        subtitle={report ? `${report.cls?.name || report.student.classId} · ${report.school?.name || ''}` : ''}
        size="xl"
        onClose={onClose}
        footer={
          <>
            <button
              type="button"
              onClick={handleSendWA}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-600 text-[#0A6C4F] dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <MessageCircle className="w-4 h-4" /> Kirim Ringkasan WA
            </button>
            <button
              type="button"
              data-testid="btn-print-student-report"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold hover:bg-[#085c43]"
            >
              <Printer className="w-4 h-4" /> Cetak A4 / Simpan PDF
            </button>
          </>
        }
      >
        {report && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3 text-xs p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div>
                <label className="block font-semibold mb-1">Filter Bulan Presensi (Opsional)</label>
                <div className="flex gap-2">
                  <input
                    type="month"
                    value={monthFilter}
                    onChange={e => setMonthFilter(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  {monthFilter && (
                    <button type="button" onClick={() => setMonthFilter('')} className="text-rose-600 font-semibold text-xs">
                      Semua
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Catatan Guru / Wali (Opsional)</label>
                <input
                  value={includeNote}
                  onChange={e => setIncludeNote(e.target.value)}
                  placeholder="Mis. Pertahankan semangat belajarnya..."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>
            {renderReportSheet(false)}
          </div>
        )}
      </Modal>

      {open && report && typeof document !== 'undefined' &&
        createPortal(
          <div className="print-only print-report-portal p-2 bg-white text-slate-900">
            {renderReportSheet(true)}
          </div>,
          document.body
        )}
    </>
  );
}

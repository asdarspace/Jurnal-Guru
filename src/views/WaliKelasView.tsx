import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import { PrintHeader, PrintSignature } from '../components/PrintHeader';
import {
  addPiketMember,
  buildClassPiketRows,
  distributePiketEvenly,
  getHomeroomClasses,
  getSchoolForClass,
  getStudentsInClass,
  PIKET_DAYS,
  removePiketMember
} from '../domain/calculations';
import { BRAND_CONFIG } from '../config/brand';
import { ViewProps } from './viewTypes';

/**
 * WaliKelasView:
 * Dedicated homeroom administration view with complete weekly Petugas Piket Kelas management
 * (Senin–Sabtu), student quick-picker or manual input, auto-distribute, and official WA sharing.
 */
export function WaliKelasView({ state, updateState, openShare, toast, navigate }: ViewProps) {
  const homeroomClasses = getHomeroomClasses(state, state.activeSchoolId);

  const [selectedClassId, setSelectedClassId] = useState(
    homeroomClasses.some(c => c.id === state.activeClassId)
      ? state.activeClassId
      : homeroomClasses[0]?.id || ''
  );
  useEffect(() => {
    if (
      state.activeClassFilter &&
      state.activeClassFilter !== 'ALL' &&
      homeroomClasses.some(c => c.id === state.activeClassFilter)
    ) {
      setSelectedClassId(state.activeClassFilter);
    }
  }, [state.activeClassFilter, homeroomClasses]);
  const [selectedDay, setSelectedDay] = useState<string>(PIKET_DAYS[0]);
  const [pickedStudent, setPickedStudent] = useState('');
  const [manualName, setManualName] = useState('');

  const activeClass = homeroomClasses.find(c => c.id === selectedClassId) || homeroomClasses[0];
  const activeSchool = activeClass ? getSchoolForClass(state, activeClass.id) : undefined;
  const studentsInClass = useMemo(
    () => (activeClass ? getStudentsInClass(state, activeClass.id) : []),
    [state, activeClass]
  );

  const piketForClass = activeClass ? state.piketByClass?.[activeClass.id] || {} : {};
  const totalAssigned = PIKET_DAYS.reduce((acc, d) => acc + (piketForClass[d]?.length || 0), 0);

  const handleAddMember = (name: string) => {
    if (!activeClass) return;
    const clean = name.trim();
    if (!clean) {
      toast('Pilih murid atau ketik nama petugas piket', 'warn');
      return;
    }
    const existing = piketForClass[selectedDay] || [];
    if (existing.some(item => item.toLowerCase() === clean.toLowerCase())) {
      toast(`${clean} sudah terdaftar di hari ${selectedDay}`, 'warn');
      return;
    }
    updateState(prev => ({
      ...prev,
      piketByClass: addPiketMember(prev.piketByClass, activeClass.id, selectedDay, clean)
    }));
    setPickedStudent('');
    setManualName('');
    toast(`${clean} ditambahkan ke piket hari ${selectedDay}`);
  };

  const handleRemoveMember = (day: string, memberName: string) => {
    if (!activeClass) return;
    updateState(prev => ({
      ...prev,
      piketByClass: removePiketMember(prev.piketByClass, activeClass.id, day, memberName)
    }));
    toast(`${memberName} dihapus dari piket ${day}`, 'info');
  };

  const handleAutoDistribute = () => {
    if (!activeClass) return;
    if (studentsInClass.length === 0) {
      toast('Belum ada murid di kelas ini untuk dibagi rata', 'warn');
      return;
    }
    const activeNames = studentsInClass
      .filter(s => s.status !== 'Tidak Aktif')
      .map(s => s.name);
    updateState(prev => ({
      ...prev,
      piketByClass: distributePiketEvenly(prev.piketByClass, activeClass.id, activeNames)
    }));
    toast(`${activeNames.length} murid dibagi rata ke jadwal piket Senin–Sabtu`);
  };

  const handleClearDay = (day: string) => {
    if (!activeClass) return;
    updateState(prev => ({
      ...prev,
      piketByClass: {
        ...(prev.piketByClass || {}),
        [activeClass.id]: {
          ...(prev.piketByClass?.[activeClass.id] || {}),
          [day]: []
        }
      }
    }));
    toast(`Daftar piket hari ${day} dikosongkan`, 'info');
  };

  const handleSharePiket = () => {
    if (!activeClass) return;
    const rows = buildClassPiketRows(activeClass.id, state.piketByClass);
    openShare({
      title: `Daftar Petugas Piket ${activeClass.name}`,
      subtitle: `${activeSchool?.name || BRAND_CONFIG.appName} · Wali Kelas: ${activeClass.homeroomTeacher || state.profile.nama}`,
      school: activeSchool,
      profile: state.profile,
      meta: [
        { label: 'Kelas', value: activeClass.name },
        { label: 'Wali Kelas', value: activeClass.homeroomTeacher || state.profile.nama },
        { label: 'Jumlah Murid', value: `${studentsInClass.length} murid` },
        { label: 'Total Petugas', value: `${totalAssigned} penugasan` }
      ],
      columns: ['No', 'Hari', 'Daftar Petugas Piket', 'Jumlah'],
      rows,
      footerNote: 'Harap hadir 15 menit lebih awal untuk menjaga kebersihan, kerapian, dan kesiapan kelas.',
      fileBaseName: `jadwal-piket-${activeClass.id}`,
      whatsappIntro: `Berikut kami sampaikan jadwal petugas piket ${activeClass.name} Tahun Ajaran ${state.profile.tahunAjaran}.`
    });
  };

  if (homeroomClasses.length === 0) {
    return (
      <div className="p-6 rounded-2xl surface-soft text-center space-y-3">
        <ClipboardList className="w-8 h-8 mx-auto text-slate-400" />
        <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
          Tidak ada tugas Wali Kelas pada lembaga ini
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Menu Wali Kelas hanya muncul untuk lembaga yang memiliki kelas dengan peran <strong>Wali Kelas</strong>. Anda dapat mengatur peran kelas di menu Profil &amp; Lembaga.
        </p>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            onClick={() => navigate('beranda')}
            className="px-4 py-2 rounded-xl bg-[#0D6A56] text-white text-xs font-bold"
          >
            Kembali ke Beranda
          </button>
          <button
            type="button"
            onClick={() => navigate('profil')}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
          >
            Atur di Profil
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PrintHeader
        school={activeSchool}
        profile={state.profile}
        title={`Daftar Petugas Piket ${activeClass?.name || ''}`}
        subtitle={`Wali Kelas: ${activeClass?.homeroomTeacher || state.profile.nama}`}
      />

      {/* Top Controls & Homeroom Info */}
      <section className="p-4 rounded-2xl surface-soft space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
              <ClipboardList className="w-4 h-4 text-[#0D6A56] dark:text-teal-300 shrink-0" />
              <span>Menu Wali Kelas &amp; Petugas Piket</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Susun daftar petugas piket kelas setiap hari dan bagikan dalam format resmi ke berbagai platform.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="btn-auto-piket"
              onClick={handleAutoDistribute}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/60 text-[#0D6A56] dark:text-teal-300 text-xs font-semibold"
            >
              <Sparkles className="w-4 h-4" /> Bagi Rata Otomatis
            </button>
            <button
              type="button"
              data-testid="btn-share-piket-wa"
              onClick={handleSharePiket}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0D8A52] hover:bg-[#0A6C41] text-white text-xs font-bold shadow-sm"
            >
              <Share2 className="w-4 h-4" /> Bagikan
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
          <div>
            <label className="block font-semibold mb-1">Pilih Kelas Binaan</label>
            <select
              data-testid="wali-class-select"
              value={activeClass?.id || ''}
              onChange={e => setSelectedClassId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
            >
              {homeroomClasses.map(c => {
                const sch = getSchoolForClass(state, c.id);
                return (
                  <option key={c.id} value={c.id}>
                    {c.name} · {sch?.name || ''} {c.roleType === 'kelas' ? '(Wali Kelas)' : ''}
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#0D6A56]" /> Nama Wali Kelas
            </label>
            <input
              value={activeClass?.homeroomTeacher ?? state.profile.nama}
              onChange={e => {
                if (!activeClass) return;
                const val = e.target.value;
                updateState(prev => ({
                  ...prev,
                  classes: prev.classes.map(c =>
                    c.id === activeClass.id ? { ...c, homeroomTeacher: val, updatedAt: new Date().toISOString() } : c
                  )
                }));
              }}
              placeholder="Nama lengkap wali kelas"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
      </section>

      {/* Add Piket Member Form */}
      <section className="p-4 rounded-2xl surface-soft space-y-3 text-xs no-print">
        <div className="font-bold text-slate-800 dark:text-slate-100">
          Tambah Petugas Piket — {activeClass?.name || ''}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block font-semibold mb-1">Hari</label>
            <select
              data-testid="piket-day-select"
              value={selectedDay}
              onChange={e => setSelectedDay(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
            >
              {PIKET_DAYS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Pilih dari Daftar Murid</label>
            <div className="flex gap-2">
              <select
                data-testid="piket-student-select"
                value={pickedStudent}
                onChange={e => setPickedStudent(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="">-- Pilih Murid --</option>
                {studentsInClass.map(st => (
                  <option key={st.id} value={st.name}>{st.name}</option>
                ))}
              </select>
              <button
                type="button"
                data-testid="btn-add-piket-student"
                onClick={() => handleAddMember(pickedStudent)}
                className="px-3.5 py-2 rounded-xl bg-[#0D6A56] text-white font-semibold shrink-0 inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Tambah
              </button>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Atau Ketik Manual</label>
            <div className="flex gap-1.5">
              <input
                data-testid="piket-manual-input"
                value={manualName}
                onChange={e => setManualName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMember(manualName);
                  }
                }}
                placeholder="Nama petugas..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <button
                type="button"
                data-testid="btn-add-piket-manual"
                onClick={() => handleAddMember(manualName)}
                className="px-3 py-2 rounded-xl bg-[#C9A227] text-slate-950 font-bold shrink-0"
                aria-label="Tambah petugas piket manual"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Weekly Piket Grid (Senin–Sabtu) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {PIKET_DAYS.map((day, idx) => {
          const members = piketForClass[day] || [];
          const tints = [
            'border-emerald-200/80 dark:border-emerald-800/50',
            'border-sky-200/80 dark:border-sky-800/50',
            'border-indigo-200/80 dark:border-indigo-800/50',
            'border-amber-200/80 dark:border-amber-800/50',
            'border-teal-200/80 dark:border-teal-800/50',
            'border-rose-200/80 dark:border-rose-800/50'
          ];
          const headerTints = [
            'bg-emerald-50/90 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
            'bg-sky-50/90 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
            'bg-indigo-50/90 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
            'bg-amber-50/90 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
            'bg-teal-50/90 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
            'bg-rose-50/90 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
          ];
          return (
            <section
              key={day}
              data-testid={`piket-card-${day}`}
              className={`rounded-2xl bg-white/90 dark:bg-slate-900/90 border overflow-hidden flex flex-col ${tints[idx]}`}
            >
              <div className={`px-3.5 py-2.5 flex items-center justify-between gap-2 ${headerTints[idx]}`}>
                <div className="font-bold text-xs">{day} ({members.length} petugas)</div>
                {members.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleClearDay(day)}
                    className="p-1 rounded-lg hover:bg-black/10 no-print"
                    title={`Kosongkan piket ${day}`}
                    aria-label={`Kosongkan piket ${day}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="p-3 space-y-1.5 flex-1">
                {members.length === 0 ? (
                  <div className="text-[11px] text-slate-400 italic text-center py-4">
                    Belum ada petugas piket.
                  </div>
                ) : (
                  members.map((name, i) => (
                    <div
                      key={`${day}-${name}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/60 text-xs"
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-mono-num text-[10px] text-slate-400 mr-1.5">{i + 1}.</span>
                        <span className="font-medium text-slate-800 dark:text-slate-100">{name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(day, name)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0 no-print"
                        aria-label={`Hapus ${name} dari piket ${day}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      <PrintSignature school={activeSchool} profile={state.profile} />
    </div>
  );
}

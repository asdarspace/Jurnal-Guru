import React, { useState } from 'react';
import {
  Archive,
  BookOpen,
  Check,
  Cloud,
  Download,
  Edit3,
  GraduationCap,
  Heart,
  Lock,
  LogOut,
  Mail,
  Maximize2,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  School as SchoolIcon,
  Share2,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck
} from 'lucide-react';
import { ArchivePromoteModal } from '../components/ArchivePromoteModal';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { Logo } from '../components/Logo';
import { Modal } from '../components/Modal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { UpdateFacilityCard } from '../components/UpdateFacilityCard';
import { APP_DISCLAIMER, BRAND_CONFIG } from '../config/brand';
import {
  ACCENT_THEMES,
  createDefaultAppAccess,
  EXPORT_HEADER_STYLES,
  isValidEmailBasic,
  upsertKnownAccount
} from '../domain/appAccess';
import { SCHOOL_LEVELS_MADRASAH, SCHOOL_LEVELS_SEKOLAH } from '../constants';
import {
  deleteSubjectWithRefs,
  getKktpForSubject,
  getSubjectsForClass,
  hasHomeroomDuty,
  renameSubjectWithRefs,
  updateClassInfo
} from '../domain/calculations';
import { normalizeState, resetAppDatabase } from '../storage/db';
import { AcademicYearArchive, ClassItem, School, SchoolType } from '../types';
import {
  compressImage,
  decryptJSON,
  downloadTextFile,
  encryptJSON,
  generateSalt,
  getTodayISO,
  hashPin,
  uid
} from '../utils/core';
import { ViewProps } from './viewTypes';

/**
 * ProfilView (Improvement #1):
 * Unlimited multi-institution (Madrasah & Sekolah) management, multi-class & multi-mapel CRUD,
 * teacher identity with fullscreen photo/logo preview, PIN lock, encrypted JSON backup/restore.
 */
export function ProfilView({ state, updateState, navigate, toast, openMedia, openShare, driveSync }: ViewProps) {
  const [schoolModal, setSchoolModal] = useState<{ open: boolean; editing?: School }>({ open: false });
  const [schForm, setSchForm] = useState({
    name: '',
    type: 'madrasah' as SchoolType,
    level: 'MI',
    headmaster: '',
    npsn: '',
    city: '',
    roleDefault: 'kelas' as 'kelas' | 'mapel',
    logoDataUrl: null as string | null
  });

  const [newClsName, setNewClsName] = useState('');
  const [newClsSchool, setNewClsSchool] = useState(state.schools[0]?.id || '');
  const [newClsRole, setNewClsRole] = useState<'kelas' | 'mapel'>('mapel');
  const [newClsTeacher, setNewClsTeacher] = useState('');
  const [editClassModal, setEditClassModal] = useState<{ open: boolean; item?: ClassItem }>({ open: false });
  const [editClsForm, setEditClsForm] = useState({ name: '', schoolId: '', roleType: 'kelas' as 'kelas' | 'mapel', homeroomTeacher: '' });

  const [newSubject, setNewSubject] = useState('');
  const [newSubjectKktp, setNewSubjectKktp] = useState(String(state.kktp || 75));
  const [editSubjModal, setEditSubjModal] = useState<{ open: boolean; oldName?: string }>({ open: false });
  const [editSubjForm, setEditSubjForm] = useState({ name: '', kktp: '75' });
  const [subjTargetClass, setSubjTargetClass] = useState(state.activeClassId);

  const [backupPw, setBackupPw] = useState('');
  const [pinNew, setPinNew] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [promoteModalOpen, setPromoteModalOpen] = useState(false);
  const [profilTab, setProfilTab] = useState<'akun' | 'akademik' | 'sinkron' | 'sistem'>('akun');
  const [accountEmailInput, setAccountEmailInput] = useState(state.appAccess?.linkedEmail || '');
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const handleSaveAccountEmail = () => {
    const cleanEmail = accountEmailInput.trim().toLowerCase();
    if (!isValidEmailBasic(cleanEmail)) {
      toast('Masukkan alamat email yang valid.', 'warn');
      return;
    }
    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      const knownAccounts = upsertKnownAccount(cur.knownAccounts, cleanEmail, prev.profile.nama);
      return {
        ...prev,
        appAccess: {
          ...cur,
          mode: 'semi-online',
          linkedEmail: cleanEmail,
          registeredAt: cur.registeredAt || new Date().toISOString(),
          knownAccounts,
        },
      };
    });
    toast(`Akun email aktif diperbarui ke ${cleanEmail}`);
  };

  const handleLogoutKeepData = () => {
    setConfirmLogoutOpen(false);
    updateState(prev => {
      const cur = prev.appAccess || createDefaultAppAccess();
      return {
        ...prev,
        appAccess: {
          ...cur,
          linkedEmail: '',
        },
      };
    });
    toast('Berhasil keluar dari akun. Data lokal tetap aman di perangkat.', 'info');
  };

  const handleLogoutAndClear = async () => {
    setConfirmLogoutOpen(false);
    if (driveSync?.hasToken) {
      await driveSync.disconnectGoogleDrive();
    }
    const fresh = await resetAppDatabase();
    updateState(() => fresh);
    toast('Akun keluar & data lokal perangkat telah dibersihkan.', 'info');
  };

  const openAddSchool = () => {
    setSchForm({
      name: '',
      type: 'madrasah',
      level: 'MI',
      headmaster: '',
      npsn: '',
      city: state.profile.kota || '',
      roleDefault: 'mapel',
      logoDataUrl: null
    });
    setSchoolModal({ open: true });
  };

  const openEditSchool = (s: School) => {
    setSchForm({
      name: s.name,
      type: s.type,
      level: s.level,
      headmaster: s.headmaster,
      npsn: s.npsn || '',
      city: s.city,
      roleDefault: s.roleDefault,
      logoDataUrl: s.logoDataUrl || null
    });
    setSchoolModal({ open: true, editing: s });
  };

  const handleSchoolLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, 400, 0.85);
      setSchForm(prev => ({ ...prev, logoDataUrl: dataUrl }));
      toast('Logo lembaga siap disimpan');
    } catch {
      toast('Gagal memproses gambar logo', 'err');
    }
  };

  const saveSchool = () => {
    if (!schForm.name.trim()) return toast('Nama sekolah/madrasah wajib diisi', 'warn');
    if (schoolModal.editing) {
      const id = schoolModal.editing.id;
      updateState(prev => ({
        ...prev,
        schools: prev.schools.map(s => (s.id === id ? { ...s, ...schForm, name: schForm.name.trim(), updatedAt: new Date().toISOString() } : s))
      }));
      toast('Data tempat mengajar diperbarui');
    } else {
      updateState(prev => ({
        ...prev,
        schools: [
          ...prev.schools,
          { id: uid('sch'), ...schForm, name: schForm.name.trim(), updatedAt: new Date().toISOString(), syncStatus: 'local' }
        ]
      }));
      toast('Tempat mengajar baru ditambahkan');
    }
    setSchoolModal({ open: false });
  };

  const deleteSchool = (sch: School) => {
    if (state.schools.length <= 1) {
      toast('Minimal harus ada 1 tempat mengajar', 'warn');
      return;
    }
    updateState(prev => {
      const removedClassIds = new Set(prev.classes.filter(c => c.schoolId === sch.id).map(c => c.id));
      const nextSchools = prev.schools.filter(s => s.id !== sch.id);
      const nextClasses = prev.classes.filter(c => c.schoolId !== sch.id);
      return {
        ...prev,
        schools: nextSchools,
        classes: nextClasses,
        activeSchoolId: prev.activeSchoolId === sch.id ? 'ALL' : prev.activeSchoolId,
        activeClassId: removedClassIds.has(prev.activeClassId) ? nextClasses[0]?.id || '' : prev.activeClassId,
        activeClassFilter:
          prev.activeClassFilter && removedClassIds.has(prev.activeClassFilter) ? 'ALL' : prev.activeClassFilter,
        students: prev.students.filter(s => !removedClassIds.has(s.classId)),
        schedules: prev.schedules.filter(sc => sc.schoolId !== sch.id),
        journals: prev.journals.filter(jn => jn.schoolId !== sch.id),
        assessments: prev.assessments.filter(a => !removedClassIds.has(a.classId)),
        tasks: prev.tasks.filter(t => !removedClassIds.has(t.classId))
      };
    });
    toast(`${sch.name} beserta kelas terkait dihapus`, 'info');
  };

  const addClass = () => {
    const clean = newClsName.trim();
    if (!clean) return toast('Nama kelas wajib diisi', 'warn');
    const id = clean.replace(/^Kelas\s+/i, '').trim() || uid('cls');
    if (state.classes.some(c => c.id === id)) {
      return toast(`ID Kelas "${id}" sudah ada`, 'warn');
    }
    const targetSchool = newClsSchool || state.schools[0].id;
    const sch = state.schools.find(s => s.id === targetSchool);
    updateState(prev => ({
      ...prev,
      classes: [
        ...prev.classes,
        {
          id,
          schoolId: targetSchool,
          name: clean.startsWith('Kelas') ? clean : `Kelas ${clean}`,
          roleType: newClsRole,
          level: sch?.level,
          homeroomTeacher: newClsTeacher.trim() || undefined,
          updatedAt: new Date().toISOString()
        }
      ],
      subjectsByClass: { ...prev.subjectsByClass, [id]: [] }
    }));
    setNewClsName('');
    setNewClsTeacher('');
    toast(`Kelas "${clean}" ditambahkan`);
  };

  const openEditClass = (cls: ClassItem) => {
    setEditClsForm({
      name: cls.name,
      schoolId: cls.schoolId,
      roleType: cls.roleType,
      homeroomTeacher: cls.homeroomTeacher || ''
    });
    setEditClassModal({ open: true, item: cls });
  };

  const saveEditClass = () => {
    if (!editClassModal.item) return;
    if (!editClsForm.name.trim()) return toast('Nama kelas wajib diisi', 'warn');
    const sch = state.schools.find(s => s.id === editClsForm.schoolId);
    updateState(prev =>
      updateClassInfo(prev, editClassModal.item!.id, {
        name: editClsForm.name.trim(),
        schoolId: editClsForm.schoolId,
        roleType: editClsForm.roleType,
        level: sch?.level,
        homeroomTeacher: editClsForm.homeroomTeacher.trim() || undefined
      })
    );
    setEditClassModal({ open: false });
    toast('Data kelas diperbarui');
  };

  const deleteClass = (cid: string) => {
    if (state.classes.length <= 1) return toast('Minimal harus ada 1 kelas', 'warn');
    updateState(prev => {
      const removedStudentIds = new Set(prev.students.filter(s => s.classId === cid).map(s => s.id));
      const nextClasses = prev.classes.filter(c => c.id !== cid);
      const nextGrades = { ...prev.grades };
      for (const sid of removedStudentIds) delete nextGrades[sid];
      const nextWeightsByKey = { ...prev.catWeightsByKey };
      for (const k of Object.keys(nextWeightsByKey)) {
        if (k.startsWith(`${cid}__`)) delete nextWeightsByKey[k];
      }
      return {
        ...prev,
        classes: nextClasses,
        activeClassId: prev.activeClassId === cid ? nextClasses[0].id : prev.activeClassId,
        activeClassFilter: prev.activeClassFilter === cid ? 'ALL' : prev.activeClassFilter,
        students: prev.students.filter(s => s.classId !== cid),
        grades: nextGrades,
        assessments: prev.assessments.filter(a => a.classId !== cid),
        behaviorLog: prev.behaviorLog.filter(l => !removedStudentIds.has(l.studentId)),
        cases: prev.cases.filter(c => !removedStudentIds.has(c.studentId)),
        journals: prev.journals.filter(j => j.classId !== cid),
        moduls: prev.moduls.filter(m => m.classId !== cid),
        schedules: prev.schedules.filter(s => s.classId !== cid),
        tasks: prev.tasks.filter(t => t.classId !== cid),
        catWeightsByKey: nextWeightsByKey
      };
    });
    toast(`Kelas ${cid} beserta data yatim dibersihkan`, 'info');
  };

  const addSubject = () => {
    const clean = newSubject.trim();
    if (!clean) return toast('Nama mata pelajaran wajib diisi', 'warn');
    const parsedKktp = Math.min(100, Math.max(1, Math.round(Number(newSubjectKktp) || state.kktp || 75)));
    updateState(prev => {
      const nextGlobal = prev.subjects.includes(clean) ? prev.subjects : [...prev.subjects, clean];
      const currentForCls = getSubjectsForClass(prev, subjTargetClass);
      const nextForCls = currentForCls.includes(clean) ? currentForCls : [...currentForCls, clean];
      return {
        ...prev,
        subjects: nextGlobal,
        subjectsByClass: { ...prev.subjectsByClass, [subjTargetClass]: nextForCls },
        subjectKktpByName: { ...(prev.subjectKktpByName || {}), [clean]: parsedKktp }
      };
    });
    setNewSubject('');
    toast(`Mapel "${clean}" (KKTP ${parsedKktp}) ditambahkan ke ${subjTargetClass}`);
  };

  const openEditSubject = (name: string) => {
    setEditSubjForm({ name, kktp: String(getKktpForSubject(state, name)) });
    setEditSubjModal({ open: true, oldName: name });
  };

  const saveEditSubject = () => {
    if (!editSubjModal.oldName) return;
    const cleanNew = editSubjForm.name.trim();
    if (!cleanNew) return toast('Nama mata pelajaran wajib diisi', 'warn');
    const parsedKktp = Math.min(100, Math.max(1, Math.round(Number(editSubjForm.kktp) || state.kktp || 75)));
    updateState(prev => renameSubjectWithRefs(prev, editSubjModal.oldName!, cleanNew, parsedKktp));
    setEditSubjModal({ open: false });
    toast(`Mapel "${cleanNew}" (KKTP ${parsedKktp}) diperbarui`);
  };

  const deleteSubject = (name: string) => {
    if (state.subjects.length <= 1) return toast('Minimal harus ada 1 mata pelajaran', 'warn');
    updateState(prev => deleteSubjectWithRefs(prev, name));
    toast(`Mapel "${name}" dihapus`, 'info');
  };

  const toggleSubjectInClass = (cid: string, mapel: string) => {
    updateState(prev => {
      const cur = getSubjectsForClass(prev, cid);
      const next = cur.includes(mapel)
        ? cur.filter(x => x !== mapel)
        : [...cur, mapel];
      const nextActiveMapel =
        prev.activeClassId === cid && !next.includes(prev.activeMapel)
          ? next[0] || ''
          : prev.activeMapel;
      return {
        ...prev,
        activeMapel: nextActiveMapel,
        subjectsByClass: { ...prev.subjectsByClass, [cid]: next }
      };
    });
  };

  const handleUploadImage = async (kind: 'photo' | 'logo', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, kind === 'logo' ? 400 : 800, 0.85);
      updateState(prev => ({
        ...prev,
        profile: {
          ...prev.profile,
          photoDataUrl: kind === 'photo' ? dataUrl : prev.profile.photoDataUrl,
          logoDataUrl: kind === 'logo' ? dataUrl : prev.profile.logoDataUrl
        }
      }));
      toast(kind === 'photo' ? 'Foto profil diperbarui' : 'Logo lembaga diperbarui');
    } catch {
      toast('Gagal memproses gambar', 'err');
    }
  };

  const exportBackup = async () => {
    const stamped = {
      ...state,
      settings: { ...state.settings, lastBackupAt: getTodayISO(), backupSnoozedUntil: '' }
    };
    const text = backupPw.trim()
      ? await encryptJSON(stamped, backupPw.trim())
      : JSON.stringify(stamped, null, 2);
    downloadTextFile(
      `${BRAND_CONFIG.backupFilePrefix}-${getTodayISO()}${backupPw.trim() ? '-enc' : ''}.json`,
      text,
      'application/json'
    );
    updateState(prev => ({
      ...prev,
      settings: { ...prev.settings, lastBackupAt: getTodayISO(), backupSnoozedUntil: '' }
    }));
    toast(backupPw.trim() ? 'Cadangan data terkunci kata sandi berhasil diunduh!' : 'Cadangan data berhasil diunduh!');
  };

  const exportArchiveJSON = (arc: AcademicYearArchive) => {
    const safeLabel = arc.label.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
    downloadTextFile(
      `arsip-${safeLabel}.json`,
      JSON.stringify(arc, null, 2),
      'application/json'
    );
    toast(`Arsip "${arc.label}" diunduh`);
  };

  const deleteArchive = (id: string) => {
    updateState(prev => ({
      ...prev,
      archives: (prev.archives || []).filter(a => a.id !== id)
    }));
    toast('Arsip tahun ajaran dihapus', 'info');
  };

  const importBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = await decryptJSON(raw, backupPw.trim());
      const norm = normalizeState(parsed);
      updateState(() => norm);
      toast('Backup berhasil dipulihkan (termasuk migrasi otomatis v1 → v2)!');
    } catch {
      toast('Gagal memulihkan backup. Periksa format file atau kata sandi.', 'err');
    }
  };

  const savePin = async () => {
    if (pinNew.trim().length < 4) return toast('PIN minimal 4 digit/karakter', 'warn');
    const salt = generateSalt();
    const h = await hashPin(pinNew.trim(), salt);
    updateState(prev => ({
      ...prev,
      settings: { ...prev.settings, pinSalt: salt, pinHash: h, lockKasus: true }
    }));
    setPinNew('');
    toast('PIN privasi Kasus & BK diaktifkan');
  };

  const handleReset = async () => {
    const fresh = await resetAppDatabase();
    updateState(() => fresh);
    setConfirmReset(false);
    toast('Seluruh data dikembalikan ke contoh bawaan');
  };

  const tabs: Array<{ id: 'akun' | 'akademik' | 'sinkron' | 'sistem'; label: string }> = [
    { id: 'akun', label: 'Akun & Lembaga' },
    { id: 'akademik', label: 'Kelas & Mapel' },
    { id: 'sinkron', label: 'Tampilan & Sinkron' },
    { id: 'sistem', label: 'Cadangan & Update' }
  ];

  return (
    <div className="space-y-4">
      {/* Navigasi Tab Profil Ringkas */}
      <div
        role="tablist"
        aria-label="Bagian Profil"
        className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar"
      >
        {tabs.map(t => {
          const active = profilTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`profil-tab-${t.id}`}
              onClick={() => setProfilTab(t.id)}
              className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors border ${
                active
                  ? 'bg-[#0D6A56] text-white border-[#0D6A56] shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. Identity & Photos */}
      {profilTab === 'akun' && (
        <>
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <UserCheck className="w-4 h-4 text-[#0A6C4F]" /> Identitas Guru &amp; Media
          </div>
          <button
            type="button"
            data-testid="profil-share-wa"
            onClick={() =>
              openShare({
                title: 'Profil Pendidik & Daftar Lembaga Mengajar',
                subtitle: `${state.profile.nama} · Tahun Ajaran ${state.profile.tahunAjaran}`,
                profile: state.profile,
                meta: [
                  { label: 'Nama', value: state.profile.nama },
                  { label: 'NIP', value: state.profile.nip || '-' },
                  { label: 'Jabatan / Status', value: state.profile.status },
                  { label: 'Tahun Ajaran', value: `${state.profile.tahunAjaran} (${state.profile.semester})` }
                ],
                columns: ['No', 'Jenis', 'Jenjang', 'Nama Lembaga', 'Kepala', 'NPSN/NSM', 'Kota'],
                rows: state.schools.map((s, i) => [
                  String(i + 1),
                  s.type === 'madrasah' ? 'Madrasah' : 'Sekolah',
                  s.level,
                  s.name,
                  s.headmaster || '-',
                  s.npsn || '-',
                  s.city || '-'
                ]),
                fileBaseName: 'profil-guru-lembaga',
                whatsappIntro: 'Berikut data resmi profil pendidik dan daftar lembaga mengajar.'
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-[#0D8A52] hover:bg-[#0A6C41] text-white text-xs font-bold"
          >
            <Share2 className="w-3.5 h-3.5" /> Bagikan
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          {/* Teacher Photo */}
          <div className="flex items-center gap-3">
            {state.profile.photoDataUrl ? (
              <button
                type="button"
                onClick={() => openMedia({ src: state.profile.photoDataUrl!, title: state.profile.nama, subtitle: 'Foto Profil Guru' })}
                className="relative w-16 h-16 rounded-2xl overflow-hidden border-2 border-[#0A6C4F]"
                title="Klik untuk layar penuh"
              >
                <img src={state.profile.photoDataUrl} alt="Profil" className="w-full h-full object-cover" />
                <Maximize2 className="w-3 h-3 absolute bottom-1 right-1 text-white drop-shadow" />
              </button>
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                <UserCheck className="w-7 h-7" />
              </div>
            )}
            <label className="cursor-pointer px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">
              Ganti Foto
              <input type="file" accept="image/*" className="hidden" onChange={e => handleUploadImage('photo', e)} />
            </label>
          </div>
          {/* Logo */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                state.profile.logoDataUrl &&
                openMedia({ src: state.profile.logoDataUrl, title: 'Logo Lembaga' })
              }
              title={state.profile.logoDataUrl ? 'Klik untuk layar penuh' : `Logo bawaan ${BRAND_CONFIG.appName}`}
            >
              <Logo size={54} customDataUrl={state.profile.logoDataUrl} />
            </button>
            <label className="cursor-pointer px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">
              Logo Kustom
              <input type="file" accept="image/*" className="hidden" onChange={e => handleUploadImage('logo', e)} />
            </label>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Nama Lengkap & Gelar</label>
            <input
              value={state.profile.nama}
              onChange={e => updateState(p => ({ ...p, profile: { ...p.profile, nama: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">NIP</label>
            <input
              value={state.profile.nip}
              onChange={e => updateState(p => ({ ...p, profile: { ...p.profile, nip: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Jabatan / Status</label>
            <input
              value={state.profile.status}
              onChange={e => updateState(p => ({ ...p, profile: { ...p.profile, status: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold mb-1">Kota</label>
              <input
                value={state.profile.kota}
                onChange={e => updateState(p => ({ ...p, profile: { ...p.profile, kota: e.target.value } }))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Tahun Ajaran</label>
              <input
                value={state.profile.tahunAjaran}
                onChange={e => updateState(p => ({ ...p, profile: { ...p.profile, tahunAjaran: e.target.value } }))}
                className="w-full px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Semester</label>
              <select
                data-testid="select-semester"
                value={state.profile.semester}
                onChange={e => updateState(p => ({ ...p, profile: { ...p.profile, semester: e.target.value as 'Ganjil' | 'Genap' } }))}
                className="w-full px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* 2. MULTI-SCHOOL / MADRASAH CRUD (Improvement #1) */}
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-bold text-sm">
              <SchoolIcon className="w-4 h-4 text-[#0A6C4F] shrink-0" />
              <span>Tempat Mengajar (Madrasah &amp; Sekolah)</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">Tambahkan sebanyak apa pun madrasah (MI/MTs/MA) atau sekolah (SD/SMP/SMA/SMK).</p>
          </div>
          <button
            type="button"
            data-testid="btn-add-school"
            onClick={openAddSchool}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" /> Tambah Lembaga
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {state.schools.map(s => {
            const clsCount = state.classes.filter(c => c.schoolId === s.id).length;
            return (
              <div
                key={s.id}
                className="min-w-0 overflow-hidden p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2.5 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <Logo size={42} customDataUrl={s.logoDataUrl || null} rounded="xl" />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#0A6C4F] dark:text-emerald-400">
                      {s.type === 'madrasah' ? 'Madrasah' : 'Sekolah'} · {s.level}
                    </div>
                    <div className="font-bold text-sm truncate mt-0.5">{s.name}</div>
                    <div className="text-slate-500 truncate">{s.city} · {clsCount} kelas · Kepsek/Kamad: {s.headmaster || '-'}</div>
                  </div>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <button type="button" onClick={() => openEditSchool(s)} className="text-[#0A6C4F] font-semibold hover:underline">
                    Edit
                  </button>
                  <button type="button" onClick={() => deleteSchool(s)} className="text-rose-600 font-semibold hover:underline">
                    Hapus
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
        </>
      )}

      {/* 3. Multi-Class & Multi-Mapel Management */}
      {profilTab === 'akademik' && (
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <BookOpen className="w-4 h-4 text-[#0A6C4F] shrink-0" /> Kelola Kelas &amp; Banyak Mata Pelajaran
          </div>
          {hasHomeroomDuty(state, 'ALL') && (
            <button
              type="button"
              onClick={() => navigate('wali')}
              className="text-xs font-semibold text-[#0D6A56] dark:text-teal-300 hover:underline"
            >
              Atur Petugas Piket Kelas →
            </button>
          )}
        </div>

        {/* Add Class */}
        <div className="flex flex-wrap gap-2 text-xs">
          <input
            value={newClsName}
            onChange={e => setNewClsName(e.target.value)}
            placeholder="Nama kelas (mis. IX-A)"
            className="flex-1 min-w-[130px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <select
            value={newClsSchool}
            onChange={e => setNewClsSchool(e.target.value)}
            className="max-w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            {state.schools.map(s => <option key={s.id} value={s.id}>{s.level} · {s.name}</option>)}
          </select>
          <select
            value={newClsRole}
            onChange={e => setNewClsRole(e.target.value as 'kelas' | 'mapel')}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="kelas">Wali Kelas</option>
            <option value="mapel">Guru Mapel</option>
          </select>
          <button
            type="button"
            onClick={addClass}
            className="px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold"
          >
            + Kelas
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {state.classes.map(c => {
            const sch = state.schools.find(s => s.id === c.schoolId);
            return (
              <div key={c.id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                <span className="font-bold">{c.name}</span>
                <span className="text-slate-500">({sch?.level} · {c.roleType === 'kelas' ? 'Wali' : 'Mapel'})</span>
                <button
                  type="button"
                  data-testid={`btn-edit-class-${c.id}`}
                  onClick={() => openEditClass(c)}
                  className="text-[#0D6A56] dark:text-teal-300"
                  title="Edit kelas"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button type="button" onClick={() => deleteClass(c.id)} className="text-rose-600" title="Hapus kelas">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Mapel per Kelas + CRUD & KKTP per Mapel */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">Mapel yang diampu di:</span>
            <select
              value={subjTargetClass}
              onChange={e => setSubjTargetClass(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
            >
              {state.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {state.subjects.map(m => {
              const active = getSubjectsForClass(state, subjTargetClass).includes(m);
              const kktpVal = getKktpForSubject(state, m);
              return (
                <div
                  key={m}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 ${
                    active
                      ? 'bg-[#0A6C4F] text-white border-[#0A6C4F]'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSubjectInClass(subjTargetClass, m)}
                    className="font-semibold text-left"
                    title="Aktif/nonaktifkan mapel di kelas terpilih"
                  >
                    {active ? '✓ ' : '+ '}
                    {m} <span className={`font-mono-num text-[10px] ${active ? 'text-emerald-100' : 'text-amber-600 dark:text-amber-400'}`}>(KKTP {kktpVal})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditSubject(m)}
                    data-testid={`btn-edit-subject-${m}`}
                    className={`p-0.5 rounded hover:opacity-80 ${active ? 'text-white' : 'text-[#0D6A56] dark:text-teal-300'}`}
                    title="Edit nama & KKTP mapel"
                  >
                    <Edit3 className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSubject(m)}
                    className={`p-0.5 rounded hover:opacity-80 ${active ? 'text-rose-200' : 'text-rose-500'}`}
                    title="Hapus mapel"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              data-testid="input-new-subject"
              value={newSubject}
              onChange={e => setNewSubject(e.target.value)}
              placeholder="Tambah mata pelajaran baru..."
              className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="inline-flex items-center gap-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">KKTP:</label>
              <input
                type="number"
                min={1}
                max={100}
                data-testid="input-new-subject-kktp"
                value={newSubjectKktp}
                onChange={e => setNewSubjectKktp(e.target.value)}
                className="w-16 px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <button type="button" data-testid="btn-add-subject" onClick={addSubject} className="px-3.5 py-2 rounded-xl bg-[#C9A227] text-slate-950 font-bold shrink-0">
              + Mapel
            </button>
          </div>
          <p className="text-[10.5px] text-slate-500">
            KKTP diatur langsung saat menambah/mengedit mata pelajaran. Untuk KKTP khusus per TP, atur melalui menu <strong>CP, TP, &amp; ATP</strong>.
          </p>
        </div>
      </section>
      )}

      {/* 4. Security & Display */}
      {profilTab === 'sinkron' && (
      <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Lock className="w-4 h-4 text-[#0A6C4F]" /> Keamanan PIN & Tampilan
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="password"
            value={pinNew}
            onChange={e => setPinNew(e.target.value)}
            placeholder="Atur PIN Kasus & BK (min 4)"
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <button type="button" onClick={savePin} className="px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold">
            Simpan PIN
          </button>
          {state.settings.lockKasus && (
            <button
              type="button"
              onClick={() => updateState(p => ({ ...p, settings: { ...p.settings, lockKasus: false, pinHash: '', pinSalt: '' } }))}
              className="px-3 py-2 rounded-xl border border-rose-300 text-rose-600 font-semibold"
            >
              Matikan PIN
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-4 pt-1">
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={state.settings.largeText}
              onChange={e => updateState(p => ({ ...p, settings: { ...p.settings, largeText: e.target.checked } }))}
            />
            Mode Teks Besar
          </label>
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={state.theme === 'dark'}
              onChange={e => updateState(p => ({ ...p, theme: e.target.checked ? 'dark' : 'light' }))}
            />
            Mode Gelap
          </label>
          <label className="flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={state.settings.desktopFrame === 'phone'}
              onChange={e => updateState(p => ({ ...p, settings: { ...p.settings, desktopFrame: e.target.checked ? 'phone' : 'full' } }))}
            />
            Bingkai HP di Desktop
          </label>
        </div>
      </section>
      )}

      {/* 4a. Sinkronisasi Google Drive (Semi-Online — Gratis & Publik) */}
      {profilTab === 'sinkron' && driveSync && (
        <section
          data-testid="profil-drive-sync-card"
          className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
              <Cloud className="w-4 h-4 accent-text shrink-0" />
              <span>Sinkronisasi Cloud Google Drive</span>
            </div>
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {driveSync.status === 'syncing'
                ? 'Menyinkronkan...'
                : driveSync.status === 'offline'
                  ? 'Offline (tersimpan di perangkat)'
                  : driveSync.status === 'synced'
                    ? 'Tersinkron'
                    : driveSync.status === 'pending'
                      ? 'Ada perubahan lokal (ketuk Sinkron Sekarang)'
                      : driveSync.status === 'conflict'
                        ? 'Perlu konfirmasi versi'
                        : driveSync.status === 'error'
                          ? 'Gagal sinkron'
                          : 'Belum terhubung sesi'}
            </span>
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Data tersimpan otomatis di perangkat Anda. Ketuk tombol <strong>Sinkron Sekarang</strong> (atau ikon Sinkron di header) saat online untuk menyinkronkan secara manual ke file{' '}
            <strong>jurnal-guru-sync.json</strong> di Google Drive pribadi Anda.
            {driveSync.lastSyncedAt && (
              <>
                {' '}Sinkronisasi terakhir:{' '}
                <strong>{new Date(driveSync.lastSyncedAt).toLocaleString('id-ID')}</strong>.
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {driveSync.hasToken ? (
              <>
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mr-1">
                  {driveSync.userEmail}
                </span>
                <button
                  type="button"
                  onClick={() => void driveSync.syncNow({ interactive: true })}
                  disabled={driveSync.status === 'syncing'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl accent-btn text-xs font-bold disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${driveSync.status === 'syncing' ? 'animate-spin' : ''}`} />
                  Sinkron Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => void driveSync.disconnectGoogleDrive()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <LogOut className="w-3.5 h-3.5" /> Putuskan
                </button>
              </>
            ) : (
              <GoogleSignInButton
                onClick={() => void driveSync.connectGoogleDrive()}
                label={driveSync.userEmail ? 'Hubungkan Ulang Google Drive' : 'Masuk dengan Google Drive'}
              />
            )}
          </div>
          {state.appAccess?.linkedEmail && driveSync.userEmail && state.appAccess.linkedEmail.toLowerCase() !== driveSync.userEmail.toLowerCase() && (
            <p className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
              Perhatian: Akun Google Drive aktif (<strong>{driveSync.userEmail}</strong>) berbeda dari email terdaftar (<strong>{state.appAccess.linkedEmail}</strong>).
            </p>
          )}
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Memutus koneksi hanya menghentikan sesi di perangkat ini. Data cadangan di Google Drive tidak ikut terhapus dan dapat dipulihkan kapan saja.
          </p>
          {driveSync.errorMessage && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">{driveSync.errorMessage}</p>
          )}
        </section>
      )}

      {/* 4a-2. Tampilan & Gaya Dokumen Ekspor (Gratis untuk Semua Pengguna) */}
      {profilTab === 'sinkron' && (
        <section
          data-testid="profil-theme-export-card"
          className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 text-xs"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
              <Palette className="w-4 h-4 accent-text shrink-0" />
              <span>Tema Aksen &amp; Gaya Kop Dokumen (Gratis)</span>
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              Semua tema warna, gaya kop surat ekspor, dan pengaturan catatan kaki tersedia gratis untuk seluruh pengguna.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {ACCENT_THEMES.map(theme => {
              const selected = (state.appAccess?.accentTheme || 'emerald') === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  data-testid={`accent-theme-${theme.id}`}
                  onClick={() => {
                    updateState(prev => {
                      const cur = prev.appAccess || createDefaultAppAccess();
                      return { ...prev, appAccess: { ...cur, accentTheme: theme.id } };
                    });
                    toast(`Tema aksen diubah ke ${theme.label}`);
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/80'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1">
                      <span className="w-4 h-4 rounded border border-black/10" style={{ backgroundColor: theme.primaryHex }} />
                      <span className="w-3 h-4 rounded border border-black/10" style={{ backgroundColor: theme.accentHex }} />
                    </div>
                    {selected && <Check className="w-3.5 h-3.5 accent-text shrink-0" />}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">{theme.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{theme.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {EXPORT_HEADER_STYLES.map(style => {
              const selected = (state.appAccess?.exportHeaderStyle || 'classic') === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  data-testid={`header-style-${style.id}`}
                  onClick={() => {
                    updateState(prev => {
                      const cur = prev.appAccess || createDefaultAppAccess();
                      return { ...prev, appAccess: { ...cur, exportHeaderStyle: style.id } };
                    });
                    toast(`Gaya kop dokumen: ${style.label}`);
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800/80'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-slate-900 dark:text-white">{style.label}</div>
                    {selected && <Check className="w-3.5 h-3.5 accent-text shrink-0" />}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{style.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                Sembunyikan catatan kaki nama aplikasi di file unduhan
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Menghapus teks &ldquo;{BRAND_CONFIG.appName}&rdquo; di bagian bawah dokumen ekspor.
              </p>
            </div>
            <input
              type="checkbox"
              data-testid="toggle-hide-footer"
              checked={Boolean(state.appAccess?.hideBrandFooter)}
              onChange={e =>
                updateState(prev => {
                  const cur = prev.appAccess || createDefaultAppAccess();
                  return { ...prev, appAccess: { ...cur, hideBrandFooter: e.target.checked } };
                })
              }
              className="cursor-pointer shrink-0"
            />
          </div>
        </section>
      )}

      {/* 4b. Kelola Akun Email Multi-Perangkat (Online & Offline) */}
      {profilTab === 'akun' && (
        <section
          data-testid="profil-account-card"
          className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
              <Mail className="w-4 h-4 accent-text shrink-0" />
              <span>Akun Email &amp; Akses Multi-Perangkat</span>
            </div>
            <span className="text-[11px] font-semibold accent-text">
              Gratis · Publik · Semi-Online
            </span>
          </div>

          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Email aktif: <strong>{state.appAccess?.linkedEmail || '-'}</strong>.{' '}
            Gunakan email ini di perangkat lain secara <strong>online</strong> (sinkron lewat Google Drive pribadi Anda) maupun <strong>offline</strong> (pindahkan data lewat file Cadangan JSON).
          </p>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              data-testid="profil-account-email-input"
              value={accountEmailInput}
              onChange={e => setAccountEmailInput(e.target.value)}
              placeholder="nama@gmail.com"
              className="flex-1 px-3 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="button"
              data-testid="profil-account-email-save"
              onClick={handleSaveAccountEmail}
              className="px-4 py-2 min-h-[40px] rounded-xl accent-btn text-xs font-bold whitespace-nowrap"
            >
              Simpan Email
            </button>
            <button
              type="button"
              data-testid="profil-account-logout-btn"
              onClick={() => setConfirmLogoutOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" /> Keluar Akun
            </button>
          </div>

          {(state.appAccess?.knownAccounts || []).length > 1 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Beralih cepat ke email lain yang pernah masuk di perangkat ini:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(state.appAccess?.knownAccounts || []).map(acc => {
                  const isCurrent = acc.email.toLowerCase() === (state.appAccess?.linkedEmail || '').toLowerCase();
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setAccountEmailInput(acc.email);
                        if (!isCurrent) {
                          updateState(prev => {
                            const cur = prev.appAccess || createDefaultAppAccess();
                            return {
                              ...prev,
                              appAccess: {
                                ...cur,
                                linkedEmail: acc.email,
                                knownAccounts: upsertKnownAccount(cur.knownAccounts, acc.email, acc.name),
                              },
                            };
                          });
                          toast(`Beralih ke akun ${acc.email}`);
                        }
                      }}
                      className={`px-3 py-1 rounded-xl border text-[11px] font-semibold ${
                        isCurrent
                          ? 'border-[#0D6A56] accent-soft-bg text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {acc.email}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4c. Donasi Sukarela (Murni Donasi — Tanpa Bonus/Aktivasi) */}
      {profilTab === 'akun' && (
        <section
          data-testid="profil-donasi-card"
          className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
              <Heart className="w-4 h-4 accent-text shrink-0" />
              <span>Donasi Sukarela</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {BRAND_CONFIG.appName} gratis dan publik. Donasi bersifat sukarela tanpa memengaruhi fitur apa pun.
            </p>
          </div>
          <button
            type="button"
            data-testid="profil-open-donasi"
            onClick={() => navigate('donasi')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl accent-btn text-xs font-bold shrink-0 whitespace-nowrap self-start sm:self-center"
          >
            Halaman Donasi
          </button>
        </section>
      )}

      {/* 4d. Penafian Tanggung Jawab (Disclaimer) */}
      {profilTab === 'akun' && (
        <section
          data-testid="profil-disclaimer-card"
          className="p-4 sm:p-5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 space-y-2 text-xs text-slate-700 dark:text-slate-200"
        >
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{APP_DISCLAIMER.title}</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 leading-relaxed text-[11px] sm:text-xs">
            {APP_DISCLAIMER.points.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
          <div className="pt-1 flex flex-wrap gap-4 text-[11px] font-semibold">
            <a href="/privacy.html" target="_blank" rel="noopener noreferrer" className="accent-text hover:underline">
              Kebijakan Privasi
            </a>
            <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="accent-text hover:underline">
              Ketentuan &amp; Penafian
            </a>
          </div>
        </section>
      )}

      {/* 4b. PWA Offline Installation & Update Facility */}
      {profilTab === 'sistem' && (
        <>
          <PWAInstallButton variant="card" />
          <UpdateFacilityCard
            onBackup={exportBackup}
            toast={toast}
            changelog={state.changelog}
            onUpdateChangelog={next => updateState(prev => ({ ...prev, changelog: next }))}
          />

          {/* 5. Backup / Restore & Reset */}
          <section className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="font-bold text-sm">Cadangan &amp; Pemulihan Data</div>
            <p className="text-slate-500">
              Cadangan terakhir: <strong>{state.settings.lastBackupAt || 'Belum pernah'}</strong>. Simpan file cadangan ke perangkat Anda secara berkala agar aman saat ganti HP atau peramban.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Pengingat Cadangan Berkala</label>
                <select
                  data-testid="select-backup-interval"
                  value={String(state.settings.backupIntervalDays ?? 7)}
                  onChange={e =>
                    updateState(p => ({
                      ...p,
                      settings: {
                        ...p.settings,
                        backupIntervalDays: Number(e.target.value),
                        backupSnoozedUntil: ''
                      }
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                >
                  <option value="7">Setiap 7 hari (Rekomendasi)</option>
                  <option value="14">Setiap 14 hari</option>
                  <option value="30">Setiap 30 hari</option>
                  <option value="0">Nonaktifkan pengingat</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Kata Sandi File Cadangan (opsional)</label>
                <input
                  type="password"
                  value={backupPw}
                  onChange={e => setBackupPw(e.target.value)}
                  placeholder="Kosongkan jika tanpa kata sandi"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportBackup}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold"
              >
                <Download className="w-4 h-4" /> Unduh Cadangan
              </button>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold">
                <Upload className="w-4 h-4 text-[#0A6C4F]" /> Pulihkan Cadangan
                <input type="file" accept=".json,application/json" className="hidden" onChange={importBackup} />
              </label>
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 text-rose-600 font-semibold"
              >
                <RotateCcw className="w-4 h-4" /> Reset Demo
              </button>
            </div>
          </section>
        </>
      )}

      {/* 6. Arsip & Naik Kelas (Pergantian Tahun Ajaran) */}
      {profilTab === 'akademik' && (
      <section
        data-testid="archive-section"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Archive className="w-4 h-4 text-[#0A6C4F] shrink-0" />
              <span>Arsip &amp; Naik Kelas (Tahun Ajaran Baru)</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Simpan riwayat TA {state.profile.tahunAjaran} ({state.profile.semester}) lalu naikkan kelas atau luluskan murid secara otomatis.
            </p>
          </div>
          <button
            type="button"
            data-testid="open-promote-modal"
            onClick={() => setPromoteModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold shrink-0 self-start sm:self-auto"
          >
            <GraduationCap className="w-4 h-4" /> Naik Kelas / Ganti TA
          </button>
        </div>

        {(state.archives || []).length === 0 ? (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 text-center">
            Belum ada arsip tahun ajaran tersimpan.
          </div>
        ) : (
          <div className="space-y-2">
            {(state.archives || []).map(arc => (
              <div
                key={arc.id}
                data-testid={`archive-item-${arc.id}`}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                    {arc.label}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Diarsipkan {arc.archivedAt} · {arc.summary.studentCount} murid · {arc.summary.assessmentCount} kolom nilai · {arc.summary.journalCount} jurnal · {arc.summary.attendanceDays} hari presensi
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => exportArchiveJSON(arc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-semibold"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0A6C4F]" /> Unduh JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteArchive(arc.id)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    title="Hapus arsip"
                    aria-label="Hapus arsip"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Add/Edit School Modal */}
      <Modal
        open={schoolModal.open}
        title={schoolModal.editing ? 'Edit Tempat Mengajar' : 'Tambah Madrasah / Sekolah Baru'}
        onClose={() => setSchoolModal({ open: false })}
        footer={
          <button type="button" onClick={saveSchool} data-testid="btn-save-school" className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold">
            Simpan Lembaga
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Jenis Lembaga</label>
              <select
                value={schForm.type}
                onChange={e => {
                  const t = e.target.value as SchoolType;
                  setSchForm({
                    ...schForm,
                    type: t,
                    level: t === 'madrasah' ? SCHOOL_LEVELS_MADRASAH[1] : SCHOOL_LEVELS_SEKOLAH[2]
                  });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="madrasah">Madrasah (Kemenag)</option>
                <option value="sekolah">Sekolah Umum (Kemendikdasmen)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Jenjang</label>
              <select
                value={schForm.level}
                onChange={e => setSchForm({ ...schForm, level: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {(schForm.type === 'madrasah' ? SCHOOL_LEVELS_MADRASAH : SCHOOL_LEVELS_SEKOLAH).map(lv => (
                  <option key={lv} value={lv}>{lv}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Nama Madrasah / Sekolah *</label>
            <input
              value={schForm.name}
              onChange={e => setSchForm({ ...schForm, name: e.target.value })}
              placeholder="Mis. MTs Negeri 1 / SMAN 2"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Kepala Madrasah / Sekolah</label>
              <input
                value={schForm.headmaster}
                onChange={e => setSchForm({ ...schForm, headmaster: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Kota / Kecamatan</label>
              <input
                value={schForm.city}
                onChange={e => setSchForm({ ...schForm, city: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">NPSN / NSM (opsional)</label>
            <input
              value={schForm.npsn}
              onChange={e => setSchForm({ ...schForm, npsn: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
            />
          </div>
          <div className="pt-1">
            <label className="block font-semibold mb-1.5">Logo Lembaga (opsional)</label>
            <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700">
              <Logo size={50} customDataUrl={schForm.logoDataUrl} rounded="xl" />
              <div className="flex flex-wrap items-center gap-2">
                <label
                  data-testid="school-logo-upload"
                  className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-semibold hover:bg-slate-100"
                >
                  <Upload className="w-3.5 h-3.5 text-[#0D6A56]" />
                  {schForm.logoDataUrl ? 'Ganti Logo' : 'Unggah Logo'}
                  <input type="file" accept="image/*" className="hidden" onChange={handleSchoolLogoUpload} />
                </label>
                {schForm.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setSchForm(prev => ({ ...prev, logoDataUrl: null }))}
                    className="px-2.5 py-2 rounded-xl border border-rose-200 text-rose-600 font-semibold"
                  >
                    Hapus Logo
                  </button>
                )}
              </div>
              <p className="w-full text-[10.5px] text-slate-500">
                Digunakan otomatis pada kartu lembaga, cetak A4, dan kop surat saat berbagi dokumen.
              </p>
            </div>
          </div>
        </div>
      </Modal>

      {/* Confirm Reset Modal */}
      <Modal
        open={confirmReset}
        title="Reset ke Data Demo Awal?"
        onClose={() => setConfirmReset(false)}
        footer={
          <>
            <button type="button" onClick={() => setConfirmReset(false)} className="px-4 py-2 rounded-xl border text-xs font-semibold">
              Batal
            </button>
            <button type="button" onClick={handleReset} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold">
              Ya, Reset Semua
            </button>
          </>
        }
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Seluruh data di perangkat ini akan dikembalikan ke data contoh bawaan. Pastikan Anda sudah menyimpan file cadangan jika diperlukan.
        </p>
      </Modal>

      {/* Edit Kelas Modal */}
      <Modal
        open={editClassModal.open}
        title="Edit Data Kelas"
        onClose={() => setEditClassModal({ open: false })}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditClassModal({ open: false })} className="px-4 py-2 rounded-xl border text-xs font-semibold">Batal</button>
            <button type="button" data-testid="btn-save-edit-class" onClick={saveEditClass} className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold">Simpan Kelas</button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Nama Kelas</label>
            <input
              value={editClsForm.name}
              onChange={e => setEditClsForm(f => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Lembaga / Sekolah</label>
              <select
                value={editClsForm.schoolId}
                onChange={e => setEditClsForm(f => ({ ...f, schoolId: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {state.schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Peran Guru</label>
              <select
                value={editClsForm.roleType}
                onChange={e => setEditClsForm(f => ({ ...f, roleType: e.target.value as 'kelas' | 'mapel' }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="kelas">Wali Kelas</option>
                <option value="mapel">Guru Mapel</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Nama Wali Kelas (opsional)</label>
            <input
              value={editClsForm.homeroomTeacher}
              onChange={e => setEditClsForm(f => ({ ...f, homeroomTeacher: e.target.value }))}
              placeholder="Kosongkan untuk mengikuti nama profil guru"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>
      </Modal>

      {/* Edit Mata Pelajaran & KKTP Modal */}
      <Modal
        open={editSubjModal.open}
        title="Edit Mata Pelajaran & KKTP"
        onClose={() => setEditSubjModal({ open: false })}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditSubjModal({ open: false })} className="px-4 py-2 rounded-xl border text-xs font-semibold">Batal</button>
            <button type="button" data-testid="btn-save-edit-subject" onClick={saveEditSubject} className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold">Simpan Mapel</button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Nama Mata Pelajaran</label>
            <input
              value={editSubjForm.name}
              onChange={e => setEditSubjForm(f => ({ ...f, name: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">KKTP Mata Pelajaran (1–100)</label>
            <input
              type="number"
              min={1}
              max={100}
              data-testid="edit-subject-kktp-input"
              value={editSubjForm.kktp}
              onChange={e => setEditSubjForm(f => ({ ...f, kktp: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Mengubah nama mata pelajaran otomatis memperbarui seluruh referensi di Nilai, Jadwal, Jurnal, Materi/RPM, Bank Soal, Tugas, serta CP/TP/ATP.
          </p>
        </div>
      </Modal>

      <ArchivePromoteModal
        open={promoteModalOpen}
        state={state}
        onClose={() => setPromoteModalOpen(false)}
        onConfirm={(nextState, summaryText) => {
          updateState(() => nextState);
          setPromoteModalOpen(false);
          toast(summaryText);
        }}
      />

      {/* Konfirmasi Keluar Akun */}
      <Modal
        open={confirmLogoutOpen}
        title="Keluar dari Akun Email"
        subtitle={state.appAccess?.linkedEmail || ''}
        onClose={() => setConfirmLogoutOpen(false)}
      >
        <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <p>
            Pilih apakah Anda ingin menyimpan data yang ada di perangkat ini atau sekaligus membersihkan data lokal (disarankan jika memakai perangkat bersama).
          </p>
          <div className="flex flex-col sm:flex-row justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              data-testid="confirm-logout-keep"
              onClick={handleLogoutKeepData}
              className="px-4 py-2.5 rounded-xl accent-btn font-bold"
            >
              Keluar (Simpan Data Lokal)
            </button>
            <button
              type="button"
              data-testid="confirm-logout-clear"
              onClick={() => void handleLogoutAndClear()}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              Keluar &amp; Hapus Data Lokal
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

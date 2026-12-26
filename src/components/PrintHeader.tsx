import { BRAND_CONFIG } from '../config/brand';
import { School, TeacherProfile } from '../types';
import { Logo } from './Logo';

interface PrintHeaderProps {
  school?: School;
  profile: TeacherProfile;
  title: string;
  subtitle?: string;
  nomorSurat?: string;
}

/**
 * Official A4 letterhead shown only when printing.
 */
export function PrintHeader({ school, profile, title, subtitle, nomorSurat }: PrintHeaderProps) {
  const logoUrl = school?.logoDataUrl || profile.logoDataUrl;
  return (
    <div className="print-only mb-4 pb-3 border-b-4 border-double border-slate-900">
      <div className="flex items-center gap-4">
        <Logo size={68} customDataUrl={logoUrl} rounded="xl" />
        <div className="flex-1 text-center">
          <div className="text-[11px] uppercase tracking-widest text-slate-600 font-semibold">
            {school?.type === 'madrasah' ? 'Kementerian Agama · Madrasah' : 'Kementerian Pendidikan · Sekolah'}
          </div>
          <div className="text-xl font-extrabold uppercase tracking-tight text-slate-900">
            {school?.name || BRAND_CONFIG.appName}
          </div>
          <div className="text-xs text-slate-600">
            {school?.level ? `Jenjang ${school.level} · ` : ''}
            {school?.city || profile.kota}
            {school?.npsn ? ` · NPSN/NSM: ${school.npsn}` : ''}
            {` · Tahun Ajaran ${profile.tahunAjaran} Semester ${profile.semester}`}
          </div>
        </div>
        <div className="w-[68px]" />
      </div>
      <div className="text-center mt-3">
        <div className="text-base font-bold uppercase underline">{title}</div>
        {nomorSurat && (
          <div className="text-xs text-slate-800 font-medium mt-0.5">Nomor: {nomorSurat}</div>
        )}
        {subtitle && <div className="text-xs text-slate-700 mt-0.5">{subtitle}</div>}
      </div>
    </div>
  );
}

export function PrintSignature({ school, profile }: { school?: School; profile: TeacherProfile }) {
  const today = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  return (
    <div className="print-only mt-8 grid grid-cols-2 gap-8 text-xs text-slate-900 break-inside-avoid">
      <div className="text-center">
        <div>Mengetahui,</div>
        <div className="font-semibold">
          {school?.type === 'madrasah' ? 'Kepala Madrasah' : 'Kepala Sekolah'}
        </div>
        <div className="h-16" />
        <div className="font-bold underline">{school?.headmaster || '-'}</div>
        {school?.headmasterNip && <div>NIP. {school.headmasterNip}</div>}
      </div>
      <div className="text-center">
        <div>{school?.city || profile.kota}, {today}</div>
        <div className="font-semibold">Guru Mata Pelajaran / Kelas</div>
        <div className="h-16" />
        <div className="font-bold underline">{profile.nama}</div>
        {profile.nip && <div>NIP. {profile.nip}</div>}
      </div>
    </div>
  );
}

import { BRAND_CONFIG } from '../config/brand';
import type { AccentThemeId, AppAccessState, ExportHeaderStyle } from '../types';

export interface AccentThemePalette {
  id: AccentThemeId;
  label: string;
  desc: string;
  primaryHex: string;
  primaryDarkHex: string;
  accentHex: string;
  softHex: string;
  primaryRgb: [number, number, number];
  accentRgb: [number, number, number];
  softRgb: [number, number, number];
}

export const ACCENT_THEMES: AccentThemePalette[] = [
  {
    id: 'emerald',
    label: 'Zamrud Akademik',
    desc: 'Tenang & resmi (bawaan)',
    primaryHex: '#0D6A56',
    primaryDarkHex: '#074D38',
    accentHex: '#C9A227',
    softHex: '#F2F9F6',
    primaryRgb: [13, 106, 86],
    accentRgb: [201, 162, 39],
    softRgb: [242, 249, 246],
  },
  {
    id: 'ocean',
    label: 'Biru Samudra',
    desc: 'Jernih & modern',
    primaryHex: '#0B5E86',
    primaryDarkHex: '#073F5C',
    accentHex: '#D97706',
    softHex: '#F0F7FB',
    primaryRgb: [11, 94, 134],
    accentRgb: [217, 119, 6],
    softRgb: [240, 247, 251],
  },
  {
    id: 'slate',
    label: 'Slate Profesional',
    desc: 'Netral & elegan',
    primaryHex: '#334155',
    primaryDarkHex: '#1E293B',
    accentHex: '#0D9488',
    softHex: '#F3F5F8',
    primaryRgb: [51, 65, 85],
    accentRgb: [13, 148, 136],
    softRgb: [243, 245, 248],
  },
  {
    id: 'amber',
    label: 'Amber Hangat',
    desc: 'Ramah & berenergi',
    primaryHex: '#9A4E12',
    primaryDarkHex: '#6F3609',
    accentHex: '#0D6A56',
    softHex: '#FCF6EE',
    primaryRgb: [154, 78, 18],
    accentRgb: [13, 106, 86],
    softRgb: [252, 246, 238],
  },
];

export interface ExportHeaderStyleMeta {
  id: ExportHeaderStyle;
  label: string;
  desc: string;
}

export const EXPORT_HEADER_STYLES: ExportHeaderStyleMeta[] = [
  {
    id: 'classic',
    label: 'Klasik Ganda',
    desc: 'Garis kop ganda resmi dengan logo di kiri',
  },
  {
    id: 'minimal',
    label: 'Minimalis Modern',
    desc: 'Satu garis aksen tipis dan tata letak bersih',
  },
  {
    id: 'academic',
    label: 'Akademik Elegan',
    desc: 'Latar lembut membingkai identitas lembaga',
  },
];

export function getAccentPalette(id?: AccentThemeId): AccentThemePalette {
  return ACCENT_THEMES.find(t => t.id === id) || ACCENT_THEMES[0];
}

export function createDefaultAppAccess(): AppAccessState {
  return {
    mode: 'offline',
    linkedEmail: '',
    activationRequestCode: generateActivationRequestCode(),
    donationStatus: 'none',
    accentTheme: 'emerald',
    exportHeaderStyle: 'classic',
    hideBrandFooter: false,
    donationHistory: [],
    muteDonationPrompt: false,
  };
}

/**
 * Menghasilkan Kode Permintaan Aktivasi unik (format ES-XXXX-XX).
 * Jika email diberikan, kode dibuat deterministik dari email agar konsisten di semua perangkat.
 */
export function generateActivationRequestCode(email?: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const cleanEmail = (email || '').trim().toLowerCase();

  if (cleanEmail) {
    let hash = 2166136261;
    for (let i = 0; i < cleanEmail.length; i++) {
      hash ^= cleanEmail.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    let hash2 = 5381;
    for (let i = 0; i < cleanEmail.length; i++) {
      hash2 = Math.imul(hash2, 33) ^ cleanEmail.charCodeAt(i);
    }
    const combined = `${Math.abs(hash >>> 0).toString(36)}${Math.abs(hash2 >>> 0).toString(36)}`;
    let code = '';
    for (let i = 0; i < 6; i++) {
      const ch = combined.charCodeAt(i % combined.length) + i * 7;
      code += alphabet[ch % alphabet.length];
    }
    return `ES-${code.slice(0, 4)}-${code.slice(4, 6)}`;
  }

  let randomPart = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(Math.random() * alphabet.length);
    randomPart += alphabet[idx];
  }
  return `ES-${randomPart.slice(0, 4)}-${randomPart.slice(4, 6)}`;
}

/**
 * Menghasilkan Kode Aktivasi Mode Semi-Online (format ACT-XXXX-XXXX) yang terikat ke email pengguna.
 * Catatan: karena aplikasi berjalan zero-cost tanpa server backend, verifikasi dilakukan secara lokal
 * agar alur offline -> konfirmasi WA -> aktivasi di aplikasi dapat berjalan tuntas.
 */
export function computeActivationKey(email: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const reqCode = generateActivationRequestCode(email).replace(/[^A-Z0-9]/g, '');
  const seed = `EDUSPACE::SEMI::${email.trim().toLowerCase()}::${reqCode}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const mix = `${(h1 >>> 0).toString(36).padStart(7, '0')}${(h2 >>> 0).toString(36).padStart(7, '0')}`.toUpperCase();
  let key = '';
  for (let i = 0; i < 8; i++) {
    const idx = (mix.charCodeAt(i % mix.length) + i * 11 + reqCode.charCodeAt(i % reqCode.length)) % alphabet.length;
    key += alphabet[idx];
  }
  return `ACT-${key.slice(0, 4)}-${key.slice(4, 8)}`;
}

export function verifyActivationKey(email: string, inputKey: string): boolean {
  if (!isValidEmailBasic(email)) return false;
  const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const expected = norm(computeActivationKey(email));
  const actual = norm(inputKey);
  return actual.length === expected.length && actual === expected;
}

export function isValidEmailBasic(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isSemiOnlineActive(appAccess?: Partial<AppAccessState> | null): boolean {
  return appAccess?.mode === 'semi-online';
}

export function isSupporterUnlocked(appAccess?: Partial<AppAccessState> | null): boolean {
  return appAccess?.mode === 'semi-online' || appAccess?.donationStatus === 'verified';
}

/**
 * Menentukan apakah catatan kaki (nama aplikasi) dihapus dari file hasil download/bagikan.
 * - Bagi pengguna Semi Online: OTOMATIS TRUE (selalu dihapus).
 * - Bagi pendukung terverifikasi offline: mengikuti preferensi hideBrandFooter.
 */
export function shouldHideBrandFooter(appAccess?: Partial<AppAccessState> | null): boolean {
  if (!appAccess) return false;
  if (appAccess.mode === 'semi-online') return true;
  if (appAccess.donationStatus === 'verified' && appAccess.hideBrandFooter) return true;
  return false;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function buildDonationWhatsAppUrl(input: {
  adminWa: string;
  email: string;
  requestCode: string;
  amount: number;
  method: string;
  teacherName?: string;
  note?: string;
  appName?: string;
}): string {
  const digits = input.adminWa.replace(/\D/g, '');
  const waNumber = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  const appName = input.appName || BRAND_CONFIG.appName;
  const lines = [
    `Halo Admin ${appName},`,
    'Saya ingin mengirim konfirmasi donasi & permohonan aktivasi Mode Semi-Online (Google Drive multi-perangkat).',
    '',
    `ID Permintaan: ${input.requestCode}`,
    `Email Akun Google: ${input.email.trim()}`,
    `Nama: ${(input.teacherName || '-').trim()}`,
    `Nominal Donasi: ${formatRupiah(input.amount)}`,
    `Metode: ${input.method}`,
  ];
  if (input.note && input.note.trim()) {
    lines.push(`Catatan: ${input.note.trim()}`);
  }
  lines.push('');
  lines.push('Bukti transfer/QRIS akan saya lampirkan di pesan ini. Terima kasih.');
  const base = waNumber ? `https://wa.me/${waNumber}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(lines.join('\n'))}`;
}

import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import PptxGenJS from 'pptxgenjs';
import * as XLSX from 'xlsx';
import { buildWhatsAppSummaryText, normalizeLetterNumber } from '../domain/calculations';
import { getAccentPalette } from '../domain/supporter';
import { AccentThemeId, ExportHeaderStyle, School, TeacherProfile } from '../types';
import { normalizeWA } from './core';
import { BRAND_CONFIG } from '../config/brand';
import { DEFAULT_APP_LOGO_SRC } from '../components/Logo';

export type ShareFormat = 'png' | 'pdf' | 'docx' | 'xlsx' | 'pptx';

export interface ShareOptionItem {
  id: string;
  label: string;
  sub?: string;
}

export interface ShareFilterSelection {
  scopeLevel: 'all' | 'sekolah' | 'kelas' | 'murid';
  schoolIds: string[];
  classIds: string[];
  studentIds: string[];
  subjects: string[];
  kinds: string[];
  themes: string[];
  itemIds: string[];
}

export interface ShareScopeConfig {
  allowModes?: ('all' | 'sekolah' | 'kelas' | 'murid')[];
  defaultMode?: 'all' | 'sekolah' | 'kelas' | 'murid';
  schools?: ShareOptionItem[];
  defaultSchoolIds?: string[];
  classes?: ShareOptionItem[];
  defaultClassIds?: string[];
  students?: ShareOptionItem[];
  defaultStudentIds?: string[];
  subjects?: ShareOptionItem[];
  defaultSubjects?: string[];
  kindsLabel?: string;
  kinds?: ShareOptionItem[];
  defaultKinds?: string[];
  themesLabel?: string;
  themes?: ShareOptionItem[];
  defaultThemes?: string[];
  itemsLabel?: string;
  items?: ShareOptionItem[];
  defaultItemIds?: string[];
}

export interface OfficialDocumentData {
  title: string;
  subtitle?: string;
  school?: School;
  profile: TeacherProfile;
  meta?: { label: string; value: string }[];
  sections?: { heading: string; text: string }[];
  columns: string[];
  rows: (string | number)[][];
  footerNote?: string;
  fileBaseName: string;
  whatsappIntro?: string;
  includeSignatures?: boolean;
  scopeConfig?: ShareScopeConfig;
  dynamicBuilder?: (
    selection: ShareFilterSelection
  ) => Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'>;
}

export interface ExportOptions {
  nomorSurat?: string;
  includeLetterhead: boolean;
  includeSignatures: boolean;
  recipientPhone?: string;
  accentTheme?: AccentThemeId;
  headerStyle?: ExportHeaderStyle;
  hideBrandFooter?: boolean;
}

const FORMAT_META: Record<ShareFormat, { label: string; ext: string; mime: string }> = {
  png: { label: 'Gambar (PNG)', ext: 'png', mime: 'image/png' },
  pdf: { label: 'PDF Resmi', ext: 'pdf', mime: 'application/pdf' },
  docx: {
    label: 'Word (.docx)',
    ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },
  xlsx: {
    label: 'Excel (.xlsx)',
    ext: 'xlsx',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  },
  pptx: {
    label: 'PowerPoint (.pptx)',
    ext: 'pptx',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  }
};

export function getFormatMeta(format: ShareFormat) {
  return FORMAT_META[format];
}

function safeFileSlug(name: string): string {
  return (name || BRAND_CONFIG.exportFileFallback)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || BRAND_CONFIG.exportFileFallback;
}

function getFormattedTodayID(): string {
  return new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

function resolveLogoSrc(doc: OfficialDocumentData): string {
  return doc.school?.logoDataUrl || doc.profile.logoDataUrl || DEFAULT_APP_LOGO_SRC;
}

function getLetterheadLines(doc: OfficialDocumentData, opts: ExportOptions) {
  const org = (
    doc.school?.type === 'madrasah'
      ? 'SATUAN PENDIDIKAN MADRASAH'
      : doc.school?.type === 'sekolah'
        ? 'SATUAN PENDIDIKAN SEKOLAH'
        : BRAND_CONFIG.organizationFallback
  ).toUpperCase();
  const schoolName = (doc.school?.name || BRAND_CONFIG.appName).toUpperCase();
  const detailParts: string[] = [];
  if (doc.school?.level) detailParts.push(`Jenjang ${doc.school.level}`);
  detailParts.push(doc.school?.city || doc.profile.kota || 'Kota Anda');
  if (doc.school?.npsn) detailParts.push(`NPSN/NSM: ${doc.school.npsn}`);
  detailParts.push(`Tahun Ajaran ${doc.profile.tahunAjaran} · Semester ${doc.profile.semester}`);
  const detailLine = detailParts.join(' · ');
  const nomorSurat = normalizeLetterNumber(opts.nomorSurat);
  return { org, schoolName, detailLine, nomorSurat };
}

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadLogoBytes(src: string): Promise<{ bytes: Uint8Array; dataUrl: string } | null> {
  try {
    const img = await loadImageElement(src);
    if (!img) return null;
    const size = 180;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const pngDataUrl = canvas.toDataURL('image/png');
    const b64 = pngDataUrl.split(',')[1];
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, dataUrl: pngDataUrl };
  } catch {
    return null;
  }
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const clean = String(text ?? '').trim();
  if (!clean) return ['-'];
  const paragraphs = clean.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : ['-'];
}

/** 1. Formal high-DPI PNG image renderer (Canvas 2D, 100% offline, zero oklch issues) */
export async function generateOfficialPNG(
  doc: OfficialDocumentData,
  opts: ExportOptions
): Promise<Blob> {
  const width = 1240;
  const padX = 72;
  const innerW = width - padX * 2;
  const scale = 2;

  const tempCanvas = document.createElement('canvas');
  const mctx = tempCanvas.getContext('2d')!;
  const head = getLetterheadLines(doc, opts);
  const logoImg = opts.includeLetterhead ? await loadImageElement(resolveLogoSrc(doc)) : null;

  // Measure layout height first
  let y = 56;
  if (opts.includeLetterhead) {
    y += 126; // Logo + Kop + double rule
  }
  // Title block
  mctx.font = 'bold 28px "Plus Jakarta Sans", Arial, sans-serif';
  const titleLines = wrapCanvasText(mctx, doc.title.toUpperCase(), innerW);
  y += titleLines.length * 36 + 10;
  if (head.nomorSurat) y += 28;
  if (doc.subtitle) {
    mctx.font = '500 18px "Plus Jakarta Sans", Arial, sans-serif';
    y += wrapCanvasText(mctx, doc.subtitle, innerW).length * 24 + 8;
  }
  y += 20;

  // Meta grid
  if (doc.meta && doc.meta.length > 0) {
    y += Math.ceil(doc.meta.length / 2) * 32 + 24;
  }

  // Narrative sections
  if (doc.sections && doc.sections.length > 0) {
    mctx.font = '400 17px "Plus Jakarta Sans", Arial, sans-serif';
    for (const sec of doc.sections) {
      y += 30 + wrapCanvasText(mctx, sec.text, innerW - 28).length * 24 + 26;
    }
  }

  // Table layout measurement
  const cols = doc.columns.length > 0 ? doc.columns : ['Info'];
  const colWeights = cols.map(c => {
    const lc = c.toLowerCase();
    if (lc === 'no' || lc === 'rank' || lc === 'jm' || lc === 'jml' || lc === 'jp') return 0.55;
    if (lc.includes('nama') || lc.includes('petugas') || lc.includes('topik') || lc.includes('deskripsi') || lc.includes('mapel') || lc.includes('catatan')) return 1.8;
    return 1.05;
  });
  const totalWeight = colWeights.reduce((a, b) => a + b, 0);
  const colWidths = colWeights.map(w => (w / totalWeight) * innerW);

  const visibleRows = doc.rows.slice(0, 60);
  let tableH = 0;
  const rowHeights: number[] = [];
  if (visibleRows.length > 0 || cols.length > 0) {
    tableH += 46; // header
    mctx.font = '400 16px "Plus Jakarta Sans", Arial, sans-serif';
    for (const row of visibleRows) {
      let maxLines = 1;
      for (let ci = 0; ci < cols.length; ci++) {
        const lines = wrapCanvasText(mctx, String(row[ci] ?? ''), colWidths[ci] - 18);
        if (lines.length > maxLines) maxLines = lines.length;
      }
      const rh = Math.max(38, maxLines * 22 + 16);
      rowHeights.push(rh);
      tableH += rh;
    }
    if (doc.rows.length > visibleRows.length) {
      tableH += 34;
    }
  }
  y += tableH + 24;

  const pal = getAccentPalette(opts.accentTheme);
  const headerStyle: ExportHeaderStyle = opts.headerStyle || 'classic';
  const hideFooter = Boolean(opts.hideBrandFooter);

  if (doc.footerNote) y += 30;
  if (opts.includeSignatures) y += 170;
  y += hideFooter ? 36 : 58; // bottom margin & optional brand footer bar

  const height = Math.max(680, y);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Soft pearl-white formal document background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Top accent bar
  const topGrad = ctx.createLinearGradient(0, 0, width, 0);
  topGrad.addColorStop(0, pal.primaryDarkHex);
  topGrad.addColorStop(0.65, pal.primaryHex);
  topGrad.addColorStop(1, pal.accentHex);
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, width, headerStyle === 'minimal' ? 6 : 12);

  // Outer refined border frame
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
  ctx.lineWidth = headerStyle === 'minimal' ? 1 : 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  let cy = 54;
  if (opts.includeLetterhead) {
    if (headerStyle === 'academic') {
      ctx.fillStyle = pal.softHex;
      ctx.beginPath();
      ctx.roundRect(padX, cy - 6, innerW, 108, 14);
      ctx.fill();
    }

    if (logoImg) {
      const lx = headerStyle === 'academic' ? padX + 16 : padX;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(lx, cy + 2, 86, 86, 16);
      ctx.clip();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(lx, cy + 2, 86, 86);
      ctx.drawImage(logoImg, lx, cy + 2, 86, 86);
      ctx.restore();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(lx, cy + 2, 86, 86, 16);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = pal.primaryHex;
    ctx.font = 'bold 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(head.org, width / 2, cy + 24);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 28px "Manrope", "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(head.schoolName, width / 2, cy + 56, innerW - 210);

    ctx.fillStyle = '#475569';
    ctx.font = '500 15px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(head.detailLine, width / 2, cy + 82, innerW - 210);

    cy += 104;
    if (headerStyle === 'classic') {
      ctx.fillStyle = pal.primaryHex;
      ctx.fillRect(padX, cy, innerW, 3.5);
      ctx.fillStyle = pal.accentHex;
      ctx.fillRect(padX, cy + 6, innerW, 1.5);
      cy += 26;
    } else if (headerStyle === 'minimal') {
      ctx.fillStyle = pal.primaryHex;
      ctx.fillRect(padX, cy + 2, innerW, 1.5);
      cy += 24;
    } else {
      ctx.fillStyle = pal.accentHex;
      ctx.fillRect(padX, cy + 2, innerW, 2.5);
      cy += 24;
    }
  }

  // Title & optional Nomor Surat
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 26px "Manrope", "Plus Jakarta Sans", Arial, sans-serif';
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, cy + 24);
    cy += 34;
  }
  if (head.nomorSurat) {
    ctx.fillStyle = '#334155';
    ctx.font = '600 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Nomor: ${head.nomorSurat}`, width / 2, cy + 12);
    cy += 26;
  }
  if (doc.subtitle) {
    ctx.fillStyle = '#475569';
    ctx.font = '500 17px "Plus Jakarta Sans", Arial, sans-serif';
    for (const line of wrapCanvasText(ctx, doc.subtitle, innerW)) {
      ctx.fillText(line, width / 2, cy + 14);
      cy += 24;
    }
  }
  cy += 18;

  // Meta box
  if (doc.meta && doc.meta.length > 0) {
    const metaRows = Math.ceil(doc.meta.length / 2);
    const boxH = metaRows * 32 + 16;
    ctx.fillStyle = '#F2F9F6';
    ctx.strokeStyle = '#CCE7DD';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(padX, cy, innerW, boxH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    doc.meta.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const colW = innerW / 2;
      const mx = padX + 20 + col * colW;
      const my = cy + 28 + row * 32;
      const labelText = `${item.label}:`;
      ctx.fillStyle = '#475569';
      ctx.font = '600 15px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(labelText, mx, my);
      const labelW = ctx.measureText(labelText).width;
      const valueOffset = Math.max(125, Math.ceil(labelW + 12));
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(item.value, mx + valueOffset, my, Math.max(60, colW - valueOffset - 28));
    });
    cy += boxH + 18;
  }

  // Sections
  if (doc.sections && doc.sections.length > 0) {
    ctx.textAlign = 'left';
    for (const sec of doc.sections) {
      ctx.font = '400 17px "Plus Jakarta Sans", Arial, sans-serif';
      const lines = wrapCanvasText(ctx, sec.text, innerW - 28);
      const secH = 34 + lines.length * 24 + 14;
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(padX, cy, innerW, secH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0D6A56';
      ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(sec.heading, padX + 16, cy + 24);
      ctx.fillStyle = '#1E293B';
      ctx.font = '400 16px "Plus Jakarta Sans", Arial, sans-serif';
      let sy = cy + 48;
      for (const ln of lines) {
        ctx.fillText(ln, padX + 16, sy);
        sy += 24;
      }
      cy += secH + 12;
    }
  }

  // Formal table
  if (cols.length > 0) {
    ctx.fillStyle = pal.primaryHex;
    ctx.fillRect(padX, cy, innerW, 46);
    ctx.strokeStyle = pal.primaryDarkHex;
    ctx.lineWidth = 1;
    let tx = padX;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
    for (let ci = 0; ci < cols.length; ci++) {
      ctx.fillText(cols[ci], tx + 10, cy + 28, colWidths[ci] - 18);
      tx += colWidths[ci];
    }
    cy += 46;

    for (let ri = 0; ri < visibleRows.length; ri++) {
      const rh = rowHeights[ri];
      ctx.fillStyle = ri % 2 === 0 ? '#FFFFFF' : pal.softHex;
      ctx.fillRect(padX, cy, innerW, rh);
      ctx.strokeStyle = '#D8E0E5';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(padX, cy, innerW, rh);

      let rx = padX;
      ctx.fillStyle = '#0F172A';
      ctx.font = '400 15px "Plus Jakarta Sans", Arial, sans-serif';
      for (let ci = 0; ci < cols.length; ci++) {
        ctx.beginPath();
        ctx.moveTo(rx, cy);
        ctx.lineTo(rx, cy + rh);
        ctx.stroke();
        const lines = wrapCanvasText(ctx, String(visibleRows[ri][ci] ?? ''), colWidths[ci] - 18);
        lines.forEach((ln, li) => {
          ctx.fillText(ln, rx + 9, cy + 24 + li * 21);
        });
        rx += colWidths[ci];
      }
      cy += rh;
    }

    if (doc.rows.length > visibleRows.length) {
      ctx.fillStyle = '#64748B';
      ctx.font = 'italic 14px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `+ ${doc.rows.length - visibleRows.length} baris lainnya tersedia lengkap pada format PDF / Word / Excel.`,
        width / 2,
        cy + 24
      );
      cy += 34;
    }
  }

  cy += 20;
  if (doc.footerNote) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = 'italic 14px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`Catatan: ${doc.footerNote}`, padX, cy, innerW);
    cy += 28;
  }

  // Double Signature Block
  if (opts.includeSignatures) {
    const today = getFormattedTodayID();
    const leftX = padX + innerW * 0.23;
    const rightX = padX + innerW * 0.77;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1E293B';
    ctx.font = '400 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Mengetahui,', leftX, cy + 22);
    ctx.fillText(`${doc.school?.city || doc.profile.kota || 'Kota Anda'}, ${today}`, rightX, cy + 22);

    ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(doc.school?.type === 'madrasah' ? 'Kepala Madrasah' : 'Kepala Sekolah', leftX, cy + 46);
    ctx.fillText('Guru / Wali Kelas', rightX, cy + 46);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
    const hmName = doc.school?.headmaster || '___________________________';
    ctx.fillText(hmName, leftX, cy + 126);
    ctx.fillText(doc.profile.nama || '___________________________', rightX, cy + 126);

    ctx.fillStyle = '#475569';
    ctx.font = '400 14px "Plus Jakarta Sans", Arial, sans-serif';
    if (doc.school?.headmasterNip) ctx.fillText(`NIP. ${doc.school.headmasterNip}`, leftX, cy + 148);
    if (doc.profile.nip) ctx.fillText(`NIP. ${doc.profile.nip}`, rightX, cy + 148);
  }

  // Bottom bar (otomatis dihapus bagi pengguna Semi Online / preferensi pendukung)
  if (!hideFooter) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(
      `Dokumen resmi dicetak dari ${BRAND_CONFIG.appName} · ${getFormattedTodayID()}`,
      width / 2,
      height - 32
    );
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Gagal membuat gambar PNG'))), 'image/png', 0.95);
  });
}

/** 2. Formal vector PDF generator (jsPDF + autotable) */
export async function generateOfficialPDF(
  doc: OfficialDocumentData,
  opts: ExportOptions
): Promise<Blob> {
  const isLandscape = doc.columns.length > 6;
  const pdf = new jsPDF({ orientation: isLandscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const head = getLetterheadLines(doc, opts);
  const pal = getAccentPalette(opts.accentTheme);
  const headerStyle: ExportHeaderStyle = opts.headerStyle || 'classic';
  const hideFooter = Boolean(opts.hideBrandFooter);
  let y = 14;

  // Accent bar
  pdf.setFillColor(...pal.primaryRgb);
  pdf.rect(0, 0, pageW, headerStyle === 'minimal' ? 2.0 : 3.2, 'F');
  if (headerStyle !== 'minimal') {
    pdf.setFillColor(...pal.accentRgb);
    pdf.rect(pageW * 0.72, 0, pageW * 0.28, 3.2, 'F');
  }

  if (opts.includeLetterhead) {
    if (headerStyle === 'academic') {
      pdf.setFillColor(...pal.softRgb);
      pdf.roundedRect(margin, y - 3, pageW - margin * 2, 24, 2, 2, 'F');
    }
    const logo = await loadLogoBytes(resolveLogoSrc(doc));
    if (logo) {
      pdf.addImage(logo.dataUrl, 'PNG', headerStyle === 'academic' ? margin + 3 : margin, y - 1, 20, 20);
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(...pal.primaryRgb);
    pdf.text(head.org, pageW / 2, y + 4, { align: 'center' });

    pdf.setFontSize(13.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(head.schoolName, pageW / 2, y + 11, { align: 'center', maxWidth: pageW - 60 });

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    pdf.text(head.detailLine, pageW / 2, y + 17, { align: 'center', maxWidth: pageW - 60 });

    y += 22;
    if (headerStyle === 'classic') {
      pdf.setDrawColor(...pal.primaryRgb);
      pdf.setLineWidth(0.9);
      pdf.line(margin, y, pageW - margin, y);
      pdf.setDrawColor(...pal.accentRgb);
      pdf.setLineWidth(0.4);
      pdf.line(margin, y + 1.4, pageW - margin, y + 1.4);
      y += 8;
    } else if (headerStyle === 'minimal') {
      pdf.setDrawColor(...pal.primaryRgb);
      pdf.setLineWidth(0.45);
      pdf.line(margin, y, pageW - margin, y);
      y += 7;
    } else {
      pdf.setDrawColor(...pal.accentRgb);
      pdf.setLineWidth(0.7);
      pdf.line(margin, y, pageW - margin, y);
      y += 7;
    }
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(15, 23, 42);
  pdf.text(doc.title.toUpperCase(), pageW / 2, y, { align: 'center', maxWidth: pageW - margin * 2 });
  y += 5.5;

  if (head.nomorSurat) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(51, 65, 85);
    pdf.text(`Nomor: ${head.nomorSurat}`, pageW / 2, y, { align: 'center' });
    y += 4.5;
  }

  if (doc.subtitle) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(71, 85, 105);
    pdf.text(doc.subtitle, pageW / 2, y, { align: 'center', maxWidth: pageW - margin * 2 });
    y += 6;
  }

  if (doc.meta && doc.meta.length > 0) {
    const metaText = doc.meta.map(m => `${m.label}: ${m.value}`).join('   |   ');
    pdf.setFontSize(8);
    pdf.setTextColor(30, 41, 59);
    pdf.text(metaText, margin, y + 2, { maxWidth: pageW - margin * 2 });
    y += 7;
  }

  if (doc.sections && doc.sections.length > 0) {
    for (const sec of doc.sections) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.setTextColor(13, 106, 86);
      pdf.text(sec.heading, margin, y + 2);
      y += 5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(30, 41, 59);
      const split = pdf.splitTextToSize(sec.text, pageW - margin * 2);
      pdf.text(split, margin, y);
      y += split.length * 4 + 3;
    }
  }

  if (doc.columns.length > 0) {
    autoTable(pdf, {
      startY: y,
      head: [doc.columns],
      body: doc.rows.map(r => r.map(v => String(v ?? ''))),
      margin: { left: margin, right: margin },
      styles: {
        fontSize: isLandscape ? 7.5 : 8.5,
        cellPadding: 2.5,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.2
      },
      headStyles: {
        fillColor: pal.primaryRgb,
        textColor: [255, 255, 255],
        fontStyle: 'bold'
      },
      alternateRowStyles: {
        fillColor: pal.softRgb
      }
    });
    y = ((pdf as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y) + 8;
  }

  if (doc.footerNote) {
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    pdf.text(`Catatan: ${doc.footerNote}`, margin, y, { maxWidth: pageW - margin * 2 });
    y += 7;
  }

  if (opts.includeSignatures) {
    if (y + 38 > pageH - 12) {
      pdf.addPage();
      y = 20;
    }
    const today = getFormattedTodayID();
    const leftX = pageW * 0.26;
    const rightX = pageW * 0.74;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(30, 41, 59);
    pdf.text('Mengetahui,', leftX, y, { align: 'center' });
    pdf.text(`${doc.school?.city || doc.profile.kota || 'Kota Anda'}, ${today}`, rightX, y, { align: 'center' });
    y += 5;
    pdf.setFont('helvetica', 'bold');
    pdf.text(doc.school?.type === 'madrasah' ? 'Kepala Madrasah' : 'Kepala Sekolah', leftX, y, { align: 'center' });
    pdf.text('Guru / Wali Kelas', rightX, y, { align: 'center' });
    y += 18;
    pdf.text(doc.school?.headmaster || '_________________________', leftX, y, { align: 'center' });
    pdf.text(doc.profile.nama || '_________________________', rightX, y, { align: 'center' });
    y += 4.5;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    if (doc.school?.headmasterNip) pdf.text(`NIP. ${doc.school.headmasterNip}`, leftX, y, { align: 'center' });
    if (doc.profile.nip) pdf.text(`NIP. ${doc.profile.nip}`, rightX, y, { align: 'center' });
  }

  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(148, 163, 184);
    const footerLabel = hideFooter
      ? `Halaman ${i} dari ${totalPages}`
      : `${BRAND_CONFIG.appName} · Halaman ${i} dari ${totalPages}`;
    pdf.text(footerLabel, pageW / 2, pageH - 7, { align: 'center' });
  }

  return pdf.output('blob');
}

/** 3. Genuine Word (.docx) generator */
export async function generateOfficialDOCX(
  doc: OfficialDocumentData,
  opts: ExportOptions
): Promise<Blob> {
  const head = getLetterheadLines(doc, opts);
  const pal = getAccentPalette(opts.accentTheme);
  const headerStyle: ExportHeaderStyle = opts.headerStyle || 'classic';
  const primaryHexNoHash = pal.primaryHex.replace('#', '');
  const softHexNoHash = pal.softHex.replace('#', '');
  const bottomBorder =
    headerStyle === 'classic'
      ? { style: BorderStyle.DOUBLE, color: primaryHexNoHash, size: 12 }
      : { style: BorderStyle.SINGLE, color: primaryHexNoHash, size: headerStyle === 'minimal' ? 6 : 12 };
  const logo = opts.includeLetterhead ? await loadLogoBytes(resolveLogoSrc(doc)) : null;
  const children: (Paragraph | Table)[] = [];

  if (opts.includeLetterhead) {
    const logoCell = new TableCell({
      width: { size: 15, type: WidthType.PERCENTAGE },
      shading: headerStyle === 'academic' ? { type: ShadingType.CLEAR, fill: softHexNoHash } : undefined,
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: bottomBorder,
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE }
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: logo
            ? [
                new ImageRun({
                  data: logo.bytes,
                  type: 'png',
                  transformation: { width: 64, height: 64 }
                })
              ]
            : [new TextRun({ text: 'ES', bold: true, color: primaryHexNoHash, size: 24 })]
        })
      ]
    });

    const textCell = new TableCell({
      width: { size: 85, type: WidthType.PERCENTAGE },
      shading: headerStyle === 'academic' ? { type: ShadingType.CLEAR, fill: softHexNoHash } : undefined,
      borders: {
        top: { style: BorderStyle.NONE },
        bottom: bottomBorder,
        left: { style: BorderStyle.NONE },
        right: { style: BorderStyle.NONE }
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: head.org, bold: true, size: 18, color: primaryHexNoHash })]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: head.schoolName, bold: true, size: 28, color: '0F172A' })]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [new TextRun({ text: head.detailLine, size: 17, color: '475569' })]
        })
      ]
    });

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ children: [logoCell, textCell] })]
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 220, after: head.nomorSurat ? 60 : 120 },
      children: [new TextRun({ text: doc.title.toUpperCase(), bold: true, size: 24, underline: {}, color: '0F172A' })]
    })
  );

  if (head.nomorSurat) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [new TextRun({ text: `Nomor: ${head.nomorSurat}`, bold: true, size: 19, color: '334155' })]
      })
    );
  }

  if (doc.subtitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [new TextRun({ text: doc.subtitle, size: 19, color: '475569' })]
      })
    );
  }

  if (doc.meta && doc.meta.length > 0) {
    children.push(
      new Paragraph({
        spacing: { after: 140 },
        children: [
          new TextRun({
            text: doc.meta.map(m => `${m.label}: ${m.value}`).join('   |   '),
            size: 18,
            color: '1E293B'
          })
        ]
      })
    );
  }

  if (doc.sections && doc.sections.length > 0) {
    for (const sec of doc.sections) {
      children.push(
        new Paragraph({
          spacing: { before: 120, after: 40 },
          children: [new TextRun({ text: sec.heading, bold: true, size: 20, color: '0D6A56' })]
        }),
        new Paragraph({
          spacing: { after: 100 },
          children: [new TextRun({ text: sec.text, size: 19, color: '1E293B' })]
        })
      );
    }
  }

  if (doc.columns.length > 0) {
    const headerRow = new TableRow({
      tableHeader: true,
      children: doc.columns.map(
        col =>
          new TableCell({
            shading: { type: ShadingType.CLEAR, fill: primaryHexNoHash },
            children: [
              new Paragraph({
                spacing: { before: 60, after: 60 },
                children: [new TextRun({ text: col, bold: true, color: 'FFFFFF', size: 18 })]
              })
            ]
          })
      )
    });

    const dataRows = doc.rows.map(
      (row, idx) =>
        new TableRow({
          children: doc.columns.map(
            (_, ci) =>
              new TableCell({
                shading: { type: ShadingType.CLEAR, fill: idx % 2 === 0 ? 'FFFFFF' : softHexNoHash },
                children: [
                  new Paragraph({
                    spacing: { before: 40, after: 40 },
                    children: [new TextRun({ text: String(row[ci] ?? ''), size: 18, color: '0F172A' })]
                  })
                ]
              })
          )
        })
    );

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [headerRow, ...dataRows]
      })
    );
  }

  if (doc.footerNote) {
    children.push(
      new Paragraph({
        spacing: { before: 140 },
        children: [new TextRun({ text: `Catatan: ${doc.footerNote}`, italics: true, size: 17, color: '475569' })]
      })
    );
  }

  if (opts.includeSignatures) {
    const today = getFormattedTodayID();
    const borderless = {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      left: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE }
    };
    children.push(new Paragraph({ spacing: { before: 320 }, children: [] }));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                borders: borderless,
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Mengetahui,', size: 18 })] }),
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: doc.school?.type === 'madrasah' ? 'Kepala Madrasah' : 'Kepala Sekolah', bold: true, size: 18 })]
                  }),
                  new Paragraph({ spacing: { before: 700 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: doc.school?.headmaster || '______________________', bold: true, underline: {}, size: 18 })] }),
                  ...(doc.school?.headmasterNip
                    ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `NIP. ${doc.school.headmasterNip}`, size: 16 })] })]
                    : [])
                ]
              }),
              new TableCell({
                borders: borderless,
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: `${doc.school?.city || doc.profile.kota || 'Kota Anda'}, ${today}`, size: 18 })]
                  }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Guru / Wali Kelas', bold: true, size: 18 })] }),
                  new Paragraph({ spacing: { before: 700 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: doc.profile.nama || '______________________', bold: true, underline: {}, size: 18 })] }),
                  ...(doc.profile.nip
                    ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `NIP. ${doc.profile.nip}`, size: 16 })] })]
                    : [])
                ]
              })
            ]
          })
        ]
      })
    );
  }

  const wordDoc = new Document({
    sections: [{ properties: {}, children }]
  });
  return Packer.toBlob(wordDoc);
}

/** 4. Genuine Excel (.xlsx) workbook generator */
export async function generateOfficialXLSX(
  doc: OfficialDocumentData,
  opts: ExportOptions
): Promise<Blob> {
  const head = getLetterheadLines(doc, opts);
  const aoa: (string | number)[][] = [];
  const colCount = Math.max(2, doc.columns.length);
  const merges: XLSX.Range[] = [];

  if (opts.includeLetterhead) {
    aoa.push([head.org]);
    merges.push({ s: { r: aoa.length - 1, c: 0 }, e: { r: aoa.length - 1, c: colCount - 1 } });
    aoa.push([head.schoolName]);
    merges.push({ s: { r: aoa.length - 1, c: 0 }, e: { r: aoa.length - 1, c: colCount - 1 } });
    aoa.push([head.detailLine]);
    merges.push({ s: { r: aoa.length - 1, c: 0 }, e: { r: aoa.length - 1, c: colCount - 1 } });
    aoa.push([]);
  }

  aoa.push([doc.title.toUpperCase()]);
  merges.push({ s: { r: aoa.length - 1, c: 0 }, e: { r: aoa.length - 1, c: colCount - 1 } });

  if (head.nomorSurat) {
    aoa.push([`Nomor: ${head.nomorSurat}`]);
    merges.push({ s: { r: aoa.length - 1, c: 0 }, e: { r: aoa.length - 1, c: colCount - 1 } });
  }
  if (doc.subtitle) {
    aoa.push([doc.subtitle]);
    merges.push({ s: { r: aoa.length - 1, c: 0 }, e: { r: aoa.length - 1, c: colCount - 1 } });
  }
  if (doc.meta && doc.meta.length > 0) {
    aoa.push([doc.meta.map(m => `${m.label}: ${m.value}`).join(' | ')]);
    merges.push({ s: { r: aoa.length - 1, c: 0 }, e: { r: aoa.length - 1, c: colCount - 1 } });
  }
  aoa.push([]);

  if (doc.sections && doc.sections.length > 0) {
    for (const sec of doc.sections) {
      aoa.push([sec.heading, sec.text]);
    }
    aoa.push([]);
  }

  aoa.push(doc.columns);
  for (const row of doc.rows) {
    aoa.push(row.map(v => v ?? ''));
  }

  if (doc.footerNote) {
    aoa.push([]);
    aoa.push([`Catatan: ${doc.footerNote}`]);
  }

  if (opts.includeSignatures) {
    const today = getFormattedTodayID();
    aoa.push([]);
    aoa.push(['Mengetahui,', '', '', `${doc.school?.city || doc.profile.kota || 'Kota Anda'}, ${today}`]);
    aoa.push([doc.school?.type === 'madrasah' ? 'Kepala Madrasah' : 'Kepala Sekolah', '', '', 'Guru / Wali Kelas']);
    aoa.push([]);
    aoa.push([]);
    aoa.push([doc.school?.headmaster || '-', '', '', doc.profile.nama || '-']);
    aoa.push([doc.school?.headmasterNip ? `NIP. ${doc.school.headmasterNip}` : '', '', '', doc.profile.nip ? `NIP. ${doc.profile.nip}` : '']);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = merges;
  ws['!cols'] = Array.from({ length: colCount }, (_, ci) => {
    const headerLen = (doc.columns[ci] || '').length;
    const maxData = doc.rows.reduce((mx, r) => Math.max(mx, String(r[ci] ?? '').length), 0);
    return { wch: Math.min(44, Math.max(10, Math.max(headerLen, maxData) + 3)) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Resmi');
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([buf], { type: FORMAT_META.xlsx.mime });
}

/** 5. Genuine PowerPoint (.pptx) generator */
export async function generateOfficialPPTX(
  doc: OfficialDocumentData,
  opts: ExportOptions
): Promise<Blob> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = doc.title;
  pptx.author = doc.profile.nama;
  const head = getLetterheadLines(doc, opts);
  const pal = getAccentPalette(opts.accentTheme);
  const hideFooter = Boolean(opts.hideBrandFooter);
  const pPrimary = pal.primaryHex.replace('#', '');
  const pDark = pal.primaryDarkHex.replace('#', '');
  const pAccent = pal.accentHex.replace('#', '');
  const pSoft = pal.softHex.replace('#', '');
  const logo = opts.includeLetterhead ? await loadLogoBytes(resolveLogoSrc(doc)) : null;

  // Slide 1: Elegant Formal Cover
  const cover = pptx.addSlide();
  cover.background = { color: pPrimary };
  cover.addShape('rect', { x: 0, y: 6.9, w: 13.33, h: 0.6, fill: { color: pDark } });
  cover.addShape('rect', { x: 0, y: 6.82, w: 13.33, h: 0.08, fill: { color: pAccent } });
  if (logo) {
    cover.addImage({ data: logo.dataUrl, x: 5.91, y: 0.85, w: 1.5, h: 1.5, rounding: true });
  }
  cover.addText(head.org, {
    x: 0.8, y: 2.55, w: 11.73, h: 0.35, align: 'center', fontSize: 13, bold: true, color: 'F5E08E'
  });
  cover.addText(head.schoolName, {
    x: 0.8, y: 2.95, w: 11.73, h: 0.55, align: 'center', fontSize: 22, bold: true, color: 'FFFFFF'
  });
  cover.addText(doc.title, {
    x: 1, y: 3.85, w: 11.33, h: 0.85, align: 'center', fontSize: 28, bold: true, color: 'FFFFFF'
  });
  const subParts = [
    head.nomorSurat ? `Nomor: ${head.nomorSurat}` : '',
    doc.subtitle || '',
    `Tahun Ajaran ${doc.profile.tahunAjaran} Semester ${doc.profile.semester}`
  ].filter(Boolean);
  cover.addText(subParts.join('\n'), {
    x: 1.2, y: 4.85, w: 10.93, h: 1.2, align: 'center', fontSize: 13, color: 'E2F2EE'
  });
  if (!hideFooter) {
    cover.addText(`${BRAND_CONFIG.appName} · Dokumen Resmi`, {
      x: 0.8, y: 7.0, w: 11.73, h: 0.35, align: 'center', fontSize: 10, color: 'E2E8F0'
    });
  }

  // Narrative Sections Slide (if present)
  if (doc.sections && doc.sections.length > 0) {
    const s = pptx.addSlide();
    s.background = { color: 'F4F9F7' };
    s.addShape('rect', { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: '0D6A56' } });
    s.addText('Ringkasan & Rincian Dokumen', {
      x: 0.6, y: 0.22, w: 12, h: 0.45, fontSize: 18, bold: true, color: 'FFFFFF'
    });
    let sy = 1.2;
    for (const sec of doc.sections.slice(0, 4)) {
      s.addText(sec.heading, { x: 0.6, y: sy, w: 12, h: 0.3, fontSize: 13, bold: true, color: '0D6A56' });
      s.addText(sec.text, { x: 0.6, y: sy + 0.32, w: 12, h: 0.9, fontSize: 11.5, color: '1E293B', valign: 'top' });
      sy += 1.35;
    }
  }

  // Paginated Data Table Slides (12 rows per slide for crisp readability)
  const chunkSize = 12;
  const totalChunks = Math.max(1, Math.ceil(doc.rows.length / chunkSize));
  for (let p = 0; p < totalChunks; p++) {
    const slice = doc.rows.slice(p * chunkSize, (p + 1) * chunkSize);
    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    slide.addShape('rect', { x: 0, y: 0, w: 13.33, h: 0.78, fill: { color: pPrimary } });
    slide.addShape('rect', { x: 0, y: 0.78, w: 13.33, h: 0.05, fill: { color: pAccent } });
    slide.addText(
      `${doc.title}${totalChunks > 1 ? ` (Bag. ${p + 1}/${totalChunks})` : ''}`,
      { x: 0.55, y: 0.16, w: 12.2, h: 0.45, fontSize: 16, bold: true, color: 'FFFFFF' }
    );

    const tableRows: PptxGenJS.TableRow[] = [
      doc.columns.map(col => ({
        text: col,
        options: { bold: true, fill: { color: pPrimary }, color: 'FFFFFF', fontSize: 10, valign: 'middle' as const }
      })),
      ...slice.map((row, ri) =>
        doc.columns.map((_, ci) => ({
          text: String(row[ci] ?? ''),
          options: {
            fill: { color: ri % 2 === 0 ? 'FFFFFF' : pSoft },
            color: '0F172A',
            fontSize: 9.5,
            valign: 'middle' as const
          }
        }))
      )
    ];

    slide.addTable(tableRows, {
      x: 0.45,
      y: 1.05,
      w: 12.43,
      border: { type: 'solid', color: 'CBD5E1', pt: 0.6 },
      margin: 4
    });

    slide.addText(`${head.schoolName} · Tahun Ajaran ${doc.profile.tahunAjaran}`, {
      x: 0.45, y: 7.05, w: 12.43, h: 0.3, fontSize: 8.5, color: '64748B', align: 'center'
    });
  }

  // Closing Signature Slide
  if (opts.includeSignatures) {
    const sigSlide = pptx.addSlide();
    sigSlide.background = { color: 'F4F9F7' };
    sigSlide.addShape('rect', { x: 0, y: 0, w: 13.33, h: 0.16, fill: { color: '0D6A56' } });
    sigSlide.addText('Pengesahan Dokumen', {
      x: 0.8, y: 1.2, w: 11.73, h: 0.5, align: 'center', fontSize: 22, bold: true, color: '0D6A56'
    });
    const today = getFormattedTodayID();
    sigSlide.addText(
      `Mengetahui,\n${doc.school?.type === 'madrasah' ? 'Kepala Madrasah' : 'Kepala Sekolah'}\n\n\n${doc.school?.headmaster || '___________________'}\n${doc.school?.headmasterNip ? `NIP. ${doc.school.headmasterNip}` : ''}`,
      { x: 1.2, y: 2.5, w: 5.2, h: 3.0, align: 'center', fontSize: 13, color: '0F172A' }
    );
    sigSlide.addText(
      `${doc.school?.city || doc.profile.kota || 'Kota Anda'}, ${today}\nGuru / Wali Kelas\n\n\n${doc.profile.nama || '___________________'}\n${doc.profile.nip ? `NIP. ${doc.profile.nip}` : ''}`,
      { x: 6.9, y: 2.5, w: 5.2, h: 3.0, align: 'center', fontSize: 13, color: '0F172A' }
    );
  }

  const out = await pptx.write({ outputType: 'blob' });
  return out as Blob;
}

export async function generateOfficialBlob(
  doc: OfficialDocumentData,
  format: ShareFormat,
  opts: ExportOptions
): Promise<{ blob: Blob; filename: string; mime: string }> {
  const meta = FORMAT_META[format];
  const filename = `${safeFileSlug(doc.fileBaseName)}.${meta.ext}`;
  let blob: Blob;
  switch (format) {
    case 'png':
      blob = await generateOfficialPNG(doc, opts);
      break;
    case 'pdf':
      blob = await generateOfficialPDF(doc, opts);
      break;
    case 'docx':
      blob = await generateOfficialDOCX(doc, opts);
      break;
    case 'xlsx':
      blob = await generateOfficialXLSX(doc, opts);
      break;
    case 'pptx':
      blob = await generateOfficialPPTX(doc, opts);
      break;
  }
  return { blob, filename, mime: meta.mime };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export type SharePlatform = 'system' | 'whatsapp' | 'telegram' | 'email' | 'copy';

export async function shareOfficialDocument(
  doc: OfficialDocumentData,
  format: ShareFormat,
  opts: ExportOptions,
  platform: SharePlatform = 'system'
): Promise<'shared-file' | 'downloaded-wa-link' | 'downloaded-telegram' | 'downloaded-email' | 'downloaded-copied' | 'downloaded-only'> {
  const { blob, filename, mime } = await generateOfficialBlob(doc, format, opts);
  const summaryText = buildWhatsAppSummaryText({
    title: doc.title,
    subtitle: doc.subtitle,
    schoolName: doc.school?.name,
    tahunAjaran: doc.profile.tahunAjaran,
    semester: doc.profile.semester,
    nomorSurat: opts.nomorSurat,
    rowCount: doc.rows.length,
    formatLabel: FORMAT_META[format].label,
    intro: doc.whatsappIntro,
    hideBrandFooter: opts.hideBrandFooter
  });

  const openExternal = (url: string) => {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  if (platform === 'system' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: mime });
    const canShareFiles =
      typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
    if (canShareFiles) {
      try {
        await navigator.share({ files: [file], title: doc.title, text: summaryText });
        return 'shared-file';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return 'shared-file';
      }
    }
    try {
      triggerBlobDownload(blob, filename);
      await navigator.share({ title: doc.title, text: summaryText });
      return 'shared-file';
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return 'shared-file';
    }
  }

  // Fallback / explicit platform sharing
  triggerBlobDownload(blob, filename);

  if (platform === 'whatsapp') {
    const cleanPhone = opts.recipientPhone ? normalizeWA(opts.recipientPhone) : '';
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(summaryText)}`
      : `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
    openExternal(waUrl);
    return 'downloaded-wa-link';
  }

  if (platform === 'telegram') {
    const tgUrl = `https://t.me/share/url?text=${encodeURIComponent(summaryText)}`;
    openExternal(tgUrl);
    return 'downloaded-telegram';
  }

  if (platform === 'email') {
    const mailUrl = `mailto:?subject=${encodeURIComponent(doc.title)}&body=${encodeURIComponent(summaryText)}`;
    openExternal(mailUrl);
    return 'downloaded-email';
  }

  if (platform === 'copy') {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const el = document.createElement('textarea');
        el.value = summaryText;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.focus();
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
    } catch {
      // ignore clipboard errors gracefully
    }
    return 'downloaded-copied';
  }

  return 'downloaded-only';
}

export async function shareOfficialToWhatsApp(
  doc: OfficialDocumentData,
  format: ShareFormat,
  opts: ExportOptions
): Promise<'shared-file' | 'downloaded-wa-link'> {
  const res = await shareOfficialDocument(doc, format, opts, 'whatsapp');
  return res === 'shared-file' ? 'shared-file' : 'downloaded-wa-link';
}

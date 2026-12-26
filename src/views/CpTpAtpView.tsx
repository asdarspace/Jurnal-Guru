import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  Info,
  ListOrdered,
  Plus,
  Share2,
  Square,
  Target,
  Trash2,
  Upload
} from 'lucide-react';
import { Modal } from '../components/Modal';
import {
  ensureSubjectsSynced,
  getClassesForSchool,
  getEffectiveClassFilter,
  getEffectiveMapelFilter,
  getKktpForSubject,
  getKktpForTp,
  getSubjectsForScope,
  parseCurriculumCSV,
  suggestNextAtpOrder,
  suggestNextCpCode,
  suggestNextTpCode
} from '../domain/calculations';
import { AtpItem, CpItem, TpItem } from '../types';
import { csvCell, downloadTextFile, uid } from '../utils/core';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { ViewProps } from './viewTypes';

type Tab = 'CP' | 'TP' | 'ATP';

export function CpTpAtpView({ state, updateState: setState, toast, openShare }: ViewProps) {
  const [tab, setTab] = useState<Tab>('CP');
  const globalClassFilter = getEffectiveClassFilter(state);
  const globalMapelFilter = getEffectiveMapelFilter(state);
  const [filterMapel, setFilterMapel] = useState<string>(globalMapelFilter);
  const [filterClass, setFilterClass] = useState<string>(globalClassFilter);
  const [filterSem, setFilterSem] = useState<string>('ALL');
  useEffect(() => {
    setFilterClass(globalClassFilter);
    setFilterMapel(globalMapelFilter);
  }, [globalClassFilter, globalMapelFilter]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkForm, setBulkForm] = useState<{
    mapel: string;
    classId: string;
    semester: string;
    fase: string;
    kktp: string;
    alokasiJP: string;
  }>({ mapel: '', classId: '__KEEP__', semester: '', fase: '', kktp: '', alokasiJP: '' });
  const [confirmBulkDel, setConfirmBulkDel] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const scopedClasses = useMemo(
    () => getClassesForSchool(state, state.activeSchoolId),
    [state, state.activeSchoolId]
  );
  const availableSubjects = useMemo(
    () => getSubjectsForScope(state, state.activeSchoolId, filterClass),
    [state, state.activeSchoolId, filterClass]
  );
  const defaultMapelInit =
    availableSubjects.includes(state.activeMapel)
      ? state.activeMapel
      : availableSubjects[0] || '';

  const [cpModal, setCpModal] = useState<{ open: boolean; editing?: CpItem }>({ open: false });
  const [cpCodeTouched, setCpCodeTouched] = useState(false);
  const [cpForm, setCpForm] = useState({
    code: '',
    mapel: defaultMapelInit,
    fase: 'C',
    classId: state.activeClassId || '',
    semester: (state.profile.semester || 'Ganjil') as 'Ganjil' | 'Genap' | 'Semua',
    desc: ''
  });

  const [tpModal, setTpModal] = useState<{ open: boolean; editing?: TpItem }>({ open: false });
  const [tpCodeTouched, setTpCodeTouched] = useState(false);
  const [tpForm, setTpForm] = useState({
    cpId: '',
    code: '',
    mapel: defaultMapelInit,
    classId: state.activeClassId || '',
    semester: (state.profile.semester || 'Ganjil') as 'Ganjil' | 'Genap' | 'Semua',
    desc: '',
    kktp: ''
  });

  const [atpModal, setAtpModal] = useState<{ open: boolean; editing?: AtpItem }>({ open: false });
  const [atpForm, setAtpForm] = useState({
    tpId: '',
    mapel: defaultMapelInit,
    classId: state.activeClassId || '',
    semester: (state.profile.semester || 'Ganjil') as 'Ganjil' | 'Genap' | 'Semua',
    order: 1,
    alokasiJP: 2,
    notes: ''
  });

  // Track collapsed CP accordions inside TP & KKTP tab (expanded by default)
  const [collapsedCpIds, setCollapsedCpIds] = useState<Record<string, boolean>>({});
  const toggleCpAccordion = (key: string) => {
    setCollapsedCpIds(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const [confirmDel, setConfirmDel] = useState<{ kind: Tab; id: string; label: string } | null>(null);

  const cps = state.cps || [];
  const tps = state.tps || [];
  const atps = state.atps || [];

  const clsName = (cid?: string) =>
    cid ? state.classes.find(c => c.id === cid)?.name || cid : 'Semua Kelas';

  const matchesFilter = (item: { mapel: string; classId?: string; semester?: string }) => {
    if (filterMapel !== 'ALL' && item.mapel !== filterMapel) return false;
    if (filterClass !== 'ALL' && item.classId && item.classId !== filterClass) return false;
    if (filterSem !== 'ALL' && item.semester && item.semester !== 'Semua' && item.semester !== filterSem) return false;
    return true;
  };

  const filteredCps = useMemo(() => cps.filter(matchesFilter), [cps, filterMapel, filterClass, filterSem]);
  const filteredTps = useMemo(() => tps.filter(matchesFilter), [tps, filterMapel, filterClass, filterSem]);
  const filteredAtps = useMemo(
    () =>
      atps
        .filter(matchesFilter)
        .sort((a, b) => a.mapel.localeCompare(b.mapel) || a.order - b.order),
    [atps, filterMapel, filterClass, filterSem]
  );

  // For TP & KKTP accordion: show ALL filtered CPs (even with 0 TPs) plus orphan TPs if any
  const cpAccordionGroups = useMemo(() => {
    const groups = filteredCps.map(cp => ({
      cp,
      tps: filteredTps.filter(t => t.cpId === cp.id)
    }));
    const cpIdSet = new Set(filteredCps.map(c => c.id));
    const orphanTps = filteredTps.filter(t => !t.cpId || !cpIdSet.has(t.cpId));
    return { groups, orphanTps };
  }, [filteredCps, filteredTps]);

  const visibleIds = useMemo(
    () =>
      tab === 'CP'
        ? filteredCps.map(x => x.id)
        : tab === 'TP'
        ? filteredTps.map(x => x.id)
        : filteredAtps.map(x => x.id),
    [tab, filteredCps, filteredTps, filteredAtps]
  );

  const activeSelectedIds = useMemo(
    () => selectedIds.filter(id => visibleIds.includes(id)),
    [selectedIds, visibleIds]
  );

  const allVisibleSelected = visibleIds.length > 0 && activeSelectedIds.length === visibleIds.length;

  const toggleSelectOne = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  /* ---- BULK EDIT & DELETE ---- */
  const applyBulkEdit = () => {
    const idSet = new Set(activeSelectedIds);
    if (idSet.size === 0) return;
    const nowISO = new Date().toISOString();
    const parsedKktp = bulkForm.kktp.trim() !== '' ? Math.min(100, Math.max(1, Math.round(Number(bulkForm.kktp)))) : undefined;
    const parsedJp = bulkForm.alokasiJP.trim() !== '' ? Math.max(1, Math.round(Number(bulkForm.alokasiJP))) : undefined;
    setState(prev => {
      if (tab === 'CP') {
        return {
          ...prev,
          cps: (prev.cps || []).map(x =>
            idSet.has(x.id)
              ? {
                  ...x,
                  mapel: bulkForm.mapel || x.mapel,
                  classId: bulkForm.classId === '__KEEP__' ? x.classId : bulkForm.classId || undefined,
                  semester: (bulkForm.semester || x.semester) as 'Ganjil' | 'Genap' | 'Semua',
                  fase: bulkForm.fase || x.fase,
                  updatedAt: nowISO
                }
              : x
          )
        };
      }
      if (tab === 'TP') {
        return {
          ...prev,
          tps: (prev.tps || []).map(x =>
            idSet.has(x.id)
              ? {
                  ...x,
                  mapel: bulkForm.mapel || x.mapel,
                  classId: bulkForm.classId === '__KEEP__' ? x.classId : bulkForm.classId || undefined,
                  semester: (bulkForm.semester || x.semester) as 'Ganjil' | 'Genap' | 'Semua',
                  kktp: parsedKktp && Number.isFinite(parsedKktp) ? parsedKktp : x.kktp,
                  updatedAt: nowISO
                }
              : x
          )
        };
      }
      return {
        ...prev,
        atps: (prev.atps || []).map(x =>
          idSet.has(x.id)
            ? {
                ...x,
                mapel: bulkForm.mapel || x.mapel,
                classId: bulkForm.classId === '__KEEP__' ? x.classId : bulkForm.classId || undefined,
                semester: (bulkForm.semester || x.semester) as 'Ganjil' | 'Genap' | 'Semua',
                alokasiJP: parsedJp && Number.isFinite(parsedJp) ? parsedJp : x.alokasiJP,
                updatedAt: nowISO
              }
            : x
        )
      };
    });
    setBulkEditOpen(false);
    setBulkForm({ mapel: '', classId: '__KEEP__', semester: '', fase: '', kktp: '', alokasiJP: '' });
    toast(`${idSet.size} item ${tab} berhasil diperbarui massal`);
  };

  const executeBulkDelete = () => {
    const idSet = new Set(activeSelectedIds);
    if (idSet.size === 0) return;
    setState(prev => {
      if (tab === 'CP') {
        return {
          ...prev,
          cps: (prev.cps || []).filter(x => !idSet.has(x.id)),
          tps: (prev.tps || []).map(t => (t.cpId && idSet.has(t.cpId) ? { ...t, cpId: undefined } : t))
        };
      }
      if (tab === 'TP') {
        return {
          ...prev,
          tps: (prev.tps || []).filter(x => !idSet.has(x.id)),
          atps: (prev.atps || []).filter(a => !idSet.has(a.tpId))
        };
      }
      return {
        ...prev,
        atps: (prev.atps || []).filter(x => !idSet.has(x.id))
      };
    });
    setSelectedIds([]);
    setConfirmBulkDel(false);
    toast(`${idSet.size} item ${tab} dihapus`);
  };

  /* ---- EXPORT CSV / JSON & TEMPLATE ---- */
  const downloadTemplateCsv = () => {
    if (tab === 'CP') {
      const content = [
        ['Kode', 'Mapel', 'Fase', 'Kelas', 'Semester', 'Deskripsi'].map(csvCell).join(','),
        ['CP-MTK-1', state.activeMapel || 'Matematika', 'C', state.activeClassId || '', 'Ganjil', 'Peserta didik mampu memahami pecahan senilai'].map(csvCell).join(',')
      ].join('\n');
      downloadTextFile('template-cp.csv', content, 'text/csv;charset=utf-8');
    } else if (tab === 'TP') {
      const content = [
        ['Kode', 'Mapel', 'Kode CP', 'Kelas', 'Semester', 'KKTP', 'Deskripsi'].map(csvCell).join(','),
        ['TP-MTK-1', state.activeMapel || 'Matematika', 'CP-MTK-1', state.activeClassId || '', 'Ganjil', '72', 'Menjumlahkan pecahan berbeda penyebut'].map(csvCell).join(',')
      ].join('\n');
      downloadTextFile('template-tp.csv', content, 'text/csv;charset=utf-8');
    } else {
      const content = [
        ['Urutan', 'Mapel', 'Kode TP', 'Kelas', 'Semester', 'Alokasi JP', 'Catatan'].map(csvCell).join(','),
        ['1', state.activeMapel || 'Matematika', 'TP-MTK-1', state.activeClassId || '', 'Ganjil', '4', 'Mulai dari alat peraga konkret'].map(csvCell).join(',')
      ].join('\n');
      downloadTextFile('template-atp.csv', content, 'text/csv;charset=utf-8');
    }
    toast(`Template CSV ${tab} diunduh`);
  };

  const exportCurrentCsv = (onlySelected: boolean) => {
    const idSet = new Set(activeSelectedIds);
    const useSel = onlySelected && idSet.size > 0;
    let lines: string[] = [];
    if (tab === 'CP') {
      const pool = filteredCps.filter(x => !useSel || idSet.has(x.id));
      lines = [
        ['Kode', 'Mapel', 'Fase', 'Kelas', 'Semester', 'Deskripsi'].map(csvCell).join(','),
        ...pool.map(c => [c.code, c.mapel, c.fase, c.classId || '', c.semester || 'Semua', c.desc].map(csvCell).join(','))
      ];
    } else if (tab === 'TP') {
      const pool = filteredTps.filter(x => !useSel || idSet.has(x.id));
      lines = [
        ['Kode', 'Mapel', 'Kode CP', 'Kelas', 'Semester', 'KKTP', 'Deskripsi'].map(csvCell).join(','),
        ...pool.map(t => {
          const cpCode = cps.find(c => c.id === t.cpId)?.code || '';
          return [t.code, t.mapel, cpCode, t.classId || '', t.semester || 'Semua', t.kktp ?? '', t.desc].map(csvCell).join(',');
        })
      ];
    } else {
      const pool = filteredAtps.filter(x => !useSel || idSet.has(x.id));
      lines = [
        ['Urutan', 'Mapel', 'Kode TP', 'Kelas', 'Semester', 'Alokasi JP', 'Catatan'].map(csvCell).join(','),
        ...pool.map(a => {
          const tpCode = tps.find(t => t.id === a.tpId)?.code || '';
          return [a.order, a.mapel, tpCode, a.classId || '', a.semester || 'Semua', a.alokasiJP, a.notes || ''].map(csvCell).join(',');
        })
      ];
    }
    downloadTextFile(`${tab.toLowerCase()}-${useSel ? 'terpilih' : 'semua'}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
    setExportMenuOpen(false);
    toast(`Ekspor CSV ${tab}${useSel ? ' (terpilih)' : ''} berhasil`);
  };

  const exportJson = (onlySelected: boolean) => {
    const idSet = new Set(activeSelectedIds);
    const useSel = onlySelected && idSet.size > 0;
    const payload = useSel
      ? {
          kind: tab,
          exportedAt: new Date().toISOString(),
          cps: tab === 'CP' ? cps.filter(x => idSet.has(x.id)) : [],
          tps: tab === 'TP' ? tps.filter(x => idSet.has(x.id)) : [],
          atps: tab === 'ATP' ? atps.filter(x => idSet.has(x.id)) : []
        }
      : {
          kind: 'ALL',
          exportedAt: new Date().toISOString(),
          cps: filteredCps,
          tps: filteredTps,
          atps: filteredAtps
        };
    downloadTextFile(`cp-tp-atp-${useSel ? 'terpilih' : 'lengkap'}.json`, JSON.stringify(payload, null, 2), 'application/json');
    setExportMenuOpen(false);
    toast('Ekspor JSON CP/TP/ATP berhasil');
  };

  /* ---- IMPORT CSV / JSON ---- */
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const nowISO = new Date().toISOString();
      if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
        const parsed = JSON.parse(text);
        let addedCp = 0;
        let addedTp = 0;
        let addedAtp = 0;
        setState(prev => {
          const nextCps = [...(prev.cps || [])];
          const nextTps = [...(prev.tps || [])];
          const nextAtps = [...(prev.atps || [])];
          const inCps: CpItem[] = Array.isArray(parsed.cps) ? parsed.cps : tab === 'CP' && Array.isArray(parsed) ? parsed : [];
          const inTps: TpItem[] = Array.isArray(parsed.tps) ? parsed.tps : tab === 'TP' && Array.isArray(parsed) ? parsed : [];
          const inAtps: AtpItem[] = Array.isArray(parsed.atps) ? parsed.atps : tab === 'ATP' && Array.isArray(parsed) ? parsed : [];
          const importedMapels: string[] = [];
          for (const c of inCps) {
            if (!c?.code && !c?.desc) continue;
            const mp = String(c.mapel || defaultMapelInit || 'Umum').trim();
            importedMapels.push(mp);
            nextCps.push({
              id: c.id && !nextCps.some(x => x.id === c.id) ? c.id : uid('cp'),
              code: String(c.code || suggestNextCpCode(nextCps, mp, String(c.fase || 'C'))).trim(),
              mapel: mp,
              fase: String(c.fase || 'C'),
              classId: c.classId || undefined,
              semester: (c.semester === 'Ganjil' || c.semester === 'Genap' ? c.semester : 'Semua'),
              desc: String(c.desc || '-'),
              updatedAt: nowISO,
              syncStatus: 'local'
            });
            addedCp++;
          }
          for (const t of inTps) {
            if (!t?.code && !t?.desc) continue;
            const mp = String(t.mapel || defaultMapelInit || 'Umum').trim();
            importedMapels.push(mp);
            nextTps.push({
              id: t.id && !nextTps.some(x => x.id === t.id) ? t.id : uid('tp'),
              cpId: t.cpId || undefined,
              code: String(t.code || suggestNextTpCode(nextTps, nextCps, mp, t.cpId)).trim(),
              mapel: mp,
              classId: t.classId || undefined,
              semester: (t.semester === 'Ganjil' || t.semester === 'Genap' ? t.semester : 'Semua'),
              desc: String(t.desc || '-'),
              kktp: t.kktp !== undefined && Number.isFinite(Number(t.kktp)) ? Math.min(100, Math.max(1, Math.round(Number(t.kktp)))) : undefined,
              updatedAt: nowISO,
              syncStatus: 'local'
            });
            addedTp++;
          }
          for (const a of inAtps) {
            if (!a?.tpId && !a?.mapel) continue;
            const mp = String(a.mapel || defaultMapelInit || 'Umum').trim();
            importedMapels.push(mp);
            nextAtps.push({
              id: a.id && !nextAtps.some(x => x.id === a.id) ? a.id : uid('atp'),
              tpId: a.tpId || nextTps[0]?.id || '',
              mapel: mp,
              classId: a.classId || undefined,
              semester: (a.semester === 'Ganjil' || a.semester === 'Genap' ? a.semester : 'Semua'),
              order: Math.max(1, Number(a.order) || suggestNextAtpOrder(nextAtps, mp, a.classId)),
              alokasiJP: Math.max(1, Number(a.alokasiJP) || 2),
              notes: a.notes || undefined,
              updatedAt: nowISO,
              syncStatus: 'local'
            });
            addedAtp++;
          }
          return ensureSubjectsSynced({ ...prev, cps: nextCps, tps: nextTps, atps: nextAtps }, importedMapels);
        });
        toast(`Impor JSON selesai: ${addedCp} CP, ${addedTp} TP, ${addedAtp} ATP`);
        return;
      }

      const { rows, skipped } = parseCurriculumCSV(text, tab);
      if (rows.length === 0) {
        toast('Tidak ada baris valid pada file CSV', 'warn');
        return;
      }
      const normalizeSem = (s: string): 'Ganjil' | 'Genap' | 'Semua' =>
        s.toLowerCase().includes('ganjil') ? 'Ganjil' : s.toLowerCase().includes('genap') ? 'Genap' : 'Semua';
      const resolveClassId = (raw: string): string | undefined => {
        if (!raw) return undefined;
        const found = state.classes.find(c => c.id === raw || c.name.toLowerCase() === raw.toLowerCase());
        return found?.id || undefined;
      };

      setState(prev => {
        if (tab === 'CP') {
          const added: CpItem[] = rows.map((r, i) => ({
            id: uid('cp'),
            code: r.kode || r.code || r['kode cp'] || `CP-IMP-${i + 1}`,
            mapel: r.mapel || r['mata pelajaran'] || r.subject || defaultMapelInit || 'Umum',
            fase: (r.fase || 'C').replace(/fase\s*/i, '').trim() || 'C',
            classId: resolveClassId(r.kelas || r.classid || ''),
            semester: normalizeSem(r.semester || ''),
            desc: r.deskripsi || r.desc || r.uraian || '-',
            updatedAt: nowISO,
            syncStatus: 'local'
          }));
          return ensureSubjectsSynced({ ...prev, cps: [...added, ...(prev.cps || [])] }, added.map(a => a.mapel));
        }
        if (tab === 'TP') {
          const added: TpItem[] = rows.map((r, i) => {
            const cpCode = r['kode cp'] || r.cp || '';
            const cpMatch = cpCode ? (prev.cps || []).find(c => c.code.toLowerCase() === cpCode.toLowerCase()) : undefined;
            const kRaw = Number(r.kktp);
            return {
              id: uid('tp'),
              cpId: cpMatch?.id || undefined,
              code: r.kode || r.code || r['kode tp'] || `TP-IMP-${i + 1}`,
              mapel: r.mapel || r['mata pelajaran'] || r.subject || defaultMapelInit || 'Umum',
              classId: resolveClassId(r.kelas || r.classid || ''),
              semester: normalizeSem(r.semester || ''),
              desc: r.deskripsi || r.desc || r.uraian || '-',
              kktp: r.kktp && Number.isFinite(kRaw) && kRaw > 0 ? Math.min(100, Math.round(kRaw)) : undefined,
              updatedAt: nowISO,
              syncStatus: 'local'
            };
          });
          return ensureSubjectsSynced({ ...prev, tps: [...(prev.tps || []), ...added] }, added.map(a => a.mapel));
        }
        const added: AtpItem[] = rows.map((r, i) => {
          const tpCode = r['kode tp'] || r.tpid || r.kode || '';
          const tpMatch = tpCode ? (prev.tps || []).find(t => t.code.toLowerCase() === tpCode.toLowerCase() || t.id === tpCode) : undefined;
          return {
            id: uid('atp'),
            tpId: tpMatch?.id || (prev.tps || [])[0]?.id || '',
            mapel: tpMatch?.mapel || r.mapel || r['mata pelajaran'] || defaultMapelInit || 'Umum',
            classId: resolveClassId(r.kelas || r.classid || '') || tpMatch?.classId,
            semester: normalizeSem(r.semester || ''),
            order: Math.max(1, Number(r.urutan || r.order) || (prev.atps || []).length + i + 1),
            alokasiJP: Math.max(1, Number(r['alokasi jp'] || r.jp || r.alokasijp) || 2),
            notes: r.catatan || r.notes || undefined,
            updatedAt: nowISO,
            syncStatus: 'local'
          };
        });
        return ensureSubjectsSynced({ ...prev, atps: [...(prev.atps || []), ...added] }, added.map(a => a.mapel));
      });
      toast(`Berhasil impor ${rows.length} baris ${tab}${skipped ? ` (${skipped} dilewati)` : ''}`);
    } catch {
      toast('Gagal membaca file impor. Pastikan format CSV/JSON sesuai template.', 'err');
    }
  };

  /* ---- CRUD CP ---- */
  const openAddCp = () => {
    const mapel = filterMapel !== 'ALL' ? filterMapel : defaultMapelInit;
    const fase = 'C';
    setCpCodeTouched(false);
    setCpForm({
      code: suggestNextCpCode(cps, mapel, fase),
      mapel,
      fase,
      classId: filterClass !== 'ALL' ? filterClass : state.activeClassId || '',
      semester: state.profile.semester || 'Ganjil',
      desc: ''
    });
    setCpModal({ open: true });
  };

  const openEditCp = (item: CpItem) => {
    setCpCodeTouched(true);
    setCpForm({
      code: item.code,
      mapel: item.mapel,
      fase: item.fase,
      classId: item.classId || '',
      semester: item.semester || 'Ganjil',
      desc: item.desc
    });
    setCpModal({ open: true, editing: item });
  };

  const saveCp = () => {
    if (!cpForm.code.trim() || !cpForm.desc.trim()) {
      toast('Kode dan uraian CP wajib diisi', 'err');
      return;
    }
    const nowISO = new Date().toISOString();
    setState(prev => {
      const list = prev.cps || [];
      if (cpModal.editing) {
        return {
          ...prev,
          cps: list.map(x =>
            x.id === cpModal.editing!.id
              ? { ...x, ...cpForm, code: cpForm.code.trim(), desc: cpForm.desc.trim(), classId: cpForm.classId || undefined, updatedAt: nowISO }
              : x
          )
        };
      }
      const next: CpItem = {
        id: uid('cp'),
        code: cpForm.code.trim(),
        mapel: cpForm.mapel,
        fase: cpForm.fase.trim() || 'C',
        classId: cpForm.classId || undefined,
        semester: cpForm.semester,
        desc: cpForm.desc.trim(),
        updatedAt: nowISO,
        syncStatus: 'local'
      };
      return { ...prev, cps: [next, ...list] };
    });
    setCpModal({ open: false });
    toast(cpModal.editing ? 'CP diperbarui' : 'CP ditambahkan');
  };

  /* ---- CRUD TP ---- */
  const openAddTp = (parentCp?: CpItem) => {
    const mapel = parentCp?.mapel || (filterMapel !== 'ALL' ? filterMapel : defaultMapelInit);
    const cpId = parentCp?.id || cps.find(c => c.mapel === mapel)?.id || '';
    const classId = parentCp?.classId || (filterClass !== 'ALL' ? filterClass : state.activeClassId || '');
    const semester = parentCp?.semester || state.profile.semester || 'Ganjil';
    setTpCodeTouched(false);
    setTpForm({
      cpId,
      code: suggestNextTpCode(tps, cps, mapel, cpId || undefined),
      mapel,
      classId,
      semester,
      desc: '',
      kktp: String(getKktpForSubject(state, mapel))
    });
    setTpModal({ open: true });
  };

  const openEditTp = (item: TpItem) => {
    setTpCodeTouched(true);
    setTpForm({
      cpId: item.cpId || '',
      code: item.code,
      mapel: item.mapel,
      classId: item.classId || '',
      semester: item.semester || 'Ganjil',
      desc: item.desc,
      kktp: item.kktp !== undefined ? String(item.kktp) : ''
    });
    setTpModal({ open: true, editing: item });
  };

  const saveTp = () => {
    if (!tpForm.code.trim() || !tpForm.desc.trim()) {
      toast('Kode dan uraian TP wajib diisi', 'err');
      return;
    }
    const parsedKktp = tpForm.kktp.trim() !== '' ? Math.min(100, Math.max(1, Math.round(Number(tpForm.kktp)))) : undefined;
    const nowISO = new Date().toISOString();
    setState(prev => {
      const list = prev.tps || [];
      const payload = {
        cpId: tpForm.cpId || undefined,
        code: tpForm.code.trim(),
        mapel: tpForm.mapel,
        classId: tpForm.classId || undefined,
        semester: tpForm.semester,
        desc: tpForm.desc.trim(),
        kktp: parsedKktp && Number.isFinite(parsedKktp) ? parsedKktp : undefined,
        updatedAt: nowISO
      };
      if (tpModal.editing) {
        return {
          ...prev,
          tps: list.map(x => (x.id === tpModal.editing!.id ? { ...x, ...payload } : x))
        };
      }
      const next: TpItem = { id: uid('tp'), ...payload, syncStatus: 'local' };
      return { ...prev, tps: [...list, next] };
    });
    if (tpForm.cpId) {
      setCollapsedCpIds(prev => ({ ...prev, [tpForm.cpId]: false }));
    }
    setTpModal({ open: false });
    toast(tpModal.editing ? 'TP & KKTP diperbarui' : 'TP ditambahkan');
  };

  /* ---- CRUD ATP ---- */
  const openAddAtp = () => {
    const mapel = filterMapel !== 'ALL' ? filterMapel : defaultMapelInit;
    const classId = filterClass !== 'ALL' ? filterClass : state.activeClassId || '';
    const mapelTps = tps.filter(t => t.mapel === mapel);
    setAtpForm({
      tpId: mapelTps[0]?.id || '',
      mapel,
      classId,
      semester: state.profile.semester || 'Ganjil',
      order: suggestNextAtpOrder(atps, mapel, classId || undefined),
      alokasiJP: 2,
      notes: ''
    });
    setAtpModal({ open: true });
  };

  const openEditAtp = (item: AtpItem) => {
    setAtpForm({
      tpId: item.tpId,
      mapel: item.mapel,
      classId: item.classId || '',
      semester: item.semester || 'Ganjil',
      order: item.order,
      alokasiJP: item.alokasiJP,
      notes: item.notes || ''
    });
    setAtpModal({ open: true, editing: item });
  };

  const saveAtp = () => {
    if (!atpForm.tpId) {
      toast('Pilih TP terlebih dahulu', 'err');
      return;
    }
    const tp = tps.find(t => t.id === atpForm.tpId);
    const nowISO = new Date().toISOString();
    setState(prev => {
      const list = prev.atps || [];
      const payload = {
        tpId: atpForm.tpId,
        mapel: tp?.mapel || atpForm.mapel,
        classId: atpForm.classId || tp?.classId || undefined,
        semester: atpForm.semester,
        order: Math.max(1, Number(atpForm.order) || 1),
        alokasiJP: Math.max(1, Number(atpForm.alokasiJP) || 2),
        notes: atpForm.notes.trim() || undefined,
        updatedAt: nowISO
      };
      if (atpModal.editing) {
        return {
          ...prev,
          atps: list.map(x => (x.id === atpModal.editing!.id ? { ...x, ...payload } : x))
        };
      }
      return { ...prev, atps: [...list, { id: uid('atp'), ...payload, syncStatus: 'local' }] };
    });
    setAtpModal({ open: false });
    toast(atpModal.editing ? 'ATP diperbarui' : 'ATP ditambahkan');
  };

  const moveAtp = (item: AtpItem, dir: -1 | 1) => {
    const siblings = atps
      .filter(a => a.mapel === item.mapel && (a.classId || '') === (item.classId || ''))
      .sort((a, b) => a.order - b.order);
    const idx = siblings.findIndex(a => a.id === item.id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return;
    const other = siblings[swapIdx];
    setState(prev => ({
      ...prev,
      atps: (prev.atps || []).map(x => {
        if (x.id === item.id) return { ...x, order: other.order };
        if (x.id === other.id) return { ...x, order: item.order };
        return x;
      })
    }));
  };

  const executeDelete = () => {
    if (!confirmDel) return;
    setState(prev => {
      if (confirmDel.kind === 'CP') {
        return {
          ...prev,
          cps: (prev.cps || []).filter(x => x.id !== confirmDel.id),
          tps: (prev.tps || []).map(t => (t.cpId === confirmDel.id ? { ...t, cpId: undefined } : t))
        };
      }
      if (confirmDel.kind === 'TP') {
        return {
          ...prev,
          tps: (prev.tps || []).filter(x => x.id !== confirmDel.id),
          atps: (prev.atps || []).filter(a => a.tpId !== confirmDel.id)
        };
      }
      return {
        ...prev,
        atps: (prev.atps || []).filter(a => a.id !== confirmDel.id)
      };
    });
    toast(`${confirmDel.kind} dihapus`);
    setConfirmDel(null);
  };

  const shareCpTpAtp = (onlySelected = false) => {
    const school =
      state.activeSchoolId !== 'ALL'
        ? state.schools.find(s => s.id === state.activeSchoolId)
        : state.schools[0];

    const preselectedItemIds =
      onlySelected && activeSelectedIds.length > 0
        ? activeSelectedIds.map(id => `${tab.toLowerCase()}:${id}`)
        : [];

    const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
      const activeKinds = sel.kinds.length > 0 ? sel.kinds : ['CP', 'TP', 'ATP'];
      const matchScope = (item: { mapel: string; classId?: string }) => {
        if (sel.subjects.length > 0 && !sel.subjects.includes(item.mapel)) return false;
        if (sel.classIds.length > 0 && (!item.classId || !sel.classIds.includes(item.classId))) return false;
        if (sel.schoolIds.length > 0 && item.classId) {
          const cls = state.classes.find(c => c.id === item.classId);
          if (cls && !sel.schoolIds.includes(cls.schoolId)) return false;
        }
        return true;
      };

      const rows: (string | number)[][] = [];
      let n = 1;
      if (activeKinds.includes('CP')) {
        for (const cp of cps.filter(matchScope)) {
          if (sel.itemIds.length > 0 && !sel.itemIds.includes(`cp:${cp.id}`)) continue;
          rows.push([n++, 'CP', cp.code, cp.mapel, clsName(cp.classId), cp.desc, `Fase ${cp.fase}`]);
        }
      }
      if (activeKinds.includes('TP')) {
        for (const tp of tps.filter(matchScope)) {
          if (sel.itemIds.length > 0 && !sel.itemIds.includes(`tp:${tp.id}`)) continue;
          rows.push([n++, 'TP', tp.code, tp.mapel, clsName(tp.classId), tp.desc, `KKTP ${getKktpForTp(state, tp.id, tp.mapel)}`]);
        }
      }
      if (activeKinds.includes('ATP')) {
        for (const atp of atps.filter(matchScope).sort((a, b) => a.order - b.order)) {
          if (sel.itemIds.length > 0 && !sel.itemIds.includes(`atp:${atp.id}`)) continue;
          const tp = tps.find(t => t.id === atp.tpId);
          rows.push([n++, 'ATP', `Urut #${atp.order}`, atp.mapel, clsName(atp.classId), tp?.desc || '-', `${atp.alokasiJP} JP`]);
        }
      }

      const targetSchool =
        sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : school;

      return {
        title: `PERANGKAT ${activeKinds.join(', ')}`,
        subtitle: `${sel.subjects.length ? sel.subjects.join(', ') : 'Semua Mata Pelajaran'} · ${sel.classIds.length ? sel.classIds.map(clsName).join(', ') : 'Semua Kelas'}`,
        school: targetSchool,
        profile: state.profile,
        columns: ['No', 'Bagian', 'Kode / Urutan', 'Mata Pelajaran', 'Kelas', 'Uraian', 'Info / KKTP / JP'],
        rows: rows.length > 0 ? rows : [['-', '-', '-', '-', '-', 'Belum ada data sesuai filter', '-']],
        fileBaseName: `cp-tp-atp-${state.profile.tahunAjaran}`,
        whatsappIntro: 'Berikut kami sampaikan perangkat CP, TP, & ATP resmi (lengkap dengan KKTP per TP).'
      };
    };

    const scopeConfig = {
      allowModes: ['all', 'sekolah', 'kelas'] as ('all' | 'sekolah' | 'kelas')[],
      defaultMode: 'all' as const,
      kindsLabel: 'Bagian (CP / TP / ATP)',
      kinds: [
        { id: 'CP', label: 'CP (Capaian Pembelajaran)' },
        { id: 'TP', label: 'TP (Tujuan Pembelajaran & KKTP)' },
        { id: 'ATP', label: 'ATP (Alur Tujuan Pembelajaran)' }
      ],
      defaultKinds: [tab],
      schools: state.schools.map(s => ({ id: s.id, label: s.name })),
      classes: scopedClasses.map(c => ({ id: c.id, label: c.name })),
      subjects: availableSubjects.map(m => ({ id: m, label: m })),
      itemsLabel: 'Per Satuan Item (Massal / Sebagian)',
      items: [
        ...cps.map(c => ({ id: `cp:${c.id}`, label: `CP ${c.code}`, sub: c.mapel })),
        ...tps.map(t => ({ id: `tp:${t.id}`, label: `TP ${t.code}`, sub: `${t.mapel} · KKTP ${getKktpForTp(state, t.id, t.mapel)}` })),
        ...atps.map(a => ({ id: `atp:${a.id}`, label: `ATP #${a.order}`, sub: a.mapel }))
      ],
      defaultItemIds: preselectedItemIds
    };

    openShare({
      ...buildDoc({
        scopeLevel: 'all',
        schoolIds: [],
        classIds: [],
        studentIds: [],
        subjects: [],
        kinds: [tab],
        themes: [],
        itemIds: preselectedItemIds
      }),
      scopeConfig,
      dynamicBuilder: buildDoc
    });
  };

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="w-5 h-5 text-[#0D6A56]" />
            CP, TP, &amp; ATP
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tersinkron otomatis dengan Buku Nilai (KKTP per TP), Jurnal, Modul/RPM, Bank Soal, dan Tugas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <button
              type="button"
              data-testid="cptpatp-download-btn"
              onClick={() => setExportMenuOpen(o => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5 text-[#0D6A56]" />
              Impor / Ekspor
            </button>
            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 z-30 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-1.5 space-y-0.5 text-xs">
                <label
                  data-testid="cptpatp-upload-btn"
                  className="cursor-pointer w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 font-semibold text-[#0D6A56] dark:text-teal-300"
                >
                  <Upload className="w-3.5 h-3.5" /> Unggah CSV / JSON
                  <input type="file" accept=".csv,.json,text/csv,application/json" className="hidden" onChange={handleImportFile} />
                </label>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button type="button" onClick={() => exportCurrentCsv(false)} className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Unduh {tab} (.csv)
                </button>
                <button type="button" onClick={() => exportJson(false)} className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2">
                  <Download className="w-3.5 h-3.5 text-sky-600" /> Unduh Semua (.json)
                </button>
                {activeSelectedIds.length > 0 && (
                  <>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                    <button type="button" onClick={() => exportCurrentCsv(true)} className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-[#0D6A56]">
                      CSV Terpilih ({activeSelectedIds.length})
                    </button>
                    <button type="button" onClick={() => exportJson(true)} className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-[#0D6A56]">
                      JSON Terpilih ({activeSelectedIds.length})
                    </button>
                  </>
                )}
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button type="button" onClick={() => { setExportMenuOpen(false); downloadTemplateCsv(); }} className="w-full px-3 py-2 rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Unduh Template CSV {tab}
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => shareCpTpAtp(false)}
            data-testid="cptpatp-share-wa"
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-[#0D8A52] hover:bg-[#0A6C41] text-white text-xs font-bold"
          >
            <Share2 className="w-3.5 h-3.5" />
            Bagikan
          </button>
          <button
            type="button"
            data-testid="cptpatp-add-btn"
            onClick={() => (tab === 'CP' ? openAddCp() : tab === 'TP' ? openAddTp() : openAddAtp())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0D6A56] hover:bg-[#0A5545] text-white text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah {tab}
          </button>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="glass-card rounded-2xl p-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          {([
            { id: 'CP', label: `CP (${cps.length})`, icon: BookOpen },
            { id: 'TP', label: `TP & KKTP (${tps.length})`, icon: Target },
            { id: 'ATP', label: `ATP (${atps.length})`, icon: ListOrdered }
          ] as const).map(t => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`cptpatp-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  active
                    ? 'bg-[#0D6A56] border-[#0D6A56] text-white shadow-sm'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <select
            value={filterMapel}
            onChange={e => setFilterMapel(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="ALL">Semua Mata Pelajaran</option>
            {availableSubjects.map(m => (
              <option key={m} value={m}>{m} (KKTP {getKktpForSubject(state, m)})</option>
            ))}
          </select>
          <select
            value={filterClass}
            onChange={e => setFilterClass(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="ALL">Semua Kelas</option>
            {scopedClasses.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={filterSem}
            onChange={e => setFilterSem(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="ALL">Semua Semester</option>
            <option value="Ganjil">Ganjil</option>
            <option value="Genap">Genap</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            data-testid="cptpatp-select-all"
            onClick={toggleSelectAll}
            disabled={visibleIds.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            {allVisibleSelected ? <CheckSquare className="w-4 h-4 text-[#0D6A56]" /> : <Square className="w-4 h-4 text-slate-400" />}
            {allVisibleSelected ? 'Batal Pilih Semua' : `Pilih Semua ${tab} (${visibleIds.length})`}
          </button>
          <button
            type="button"
            onClick={downloadTemplateCsv}
            className="text-[11px] font-semibold text-[#0D6A56] dark:text-teal-300 hover:underline"
          >
            Unduh Template CSV {tab}
          </button>
        </div>
      </div>

      {/* Bulk Action Toolbar */}
      {activeSelectedIds.length > 0 && (
        <div
          data-testid="cptpatp-bulk-bar"
          className="p-3 rounded-2xl bg-[#E6F4EF] dark:bg-emerald-950/60 border border-[#0D6A56]/30 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="text-xs font-bold text-[#0A6C4F] dark:text-emerald-300">
            {activeSelectedIds.length} item {tab} dipilih
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="cptpatp-bulk-edit"
              onClick={() => setBulkEditOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0D6A56]/30 text-xs font-semibold text-[#0D6A56] dark:text-emerald-300"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit Massal
            </button>
            <button
              type="button"
              onClick={() => exportCurrentCsv(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Unduh CSV
            </button>
            <button
              type="button"
              onClick={() => shareCpTpAtp(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0D8A52] text-white text-xs font-bold"
            >
              <Share2 className="w-3.5 h-3.5" /> Bagikan
            </button>
            <button
              type="button"
              data-testid="cptpatp-bulk-delete"
              onClick={() => setConfirmBulkDel(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
            >
              <Trash2 className="w-3.5 h-3.5" /> Hapus ({activeSelectedIds.length})
            </button>
          </div>
        </div>
      )}

      {/* Tab Content */}
      {tab === 'CP' && (
        <div className="space-y-2.5">
          {filteredCps.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-500">
              Belum ada Capaian Pembelajaran (CP). Klik <strong>Tambah CP</strong> atau <strong>Upload CSV/JSON</strong> untuk memulai.
            </div>
          ) : (
            filteredCps.map(cp => {
              const checked = selectedIds.includes(cp.id);
              return (
                <div
                  key={cp.id}
                  className={`glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                    checked ? 'ring-2 ring-[#0D6A56]/55' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectOne(cp.id)}
                      aria-label={`Pilih CP ${cp.code}`}
                      className="mt-0.5 w-4 h-4 accent-[#0D6A56] shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono-num font-bold px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          {cp.code}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-100">{cp.mapel}</span>
                        <span className="text-slate-500">Fase {cp.fase} · {clsName(cp.classId)} · {cp.semester || 'Semua'}</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{cp.desc}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                    <button type="button" onClick={() => openEditCp(cp)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" title="Edit CP">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setConfirmDel({ kind: 'CP', id: cp.id, label: cp.code })} className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40" title="Hapus CP">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'TP' && (
        <div className="space-y-3" data-testid="tp-cp-accordion-list">
          {cpAccordionGroups.groups.length === 0 && cpAccordionGroups.orphanTps.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-500">
              Belum ada CP maupun TP sesuai filter. Tambahkan <strong>CP</strong> terlebih dahulu atau klik <strong>Tambah TP</strong>.
            </div>
          ) : (
            <>
              {cpAccordionGroups.groups.map(({ cp, tps: childTps }) => {
                const isOpen = !collapsedCpIds[cp.id];
                return (
                  <div
                    key={cp.id}
                    data-testid={`cp-accordion-${cp.id}`}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 overflow-hidden"
                  >
                    {/* Collapsible Parent CP Header */}
                    <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 bg-slate-50/80 dark:bg-slate-800/50">
                      <button
                        type="button"
                        onClick={() => toggleCpAccordion(cp.id)}
                        className="flex items-start gap-2 text-left min-w-0 flex-1"
                        aria-expanded={isOpen}
                      >
                        <span className="mt-0.5 text-slate-500 dark:text-slate-400 shrink-0">
                          {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                            <span className="font-mono-num font-bold px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              {cp.code}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white">{cp.mapel}</span>
                            <span className="text-slate-500 dark:text-slate-400">
                              Fase {cp.fase} · {childTps.length} TP
                            </span>
                          </div>
                          <p className={`text-xs text-slate-700 dark:text-slate-300 leading-relaxed ${isOpen ? '' : 'line-clamp-2'}`}>
                            {cp.desc}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid={`cp-add-tp-${cp.id}`}
                        onClick={() => openAddTp(cp)}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 min-h-[36px] rounded-xl bg-[#0D6A56] hover:bg-[#0A5545] text-white text-[11px] font-bold shrink-0 self-end sm:self-start whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambah TP
                      </button>
                    </div>

                    {/* Child TP Rows (no redundant Mapel or Induk CP labels) */}
                    {isOpen && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-200/80 dark:border-slate-700/60">
                        {childTps.length === 0 ? (
                          <div className="px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                            Belum ada TP untuk CP ini. Tekan <strong>+ Tambah TP</strong> di atas untuk menambahkan.
                          </div>
                        ) : (
                          childTps.map(tp => {
                            const effKktp = getKktpForTp(state, tp.id, tp.mapel);
                            const checked = selectedIds.includes(tp.id);
                            return (
                              <div
                                key={tp.id}
                                className={`px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 transition-colors ${
                                  checked ? 'bg-teal-50/60 dark:bg-teal-950/30' : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                                }`}
                              >
                                <div className="flex items-start gap-2.5 min-w-0 flex-1 pl-2 sm:pl-5">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleSelectOne(tp.id)}
                                    aria-label={`Pilih TP ${tp.code}`}
                                    className="mt-0.5 w-4 h-4 accent-[#0D6A56] shrink-0"
                                  />
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                      <span className="font-mono-num font-bold text-sky-700 dark:text-sky-300">
                                        {tp.code}
                                      </span>
                                      <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-300">
                                        KKTP {effKktp}{tp.kktp !== undefined ? ' (Khusus)' : ''}
                                      </span>
                                      <span className="text-slate-500 dark:text-slate-400">
                                        {clsName(tp.classId)} · {tp.semester || 'Semua'}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{tp.desc}</p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 pl-8 sm:pl-0">
                                  <button type="button" onClick={() => openEditTp(tp)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800" title="Edit TP">
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button type="button" onClick={() => setConfirmDel({ kind: 'TP', id: tp.id, label: tp.code })} className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40" title="Hapus TP">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Orphan TPs without matching CP */}
              {cpAccordionGroups.orphanTps.length > 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="p-3.5 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/40">
                    <button
                      type="button"
                      onClick={() => toggleCpAccordion('__ORPHAN__')}
                      className="flex items-center gap-2 text-left text-xs font-bold text-slate-700 dark:text-slate-200"
                      aria-expanded={!collapsedCpIds['__ORPHAN__']}
                    >
                      {!collapsedCpIds['__ORPHAN__'] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <span>TP Tanpa Induk CP ({cpAccordionGroups.orphanTps.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddTp()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah TP
                    </button>
                  </div>
                  {!collapsedCpIds['__ORPHAN__'] && (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-200/80 dark:border-slate-700/60">
                      {cpAccordionGroups.orphanTps.map(tp => {
                        const effKktp = getKktpForTp(state, tp.id, tp.mapel);
                        const checked = selectedIds.includes(tp.id);
                        return (
                          <div key={tp.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSelectOne(tp.id)}
                                aria-label={`Pilih TP ${tp.code}`}
                                className="mt-0.5 w-4 h-4 accent-[#0D6A56] shrink-0"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="font-mono-num font-bold text-sky-700 dark:text-sky-300">{tp.code}</span>
                                  <span className="font-semibold text-slate-800 dark:text-slate-100">{tp.mapel}</span>
                                  <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-300">KKTP {effKktp}</span>
                                  <span className="text-slate-500">{clsName(tp.classId)} · {tp.semester || 'Semua'}</span>
                                </div>
                                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{tp.desc}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                              <button type="button" onClick={() => openEditTp(tp)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" title="Edit TP">
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button type="button" onClick={() => setConfirmDel({ kind: 'TP', id: tp.id, label: tp.code })} className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40" title="Hapus TP">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'ATP' && (
        <div className="space-y-2.5">
          {filteredAtps.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-500">
              Belum ada Alur Tujuan Pembelajaran (ATP). Klik <strong>Tambah ATP</strong> atau <strong>Upload CSV/JSON</strong> untuk mengurutkan TP &amp; alokasi JP.
            </div>
          ) : (
            filteredAtps.map(atp => {
              const tp = tps.find(t => t.id === atp.tpId);
              const checked = selectedIds.includes(atp.id);
              return (
                <div
                  key={atp.id}
                  className={`glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    checked ? 'ring-2 ring-[#0D6A56]/55' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectOne(atp.id)}
                      aria-label={`Pilih ATP #${atp.order}`}
                      className="mt-1 w-4 h-4 accent-[#0D6A56] shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono-num font-extrabold px-2.5 py-0.5 rounded-lg bg-[#0D6A56] text-white">
                          #{atp.order}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-100">{atp.mapel}</span>
                        <span className="font-mono-num px-2 py-0.5 rounded-lg bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-300 font-semibold">
                          {atp.alokasiJP} JP
                        </span>
                        {tp && (
                          <span className="font-mono-num px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-semibold">
                            {tp.code} · KKTP {getKktpForTp(state, tp.id, tp.mapel)}
                          </span>
                        )}
                        <span className="text-slate-500">{clsName(atp.classId)} · {atp.semester || 'Semua'}</span>
                      </div>
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">{tp?.desc || 'TP tidak ditemukan'}</p>
                      {atp.notes && <p className="text-[11px] text-slate-500 dark:text-slate-400">Catatan: {atp.notes}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 pl-6 sm:pl-0">
                    <button type="button" onClick={() => moveAtp(atp, -1)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" title="Naikkan Urutan">
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => moveAtp(atp, 1)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" title="Turunkan Urutan">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => openEditAtp(atp)} className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800" title="Edit ATP">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setConfirmDel({ kind: 'ATP', id: atp.id, label: `Urutan #${atp.order}` })} className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40" title="Hapus ATP">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* CP Modal */}
      <Modal
        open={cpModal.open}
        title={cpModal.editing ? 'Edit Capaian Pembelajaran (CP)' : 'Tambah Capaian Pembelajaran (CP)'}
        onClose={() => setCpModal({ open: false })}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCpModal({ open: false })} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="button" onClick={saveCp} className="px-4 py-2 rounded-xl bg-[#0D6A56] text-white text-xs font-bold">Simpan CP</button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/60 text-[11px] text-slate-700 dark:text-slate-200 flex items-start gap-2 leading-relaxed">
            <Info className="w-4 h-4 text-[#0D6A56] dark:text-teal-300 shrink-0 mt-0.5" />
            <div>
              <strong>Panduan CP:</strong> Salin kompetensi akhir fase sesuai mapel. Format kode disarankan{' '}
              <span className="font-mono-num font-semibold">CP-MAPEL-FASE-01</span> (mis.{' '}
              <span className="font-mono-num">{suggestNextCpCode(cps, cpForm.mapel, cpForm.fase)}</span>). Kode terisi otomatis saat Anda memilih mapel atau fase.
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Kode CP</label>
              <input
                value={cpForm.code}
                data-testid="cp-code-input"
                onChange={e => {
                  setCpCodeTouched(true);
                  setCpForm(f => ({ ...f, code: e.target.value }));
                }}
                placeholder={suggestNextCpCode(cps, cpForm.mapel, cpForm.fase)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Fase</label>
              <select
                value={cpForm.fase}
                onChange={e => {
                  const nextFase = e.target.value;
                  setCpForm(f => ({
                    ...f,
                    fase: nextFase,
                    code: !cpModal.editing && !cpCodeTouched ? suggestNextCpCode(cps, f.mapel, nextFase) : f.code
                  }));
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {['A', 'B', 'C', 'D', 'E', 'F'].map(fs => <option key={fs} value={fs}>Fase {fs}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Mata Pelajaran</label>
              <select
                value={cpForm.mapel}
                onChange={e => {
                  const nextMapel = e.target.value;
                  setCpForm(f => ({
                    ...f,
                    mapel: nextMapel,
                    code: !cpModal.editing && !cpCodeTouched ? suggestNextCpCode(cps, nextMapel, f.fase) : f.code
                  }));
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {(availableSubjects.includes(cpForm.mapel) || !cpForm.mapel ? availableSubjects : [cpForm.mapel, ...availableSubjects]).map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Kelas (opsional)</label>
              <select value={cpForm.classId} onChange={e => setCpForm(f => ({ ...f, classId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">Semua Kelas</option>
                {scopedClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Semester</label>
              <select value={cpForm.semester} onChange={e => setCpForm(f => ({ ...f, semester: e.target.value as 'Ganjil' | 'Genap' | 'Semua' }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
                <option value="Semua">Semua</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Uraian Capaian Pembelajaran</label>
            <textarea rows={4} value={cpForm.desc} onChange={e => setCpForm(f => ({ ...f, desc: e.target.value }))} placeholder="Tuliskan rumusan CP..." className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
        </div>
      </Modal>

      {/* TP Modal (with KKTP per TP) */}
      <Modal
        open={tpModal.open}
        title={tpModal.editing ? 'Edit TP & KKTP per TP' : 'Tambah Tujuan Pembelajaran (TP)'}
        onClose={() => setTpModal({ open: false })}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTpModal({ open: false })} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="button" data-testid="tp-save-btn" onClick={saveTp} className="px-4 py-2 rounded-xl bg-[#0D6A56] text-white text-xs font-bold">Simpan TP</button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/60 text-[11px] text-slate-700 dark:text-slate-200 flex items-start gap-2 leading-relaxed">
            <Info className="w-4 h-4 text-[#0D6A56] dark:text-teal-300 shrink-0 mt-0.5" />
            <div>
              <strong>Panduan TP &amp; KKTP:</strong> Turunkan target belajar spesifik dari CP induk dan atur KKTP khusus bila berbeda dari mapel. Format kode disarankan{' '}
              <span className="font-mono-num font-semibold">TP-MAPEL-FASE-01.1</span> (otomatis melanjutkan urutan CP induk:{' '}
              <span className="font-mono-num">{suggestNextTpCode(tps, cps, tpForm.mapel, tpForm.cpId || undefined)}</span>).
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Kode TP</label>
              <input
                value={tpForm.code}
                data-testid="tp-code-input"
                onChange={e => {
                  setTpCodeTouched(true);
                  setTpForm(f => ({ ...f, code: e.target.value }));
                }}
                placeholder={suggestNextTpCode(tps, cps, tpForm.mapel, tpForm.cpId || undefined)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">KKTP per TP (opsional)</label>
              <input
                type="number"
                min={1}
                max={100}
                data-testid="tp-kktp-input"
                value={tpForm.kktp}
                onChange={e => setTpForm(f => ({ ...f, kktp: e.target.value }))}
                placeholder={`Default Mapel (${getKktpForSubject(state, tpForm.mapel)})`}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Mata Pelajaran</label>
              <select
                value={tpForm.mapel}
                onChange={e => {
                  const nextMapel = e.target.value;
                  const nextCpId = cps.find(c => c.mapel === nextMapel)?.id || '';
                  setTpForm(f => ({
                    ...f,
                    mapel: nextMapel,
                    cpId: nextCpId,
                    kktp: tpModal.editing ? f.kktp : String(getKktpForSubject(state, nextMapel)),
                    code: !tpModal.editing && !tpCodeTouched ? suggestNextTpCode(tps, cps, nextMapel, nextCpId || undefined) : f.code
                  }));
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {(availableSubjects.includes(tpForm.mapel) || !tpForm.mapel ? availableSubjects : [tpForm.mapel, ...availableSubjects]).map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Kelas (opsional)</label>
              <select value={tpForm.classId} onChange={e => setTpForm(f => ({ ...f, classId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">Semua Kelas</option>
                {scopedClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Semester</label>
              <select value={tpForm.semester} onChange={e => setTpForm(f => ({ ...f, semester: e.target.value as 'Ganjil' | 'Genap' | 'Semua' }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
                <option value="Semua">Semua</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Tautkan ke CP Induk (opsional)</label>
            <select
              value={tpForm.cpId}
              onChange={e => {
                const nextCpId = e.target.value;
                setTpForm(f => ({
                  ...f,
                  cpId: nextCpId,
                  code: !tpModal.editing && !tpCodeTouched ? suggestNextTpCode(tps, cps, f.mapel, nextCpId || undefined) : f.code
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">— Tanpa tautan CP —</option>
              {cps.filter(c => c.mapel === tpForm.mapel).map(c => (
                <option key={c.id} value={c.id}>{c.code} — {c.desc.slice(0, 60)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Uraian Tujuan Pembelajaran</label>
            <textarea rows={3} value={tpForm.desc} onChange={e => setTpForm(f => ({ ...f, desc: e.target.value }))} placeholder="Mis. Peserta didik mampu menjumlahkan pecahan berbeda penyebut" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
        </div>
      </Modal>

      {/* ATP Modal */}
      <Modal
        open={atpModal.open}
        title={atpModal.editing ? 'Edit Alur Tujuan Pembelajaran (ATP)' : 'Tambah Alur Tujuan Pembelajaran (ATP)'}
        onClose={() => setAtpModal({ open: false })}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAtpModal({ open: false })} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="button" onClick={saveAtp} className="px-4 py-2 rounded-xl bg-[#0D6A56] text-white text-xs font-bold">Simpan ATP</button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/60 text-[11px] text-slate-700 dark:text-slate-200 flex items-start gap-2 leading-relaxed">
            <Info className="w-4 h-4 text-[#0D6A56] dark:text-teal-300 shrink-0 mt-0.5" />
            <div>
              <strong>Panduan ATP:</strong> Urutkan TP dari materi dasar ke lanjutan beserta estimasi JP. Nomor urutan terisi otomatis melanjutkan ATP terakhir pada mapel terkait (gunakan tombol naik/turun di daftar untuk menyusun ulang).
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Pilih Tujuan Pembelajaran (TP)</label>
            <select
              value={atpForm.tpId}
              onChange={e => {
                const tpId = e.target.value;
                const found = tps.find(t => t.id === tpId);
                setAtpForm(f => ({
                  ...f,
                  tpId,
                  mapel: found?.mapel || f.mapel,
                  order: !atpModal.editing && found ? suggestNextAtpOrder(atps, found.mapel, f.classId || found.classId) : f.order
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">— Pilih TP —</option>
              {tps.map(t => (
                <option key={t.id} value={t.id}>[{t.mapel}] {t.code} — {t.desc.slice(0, 60)}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold mb-1">Urutan</label>
              <input type="number" min={1} value={atpForm.order} onChange={e => setAtpForm(f => ({ ...f, order: Number(e.target.value) }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Alokasi JP</label>
              <input type="number" min={1} value={atpForm.alokasiJP} onChange={e => setAtpForm(f => ({ ...f, alokasiJP: Number(e.target.value) }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Kelas</label>
              <select value={atpForm.classId} onChange={e => setAtpForm(f => ({ ...f, classId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">Semua</option>
                {scopedClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Semester</label>
              <select value={atpForm.semester} onChange={e => setAtpForm(f => ({ ...f, semester: e.target.value as 'Ganjil' | 'Genap' | 'Semua' }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
                <option value="Semua">Semua</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Catatan Alur / Strategi (opsional)</label>
            <input value={atpForm.notes} onChange={e => setAtpForm(f => ({ ...f, notes: e.target.value }))} placeholder="Mis. Mulai dari media konkret" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(confirmDel)}
        title={`Hapus ${confirmDel?.kind || ''}?`}
        size="sm"
        onClose={() => setConfirmDel(null)}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDel(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={executeDelete}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
            >
              Hapus
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Item <span className="font-semibold text-slate-900 dark:text-white">&ldquo;{confirmDel?.label || ''}&rdquo;</span> akan dihapus dari daftar.
        </p>
      </Modal>

      {/* Bulk Edit Modal */}
      <Modal
        open={bulkEditOpen}
        title={`Edit Massal ${activeSelectedIds.length} Item ${tab}`}
        subtitle="Biarkan kolom kosong jika tidak ingin mengubah nilainya."
        onClose={() => setBulkEditOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBulkEditOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="button" onClick={applyBulkEdit} className="px-4 py-2 rounded-xl bg-[#0D6A56] text-white text-xs font-bold">Terapkan ke {activeSelectedIds.length} Item</button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Mata Pelajaran</label>
            <select value={bulkForm.mapel} onChange={e => setBulkForm(f => ({ ...f, mapel: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="">— Jangan Ubah —</option>
              {availableSubjects.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Kelas</label>
              <select value={bulkForm.classId} onChange={e => setBulkForm(f => ({ ...f, classId: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="__KEEP__">— Jangan Ubah —</option>
                <option value="">Semua Kelas</option>
                {scopedClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Semester</label>
              <select value={bulkForm.semester} onChange={e => setBulkForm(f => ({ ...f, semester: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">— Jangan Ubah —</option>
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
                <option value="Semua">Semua</option>
              </select>
            </div>
          </div>
          {tab === 'CP' && (
            <div>
              <label className="block font-semibold mb-1">Fase</label>
              <select value={bulkForm.fase} onChange={e => setBulkForm(f => ({ ...f, fase: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="">— Jangan Ubah —</option>
                {['A', 'B', 'C', 'D', 'E', 'F'].map(fs => <option key={fs} value={fs}>Fase {fs}</option>)}
              </select>
            </div>
          )}
          {tab === 'TP' && (
            <div>
              <label className="block font-semibold mb-1">KKTP per TP (opsional)</label>
              <input type="number" min={1} max={100} value={bulkForm.kktp} onChange={e => setBulkForm(f => ({ ...f, kktp: e.target.value }))} placeholder="Mis. 75" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num" />
            </div>
          )}
          {tab === 'ATP' && (
            <div>
              <label className="block font-semibold mb-1">Alokasi JP</label>
              <input type="number" min={1} value={bulkForm.alokasiJP} onChange={e => setBulkForm(f => ({ ...f, alokasiJP: e.target.value }))} placeholder="Mis. 4" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num" />
            </div>
          )}
        </div>
      </Modal>

      {/* Bulk Delete Confirm Modal */}
      <Modal
        open={confirmBulkDel}
        title={`Hapus ${activeSelectedIds.length} Item ${tab}?`}
        size="sm"
        onClose={() => setConfirmBulkDel(false)}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmBulkDel(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold">Batal</button>
            <button type="button" onClick={executeBulkDelete} className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700">Hapus Semua Terpilih</button>
          </div>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Sebanyak <span className="font-bold text-slate-900 dark:text-white">{activeSelectedIds.length}</span> item {tab} yang dicentang akan dihapus permanen.
        </p>
      </Modal>
    </div>
  );
}

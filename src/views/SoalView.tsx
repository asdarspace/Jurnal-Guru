import React, { useMemo, useState } from 'react';
import { BRAND_CONFIG } from '../config/brand';
import {
  CheckSquare,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileDown,
  Image as ImageIcon,
  Link2,
  Maximize2,
  Plus,
  Printer,
  Share2,
  Trash2,
  Upload
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { PrintHeader, PrintSignature } from '../components/PrintHeader';
import {
  getActiveFilteredClasses,
  getEffectiveMapelFilter,
  getSchoolForClass,
  getStudentsInClass,
  getSubjectsForClass,
  getTpsForMapel,
  parseQuestionCSV
} from '../domain/calculations';
import { ExamPackage, QuestionItem, QuestionType, TaskItem, TaskStatus } from '../types';
import { clampScore, compressImage, downloadTextFile, getTodayISO, hasArabic, uid } from '../utils/core';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';
import { OfficialDocumentData, ShareFilterSelection } from '../utils/officialExport';
import { ViewProps } from './viewTypes';

const Q_TYPES: QuestionType[] = ['PG', 'PGK', 'BS', 'Isian', 'Uraian', 'Menjodohkan', 'Urutan'];
const TASK_STATUSES: TaskStatus[] = ['Belum', 'Dikumpulkan', 'Terlambat', 'Dinilai'];

function formatQuestionAnswer(q: QuestionItem): string {
  if (q.type === 'BS' && q.items?.length) {
    return q.items.map((it, i) => `${i + 1}:${it.a}`).join(', ');
  }
  if (q.type === 'Menjodohkan' && q.pairs?.length) {
    return q.pairs.map(p => `${p.l} → ${p.r}`).join('; ');
  }
  if (q.type === 'Urutan' && q.steps?.length) {
    return q.steps.join(' → ');
  }
  return Array.isArray(q.answer) ? q.answer.join(', ') : q.answer || '-';
}

export function SoalView({ state, updateState, toast, openMedia, openShare }: ViewProps) {
  const [tab, setTab] = useState<'tugas' | 'bank' | 'paket'>('tugas');
  const filteredClasses = getActiveFilteredClasses(state);
  const filteredClassIds = new Set(filteredClasses.map(c => c.id));
  const globalMapelFilter = getEffectiveMapelFilter(state);
  const matchScope = (item: { classId: string; mapel: string }) => {
    if (!filteredClassIds.has(item.classId)) return false;
    if (globalMapelFilter !== 'ALL' && item.mapel !== globalMapelFilter) return false;
    return true;
  };
  const filteredTasks = state.tasks.filter(matchScope);
  const filteredQuestions = state.questions.filter(matchScope);
  const filteredPackages = state.examPackages.filter(matchScope);

  // Task create/edit state
  const [tModal, setTModal] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [tForm, setTForm] = useState({
    classId: state.activeClassId,
    mapel: state.activeMapel,
    title: '',
    tp: '',
    tpId: '',
    instruction: '',
    deadline: getTodayISO(),
    maxScore: 100,
    linkAssessmentId: ''
  });

  // Task submission tracker modal
  const [subTaskId, setSubTaskId] = useState<string | null>(null);
  const activeSubTask = subTaskId ? state.tasks.find(t => t.id === subTaskId) || null : null;

  // Question create/edit state
  const [qModal, setQModal] = useState(false);
  const [editingQ, setEditingQ] = useState<QuestionItem | null>(null);
  const [qForm, setQForm] = useState({
    type: 'PG' as QuestionType,
    classId: state.activeClassId,
    mapel: state.activeMapel,
    tp: '',
    tpId: '',
    level: 'Sedang' as QuestionItem['level'],
    hots: false,
    score: 10,
    text: '',
    options: ['', '', '', ''],
    answer: 'A',
    explanation: '',
    image: null as string | null
  });

  // Exam Package create/edit state
  const [pkgModal, setPkgModal] = useState(false);
  const [editingPkg, setEditingPkg] = useState<ExamPackage | null>(null);
  const [pkgForm, setPkgForm] = useState({
    title: '',
    classId: state.activeClassId,
    mapel: state.activeMapel,
    duration: 60,
    instructions: 'Kerjakan soal dengan jujur, teliti, dan berdoa sebelum memulai.',
    questionIds: [] as string[]
  });

  // Exam preview & print modal state
  const [previewPkgId, setPreviewPkgId] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<'naskah' | 'kunci' | 'kisi' | 'kartu'>('naskah');
  const previewPkg = previewPkgId ? state.examPackages.find(p => p.id === previewPkgId) || null : null;
  const previewQuestions = useMemo(() => {
    if (!previewPkg) return [];
    return previewPkg.questionIds
      .map(id => state.questions.find(q => q.id === id))
      .filter((q): q is QuestionItem => Boolean(q));
  }, [previewPkg, state.questions]);
  const previewSchool = previewPkg ? getSchoolForClass(state, previewPkg.classId) : undefined;

  // ---------- TASK CRUD ----------
  const openNewTask = () => {
    setEditingTask(null);
    setTForm({
      classId: state.activeClassId,
      mapel: state.activeMapel,
      title: '',
      tp: '',
      tpId: '',
      instruction: '',
      deadline: getTodayISO(),
      maxScore: 100,
      linkAssessmentId: ''
    });
    setTModal(true);
  };

  const openEditTask = (tk: TaskItem) => {
    setEditingTask(tk);
    setTForm({
      classId: tk.classId,
      mapel: tk.mapel,
      title: tk.title,
      tp: tk.tp || '',
      tpId: tk.tpId || '',
      instruction: tk.instruction,
      deadline: tk.deadline,
      maxScore: tk.maxScore,
      linkAssessmentId: tk.linkAssessmentId || ''
    });
    setTModal(true);
  };

  const saveTask = () => {
    if (!tForm.title.trim()) return toast('Judul tugas wajib diisi', 'warn');
    if (editingTask) {
      updateState(prev => ({
        ...prev,
        tasks: prev.tasks.map(t =>
          t.id === editingTask.id
            ? {
                ...t,
                classId: tForm.classId,
                mapel: tForm.mapel,
                title: tForm.title.trim(),
                tp: tForm.tp.trim(),
                tpId: tForm.tpId || undefined,
                instruction: tForm.instruction.trim(),
                deadline: tForm.deadline,
                maxScore: Number(tForm.maxScore) || 100,
                linkAssessmentId: tForm.linkAssessmentId,
                updatedAt: new Date().toISOString()
              }
            : t
        )
      }));
      toast('Tugas diperbarui');
    } else {
      updateState(prev => ({
        ...prev,
        tasks: [
          {
            id: uid('tk'),
            classId: tForm.classId,
            mapel: tForm.mapel,
            title: tForm.title.trim(),
            category: 'Tugas / PR',
            tp: tForm.tp.trim(),
            tpId: tForm.tpId || undefined,
            instruction: tForm.instruction.trim(),
            submissionType: 'Buku Tulis',
            rubric: '',
            refLink: '',
            startDate: getTodayISO(),
            deadline: tForm.deadline,
            duration: '30 menit',
            priority: 'Sedang',
            maxScore: Number(tForm.maxScore) || 100,
            mode: 'Individu',
            groupSize: 4,
            targetType: 'all',
            targetIds: [],
            allowLate: true,
            notifyParent: true,
            linkAssessmentId: tForm.linkAssessmentId,
            submissions: {},
            updatedAt: new Date().toISOString()
          },
          ...prev.tasks
        ]
      }));
      toast('Tugas baru ditambahkan');
    }
    setTModal(false);
  };

  // ---------- TASK SUBMISSIONS + AUTO SYNC KE BUKU NILAI ----------
  const updateTaskSubmission = (
    task: TaskItem,
    studentId: string,
    patch: Partial<{ st: TaskStatus; score: number | '' }>
  ) => {
    updateState(prev => {
      const targetTask = prev.tasks.find(t => t.id === task.id);
      if (!targetTask) return prev;
      const current = targetTask.submissions[studentId] || { st: 'Belum' as TaskStatus, score: '' as const };
      const nextSub = { ...current, ...patch };
      if (patch.score !== undefined && patch.score !== '' && current.st === 'Belum' && patch.st === undefined) {
        nextSub.st = 'Dinilai';
      }
      const nextTasks = prev.tasks.map(t =>
        t.id === task.id
          ? {
              ...t,
              submissions: { ...t.submissions, [studentId]: nextSub },
              updatedAt: new Date().toISOString()
            }
          : t
      );

      // Live auto-sync to linked Buku Nilai assessment column
      let nextGrades = prev.grades;
      if (targetTask.linkAssessmentId && patch.score !== undefined) {
        const asmt = prev.assessments.find(a => a.id === targetTask.linkAssessmentId);
        const max = asmt?.maxScore || targetTask.maxScore || 100;
        const val = patch.score === '' ? '' : clampScore(patch.score, max, 0);
        nextGrades = {
          ...prev.grades,
          [studentId]: {
            ...(prev.grades[studentId] || {}),
            [targetTask.linkAssessmentId]: val
          }
        };
      }
      return { ...prev, tasks: nextTasks, grades: nextGrades };
    });
  };

  const setTaskLinkAssessment = (taskId: string, assessmentId: string) => {
    updateState(prev => {
      const task = prev.tasks.find(t => t.id === taskId);
      if (!task) return prev;
      const nextTasks = prev.tasks.map(t =>
        t.id === taskId ? { ...t, linkAssessmentId: assessmentId, updatedAt: new Date().toISOString() } : t
      );
      if (!assessmentId) return { ...prev, tasks: nextTasks };
      // Sync existing numeric scores into the newly linked assessment column
      const asmt = prev.assessments.find(a => a.id === assessmentId);
      const max = asmt?.maxScore || task.maxScore || 100;
      const nextGrades = { ...prev.grades };
      for (const [sid, sub] of Object.entries(task.submissions)) {
        if (sub.score !== '') {
          nextGrades[sid] = {
            ...(nextGrades[sid] || {}),
            [assessmentId]: clampScore(sub.score, max, 0)
          };
        }
      }
      return { ...prev, tasks: nextTasks, grades: nextGrades };
    });
    toast(assessmentId ? 'Tugas dihubungkan & nilai disinkronkan ke Buku Nilai' : 'Tautan Buku Nilai dilepas');
  };

  const createAssessmentAndSync = (task: TaskItem) => {
    const newId = uid('as');
    const colName = task.title.slice(0, 40);
    const maxScore = task.maxScore || 100;
    const synced = Object.values(task.submissions).filter(sub => sub.score !== '').length;
    updateState(prev => {
      const newAsmt = {
        id: newId,
        classId: task.classId,
        mapel: task.mapel,
        name: colName,
        type: 'Tugas',
        date: task.deadline || getTodayISO(),
        maxScore,
        tp: task.tp || '',
        updatedAt: new Date().toISOString()
      };
      const nextGrades = { ...prev.grades };
      for (const [sid, sub] of Object.entries(task.submissions)) {
        if (sub.score !== '') {
          nextGrades[sid] = {
            ...(nextGrades[sid] || {}),
            [newId]: clampScore(sub.score, maxScore, 0)
          };
        }
      }
      const nextTasks = prev.tasks.map(t =>
        t.id === task.id ? { ...t, linkAssessmentId: newId, updatedAt: new Date().toISOString() } : t
      );
      return {
        ...prev,
        assessments: [...prev.assessments, newAsmt],
        grades: nextGrades,
        tasks: nextTasks
      };
    });
    toast(`Kolom "${colName}" dibuat & ${synced} nilai disinkronkan`);
  };

  // ---------- QUESTION CRUD + CSV IMPORT ----------
  const openNewQuestion = () => {
    setEditingQ(null);
    setQForm({
      type: 'PG',
      classId: state.activeClassId,
      mapel: state.activeMapel,
      tp: '',
      tpId: '',
      level: 'Sedang',
      hots: false,
      score: 10,
      text: '',
      options: ['', '', '', ''],
      answer: 'A',
      explanation: '',
      image: null
    });
    setQModal(true);
  };

  const openEditQuestion = (q: QuestionItem) => {
    setEditingQ(q);
    setQForm({
      type: q.type,
      classId: q.classId,
      mapel: q.mapel,
      tp: q.tp,
      tpId: q.tpId || '',
      level: q.level,
      hots: q.hots,
      score: q.score,
      text: q.text,
      options: q.options && q.options.length ? [...q.options, '', '', '', ''].slice(0, 4) : ['', '', '', ''],
      answer: Array.isArray(q.answer) ? q.answer.join(', ') : q.answer || '',
      explanation: q.explanation,
      image: q.image
    });
    setQModal(true);
  };

  const handleQuestionImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, 1280, 0.82);
      setQForm(f => ({ ...f, image: dataUrl }));
    } catch {
      toast('Gagal memproses gambar soal', 'err');
    }
  };

  const saveQuestion = () => {
    if (!qForm.text.trim()) return toast('Pertanyaan wajib diisi', 'warn');
    const answerVal =
      qForm.type === 'PGK'
        ? qForm.answer.split(/[|,;]/).map(s => s.trim().toUpperCase()).filter(Boolean)
        : qForm.answer.trim();
    if (editingQ) {
      updateState(prev => ({
        ...prev,
        questions: prev.questions.map(q =>
          q.id === editingQ.id
            ? {
                ...q,
                type: qForm.type,
                classId: qForm.classId,
                mapel: qForm.mapel,
                tp: qForm.tp.trim(),
                tpId: qForm.tpId || undefined,
                score: Math.max(1, Number(qForm.score) || 10),
                level: qForm.level,
                hots: qForm.hots,
                isArabic: hasArabic(qForm.text),
                text: qForm.text.trim(),
                options: qForm.type === 'PG' || qForm.type === 'PGK' ? qForm.options : undefined,
                answer: answerVal,
                explanation: qForm.explanation.trim(),
                image: qForm.image,
                updatedAt: new Date().toISOString()
              }
            : q
        )
      }));
      toast('Soal diperbarui');
    } else {
      updateState(prev => ({
        ...prev,
        questions: [
          {
            id: uid('q'),
            type: qForm.type,
            classId: qForm.classId,
            mapel: qForm.mapel,
            tp: qForm.tp.trim(),
            score: Math.max(1, Number(qForm.score) || 10),
            level: qForm.level,
            hots: qForm.hots,
            isArabic: hasArabic(qForm.text),
            stimulus: '',
            text: qForm.text.trim(),
            options: qForm.type === 'PG' || qForm.type === 'PGK' ? qForm.options : undefined,
            answer: answerVal,
            explanation: qForm.explanation.trim(),
            image: qForm.image,
            updatedAt: new Date().toISOString()
          },
          ...prev.questions
        ]
      }));
      toast('Soal disimpan ke Bank Soal');
    }
    setQModal(false);
  };

  const downloadQuestionTemplate = () => {
    const csv = [
      'Tipe,Pertanyaan,OpsiA,OpsiB,OpsiC,OpsiD,Kunci,TP,Level,Skor,Pembahasan',
      'PG,"Berapakah hasil dari 3/4 + 1/4?",1/2,1,5/4,2,B,"Menjumlahkan pecahan berpenyebut sama",Mudah,10,"3/4 + 1/4 = 4/4 = 1"',
      'Uraian,"Jelaskan 3 contoh perilaku amanah di kelas!",,,,,Murid menyebut 3 contoh konkret,"Mengamalkan akhlak terpuji",Sedang,20,"Menjaga barang teman, tepat waktu, jujur"'
    ].join('\n');
    downloadTextFile('template-bank-soal.csv', csv, 'text/csv;charset=utf-8');
    toast('Template CSV soal diunduh');
  };

  const handleImportQuestionCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseQuestionCSV(text, state.activeClassId, state.activeMapel);
    if (parsed.length === 0) {
      toast('Tidak ada soal valid ditemukan di file CSV', 'warn');
      return;
    }
    updateState(prev => ({ ...prev, questions: [...parsed, ...prev.questions] }));
    toast(`${parsed.length} soal berhasil diimpor dari CSV`);
  };

  // ---------- EXAM PACKAGE CRUD + EXPORT ----------
  const openNewPkg = () => {
    setEditingPkg(null);
    setPkgForm({
      title: '',
      classId: state.activeClassId,
      mapel: state.activeMapel,
      duration: 60,
      instructions: 'Kerjakan soal dengan jujur, teliti, dan berdoa sebelum memulai.',
      questionIds: state.questions
        .filter(q => q.classId === state.activeClassId && q.mapel === state.activeMapel)
        .map(q => q.id)
    });
    setPkgModal(true);
  };

  const openEditPkg = (pkg: ExamPackage) => {
    setEditingPkg(pkg);
    setPkgForm({
      title: pkg.title,
      classId: pkg.classId,
      mapel: pkg.mapel,
      duration: pkg.duration,
      instructions: pkg.instructions,
      questionIds: [...pkg.questionIds]
    });
    setPkgModal(true);
  };

  const togglePkgQuestion = (qid: string) => {
    setPkgForm(f => ({
      ...f,
      questionIds: f.questionIds.includes(qid)
        ? f.questionIds.filter(id => id !== qid)
        : [...f.questionIds, qid]
    }));
  };

  const savePkg = () => {
    if (!pkgForm.title.trim()) return toast('Judul paket ujian wajib diisi', 'warn');
    if (editingPkg) {
      updateState(prev => ({
        ...prev,
        examPackages: prev.examPackages.map(p =>
          p.id === editingPkg.id ? { ...p, ...pkgForm, title: pkgForm.title.trim(), updatedAt: new Date().toISOString() } : p
        )
      }));
      toast('Paket ujian diperbarui');
    } else {
      updateState(prev => ({
        ...prev,
        examPackages: [
          {
            id: uid('ex'),
            ...pkgForm,
            title: pkgForm.title.trim(),
            duration: Number(pkgForm.duration) || 60,
            updatedAt: new Date().toISOString()
          },
          ...prev.examPackages
        ]
      }));
      toast('Paket ujian baru dibuat');
    }
    setPkgModal(false);
  };

  const exportExamWord = async (pkgId: string) => {
    const pkg = state.examPackages.find(p => p.id === pkgId);
    if (!pkg) return;
    const qs = pkg.questionIds
      .map(id => state.questions.find(q => q.id === id))
      .filter((q): q is QuestionItem => Boolean(q));
    const sch = getSchoolForClass(state, pkg.classId);

    const safeImgBytes = (src?: string | null): Uint8Array | null => {
      if (!src || !src.startsWith('data:image/')) return null;
      try {
        const b64 = src.split(',')[1];
        if (!b64) return null;
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
      } catch {
        return null;
      }
    };

    const children: (Paragraph | Table)[] = [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: (
              sch?.type === 'madrasah'
                ? 'SATUAN PENDIDIKAN MADRASAH'
                : sch?.type === 'sekolah'
                  ? 'SATUAN PENDIDIKAN SEKOLAH'
                  : BRAND_CONFIG.organizationFallback
            ).toUpperCase(),
            bold: true,
            size: 22,
            color: '0D6A56'
          })
        ]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 100 },
        border: { bottom: { color: '0D6A56', size: 14, style: BorderStyle.SINGLE } },
        children: [
          new TextRun({ text: (sch?.name || BRAND_CONFIG.appName).toUpperCase(), bold: true, size: 24 })
        ]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 140, after: 40 },
        children: [new TextRun({ text: pkg.title, bold: true, size: 26 })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: `Kelas: ${pkg.classId}  |  Mata Pelajaran: ${pkg.mapel}  |  Durasi: ${pkg.duration} menit`,
            size: 20,
            color: '334155'
          })
        ]
      })
    ];

    if (pkg.instructions?.trim()) {
      children.push(
        new Paragraph({
          spacing: { after: 160 },
          children: [
            new TextRun({ text: 'Petunjuk: ', bold: true, size: 20 }),
            new TextRun({ text: pkg.instructions.trim(), italics: true, size: 20 })
          ]
        })
      );
    }

    qs.forEach((q, idx) => {
      const isRtl = Boolean(q.isArabic || hasArabic(q.text || ''));
      if (q.stimulus?.trim()) {
        children.push(
          new Paragraph({
            spacing: { before: 100, after: 40 },
            bidirectional: hasArabic(q.stimulus),
            alignment: hasArabic(q.stimulus) ? AlignmentType.RIGHT : AlignmentType.LEFT,
            children: [
              new TextRun({ text: `[Stimulus] ${q.stimulus.trim()}`, italics: true, size: 20, color: '475569' })
            ]
          })
        );
      }

      const imgBytes = safeImgBytes(q.image);
      if (imgBytes) {
        children.push(
          new Paragraph({
            spacing: { before: 60, after: 60 },
            children: [
              new ImageRun({
                data: imgBytes,
                transformation: { width: 260, height: 160 },
                type: q.image?.includes('image/png') ? 'png' : 'jpg'
              })
            ]
          })
        );
      }

      children.push(
        new Paragraph({
          spacing: { before: 120, after: 60 },
          bidirectional: isRtl,
          alignment: isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
          children: [
            new TextRun({ text: `${idx + 1}. `, bold: true, size: 21 }),
            new TextRun({ text: q.text || '', size: 21, rightToLeft: isRtl })
          ]
        })
      );

      if ((q.type === 'PG' || q.type === 'PGK') && q.options?.length) {
        q.options.forEach((opt, oi) => {
          const optRtl = isRtl || hasArabic(opt);
          children.push(
            new Paragraph({
              indent: { left: 360 },
              spacing: { after: 30 },
              bidirectional: optRtl,
              alignment: optRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
              children: [
                new TextRun({
                  text: `${String.fromCharCode(65 + oi)}. ${opt}`,
                  size: 20,
                  rightToLeft: optRtl
                })
              ]
            })
          );
        });
      } else if (q.type === 'BS' && q.items?.length) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: ['No', 'Pernyataan', 'B', 'S'].map(h =>
                  new TableCell({
                    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: h, bold: true, size: 18 })] })]
                  })
                )
              }),
              ...q.items.map((it, ii) =>
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(ii + 1), size: 18 })] })] }),
                    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: it.s, size: 18 })] })] }),
                    new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '☐', size: 18 })] })] }),
                    new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '☐', size: 18 })] })] })
                  ]
                })
              )
            ]
          })
        );
      } else if (q.type === 'Menjodohkan' && q.pairs?.length) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: ['Pernyataan Kiri', 'Pasangan Kanan'].map(h =>
                  new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 18 })] })]
                  })
                )
              }),
              ...q.pairs.map((pair, pi) =>
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: `${pi + 1}. ${pair.l}`, size: 18 })] })] }),
                    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: `${String.fromCharCode(65 + pi)}. ${pair.r}`, size: 18 })] })] })
                  ]
                })
              )
            ]
          })
        );
      } else if (q.type === 'Urutan' && q.steps?.length) {
        const shuffled = [...q.steps];
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: `Urutkan: ${shuffled.map((s, si) => `(${String.fromCharCode(65 + si)}) ${s}`).join('  |  ')}`,
                size: 19
              })
            ]
          })
        );
      } else if (q.type === 'Isian') {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            children: [new TextRun({ text: 'Jawaban: ............................................', size: 20, color: '64748B' })]
          })
        );
      } else if (q.type === 'Uraian') {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 140 },
            children: [new TextRun({ text: 'Jawab:\n__________________________________________________\n__________________________________________________', size: 19, color: '64748B' })]
          })
        );
      }
    });

    // Guru answer key on new page
    children.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun({ text: 'Kunci Jawaban & Pembahasan (Khusus Guru)', bold: true, size: 24, color: '0D6A56' })]
      })
    );
    qs.forEach((q, idx) => {
      children.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [
            new TextRun({ text: `${idx + 1}. [${q.type}, bobot ${q.score}] `, bold: true, size: 20 }),
            new TextRun({ text: formatQuestionAnswer(q), bold: true, size: 20, color: '0D6A56' }),
            ...(q.explanation ? [new TextRun({ text: ` — ${q.explanation}`, size: 19, color: '475569' })] : [])
          ]
        })
      );
    });

    try {
      const doc = new Document({ sections: [{ children }] });
      const blob = await Packer.toBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${pkg.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}.docx`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Naskah Word (.docx) asli & Kunci Guru berhasil diunduh');
    } catch {
      toast('Gagal mengekspor dokumen Word (.docx)', 'err');
    }
  };

  const shareSoalTab = () => {
    const activeSch = getSchoolForClass(state, state.activeClassId);
    if (tab === 'tugas') {
      const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
        const pool = state.tasks.filter(tk => {
          const cls = state.classes.find(c => c.id === tk.classId);
          if (sel.schoolIds.length > 0 && (!cls || !sel.schoolIds.includes(cls.schoolId))) return false;
          if (sel.classIds.length > 0 && !sel.classIds.includes(tk.classId)) return false;
          if (sel.subjects.length > 0 && !sel.subjects.includes(tk.mapel)) return false;
          if (sel.themes.length > 0 && !sel.themes.includes(tk.tp || tk.category)) return false;
          if (sel.itemIds.length > 0 && !sel.itemIds.includes(tk.id)) return false;
          return true;
        });
        const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSch;
        if (sel.scopeLevel === 'murid' && sel.studentIds.length > 0) {
          const rows: (string | number)[][] = [];
          let no = 1;
          for (const tk of pool) {
            for (const sid of sel.studentIds) {
              const st = state.students.find(s => s.id === sid);
              if (!st || st.classId !== tk.classId) continue;
              const sub = tk.submissions[sid];
              rows.push([no++, st.name, tk.classId, tk.mapel, tk.title, sub?.st || 'Belum', sub?.score ?? '-']);
            }
          }
          return {
            title: 'Rekap Tugas per Murid',
            subtitle: `${rows.length} baris · Tahun Ajaran ${state.profile.tahunAjaran}`,
            school: targetSch,
            profile: state.profile,
            columns: ['No', 'Nama Murid', 'Kelas', 'Mapel', 'Judul Tugas', 'Status', 'Nilai'],
            rows,
            fileBaseName: `tugas-murid-${getTodayISO()}`,
            whatsappIntro: 'Berikut rekap tugas per murid.',
            includeSignatures: true
          };
        }
        return {
          title: 'Daftar Tugas & Penilaian Murid',
          subtitle: `${pool.length} tugas · Tahun Ajaran ${state.profile.tahunAjaran}`,
          school: targetSch,
          profile: state.profile,
          meta: [{ label: 'Jumlah Tugas', value: String(pool.length) }],
          columns: ['No', 'Kelas', 'Mapel', 'Judul Tugas', 'Batas Waktu', 'Skor Maks', 'Dikumpulkan'],
          rows: pool.map((tk, i) => {
            const clsStudents = getStudentsInClass(state, tk.classId);
            const done = clsStudents.filter(s => {
              const st = tk.submissions[s.id]?.st;
              return st && st !== 'Belum';
            }).length;
            return [i + 1, tk.classId, tk.mapel, tk.title, tk.deadline, tk.maxScore, `${done}/${clsStudents.length}`];
          }),
          fileBaseName: `daftar-tugas-${getTodayISO()}`,
          whatsappIntro: `Berikut daftar tugas murid (${pool.length} tugas).`,
          includeSignatures: true
        };
      };
      const clsStudents = getStudentsInClass(state, state.activeClassId);
      openShare({
        ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
        scopeConfig: {
          allowModes: ['all', 'sekolah', 'kelas', 'murid'],
          schools: state.schools.map(s => ({ id: s.id, label: s.name })),
          classes: state.classes.map(c => ({ id: c.id, label: c.name })),
          students: clsStudents.map(s => ({ id: s.id, label: s.name, sub: s.nisn })),
          subjects: Array.from(new Set(state.tasks.map(t => t.mapel))).map(m => ({ id: m, label: m })),
          themesLabel: 'Per Tema / TP / Kategori',
          themes: Array.from(new Set(state.tasks.map(t => t.tp || t.category).filter(Boolean))).map(x => ({ id: x, label: x })),
          itemsLabel: 'Per Satuan Tugas',
          items: state.tasks.map(tk => ({ id: tk.id, label: tk.title, sub: `${tk.classId} · ${tk.mapel}` }))
        },
        dynamicBuilder: buildDoc
      });
      return;
    }

    if (tab === 'bank') {
      const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
        const pool = state.questions.filter(q => {
          const cls = state.classes.find(c => c.id === q.classId);
          if (sel.schoolIds.length > 0 && (!cls || !sel.schoolIds.includes(cls.schoolId))) return false;
          if (sel.classIds.length > 0 && !sel.classIds.includes(q.classId)) return false;
          if (sel.subjects.length > 0 && !sel.subjects.includes(q.mapel)) return false;
          if (sel.kinds.length > 0 && !sel.kinds.includes(q.type)) return false;
          if (sel.themes.length > 0 && !sel.themes.includes(q.tp || '')) return false;
          if (sel.itemIds.length > 0 && !sel.itemIds.includes(q.id)) return false;
          return true;
        });
        const targetSch = sel.schoolIds.length === 1 ? state.schools.find(s => s.id === sel.schoolIds[0]) : activeSch;
        return {
          title: 'Daftar Bank Soal',
          subtitle: `${pool.length} butir soal · Tahun Ajaran ${state.profile.tahunAjaran}`,
          school: targetSch,
          profile: state.profile,
          meta: [{ label: 'Jumlah Soal', value: String(pool.length) }],
          columns: ['No', 'Tipe', 'Kelas', 'Mapel', 'TP / Tema', 'Level', 'Skor', 'Butir Soal', 'Kunci'],
          rows: pool.map((q, i) => [
            i + 1,
            q.type,
            q.classId,
            q.mapel,
            q.tp || '-',
            q.level,
            q.score,
            q.text,
            formatQuestionAnswer(q)
          ]),
          fileBaseName: `bank-soal-${getTodayISO()}`,
          whatsappIntro: `Berikut ringkasan Bank Soal (${pool.length} butir soal).`,
          includeSignatures: true
        };
      };
      openShare({
        ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
        scopeConfig: {
          allowModes: ['all', 'sekolah', 'kelas'],
          schools: state.schools.map(s => ({ id: s.id, label: s.name })),
          classes: state.classes.map(c => ({ id: c.id, label: c.name })),
          subjects: Array.from(new Set(state.questions.map(q => q.mapel))).map(m => ({ id: m, label: m })),
          kindsLabel: 'Tipe Soal (Opsional)',
          kinds: Array.from(new Set(state.questions.map(q => q.type))).map(t => ({ id: t, label: t })),
          themesLabel: 'Per TP / Tema Soal',
          themes: Array.from(new Set(state.questions.map(q => q.tp).filter(Boolean))).map(t => ({ id: t, label: t })),
          itemsLabel: 'Per Satuan Butir Soal',
          items: state.questions.map((q, idx) => ({ id: q.id, label: `#${idx + 1} (${q.type}) ${q.text.slice(0, 48)}`, sub: `${q.classId} · ${q.mapel}` }))
        },
        dynamicBuilder: buildDoc
      });
      return;
    }

    const buildDoc = (sel: ShareFilterSelection): Omit<OfficialDocumentData, 'scopeConfig' | 'dynamicBuilder'> => {
      const pool = state.examPackages.filter(p => {
        if (sel.classIds.length > 0 && !sel.classIds.includes(p.classId)) return false;
        if (sel.subjects.length > 0 && !sel.subjects.includes(p.mapel)) return false;
        if (sel.itemIds.length > 0 && !sel.itemIds.includes(p.id)) return false;
        return true;
      });
      return {
        title: 'Daftar Paket Ujian',
        subtitle: `${pool.length} paket ujian`,
        school: activeSch,
        profile: state.profile,
        meta: [{ label: 'Jumlah Paket', value: String(pool.length) }],
        columns: ['No', 'Judul Paket', 'Kelas', 'Mapel', 'Durasi', 'Jumlah Soal'],
        rows: pool.map((p, i) => [i + 1, p.title, p.classId, p.mapel, `${p.duration} mnt`, p.questionIds.length]),
        fileBaseName: `paket-ujian-${getTodayISO()}`,
        whatsappIntro: `Berikut daftar paket ujian (${pool.length} paket).`,
        includeSignatures: true
      };
    };
    openShare({
      ...buildDoc({ scopeLevel: 'all', schoolIds: [], classIds: [], studentIds: [], subjects: [], kinds: [], themes: [], itemIds: [] }),
      scopeConfig: {
        allowModes: ['all', 'kelas'],
        classes: state.classes.map(c => ({ id: c.id, label: c.name })),
        subjects: Array.from(new Set(state.examPackages.map(p => p.mapel))).map(m => ({ id: m, label: m })),
        itemsLabel: 'Per Satuan Paket',
        items: state.examPackages.map(p => ({ id: p.id, label: p.title, sub: `${p.classId} · ${p.mapel}` }))
      },
      dynamicBuilder: buildDoc
    });
  };

  const shareExamPkg = (pkg: ExamPackage) => {
    const qs = pkg.questionIds
      .map(id => state.questions.find(q => q.id === id))
      .filter((q): q is QuestionItem => Boolean(q));
    const sch = getSchoolForClass(state, pkg.classId);
    openShare({
      title: `Naskah Ujian: ${pkg.title}`,
      subtitle: `Kelas ${pkg.classId} · ${pkg.mapel} · Durasi ${pkg.duration} menit`,
      school: sch,
      profile: state.profile,
      meta: [
        { label: 'Kelas', value: pkg.classId },
        { label: 'Mapel', value: pkg.mapel },
        { label: 'Durasi', value: `${pkg.duration} menit` },
        { label: 'Jumlah Soal', value: String(qs.length) }
      ],
      sections: [{ heading: 'Petunjuk Pengerjaan', text: pkg.instructions }],
      columns: ['No', 'Tipe', 'Pertanyaan & Opsi', 'Skor'],
      rows: qs.map((q, i) => {
        const opts = (q.options || []).map((o, oi) => `${String.fromCharCode(65 + oi)}. ${o}`).join(' | ');
        return [i + 1, q.type, opts ? `${q.text} (${opts})` : q.text, q.score];
      }),
      fileBaseName: `naskah-${pkg.classId}-${pkg.title}`,
      whatsappIntro: `Berikut naskah ujian "${pkg.title}" (${pkg.mapel}, kelas ${pkg.classId}, ${pkg.duration} menit).`,
      includeSignatures: true
    });
  };

  const printPreviewExam = () => {
    window.setTimeout(() => window.print(), 80);
  };

  const renderPreviewContent = (pkg: ExamPackage, qs: QuestionItem[], mode: typeof previewTab) => {
    if (qs.length === 0) {
      return <div className="p-6 text-center text-xs text-slate-500">Belum ada butir soal di paket ini. Klik tombol Edit Paket untuk memilih soal dari Bank Soal.</div>;
    }
    const totalScore = qs.reduce((s, q) => s + (Number(q.score) || 0), 0);

    if (mode === 'naskah') {
      return (
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
            <div className="font-bold">Petunjuk Umum:</div>
            <div>{pkg.instructions}</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 text-[11px] text-slate-600 dark:text-slate-300">
              <div>Nama: ___________________</div>
              <div>Kelas: {pkg.classId}</div>
              <div>Durasi: {pkg.duration} menit</div>
            </div>
          </div>
          <ol className="space-y-4">
            {qs.map((q, i) => (
              <li key={q.id} className="space-y-1.5 break-inside-avoid">
                <div className="flex gap-2">
                  <span className="font-bold shrink-0">{i + 1}.</span>
                  <div className="flex-1 space-y-1.5">
                    <p className={q.isArabic || hasArabic(q.text) ? 'font-arabic text-lg text-right' : 'font-medium'}>
                      {q.text}
                    </p>
                    {q.image && <img src={q.image} alt={`Lampiran soal ${i + 1}`} className="max-h-40 rounded-lg border border-slate-200" />}
                    {q.options && (
                      <div className="grid sm:grid-cols-2 gap-1 pt-0.5 pl-1">
                        {q.options.map((opt, oi) => (
                          <div key={oi}>{String.fromCharCode(65 + oi)}. {opt}</div>
                        ))}
                      </div>
                    )}
                    {(q.type === 'Isian' || q.type === 'Uraian') && (
                      <div className="border-b border-dashed border-slate-400 h-8 mt-2" />
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      );
    }

    if (mode === 'kunci') {
      return (
        <div className="space-y-2.5 text-xs">
          <div className="text-[11px] font-semibold text-slate-500">
            Total Skor Maksimal: <strong className="font-mono-num text-[#0A6C4F] dark:text-emerald-400">{totalScore}</strong> · {qs.length} butir soal
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
            {qs.map((q, i) => (
              <div key={q.id} className="p-3 bg-white dark:bg-slate-900 space-y-1 break-inside-avoid">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">Soal #{i + 1} ({q.type})</span>
                  <span className="font-mono-num text-[11px] font-bold text-[#0A6C4F] dark:text-emerald-400">Skor: {q.score}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-300 line-clamp-2">{q.text}</div>
                <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                  Kunci Jawaban:{' '}
                  <span className={hasArabic(formatQuestionAnswer(q)) ? 'font-arabic text-base inline-block' : ''}>
                    {formatQuestionAnswer(q)}
                  </span>
                </div>
                {q.explanation && (
                  <div className="text-[11px] text-slate-500"><strong>Pembahasan:</strong> {q.explanation}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (mode === 'kisi') {
      return (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800">
              <tr>
                <th className="p-2 text-center w-10">No</th>
                <th className="p-2 text-left">Tujuan Pembelajaran (TP) / Indikator</th>
                <th className="p-2 text-center">Tipe</th>
                <th className="p-2 text-center">Level</th>
                <th className="p-2 text-center">HOTS</th>
                <th className="p-2 text-center">Skor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {qs.map((q, i) => (
                <tr key={q.id}>
                  <td className="p-2 text-center font-mono-num font-bold">{i + 1}</td>
                  <td className="p-2">{q.tp || 'Materi sesuai kompetensi dasar'}</td>
                  <td className="p-2 text-center font-semibold">{q.type}</td>
                  <td className="p-2 text-center">{q.level}</td>
                  <td className="p-2 text-center font-bold">{q.hots ? 'Ya' : '-'}</td>
                  <td className="p-2 text-center font-mono-num">{q.score}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 dark:bg-slate-800 font-bold">
              <tr>
                <td colSpan={5} className="p-2 text-right">Total Skor:</td>
                <td className="p-2 text-center font-mono-num">{totalScore}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      );
    }

    return (
      <div className="grid sm:grid-cols-2 gap-3 text-xs">
        {qs.map((q, i) => (
          <div key={q.id} className="border border-slate-300 dark:border-slate-700 rounded-xl p-3 space-y-1.5 break-inside-avoid bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-1">
              <span className="font-bold text-[#0A6C4F] dark:text-emerald-400">KARTU SOAL #{i + 1}</span>
              <span className="text-[11px] font-semibold">{q.type} · {q.level}{q.hots ? ' · HOTS' : ''}</span>
            </div>
            <div><strong>TP / Indikator:</strong> {q.tp || '-'}</div>
            <div>
              <strong>Butir Soal:</strong>
              <p className={`mt-0.5 ${q.isArabic || hasArabic(q.text) ? 'font-arabic text-base text-right' : ''}`}>{q.text}</p>
            </div>
            {q.options && (
              <div className="pl-2 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                {q.options.map((opt, oi) => (
                  <div key={oi}>{String.fromCharCode(65 + oi)}. {opt}</div>
                ))}
              </div>
            )}
            <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
              <span className="text-emerald-700 dark:text-emerald-300 font-bold leading-snug">
                Kunci:{' '}
                <span className={hasArabic(formatQuestionAnswer(q)) ? 'font-arabic text-sm inline-block' : ''}>
                  {formatQuestionAnswer(q)}
                </span>
              </span>
              <span className="font-mono-num shrink-0">Skor: {q.score}</span>
            </div>
            {q.explanation && <div className="text-[11px] text-slate-500"><strong>Pembahasan:</strong> {q.explanation}</div>}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Dedicated Print Output for Active Exam Preview */}
      {previewPkg && (
        <div className="print-only space-y-4 text-slate-900">
          <PrintHeader
            school={previewSchool}
            profile={state.profile}
            title={`${
              previewTab === 'naskah'
                ? 'Naskah Soal Murid'
                : previewTab === 'kunci'
                ? 'Kunci Jawaban & Pembahasan'
                : previewTab === 'kisi'
                ? 'Kisi-Kisi Penulisan Soal'
                : 'Kartu Soal'
            } — ${previewPkg.title}`}
            subtitle={`Kelas ${previewPkg.classId} · ${previewPkg.mapel} · Durasi ${previewPkg.duration} menit`}
          />
          {renderPreviewContent(previewPkg, previewQuestions, previewTab)}
          <PrintSignature school={previewSchool} profile={state.profile} />
        </div>
      )}

      {/* Header Tabs & Actions */}
      <div className={`flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 ${previewPkg ? 'no-print' : ''}`}>
        <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {[
            { id: 'tugas', label: `Tugas (${filteredTasks.length})` },
            { id: 'bank', label: `Bank Soal (${filteredQuestions.length})` },
            { id: 'paket', label: `Paket Ujian (${filteredPackages.length})` }
          ].map(t => (
            <button
              key={t.id}
              type="button"
              data-testid={`tab-soal-${t.id}`}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                tab === t.id ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'tugas' && (
            <button
              type="button"
              onClick={openNewTask}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Tambah Tugas
            </button>
          )}
          {tab === 'bank' && (
            <>
              <button
                type="button"
                onClick={downloadQuestionTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                <Download className="w-4 h-4 text-[#0A6C4F]" /> Template CSV
              </button>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="w-4 h-4 text-[#0A6C4F]" /> Impor CSV Soal
                <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportQuestionCSV} />
              </label>
              <button
                type="button"
                onClick={openNewQuestion}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Tambah Soal
              </button>
            </>
          )}
          {tab === 'paket' && (
            <button
              type="button"
              onClick={openNewPkg}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Buat Paket Ujian
            </button>
          )}
          <button
            type="button"
            data-testid="soal-share-wa"
            onClick={shareSoalTab}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Share2 className="w-4 h-4" /> Bagikan
          </button>
        </div>
      </div>

      {/* TAB 1: TUGAS */}
      {tab === 'tugas' && (
        <div className={`space-y-2.5 ${previewPkg ? 'no-print' : ''}`}>
          {filteredTasks.map(tk => {
            const clsStudents = getStudentsInClass(state, tk.classId);
            const doneCount = clsStudents.filter(s => {
              const st = tk.submissions[s.id]?.st;
              return st && st !== 'Belum';
            }).length;
            const gradedCount = clsStudents.filter(s => tk.submissions[s.id]?.score !== undefined && tk.submissions[s.id]?.score !== '').length;
            const linkedAsmt = tk.linkAssessmentId ? state.assessments.find(a => a.id === tk.linkAssessmentId) : null;
            return (
              <div key={tk.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#0A6C4F] dark:text-emerald-400">
                      {tk.classId} · {tk.mapel} · Batas {tk.deadline} · Skor Maks {tk.maxScore}
                    </div>
                    <div className="font-bold text-sm mt-0.5">{tk.title}</div>
                    {tk.instruction && <p className="text-xs text-slate-500 mt-1">{tk.instruction}</p>}
                    <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">Dikumpulkan: <strong className="font-mono-num">{doneCount}/{clsStudents.length}</strong></span>
                      <span className="font-semibold">Dinilai: <strong className="font-mono-num">{gradedCount}/{clsStudents.length}</strong></span>
                      {linkedAsmt && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                          <Link2 className="w-3.5 h-3.5" /> Tersinkron ke: {linkedAsmt.name}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditTask(tk)}
                      className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Edit tugas"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateState(prev => ({ ...prev, tasks: prev.tasks.filter(x => x.id !== tk.id) }))}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Hapus tugas"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    data-testid={`manage-task-${tk.id}`}
                    onClick={() => setSubTaskId(tk.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E6F4EF] dark:bg-emerald-950/60 text-[#0A6C4F] dark:text-emerald-300 text-xs font-bold hover:bg-[#d5ece3]"
                  >
                    <ClipboardList className="w-3.5 h-3.5" /> Kelola Pengumpulan & Nilai
                  </button>
                </div>
              </div>
            );
          })}
          {filteredTasks.length === 0 && (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
              Belum ada tugas pada filter sekolah/kelas/mapel ini. Klik <strong>+ Tambah Tugas</strong> untuk membuat tugas.
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BANK SOAL */}
      {tab === 'bank' && (
        <div className={`space-y-2.5 ${previewPkg ? 'no-print' : ''}`}>
          {filteredQuestions.map((q, idx) => (
            <article key={q.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="text-[11px] font-bold text-[#0A6C4F] dark:text-emerald-400">
                  #{idx + 1} · {q.type} · {q.mapel} · {q.classId} · {q.level} · Skor {q.score}{q.hots ? ' · HOTS' : ''}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditQuestion(q)}
                    className="p-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Edit soal"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateState(prev => ({ ...prev, questions: prev.questions.filter(x => x.id !== q.id) }))}
                    className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    title="Hapus soal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {q.tp && <div className="text-[11px] text-slate-500">TP: {q.tp}</div>}
              <p className={`text-sm font-semibold ${q.isArabic || hasArabic(q.text) ? 'font-arabic text-xl text-right' : ''}`}>
                {q.text}
              </p>
              {q.image && (
                <button
                  type="button"
                  onClick={() =>
                    openMedia({ src: q.image!, title: `Gambar Soal #${idx + 1}`, subtitle: `${q.mapel} · ${q.type}` })
                  }
                  className="relative inline-block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700"
                >
                  <img src={q.image} alt="Gambar soal" className="w-44 h-28 object-cover" />
                  <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px] inline-flex items-center gap-1">
                    <Maximize2 className="w-3 h-3" /> Full
                  </span>
                </button>
              )}
              {q.options && (
                <div className="grid sm:grid-cols-2 gap-1 text-xs text-slate-600 dark:text-slate-300">
                  {q.options.map((opt, oi) => (
                    <div key={oi}>{String.fromCharCode(65 + oi)}. {opt}</div>
                  ))}
                </div>
              )}
              <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-3">
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">Kunci: {formatQuestionAnswer(q)}</span>
                {q.explanation && <span className="text-slate-500"><strong>Pembahasan:</strong> {q.explanation}</span>}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* TAB 3: PAKET UJIAN */}
      {tab === 'paket' && (
        <div className={`space-y-3 ${previewPkg ? 'no-print' : ''}`}>
          {filteredPackages.map(pkg => (
            <div key={pkg.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#0A6C4F] dark:text-emerald-400">
                  {pkg.classId} · {pkg.mapel} · {pkg.duration} menit
                </div>
                <div className="font-bold text-sm mt-0.5">{pkg.title}</div>
                <div className="text-xs text-slate-500">{pkg.questionIds.length} butir soal terpasang</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid={`preview-pkg-${pkg.id}`}
                  onClick={() => { setPreviewTab('naskah'); setPreviewPkgId(pkg.id); }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E6F4EF] dark:bg-emerald-950/60 text-[#0A6C4F] dark:text-emerald-300 text-xs font-semibold"
                >
                  <Eye className="w-4 h-4" /> Pratinjau & Cetak
                </button>
                <button
                  type="button"
                  onClick={() => exportExamWord(pkg.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
                >
                  <FileDown className="w-4 h-4" /> Ekspor Word
                </button>
                <button
                  type="button"
                  onClick={() => shareExamPkg(pkg)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <Share2 className="w-4 h-4" /> Bagikan
                </button>
                <button
                  type="button"
                  onClick={() => openEditPkg(pkg)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  title="Edit paket ujian"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => updateState(prev => ({ ...prev, examPackages: prev.examPackages.filter(p => p.id !== pkg.id) }))}
                  className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Hapus paket ujian"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Kelola Pengumpulan & Nilai Tugas */}
      <Modal
        open={Boolean(activeSubTask)}
        title={`Pengumpulan & Nilai: ${activeSubTask?.title || ''}`}
        subtitle={activeSubTask ? `${activeSubTask.classId} · ${activeSubTask.mapel} · Batas ${activeSubTask.deadline}` : ''}
        size="lg"
        onClose={() => setSubTaskId(null)}
        footer={
          <button type="button" onClick={() => setSubTaskId(null)} className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold">
            Selesai
          </button>
        }
      >
        {activeSubTask && (() => {
          const students = getStudentsInClass(state, activeSubTask.classId);
          const classAssessments = state.assessments.filter(
            a => a.classId === activeSubTask.classId && a.mapel === activeSubTask.mapel
          );
          return (
            <div className="space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <Link2 className="w-4 h-4" /> Sinkronisasi Otomatis ke Buku Nilai
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeSubTask.linkAssessmentId || ''}
                    onChange={e => setTaskLinkAssessment(activeSubTask.id, e.target.value)}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">-- Tidak dihubungkan --</option>
                    {classAssessments.map(a => (
                      <option key={a.id} value={a.id}>{a.name} ({a.type}, maks {a.maxScore})</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => createAssessmentAndSync(activeSubTask)}
                    className="px-3 py-1.5 rounded-lg bg-[#0A6C4F] text-white font-semibold shrink-0"
                  >
                    + Buat Kolom & Sinkronkan
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800">
                    <tr>
                      <th className="p-2 text-left">Nama Murid</th>
                      <th className="p-2 text-left">Status Pengumpulan</th>
                      <th className="p-2 text-center w-24">Nilai (0–{activeSubTask.maxScore})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {students.map(s => {
                      const sub = activeSubTask.submissions[s.id] || { st: 'Belum' as TaskStatus, score: '' as const };
                      return (
                        <tr key={s.id}>
                          <td className="p-2 font-semibold">{s.name}</td>
                          <td className="p-2">
                            <select
                              value={sub.st}
                              onChange={e => updateTaskSubmission(activeSubTask, s.id, { st: e.target.value as TaskStatus })}
                              className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                            >
                              {TASK_STATUSES.map(st => (
                                <option key={st} value={st}>{st}</option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={activeSubTask.maxScore}
                              value={sub.score}
                              onChange={e => {
                                const raw = e.target.value;
                                const val = raw === '' ? '' : clampScore(raw, activeSubTask.maxScore, 0);
                                updateTaskSubmission(activeSubTask, s.id, { score: val });
                              }}
                              placeholder="-"
                              className="w-20 px-2 py-1 text-center font-mono-num rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal: Add/Edit Task */}
      <Modal
        open={tModal}
        title={editingTask ? 'Edit Tugas' : 'Tambah Tugas Baru'}
        onClose={() => setTModal(false)}
        footer={
          <button type="button" onClick={saveTask} className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold">
            Simpan Tugas
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Kelas</label>
              <select
                value={tForm.classId}
                onChange={e => {
                  const cid = e.target.value;
                  const subs = getSubjectsForClass(state, cid);
                  setTForm({ ...tForm, classId: cid, mapel: subs[0] || tForm.mapel });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {state.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Mata Pelajaran</label>
              <select
                value={tForm.mapel}
                onChange={e => setTForm({ ...tForm, mapel: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {getSubjectsForClass(state, tForm.classId).map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <input
            value={tForm.title}
            onChange={e => setTForm({ ...tForm, title: e.target.value })}
            placeholder="Judul Tugas *"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <div>
            <label className="block font-semibold mb-1">Tautkan ke TP (CP, TP, &amp; ATP) — opsional</label>
            <select
              value={tForm.tpId}
              onChange={e => {
                const tpId = e.target.value;
                const found = (state.tps || []).find(t => t.id === tpId);
                setTForm(f => ({ ...f, tpId, tp: found ? found.desc : f.tp }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">— Tanpa tautan TP —</option>
              {getTpsForMapel(state, tForm.mapel, tForm.classId).map(t => (
                <option key={t.id} value={t.id}>{t.code} — {t.desc.slice(0, 65)}</option>
              ))}
            </select>
          </div>
          <textarea
            value={tForm.instruction}
            onChange={e => setTForm({ ...tForm, instruction: e.target.value })}
            rows={2}
            placeholder="Instruksi pengerjaan..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Batas Pengumpulan</label>
              <input
                type="date"
                value={tForm.deadline}
                onChange={e => setTForm({ ...tForm, deadline: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Skor Maksimal</label>
              <input
                type="number"
                value={tForm.maxScore}
                onChange={e => setTForm({ ...tForm, maxScore: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal: Add/Edit Question */}
      <Modal
        open={qModal}
        title={editingQ ? 'Edit Soal' : 'Tambah Soal ke Bank Soal'}
        size="lg"
        onClose={() => setQModal(false)}
        footer={
          <button type="button" onClick={saveQuestion} className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold">
            Simpan Soal
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              value={qForm.type}
              onChange={e => setQForm({ ...qForm, type: e.target.value as QuestionType })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {Q_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <select
              value={qForm.classId}
              onChange={e => setQForm({ ...qForm, classId: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {state.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={qForm.mapel}
              onChange={e => setQForm({ ...qForm, mapel: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {getSubjectsForClass(state, qForm.classId).map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <select
              value={qForm.level}
              onChange={e => setQForm({ ...qForm, level: e.target.value as QuestionItem['level'] })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="Mudah">Mudah</option>
              <option value="Sedang">Sedang</option>
              <option value="Sukar">Sukar</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Ambil TP / Indikator dari CP, TP, &amp; ATP (opsional)</label>
            <select
              value={qForm.tpId}
              onChange={e => {
                const tpId = e.target.value;
                const found = (state.tps || []).find(t => t.id === tpId);
                setQForm(f => ({ ...f, tpId, tp: found ? found.desc : f.tp }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="">— Tulis TP / Indikator manual —</option>
              {getTpsForMapel(state, qForm.mapel, qForm.classId).map(t => (
                <option key={t.id} value={t.id}>{t.code} — {t.desc.slice(0, 65)}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
            <input
              value={qForm.tp}
              onChange={e => setQForm({ ...qForm, tp: e.target.value })}
              placeholder="TP / Indikator (untuk Kisi-kisi)"
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={1}
                value={qForm.score}
                onChange={e => setQForm({ ...qForm, score: Number(e.target.value) })}
                placeholder="Skor"
                className="w-20 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={qForm.hots}
                  onChange={e => setQForm({ ...qForm, hots: e.target.checked })}
                  className="accent-[#0A6C4F]"
                />
                HOTS
              </label>
            </div>
          </div>
          <textarea
            value={qForm.text}
            onChange={e => setQForm({ ...qForm, text: e.target.value })}
            rows={3}
            placeholder="Tulis pertanyaan (mendukung teks Arab otomatis RTL)..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          {(qForm.type === 'PG' || qForm.type === 'PGK') && (
            <div className="grid grid-cols-2 gap-2">
              {qForm.options.map((opt, idx) => (
                <input
                  key={idx}
                  value={opt}
                  onChange={e => {
                    const next = [...qForm.options];
                    next[idx] = e.target.value;
                    setQForm({ ...qForm, options: next });
                  }}
                  placeholder={`Opsi ${String.fromCharCode(65 + idx)}`}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <input
              value={qForm.answer}
              onChange={e => setQForm({ ...qForm, answer: e.target.value })}
              placeholder="Kunci jawaban (mis. A atau A,C)"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              value={qForm.explanation}
              onChange={e => setQForm({ ...qForm, explanation: e.target.value })}
              placeholder="Pembahasan singkat"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold">
            <ImageIcon className="w-4 h-4 text-[#0A6C4F]" /> Lampirkan Gambar Soal
            <input type="file" accept="image/*" className="hidden" onChange={handleQuestionImage} />
          </label>
        </div>
      </Modal>

      {/* Modal: Create / Edit Exam Package */}
      <Modal
        open={pkgModal}
        title={editingPkg ? 'Edit Paket Ujian' : 'Buat Paket Ujian Baru'}
        size="lg"
        onClose={() => setPkgModal(false)}
        footer={
          <button type="button" onClick={savePkg} className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold">
            Simpan Paket ({pkgForm.questionIds.length} Soal)
          </button>
        }
      >
        <div className="space-y-3 text-xs">
          <input
            value={pkgForm.title}
            onChange={e => setPkgForm({ ...pkgForm, title: e.target.value })}
            placeholder="Judul Paket Ujian (mis. PTS Matematika Kelas 4A) *"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              value={pkgForm.classId}
              onChange={e => setPkgForm({ ...pkgForm, classId: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {state.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={pkgForm.mapel}
              onChange={e => setPkgForm({ ...pkgForm, mapel: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {getSubjectsForClass(state, pkgForm.classId).map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <input
              type="number"
              min={10}
              value={pkgForm.duration}
              onChange={e => setPkgForm({ ...pkgForm, duration: Number(e.target.value) })}
              placeholder="Durasi (menit)"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
            />
          </div>
          <textarea
            value={pkgForm.instructions}
            onChange={e => setPkgForm({ ...pkgForm, instructions: e.target.value })}
            rows={2}
            placeholder="Petunjuk pengerjaan ujian..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
          />
          <div className="space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <CheckSquare className="w-4 h-4 text-[#0A6C4F]" /> Pilih Butir Soal dari Bank Soal ({pkgForm.questionIds.length} dipilih)
            </div>
            <div className="max-h-56 overflow-y-auto thin-scroll border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {state.questions.map(q => {
                const checked = pkgForm.questionIds.includes(q.id);
                return (
                  <label key={q.id} className="flex items-start gap-2.5 p-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePkgQuestion(q.id)}
                      className="mt-0.5 accent-[#0A6C4F]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[11px] text-[#0A6C4F] dark:text-emerald-400">
                        {q.type} · {q.classId} · {q.mapel} · {q.level} · Skor {q.score}
                      </div>
                      <div className="truncate">{q.text}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal: Exam Package Preview & Print (4 Tabs) */}
      <Modal
        open={Boolean(previewPkg)}
        title={previewPkg?.title || ''}
        subtitle={previewPkg ? `Kelas ${previewPkg.classId} · ${previewPkg.mapel} · ${previewPkg.duration} menit · ${previewQuestions.length} soal` : ''}
        size="xl"
        onClose={() => setPreviewPkgId(null)}
        footer={
          <>
            {previewPkg && (
              <button
                type="button"
                onClick={() => exportExamWord(previewPkg.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                <FileDown className="w-4 h-4" /> Ekspor Word (.doc)
              </button>
            )}
            <button
              type="button"
              onClick={printPreviewExam}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
            >
              <Printer className="w-4 h-4" /> Cetak A4
            </button>
          </>
        }
      >
        {previewPkg && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {[
                { id: 'naskah', label: 'Naskah Murid' },
                { id: 'kunci', label: 'Kunci Guru' },
                { id: 'kisi', label: 'Kisi-kisi' },
                { id: 'kartu', label: 'Kartu Soal' }
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`preview-tab-${t.id}`}
                  onClick={() => setPreviewTab(t.id as typeof previewTab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    previewTab === t.id ? 'bg-[#0A6C4F] text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {renderPreviewContent(previewPkg, previewQuestions, previewTab)}
          </div>
        )}
      </Modal>
    </div>
  );
}

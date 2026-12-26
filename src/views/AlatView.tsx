import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  Clock,
  Copy,
  Delete,
  Dices,
  Hash,
  PieChart,
  Play,
  Pause,
  RotateCcw,
  Ruler,
  Share2,
  Shuffle,
  Sigma,
  Timer,
  Trophy,
  Users,
  Volume2,
  Disc
} from 'lucide-react';
import {
  buildSnakeDraftGroups,
  computeFinalScore,
  convertUnitValue,
  evaluateScientificExpr,
  gcdTwo,
  getClassesForSchool,
  getSchoolForClass,
  getStudentsInClass,
  lcmTwo,
  type UnitCategory
} from '../domain/calculations';
import { formatIndonesianClockPhrase, playBell } from '../utils/core';
import { ViewProps } from './viewTypes';

type ToolId =
  | 'saintifik'
  | 'konverter'
  | 'kpkfpb'
  | 'acak'
  | 'kelompok'
  | 'timer'
  | 'kalk'
  | 'pecahan'
  | 'roda'
  | 'skor'
  | 'jam'
  | 'dadu'
  | 'suara';

const UNIT_OPTIONS: Record<UnitCategory, { label: string; units: string[] }> = {
  panjang: { label: 'Panjang', units: ['km', 'hm', 'dam', 'm', 'dm', 'cm', 'mm', 'mi', 'ft', 'in'] },
  massa: { label: 'Massa / Berat', units: ['ton', 'kw', 'kg', 'hg', 'dag', 'g', 'mg', 'lb', 'oz'] },
  suhu: { label: 'Suhu', units: ['C', 'F', 'K', 'R'] },
  waktu: { label: 'Waktu', units: ['hari', 'jam', 'mnt', 'dtk', 'ms'] },
  luas: { label: 'Luas', units: ['km²', 'ha', 'are', 'm²', 'dm²', 'cm²', 'mm²'] },
  volume: { label: 'Volume', units: ['m³', 'kL', 'L', 'dL', 'cL', 'mL', 'cm³'] },
  data: { label: 'Data Digital', units: ['TB', 'GB', 'MB', 'KB', 'B'] }
};

function primeFactorization(n: number): string {
  let num = Math.abs(Math.round(n));
  if (num < 2) return String(num);
  const factors: Map<number, number> = new Map();
  let d = 2;
  while (d * d <= num) {
    while (num % d === 0) {
      factors.set(d, (factors.get(d) || 0) + 1);
      num /= d;
    }
    d += d === 2 ? 1 : 2;
  }
  if (num > 1) factors.set(num, (factors.get(num) || 0) + 1);
  return Array.from(factors.entries())
    .map(([p, e]) => (e > 1 ? `${p}^${e}` : `${p}`))
    .join(' × ');
}

const TOOLS: { id: ToolId; label: string; icon: typeof Shuffle; tag: string }[] = [
  { id: 'saintifik', label: 'Kalkulator Ilmiah', icon: Sigma, tag: 'Baru' },
  { id: 'konverter', label: 'Konverter Satuan', icon: Ruler, tag: 'Baru' },
  { id: 'kpkfpb', label: 'KPK & FPB', icon: Hash, tag: 'Baru' },
  { id: 'pecahan', label: 'Simulasi Pecahan', icon: PieChart, tag: 'Mat' },
  { id: 'acak', label: 'Acak Murid', icon: Shuffle, tag: 'Kelas' },
  { id: 'kelompok', label: 'Kelompok', icon: Users, tag: 'Kelas' },
  { id: 'roda', label: 'Roda Putar', icon: Disc, tag: 'Kelas' },
  { id: 'skor', label: 'Papan Skor', icon: Trophy, tag: 'Kelas' },
  { id: 'timer', label: 'Timer Kelas', icon: Timer, tag: 'Kelas' },
  { id: 'kalk', label: 'Konversi Nilai', icon: Calculator, tag: 'Guru' },
  { id: 'jam', label: 'Simulasi Jam', icon: Clock, tag: 'Mat' },
  { id: 'dadu', label: 'Dadu & Koin', icon: Dices, tag: 'Mat' },
  { id: 'suara', label: 'Stopwatch & Suara', icon: Volume2, tag: 'Kelas' }
];

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

/**
 * AlatView:
 * 13 interactive offline-ready classroom tools & simulations including
 * Scientific Calculator, Unit Converter, and KPK/FPB Prime Factorization.
 */
export function AlatView({ state, toast, openShare }: ViewProps) {
  const [tool, setTool] = useState<ToolId>('saintifik');
  const classes = getClassesForSchool(state, state.activeSchoolId);
  const activeClassId = classes.some(c => c.id === state.activeClassId)
    ? state.activeClassId
    : classes[0]?.id || state.classes[0]?.id;
  const students = useMemo(() => getStudentsInClass(state, activeClassId), [state, activeClassId]);

  // 1. Acak Murid
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [lastPicked, setLastPicked] = useState<string>('');

  // 2. Pembagi Kelompok
  const [groupCount, setGroupCount] = useState(2);
  const [groups, setGroups] = useState<string[][]>([]);
  const [swapPick, setSwapPick] = useState<{ gi: number; ni: number } | null>(null);

  // 3. Timer Kelas (background-safe timestamp)
  const [timerSec, setTimerSec] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerEndRef = useRef<number | null>(null);

  // 4. Konversi Nilai
  const [kCorrect, setKCorrect] = useState(18);
  const [kTotal, setKTotal] = useState(25);
  const [kMin, setKMin] = useState(0);
  const [kMax, setKMax] = useState(100);

  // 5. Simulasi Pecahan Interaktif
  const [n1, setN1] = useState(1);
  const [d1, setD1] = useState(2);
  const [n2, setN2] = useState(1);
  const [d2, setD2] = useState(4);

  // 6. Roda Putar (Spin Wheel)
  const [wheelCustom, setWheelCustom] = useState('');
  const [wheelAngle, setWheelAngle] = useState(0);
  const [wheelWinner, setWheelWinner] = useState('');
  const [spinning, setSpinning] = useState(false);

  // 7. Papan Skor Kelompok
  const [teams, setTeams] = useState([
    { name: 'Kelompok A', score: 0 },
    { name: 'Kelompok B', score: 0 },
    { name: 'Kelompok C', score: 0 },
    { name: 'Kelompok D', score: 0 }
  ]);

  // 8. Simulasi Jam Analog
  const [clockH, setClockH] = useState(7);
  const [clockM, setClockM] = useState(30);

  // 9. Dadu & Koin Probabilitas
  const [diceVal, setDiceVal] = useState(1);
  const [diceCounts, setDiceCounts] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [coinSide, setCoinSide] = useState<'Angka' | 'Gambar'>('Angka');
  const [coinCounts, setCoinCounts] = useState({ Angka: 0, Gambar: 0 });

  // 10. Stopwatch & Lampu Suara Kelas
  const [swMs, setSwMs] = useState(0);
  const [swRun, setSwRun] = useState(false);
  const [swLaps, setSwLaps] = useState<number[]>([]);
  const [noiseMode, setNoiseMode] = useState<'tenang' | 'diskusi' | 'fokus'>('tenang');

  // 11. Kalkulator Ilmiah (Scientific Calculator)
  const [sciExpr, setSciExpr] = useState('sin(30)+2^3');
  const [sciMode, setSciMode] = useState<'DEG' | 'RAD'>('DEG');
  const [sciResult, setSciResult] = useState<string>('8.5');
  const [sciError, setSciError] = useState<string>('');
  const [sciHistory, setSciHistory] = useState<{ expr: string; res: string; mode: 'DEG' | 'RAD' }[]>([]);

  const handleSciEval = (exprOverride?: string) => {
    const target = (exprOverride ?? sciExpr).trim();
    if (!target) return;
    try {
      const val = evaluateScientificExpr(target, sciMode);
      const formatted = String(val);
      setSciResult(formatted);
      setSciError('');
      setSciHistory(h => [{ expr: target, res: formatted, mode: sciMode }, ...h].slice(0, 8));
    } catch (err) {
      setSciError(err instanceof Error ? err.message : 'Ekspresi tidak valid');
    }
  };

  // 12. Konverter Satuan
  const [unitCat, setUnitCat] = useState<UnitCategory>('panjang');
  const [unitVal, setUnitVal] = useState<string>('1');
  const [unitFrom, setUnitFrom] = useState<string>('km');
  const [unitTo, setUnitTo] = useState<string>('m');
  const convertedNum = useMemo(
    () => convertUnitValue(unitCat, Number(unitVal) || 0, unitFrom, unitTo),
    [unitCat, unitVal, unitFrom, unitTo]
  );

  // 13. Kalkulator KPK & FPB
  const [kpkA, setKpkA] = useState('12');
  const [kpkB, setKpkB] = useState('18');
  const [kpkC, setKpkC] = useState('');
  const kpkResult = useMemo(() => {
    const nums = [kpkA, kpkB, kpkC]
      .map(s => Math.abs(Math.round(Number(s))))
      .filter(n => Number.isFinite(n) && n > 0);
    if (nums.length < 2) return null;
    const fpb = nums.reduce((acc, v) => gcdTwo(acc, v));
    const kpk = nums.reduce((acc, v) => lcmTwo(acc, v));
    return { nums, fpb, kpk };
  }, [kpkA, kpkB, kpkC]);

  // Timer effect
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      if (!timerEndRef.current) return;
      const remain = Math.max(0, Math.round((timerEndRef.current - Date.now()) / 1000));
      setTimerSec(remain);
      if (remain <= 0) {
        setTimerRunning(false);
        timerEndRef.current = null;
        playBell('bell');
        toast('Waktu habis! Bel kelas berbunyi.');
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [timerRunning, toast]);

  // Stopwatch effect
  useEffect(() => {
    if (!swRun) return;
    const start = Date.now() - swMs;
    const id = window.setInterval(() => setSwMs(Date.now() - start), 50);
    return () => window.clearInterval(id);
  }, [swRun]);

  // Acak murid handler
  const pickRandomStudent = () => {
    const pool = students.filter(s => !pickedIds.includes(s.id));
    if (pool.length === 0) {
      toast('Semua murid sudah terpilih! Mereset putaran...', 'info');
      setPickedIds([]);
      return;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setPickedIds(prev => [...prev, chosen.id]);
    setLastPicked(chosen.name);
    playBell('win');
  };

  // Generate groups balanced by gender
  const makeBalancedGroups = () => {
    const k = Math.max(2, Math.min(groupCount, Math.max(2, students.length)));
    const males = students.filter(s => s.gender === 'L').sort(() => Math.random() - 0.5);
    const females = students.filter(s => s.gender === 'P').sort(() => Math.random() - 0.5);
    const ordered = [...males, ...females];
    const buckets: string[][] = Array.from({ length: k }, () => []);
    ordered.forEach((s, i) => buckets[i % k].push(s.name));
    setSwapPick(null);
    setGroups(buckets);
  };

  // Generate groups balanced by final score (snake-draft)
  const makeSnakeDraftGroups = () => {
    const scored = students.map(s => ({
      name: s.name,
      score: computeFinalScore(state, s.id, activeClassId, state.activeMapel) ?? 0
    }));
    setSwapPick(null);
    setGroups(buildSnakeDraftGroups(scored, groupCount));
    toast(`Kelompok disusun seimbang berdasarkan nilai ${state.activeMapel}`);
  };

  const handleMemberSwap = (gi: number, ni: number) => {
    if (!swapPick) {
      setSwapPick({ gi, ni });
      return;
    }
    if (swapPick.gi === gi && swapPick.ni === ni) {
      setSwapPick(null);
      return;
    }
    const next = groups.map(g => [...g]);
    const a = next[swapPick.gi][swapPick.ni];
    const b = next[gi][ni];
    next[swapPick.gi][swapPick.ni] = b;
    next[gi][ni] = a;
    setGroups(next);
    setSwapPick(null);
    toast(`${a} ditukar dengan ${b}`);
  };

  // Spin Wheel items
  const wheelItems = useMemo(() => {
    const custom = wheelCustom.split(/\n|,/).map(x => x.trim()).filter(Boolean);
    if (custom.length >= 2) return custom.slice(0, 12);
    return students.slice(0, 12).map(s => s.name.split(' ')[0]);
  }, [wheelCustom, students]);

  const spinWheel = () => {
    if (spinning || wheelItems.length < 2) return;
    setSpinning(true);
    const extra = 360 * 5 + Math.floor(Math.random() * 360);
    const nextAngle = wheelAngle + extra;
    setWheelAngle(nextAngle);
    setTimeout(() => {
      const normalized = ((360 - (nextAngle % 360)) + 360) % 360;
      const idx = Math.floor((normalized / 360) * wheelItems.length) % wheelItems.length;
      setWheelWinner(wheelItems[idx]);
      setSpinning(false);
      playBell('win');
    }, 1800);
  };

  // Fraction math
  const fSumNum = n1 * d2 + n2 * d1;
  const fSumDen = d1 * d2;
  const fGcd = gcd(fSumNum, fSumDen);
  const fSimpNum = fSumNum / fGcd;
  const fSimpDen = fSumDen / fGcd;
  const v1 = n1 / d1;
  const v2 = n2 / d2;

  // Grade calculator
  const calcScaled = useMemo(() => {
    if (kTotal <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, kCorrect / kTotal));
    return Math.round((kMin + ratio * (kMax - kMin)) * 100) / 100;
  }, [kCorrect, kTotal, kMin, kMax]);

  const wheelColors = ['#0A6C4F', '#C9A227', '#0284C7', '#7C3AED', '#DC2626', '#0D9488'];

  return (
    <div className="space-y-4">
      {/* Tool Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {TOOLS.map(t => {
          const Icon = t.icon;
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-testid={`tool-${t.id}`}
              onClick={() => setTool(t.id)}
              className={`p-2.5 rounded-2xl border text-left flex items-center gap-2 transition-all ${
                active
                  ? 'bg-[#0A6C4F] text-white border-[#0A6C4F] shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-[#0A6C4F]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{t.label}</div>
                <div className={`text-[10px] ${active ? 'text-emerald-100' : 'text-slate-400'}`}>{t.tag}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Stage */}
      <section className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {/* 1. Acak Murid */}
        {tool === 'acak' && (
          <div className="text-center space-y-4 py-4">
            <div className="text-xs text-slate-500">
              Kelas {activeClassId} · Tersisa {students.length - pickedIds.length} dari {students.length} murid
            </div>
            <div className="py-8 px-4 rounded-2xl bg-[#E6F4EF]/70 dark:bg-emerald-950/40 border border-[#0A6C4F]/20 text-2xl sm:text-3xl font-extrabold text-[#0A6C4F] dark:text-emerald-300">
              {lastPicked || 'Klik Acak Sekarang'}
            </div>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={pickRandomStudent}
                className="px-5 py-2.5 rounded-xl bg-[#0A6C4F] text-white font-semibold text-sm inline-flex items-center gap-2"
              >
                <Shuffle className="w-4 h-4" /> Acak Murid
              </button>
              <button
                type="button"
                onClick={() => { setPickedIds([]); setLastPicked(''); }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {/* 2. Pembagi Kelompok */}
        {tool === 'kelompok' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <label className="font-semibold">Jumlah Kelompok:</label>
              <input
                type="number"
                min={2}
                max={10}
                value={groupCount}
                onChange={e => setGroupCount(Number(e.target.value))}
                className="w-20 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num"
              />
              <button
                type="button"
                onClick={makeBalancedGroups}
                className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white font-semibold"
              >
                Acak Seimbang (L/P)
              </button>
              <button
                type="button"
                data-testid="btn-snake-draft"
                onClick={makeSnakeDraftGroups}
                className="px-4 py-2 rounded-xl bg-[#C9A227] text-slate-950 font-bold"
              >
                Berdasarkan Nilai (Snake-Draft)
              </button>
            </div>
            {groups.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <div className="flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#0A6C4F]" />
                  {swapPick
                    ? `Dipilih: ${groups[swapPick.gi]?.[swapPick.ni]}. Ketuk nama murid lain untuk menukar posisi.`
                    : 'Ketuk 2 nama murid untuk menukar anggota kelompok secara manual.'}
                </div>
                <button
                  type="button"
                  data-testid="alat-share-groups-wa"
                  onClick={() => {
                    const sch = getSchoolForClass(state, activeClassId);
                    const clsName = state.classes.find(c => c.id === activeClassId)?.name || activeClassId;
                    openShare({
                      title: 'Pembagian Kelompok Belajar',
                      subtitle: `${clsName} · ${groups.length} kelompok`,
                      school: sch,
                      profile: state.profile,
                      meta: [
                        { label: 'Kelas', value: clsName },
                        { label: 'Jumlah Kelompok', value: String(groups.length) }
                      ],
                      columns: ['Kelompok', 'Jumlah', 'Daftar Anggota'],
                      rows: groups.map((g, i) => [`Kelompok ${i + 1}`, g.length, g.join(', ')]),
                      fileBaseName: `kelompok-${activeClassId}`,
                      whatsappIntro: `Berikut pembagian ${groups.length} kelompok belajar kelas ${clsName}.`,
                      includeSignatures: false
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                >
                  <Share2 className="w-3.5 h-3.5" /> Bagikan
                </button>
              </div>
            )}
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
              {groups.map((grp, i) => (
                <div key={i} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <div className="font-bold text-xs text-[#0A6C4F] dark:text-emerald-400 mb-2">
                    Kelompok {i + 1} ({grp.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.map((name, ni) => {
                      const selected = swapPick?.gi === i && swapPick?.ni === ni;
                      return (
                        <button
                          key={ni}
                          type="button"
                          data-testid={`grp-member-${i}-${ni}`}
                          onClick={() => handleMemberSwap(i, ni)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition-all ${
                            selected
                              ? 'bg-[#0A6C4F] text-white border-[#0A6C4F] shadow-sm'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-[#0A6C4F]'
                          }`}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. Timer Kelas */}
        {tool === 'timer' && (
          <div className="text-center space-y-4 py-4">
            <div className="text-5xl sm:text-6xl font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-400">
              {String(Math.floor(timerSec / 60)).padStart(2, '0')}:{String(timerSec % 60).padStart(2, '0')}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {[60, 180, 300, 600, 900].map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => { setTimerRunning(false); setTimerSec(s); }}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  {s / 60} mnt
                </button>
              ))}
            </div>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (timerRunning) {
                    setTimerRunning(false);
                  } else {
                    timerEndRef.current = Date.now() + timerSec * 1000;
                    setTimerRunning(true);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-[#0A6C4F] text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {timerRunning ? 'Jeda' : 'Mulai'}
              </button>
              <button
                type="button"
                onClick={() => { setTimerRunning(false); setTimerSec(300); }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
            </div>
          </div>
        )}

        {/* 4. Konversi Nilai */}
        {tool === 'kalk' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Jumlah Benar</label>
                <input type="number" value={kCorrect} onChange={e => setKCorrect(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Total Soal</label>
                <input type="number" value={kTotal} onChange={e => setKTotal(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nilai Minimum</label>
                <input type="number" value={kMin} onChange={e => setKMin(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nilai Maksimum</label>
                <input type="number" value={kMax} onChange={e => setKMax(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num" />
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[#E6F4EF] dark:bg-emerald-950/40 text-center">
              <div className="text-xs text-slate-600 dark:text-slate-300">Hasil Konversi Nilai</div>
              <div className="text-4xl font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-300 mt-1">{calcScaled}</div>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 text-[11px] font-mono-num">
              {Array.from({ length: Math.min(kTotal || 1, 20) }, (_, i) => {
                const c = i + 1;
                const sc = Math.round((kMin + (c / Math.max(1, kTotal)) * (kMax - kMin)) * 10) / 10;
                return (
                  <div key={c} className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-center border border-slate-200 dark:border-slate-700">
                    <div className="text-slate-400">{c}/{kTotal}</div>
                    <div className="font-bold">{sc}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. NEW: Simulasi Pecahan Interaktif */}
        {tool === 'pecahan' && (
          <div className="grid lg:grid-cols-2 gap-6 items-center">
            <div className="flex flex-col items-center gap-4">
              <div className="flex items-center gap-4 sm:gap-6">
                <FractionCircle num={n1} den={d1} color="#0A6C4F" label="Pecahan A" />
                <span className="text-2xl font-extrabold text-slate-400">+</span>
                <FractionCircle num={n2} den={d2} color="#C9A227" label="Pecahan B" />
              </div>
              <div className="w-full p-3.5 rounded-2xl bg-[#E6F4EF]/70 dark:bg-emerald-950/40 text-center text-sm space-y-1">
                <div className="font-bold text-[#0A6C4F] dark:text-emerald-300 font-mono-num text-lg">
                  {n1}/{d1} + {n2}/{d2} = {fSumNum}/{fSumDen} = {fSimpNum}/{fSimpDen} ({((fSimpNum / fSimpDen) * 100).toFixed(1)}%)
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  Perbandingan: <strong>{n1}/{d1} {v1 > v2 ? '>' : v1 < v2 ? '<' : '='} {n2}/{d2}</strong>{' '}
                  ({v1.toFixed(2)} vs {v2.toFixed(2)})
                </div>
              </div>
            </div>
            <div className="space-y-4 text-xs">
              <SliderControl label="Pembilang A" value={n1} min={0} max={d1} unit="" onChange={setN1} />
              <SliderControl label="Penyebut A" value={d1} min={2} max={12} unit="bagian" onChange={v => { setD1(v); if (n1 > v) setN1(v); }} />
              <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-4">
                <SliderControl label="Pembilang B" value={n2} min={0} max={d2} unit="" onChange={setN2} />
                <SliderControl label="Penyebut B" value={d2} min={2} max={12} unit="bagian" onChange={v => { setD2(v); if (n2 > v) setN2(v); }} />
              </div>
            </div>
          </div>
        )}

        {/* 6. NEW: Roda Putar / Spin Wheel */}
        {tool === 'roda' && (
          <div className="grid md:grid-cols-2 gap-6 items-center">
            <div className="flex flex-col items-center gap-3">
              <div className="relative w-64 h-64 flex items-center justify-center">
                <div className="absolute -top-2 z-10 w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-rose-600" />
                <svg
                  viewBox="0 0 200 200"
                  className="w-64 h-64 drop-shadow-md transition-transform duration-[1800ms] ease-out"
                  style={{ transform: `rotate(${wheelAngle}deg)` }}
                >
                  {wheelItems.map((item, i) => {
                    const count = wheelItems.length;
                    const a0 = (i / count) * 2 * Math.PI - Math.PI / 2;
                    const a1 = ((i + 1) / count) * 2 * Math.PI - Math.PI / 2;
                    const x0 = 100 + 95 * Math.cos(a0);
                    const y0 = 100 + 95 * Math.sin(a0);
                    const x1 = 100 + 95 * Math.cos(a1);
                    const y1 = 100 + 95 * Math.sin(a1);
                    const mid = (a0 + a1) / 2;
                    const tx = 100 + 58 * Math.cos(mid);
                    const ty = 100 + 58 * Math.sin(mid);
                    return (
                      <g key={i}>
                        <path
                          d={`M100,100 L${x0},${y0} A95,95 0 0,1 ${x1},${y1} Z`}
                          fill={wheelColors[i % wheelColors.length]}
                          stroke="#fff"
                          strokeWidth="1.5"
                        />
                        <text
                          x={tx}
                          y={ty}
                          fill="#fff"
                          fontSize={count > 8 ? '8' : '10'}
                          fontWeight="700"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${(mid * 180) / Math.PI}, ${tx}, ${ty})`}
                        >
                          {item.slice(0, 9)}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="100" cy="100" r="14" fill="#fff" />
                </svg>
              </div>
              {wheelWinner && (
                <div className="px-4 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-bold text-sm">
                  Terpilih: {wheelWinner}
                </div>
              )}
              <button
                type="button"
                onClick={spinWheel}
                disabled={spinning}
                className="px-5 py-2.5 rounded-xl bg-[#0A6C4F] text-white font-semibold text-sm disabled:opacity-60"
              >
                {spinning ? 'Memutar...' : 'Putar Roda'}
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <label className="block font-bold">Daftar Nama / Topik (opsional, pisahkan koma/baris)</label>
              <textarea
                value={wheelCustom}
                onChange={e => setWheelCustom(e.target.value)}
                rows={6}
                placeholder="Kosongkan untuk otomatis memakai nama murid kelas aktif..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <div className="text-slate-500">Menampilkan {wheelItems.length} potongan roda.</div>
            </div>
          </div>
        )}

        {/* 7. NEW: Papan Skor Kelompok */}
        {tool === 'skor' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {teams.map((tm, i) => {
                const max = Math.max(...teams.map(t => t.score));
                const isLead = max > 0 && tm.score === max;
                return (
                  <div
                    key={i}
                    className={`p-4 rounded-2xl border text-center space-y-2 ${
                      isLead
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-[#C9A227]'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      value={tm.name}
                      onChange={e => {
                        const next = [...teams];
                        next[i] = { ...next[i], name: e.target.value };
                        setTeams(next);
                      }}
                      className="w-full text-center font-bold text-xs bg-transparent focus:outline-none"
                    />
                    <div className="text-4xl font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-300">
                      {tm.score}
                    </div>
                    <div className="flex justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...teams];
                          next[i] = { ...next[i], score: next[i].score - 1 };
                          setTeams(next);
                        }}
                        className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 font-bold"
                      >
                        −1
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...teams];
                          next[i] = { ...next[i], score: next[i].score + 1 };
                          setTeams(next);
                          playBell('tick');
                        }}
                        className="w-9 h-9 rounded-xl bg-[#0A6C4F] text-white font-bold"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...teams];
                          next[i] = { ...next[i], score: next[i].score + 5 };
                          setTeams(next);
                          playBell('win');
                        }}
                        className="w-9 h-9 rounded-xl bg-[#C9A227] text-slate-950 font-bold"
                      >
                        +5
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setTeams(teams.map(t => ({ ...t, score: 0 })))}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Reset Skor
              </button>
            </div>
          </div>
        )}

        {/* 8. NEW: Simulasi Jam Analog & Waktu */}
        {tool === 'jam' && (
          <div className="grid md:grid-cols-2 gap-6 items-center">
            <div className="flex flex-col items-center gap-3">
              <svg viewBox="0 0 200 200" className="w-56 h-56">
                <circle cx="100" cy="100" r="92" fill="#ffffff" stroke="#0A6C4F" strokeWidth="6" />
                {Array.from({ length: 12 }, (_, i) => {
                  const ang = ((i + 1) / 12) * 2 * Math.PI - Math.PI / 2;
                  return (
                    <text
                      key={i}
                      x={100 + 74 * Math.cos(ang)}
                      y={100 + 74 * Math.sin(ang)}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize="14"
                      fontWeight="700"
                      fill="#0f172a"
                    >
                      {i + 1}
                    </text>
                  );
                })}
                {/* Hour hand */}
                <line
                  x1="100"
                  y1="100"
                  x2={100 + 46 * Math.cos(((clockH % 12 + clockM / 60) / 12) * 2 * Math.PI - Math.PI / 2)}
                  y2={100 + 46 * Math.sin(((clockH % 12 + clockM / 60) / 12) * 2 * Math.PI - Math.PI / 2)}
                  stroke="#0A6C4F"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                {/* Minute hand */}
                <line
                  x1="100"
                  y1="100"
                  x2={100 + 68 * Math.cos((clockM / 60) * 2 * Math.PI - Math.PI / 2)}
                  y2={100 + 68 * Math.sin((clockM / 60) * 2 * Math.PI - Math.PI / 2)}
                  stroke="#C9A227"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <circle cx="100" cy="100" r="5" fill="#0f172a" />
              </svg>
              <div className="text-3xl font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-400">
                {String(clockH).padStart(2, '0')}:{String(clockM).padStart(2, '0')}
              </div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 text-center">
                {formatIndonesianClockPhrase(clockH, clockM)}
              </div>
            </div>
            <div className="space-y-4 text-xs">
              <SliderControl label="Jam (24 Jam)" value={clockH} min={0} max={23} unit="jam" onChange={setClockH} />
              <SliderControl label="Menit" value={clockM} min={0} max={59} unit="mnt" onChange={setClockM} />
              <div className="flex flex-wrap gap-2 pt-2">
                {[
                  { label: 'Subuh 04:45', h: 4, m: 45 },
                  { label: 'Masuk 07:30', h: 7, m: 30 },
                  { label: 'Dzuhur 12:00', h: 12, m: 0 },
                  { label: 'Ashar 15:15', h: 15, m: 15 }
                ].map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => { setClockH(p.h); setClockM(p.m); }}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 9. NEW: Dadu & Koin Probabilitas */}
        {tool === 'dadu' && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 space-y-3 text-center">
              <div className="text-xs font-bold text-slate-500">Simulasi Dadu (1–6)</div>
              <div className="w-20 h-20 mx-auto rounded-2xl bg-white dark:bg-slate-900 border-2 border-[#0A6C4F] flex items-center justify-center text-4xl font-extrabold font-mono-num text-[#0A6C4F]">
                {diceVal}
              </div>
              <button
                type="button"
                onClick={() => {
                  const v = Math.floor(Math.random() * 6) + 1;
                  setDiceVal(v);
                  setDiceCounts(c => c.map((x, i) => (i === v - 1 ? x + 1 : x)));
                  playBell('tick');
                }}
                className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
              >
                Lempar Dadu
              </button>
              <div className="grid grid-cols-6 gap-1 pt-2 items-end h-20">
                {diceCounts.map((cnt, i) => {
                  const max = Math.max(1, ...diceCounts);
                  return (
                    <div key={i} className="flex flex-col items-center gap-1">
                      <div
                        className="w-full bg-[#0A6C4F]/80 rounded-t"
                        style={{ height: `${Math.max(4, (cnt / max) * 48)}px` }}
                      />
                      <span className="text-[10px] font-mono-num">{i + 1}: {cnt}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 space-y-3 text-center">
              <div className="text-xs font-bold text-slate-500">Simulasi Koin (Peluang 50/50)</div>
              <div className="w-20 h-20 mx-auto rounded-full bg-[#FBF6E3] border-4 border-[#C9A227] flex items-center justify-center text-sm font-extrabold text-amber-900">
                {coinSide}
              </div>
              <button
                type="button"
                onClick={() => {
                  const s = Math.random() < 0.5 ? 'Angka' : 'Gambar';
                  setCoinSide(s);
                  setCoinCounts(c => ({ ...c, [s]: c[s] + 1 }));
                  playBell('tick');
                }}
                className="px-4 py-2 rounded-xl bg-[#C9A227] text-slate-950 text-xs font-semibold"
              >
                Lempar Koin
              </button>
              <div className="flex justify-center gap-6 text-xs font-mono-num pt-2">
                <span>Angka: <strong>{coinCounts.Angka}</strong></span>
                <span>Gambar: <strong>{coinCounts.Gambar}</strong></span>
              </div>
            </div>
          </div>
        )}

        {/* 10. NEW: Stopwatch & Lampu Suara Kelas */}
        {tool === 'suara' && (
          <div className="grid md:grid-cols-2 gap-6 items-start">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 text-center space-y-3">
              <div className="text-xs font-bold text-slate-500">Stopwatch Praktik / Olahraga</div>
              <div className="text-4xl font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-400">
                {(swMs / 1000).toFixed(2)}s
              </div>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSwRun(r => !r)}
                  className="px-4 py-2 rounded-xl bg-[#0A6C4F] text-white text-xs font-semibold"
                >
                  {swRun ? 'Stop' : 'Mulai'}
                </button>
                <button
                  type="button"
                  onClick={() => setSwLaps(l => [swMs, ...l].slice(0, 6))}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Lap
                </button>
                <button
                  type="button"
                  onClick={() => { setSwRun(false); setSwMs(0); setSwLaps([]); }}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Reset
                </button>
              </div>
              {swLaps.length > 0 && (
                <div className="text-xs font-mono-num space-y-1 pt-2 border-t border-slate-200 dark:border-slate-700">
                  {swLaps.map((lap, i) => (
                    <div key={i}>Lap #{swLaps.length - i}: {(lap / 1000).toFixed(2)} detik</div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 space-y-3">
              <div className="text-xs font-bold text-slate-500 text-center">Pemandu Suara Kelas (Lampu Indikator)</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'tenang', label: 'Hening', desc: 'Ujian / Membaca', color: 'bg-emerald-600 text-white' },
                  { id: 'diskusi', label: 'Diskusi', desc: 'Kerja Kelompok', color: 'bg-amber-500 text-white' },
                  { id: 'fokus', label: 'Diam!', desc: 'Dengarkan Guru', color: 'bg-rose-600 text-white' }
                ].map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => { setNoiseMode(m.id as typeof noiseMode); playBell('bell'); }}
                    className={`p-3 rounded-2xl text-center transition-all border ${
                      noiseMode === m.id
                        ? `${m.color} border-transparent scale-[1.03] shadow-md`
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="font-bold text-xs">{m.label}</div>
                    <div className={`text-[10px] mt-0.5 ${noiseMode === m.id ? 'opacity-90' : 'text-slate-500'}`}>
                      {m.desc}
                    </div>
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-slate-500 text-center">
                Bekerja 100% offline tanpa izin mikrofon. Ketuk mode untuk bunyi bel pengingat kelas.
              </div>
            </div>
          </div>
        )}

        {/* 11. NEW: Kalkulator Ilmiah (Scientific Calculator) */}
        {tool === 'saintifik' && (
          <div className="grid lg:grid-cols-5 gap-5 items-start">
            <div className="lg:col-span-3 space-y-3">
              <div className="p-4 rounded-2xl bg-slate-950 text-white border border-slate-800 space-y-2 shadow-inner">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="inline-flex rounded-lg bg-slate-800 p-0.5">
                    {(['DEG', 'RAD'] as const).map(m => (
                      <button
                        key={m}
                        type="button"
                        data-testid={`sci-mode-${m}`}
                        onClick={() => setSciMode(m)}
                        className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                          sciMode === m ? 'bg-[#0D6A56] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(sciResult);
                        toast('Hasil disalin!');
                      } catch {
                        toast('Gagal menyalin', 'warn');
                      }
                    }}
                    className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" /> Salin
                  </button>
                </div>
                <input
                  type="text"
                  data-testid="sci-expr-input"
                  value={sciExpr}
                  onChange={e => {
                    setSciExpr(e.target.value);
                    setSciError('');
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleSciEval();
                  }}
                  placeholder="Contoh: sin(30)+2^3"
                  className="w-full bg-transparent text-right font-mono-num text-base sm:text-lg text-teal-200 focus:outline-none"
                />
                <div className="flex items-end justify-between gap-2 pt-1 border-t border-slate-800">
                  <span className="text-[11px] text-rose-400 min-h-[16px]" data-testid="sci-error">
                    {sciError}
                  </span>
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono-num text-white truncate" data-testid="sci-result">
                    {sciError ? 'Error' : sciResult}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-xs font-semibold">
                {[
                  { label: 'sin', ins: 'sin(' },
                  { label: 'cos', ins: 'cos(' },
                  { label: 'tan', ins: 'tan(' },
                  { label: 'log', ins: 'log(' },
                  { label: 'ln', ins: 'ln(' },
                  { label: 'asin', ins: 'asin(' },
                  { label: 'acos', ins: 'acos(' },
                  { label: 'atan', ins: 'atan(' },
                  { label: '√', ins: 'sqrt(' },
                  { label: '∛', ins: 'cbrt(' },
                  { label: 'x²', ins: '^2' },
                  { label: 'xʸ', ins: '^' },
                  { label: 'π', ins: 'pi' },
                  { label: 'e', ins: 'e' },
                  { label: '!', ins: '!' }
                ].map(btn => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => setSciExpr(prev => prev + btn.ins)}
                    className="py-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0D6A56] dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 active:scale-[0.98]"
                  >
                    {btn.label}
                  </button>
                ))}
                {[
                  { label: '(', ins: '(' },
                  { label: ')', ins: ')' },
                  { label: '%', ins: '%' },
                  { label: 'C', action: 'clear' },
                  { label: 'DEL', action: 'del' },
                  { label: '7', ins: '7' },
                  { label: '8', ins: '8' },
                  { label: '9', ins: '9' },
                  { label: '÷', ins: '÷' },
                  { label: 'abs', ins: 'abs(' },
                  { label: '4', ins: '4' },
                  { label: '5', ins: '5' },
                  { label: '6', ins: '6' },
                  { label: '×', ins: '×' },
                  { label: 'exp', ins: 'exp(' },
                  { label: '1', ins: '1' },
                  { label: '2', ins: '2' },
                  { label: '3', ins: '3' },
                  { label: '−', ins: '-' },
                  { label: '=', action: 'eq', span: 'row-span-2' },
                  { label: '0', ins: '0', span: 'col-span-2' },
                  { label: '.', ins: '.' },
                  { label: '+', ins: '+' }
                ].map(btn => (
                  <button
                    key={btn.label}
                    type="button"
                    data-testid={btn.action === 'eq' ? 'sci-eval-btn' : undefined}
                    onClick={() => {
                      if (btn.action === 'clear') {
                        setSciExpr('');
                        setSciResult('0');
                        setSciError('');
                      } else if (btn.action === 'del') {
                        setSciExpr(prev => prev.slice(0, -1));
                      } else if (btn.action === 'eq') {
                        handleSciEval();
                      } else if (btn.ins) {
                        setSciExpr(prev => prev + btn.ins);
                      }
                    }}
                    className={`${btn.span || ''} py-3 rounded-xl font-mono-num text-sm font-bold transition-colors active:scale-[0.98] flex items-center justify-center ${
                      btn.action === 'eq'
                        ? 'bg-[#0A6C4F] hover:bg-[#08553F] text-white shadow-sm'
                        : btn.action === 'clear' || btn.action === 'del'
                        ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700'
                    }`}
                  >
                    {btn.action === 'del' ? <Delete className="w-4 h-4" /> : btn.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2 space-y-2.5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Riwayat Perhitungan</span>
                {sciHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSciHistory([])}
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    Bersihkan
                  </button>
                )}
              </div>
              {sciHistory.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  Aman 100% offline. Ketuk <strong>=</strong> atau tekan Enter untuk menghitung dan menyimpan riwayat.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto thin-scroll">
                  {sciHistory.map((h, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setSciMode(h.mode);
                        setSciExpr(h.expr);
                        setSciResult(h.res);
                        setSciError('');
                      }}
                      className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-left hover:border-[#0D6A56]/50"
                    >
                      <div className="text-[11px] font-mono-num text-slate-500 truncate">
                        [{h.mode}] {h.expr}
                      </div>
                      <div className="text-sm font-mono-num font-bold text-[#0A6C4F] dark:text-emerald-300">
                        = {h.res}
                      </div>
                    </button>
                  ))}
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-[10.5px] text-slate-500 space-y-0.5">
                <div className="font-semibold text-slate-700 dark:text-slate-300">Contoh rumus cepat:</div>
                <div>• <code>sin(30)+2^3</code> → 8.5 (DEG)</div>
                <div>• <code>sqrt(144)+5!</code> → 132</div>
                <div>• <code>log(1000)*pi</code> → 9.42477796...</div>
              </div>
            </div>
          </div>
        )}

        {/* 12. NEW: Konverter Satuan */}
        {tool === 'konverter' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(UNIT_OPTIONS) as UnitCategory[]).map(cat => (
                <button
                  key={cat}
                  type="button"
                  data-testid={`unit-cat-${cat}`}
                  onClick={() => {
                    const list = UNIT_OPTIONS[cat].units;
                    setUnitCat(cat);
                    setUnitFrom(list[0]);
                    setUnitTo(list[Math.min(3, list.length - 1)] || list[1] || list[0]);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    unitCat === cat
                      ? 'bg-[#0A6C4F] text-white border-[#0A6C4F]'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {UNIT_OPTIONS[cat].label}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Nilai Asal</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    data-testid="unit-value-input"
                    value={unitVal}
                    onChange={e => setUnitVal(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num text-sm font-bold"
                  />
                  <select
                    data-testid="unit-from-select"
                    value={unitFrom}
                    onChange={e => setUnitFrom(e.target.value)}
                    className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  >
                    {UNIT_OPTIONS[unitCat].units.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const prevFrom = unitFrom;
                  setUnitFrom(unitTo);
                  setUnitTo(prevFrom);
                }}
                title="Tukar satuan"
                className="justify-self-center p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[#0D6A56] dark:text-teal-300 hover:bg-teal-100"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Hasil Konversi</label>
                <div className="flex gap-2">
                  <div
                    data-testid="unit-result-value"
                    className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#E6F4EF] dark:bg-emerald-950/60 border border-[#0D6A56]/30 font-mono-num text-sm font-extrabold text-[#0A6C4F] dark:text-emerald-300 flex items-center truncate"
                  >
                    {convertedNum}
                  </div>
                  <select
                    data-testid="unit-to-select"
                    value={unitTo}
                    onChange={e => setUnitTo(e.target.value)}
                    className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  >
                    {UNIT_OPTIONS[unitCat].units.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-2">
                Tabel Konversi Cepat ({unitVal || 0} {unitFrom})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2 text-xs">
                {UNIT_OPTIONS[unitCat].units.map(u => (
                  <div key={u} className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700">
                    <div className="text-[10px] font-semibold text-slate-500">{u}</div>
                    <div className="font-mono-num font-bold text-[#0A6C4F] dark:text-emerald-300 truncate">
                      {convertUnitValue(unitCat, Number(unitVal) || 0, unitFrom, u)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 13. NEW: Kalkulator KPK & FPB + Faktorisasi Prima */}
        {tool === 'kpkfpb' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Bilangan 1</label>
                <input
                  type="number"
                  min={1}
                  data-testid="kpk-input-a"
                  value={kpkA}
                  onChange={e => setKpkA(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num font-bold text-sm"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Bilangan 2</label>
                <input
                  type="number"
                  min={1}
                  data-testid="kpk-input-b"
                  value={kpkB}
                  onChange={e => setKpkB(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num font-bold text-sm"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Bilangan 3 (opsional)</label>
                <input
                  type="number"
                  min={1}
                  data-testid="kpk-input-c"
                  value={kpkC}
                  onChange={e => setKpkC(e.target.value)}
                  placeholder="Kosongkan jika 2 angka"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono-num font-bold text-sm"
                />
              </div>
            </div>

            {kpkResult ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-[#E6F4EF] dark:bg-emerald-950/55 border border-[#0D6A56]/30 text-center">
                  <div className="text-xs font-bold text-[#0A6C4F] dark:text-emerald-300">FPB (Faktor Persekutuan Terbesar)</div>
                  <div className="text-4xl font-extrabold font-mono-num text-[#0A6C4F] dark:text-emerald-200 mt-1" data-testid="fpb-result">
                    {kpkResult.fpb}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/60 text-center">
                  <div className="text-xs font-bold text-amber-800 dark:text-amber-300">KPK (Kelipatan Persekutuan Terkecil)</div>
                  <div className="text-4xl font-extrabold font-mono-num text-amber-700 dark:text-amber-200 mt-1" data-testid="kpk-result">
                    {kpkResult.kpk}
                  </div>
                </div>
                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-700 dark:text-slate-200">Faktorisasi Prima (untuk penjelasan di kelas):</div>
                  {kpkResult.nums.map((n, idx) => (
                    <div key={idx} className="font-mono-num">
                      <strong>{n}</strong> = {primeFactorization(n)}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Masukkan minimal 2 bilangan bulat positif untuk menghitung FPB dan KPK.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function FractionCircle({ num, den, color, label }: { num: number; den: number; color: string; label: string }) {
  return (
    <div className="text-center space-y-1.5">
      <svg viewBox="0 0 120 120" className="w-28 h-28 sm:w-32 sm:h-32">
        {Array.from({ length: den }, (_, i) => {
          const a0 = (i / den) * 2 * Math.PI - Math.PI / 2;
          const a1 = ((i + 1) / den) * 2 * Math.PI - Math.PI / 2;
          const x0 = 60 + 52 * Math.cos(a0);
          const y0 = 60 + 52 * Math.sin(a0);
          const x1 = 60 + 52 * Math.cos(a1);
          const y1 = 60 + 52 * Math.sin(a1);
          const large = 1 / den > 0.5 ? 1 : 0;
          return (
            <path
              key={i}
              d={`M60,60 L${x0},${y0} A52,52 0 ${large},1 ${x1},${y1} Z`}
              fill={i < num ? color : '#e2e8f0'}
              stroke="#ffffff"
              strokeWidth="2"
            />
          );
        })}
      </svg>
      <div className="text-xs font-bold">{label}</div>
      <div className="text-sm font-mono-num font-extrabold">{num}/{den}</div>
    </div>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  unit,
  onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between font-semibold">
        <span>{label}</span>
        <span className="font-mono-num text-[#0A6C4F] dark:text-emerald-400">
          {value} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full accent-[#0A6C4F]"
      />
    </div>
  );
}

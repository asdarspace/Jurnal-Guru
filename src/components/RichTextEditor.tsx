import { useRef } from 'react';

interface RichTextEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
}

const MATH_SYMBOLS = ['÷', '×', '±', '√', 'π', '≤', '≥', '≠', '°', '²', '³', '½', '¼'];

export function RichTextEditor({ value, onChange, placeholder, rows = 6 }: RichTextEditorProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const wrapSelection = (prefix: string, suffix = '', fallback = '') => {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const sel = value.slice(start, end) || fallback;
    const next = value.slice(0, start) + prefix + sel + suffix + value.slice(end);
    onChange(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + sel.length);
    }, 0);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => wrapSelection('**', '**', 'teks tebal')}
          className="px-2 py-1 text-xs font-bold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50"
          title="Tebal"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => wrapSelection('*', '*', 'miring')}
          className="px-2 py-1 text-xs italic rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50"
          title="Miring"
        >
          I
        </button>
        <button
          type="button"
          onClick={() => wrapSelection('## ', '', 'Subjudul')}
          className="px-2 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50"
          title="Subjudul"
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => wrapSelection('- ', '', 'Poin')}
          className="px-2 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50"
          title="Daftar Bullet"
        >
          • List
        </button>
        <button
          type="button"
          onClick={() => wrapSelection('1. ', '', 'Langkah')}
          className="px-2 py-1 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50"
          title="Daftar Nomor"
        >
          1. List
        </button>
        <button
          type="button"
          onClick={() => wrapSelection('[AR]', '[/AR]', 'بِسْمِ اللّٰهِ')}
          className="px-2 py-1 text-xs font-semibold rounded-lg bg-[#E6F4EF] text-[#0A6C4F] border border-[#0A6C4F]/30"
          title="Sisipkan blok teks Arab RTL"
        >
          عربي RTL
        </button>
        <div className="w-px bg-slate-300 dark:bg-slate-600 mx-0.5" />
        {MATH_SYMBOLS.map(sym => (
          <button
            key={sym}
            type="button"
            onClick={() => wrapSelection(sym)}
            className="w-6 h-6 text-xs font-mono-num rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50"
          >
            {sym}
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        value={value}
        onChange={e => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0A6C4F]"
      />
    </div>
  );
}

/**
 * Safe declarative renderer for mini rich-text (supports ## headings, **bold**, *italic*, - lists, [AR]...[/AR]).
 */
export function RichTextDisplay({ text }: { text: string }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        const arMatch = trimmed.match(/^\[AR\]([\s\S]*?)\[\/AR\]$/i);
        if (arMatch) {
          return (
            <div
              key={i}
              className="font-arabic text-xl text-right bg-emerald-50/60 dark:bg-emerald-950/30 border-r-4 border-[#0A6C4F] px-3 py-2 rounded-lg"
            >
              {arMatch[1]}
            </div>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h4 key={i} className="font-bold text-sm text-[#0A6C4F] dark:text-emerald-400 pt-1">
              {trimmed.slice(3)}
            </h4>
          );
        }
        if (trimmed.startsWith('- ')) {
          return (
            <div key={i} className="flex gap-2 pl-2">
              <span className="text-[#0A6C4F]">•</span>
              <span>{renderInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderInline(trimmed)}</p>;
      })}
    </div>
  );
}

function renderInline(line: string) {
  const tokens = line.split(/(\[AR\][\s\S]*?\[\/AR\]|\*\*[^*]+\*\*|\*[^*]+\*)/gi);
  return tokens.map((tok, idx) => {
    const ar = tok.match(/^\[AR\]([\s\S]*?)\[\/AR\]$/i);
    if (ar) return <span key={idx} className="font-arabic text-lg px-1">{ar[1]}</span>;
    if (tok.startsWith('**') && tok.endsWith('**')) return <strong key={idx}>{tok.slice(2, -2)}</strong>;
    if (tok.startsWith('*') && tok.endsWith('*')) return <em key={idx}>{tok.slice(1, -1)}</em>;
    return <span key={idx}>{tok}</span>;
  });
}

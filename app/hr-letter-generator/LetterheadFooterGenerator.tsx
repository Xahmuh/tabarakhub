import React, { useEffect, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { useReactToPrint } from 'react-to-print';
import { crService, type RegisteredCr } from '../../services/crService';
import { BackToModulesButton } from '../shared/BackToModulesButton';

const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200';
const printStyles = `
  @page { size: A4 portrait; margin: 0; }
  body { margin: 0 !important; background: white !important; }
  @media print {
    .letterhead-sheet {
      width: 210mm !important;
      max-width: none !important;
      height: 296mm !important;
      padding: 16mm !important;
      border: 0 !important;
      box-shadow: none !important;
      print-color-adjust: exact;
    }
  }
`;

type GeneratorProps = { logoUrl?: string; onBack: () => void };
type EditorProps = { company?: RegisteredCr; appLogoUrl?: string };

const LetterheadEditor: React.FC<EditorProps> = ({ company, appLogoUrl }) => {
  const [name, setName] = useState(company?.cr_name ?? '');
  const [arabicName, setArabicName] = useState(company?.cr_name_ar ?? '');
  const [registration, setRegistration] = useState(company?.cr_number ?? '');
  const [footer, setFooter] = useState(() => [
    company?.address_en,
    company?.address_ar,
    [company?.phone, company?.email].map(item => item?.trim()).filter(Boolean).join('  ·  '),
  ].map(item => item?.trim()).filter(Boolean).join('\n'));
  const [showLogo, setShowLogo] = useState(Boolean(company?.logo_url));
  const [printError, setPrintError] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const logoUrl = company?.logo_url || appLogoUrl;
  const footerLines = footer.split('\n').map(line => line.trim()).filter(Boolean);
  const hasName = Boolean(name.trim() || arabicName.trim());
  const footerTooLong = footerLines.length > 6;
  const print = useReactToPrint({
    contentRef: sheet,
    documentTitle: [name.trim() || arabicName.trim(), 'Letterhead'].join(' - '),
    pageStyle: printStyles,
    onPrintError: () => setPrintError(true),
  });

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:gap-8">
      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Letterhead details">
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Company name
          <input className={fieldClass} maxLength={120} value={name} onChange={event => setName(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Company name in Arabic
          <input className={fieldClass} maxLength={120} lang="ar" dir="rtl" value={arabicName} onChange={event => setArabicName(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          CR number
          <input className={fieldClass} maxLength={60} value={registration} onChange={event => setRegistration(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Footer text
          <textarea className={`${fieldClass} resize-y`} maxLength={600} rows={4} dir="auto" aria-invalid={footerTooLong} aria-describedby={footerTooLong ? 'letterhead-footer-error' : undefined} value={footer} onChange={event => setFooter(event.target.value)} />
        </label>
        {logoUrl && (
          <label className="flex w-fit cursor-pointer items-center gap-2 py-2 text-sm text-slate-700">
            <input className="h-4 w-4 accent-indigo-700" type="checkbox" checked={showLogo} onChange={event => setShowLogo(event.target.checked)} />
            {company?.logo_url ? 'Include company logo' : 'Include Tabarak Hub logo'}
          </label>
        )}
        <button
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 text-sm font-semibold text-white hover:bg-indigo-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600"
          type="button"
          disabled={!hasName || footerTooLong}
          onClick={() => { setPrintError(false); print(); }}
        >
          <Printer aria-hidden="true" className="size-4" /> Print / Save as PDF
        </button>
        {!hasName && <p className="text-sm text-slate-600">Enter a company name to print.</p>}
        {footerTooLong && <p id="letterhead-footer-error" className="text-sm text-red-700">Use up to six lines in the footer.</p>}
        {printError && <p role="alert" className="text-sm text-red-700">Couldn’t open the print dialog. Try again.</p>}
      </section>

      <section className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-5" aria-labelledby="letterhead-preview-heading">
        <h2 id="letterhead-preview-heading" className="mb-3 text-sm font-semibold text-slate-700">A4 preview</h2>
        <div ref={sheet} className="letterhead-sheet mx-auto flex aspect-[210/297] w-full max-w-[min(31rem,50vh)] flex-col justify-between gap-6 break-words border border-slate-200 bg-white p-5 text-slate-900 shadow-sm sm:p-8">
          <header className="flex items-start gap-3 border-b-2 border-slate-800 pb-3 sm:gap-5 sm:pb-5">
            {showLogo && logoUrl && <img className="aspect-square w-[14%] shrink-0 object-contain" src={logoUrl} alt="" />}
            <div className="min-w-0 grow [&_*]:[overflow-wrap:anywhere]">
              {name.trim() && <p dir="auto" className="text-sm font-semibold leading-tight sm:text-xl">{name.trim()}</p>}
              {arabicName.trim() && <p lang="ar" dir="rtl" className="mt-1 text-start text-sm font-medium leading-tight sm:text-lg">{arabicName.trim()}</p>}
              {registration.trim() && <p className="mt-2 text-[11px] text-slate-600 sm:text-xs">CR No. <bdi>{registration.trim()}</bdi></p>}
            </div>
          </header>
          {footerLines.length > 0 && (
            <footer className="border-t border-slate-400 pt-3 text-center text-[11px] leading-snug text-slate-700 [overflow-wrap:anywhere] sm:text-xs">
              {footerLines.slice(0, 6).map((line, index) => <p key={index} dir="auto">{line}</p>)}
            </footer>
          )}
        </div>
      </section>
    </div>
  );
};

export function LetterheadFooterGenerator({ logoUrl, onBack }: GeneratorProps) {
  const [companies, setCompanies] = useState<RegisteredCr[]>([]);
  const [companyId, setCompanyId] = useState('');
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    crService.listStored().then(records => {
      if (!active) return;
      setCompanies(records);
      setLoadStatus('ready');
    }).catch(() => {
      if (active) setLoadStatus('error');
    });
    return () => { active = false; };
  }, []);

  const company = companies.find(item => item.id === companyId);

  return (
    <div className="mx-auto max-w-[76rem] space-y-5 pb-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">Letterhead &amp; Footer Generator</h1>
        <BackToModulesButton onClick={onBack} />
      </header>
      <div className="max-w-sm space-y-2">
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          Commercial registration
          <select className={fieldClass} value={companyId} onChange={event => setCompanyId(event.target.value)}>
            <option value="">Enter details manually</option>
            {companies.map(item => <option key={item.id} value={item.id}>{item.cr_name} · {item.cr_number}</option>)}
          </select>
        </label>
        {loadStatus === 'loading' && <p role="status" className="text-sm text-slate-600">Loading registered companies…</p>}
        {loadStatus === 'error' && <p role="status" className="text-sm text-slate-700">Registered companies could not be loaded. You can enter the details manually.</p>}
      </div>
      <LetterheadEditor key={company?.id ?? ''} company={company} appLogoUrl={logoUrl} />
    </div>
  );
}

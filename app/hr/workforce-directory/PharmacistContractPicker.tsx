import { useEffect, useState } from 'react';
import { listPharmacistSalaryTemplates } from './contractSalaryService';
import type { Template } from './contractSalaryDraft';

export function PharmacistContractPicker({ isRtl, onSelect }: {
  isRtl: boolean;
  onSelect: (template: Template) => void;
}) {
  const [catalog, setCatalog] = useState<Template[] | null>();
  const [failed, setFailed] = useState(false);
  const text = (en: string, ar: string) => isRtl ? ar : en;

  useEffect(() => {
    let active = true;
    void listPharmacistSalaryTemplates().then(rows => {
      if (active) setCatalog(rows);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, []);

  if (failed) return <p role="alert" className="text-sm text-slate-700">{text('Could not load pharmacist templates.', 'تعذّر تحميل قوالب الصيادلة.')}</p>;
  if (catalog === undefined) return <p role="status" className="text-sm text-slate-600">{text('Loading pharmacist templates…', 'جارٍ تحميل قوالب الصيادلة…')}</p>;
  if (!catalog?.length) return <p className="text-sm text-slate-600">{text('No shared pharmacist templates available.', 'لا توجد قوالب مشتركة متاحة للصيادلة.')}</p>;

  return (
    <fieldset className="space-y-3 border-t border-slate-200 pt-3">
      <legend className="pe-2 text-sm font-semibold text-slate-900">{text('Pharmacist contract templates', 'قوالب عقود الصيادلة')}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {catalog.map(template => (
          <button key={template.id} type="button" onClick={() => onSelect(template)}
            className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 py-2 text-start text-sm text-slate-800 hover:border-indigo-300 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-600">
            <span className="block font-medium">{template.contract_title}</span>
            <span className="block text-xs tabular-nums text-slate-600">{template.shift_hours} {text('hours', 'ساعات')}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

import { useEffect, useState } from 'react';
import { readProfileContractAssignment } from './employeeContractAssignment';

type Lookup =
  | { employeeId: string; assignment: Awaited<ReturnType<typeof readProfileContractAssignment>> }
  | { employeeId: string; failed: true };

export function EmployeeContractRecord({ employeeId, canReadContract, isRtl }: {
  employeeId: string;
  canReadContract: boolean;
  isRtl: boolean;
}) {
  const [lookup, setLookup] = useState<Lookup>();
  const text = (en: string, ar: string) => isRtl ? ar : en;

  useEffect(() => {
    if (!canReadContract) return;
    let active = true;
    void readProfileContractAssignment(employeeId).then(assignment => {
      if (active) setLookup({ employeeId, assignment });
    }).catch(() => {
      if (active) setLookup({ employeeId, failed: true });
    });
    return () => { active = false; };
  }, [employeeId, canReadContract]);

  if (!canReadContract) return <p className="text-sm text-slate-600">{text('Contract details are available to Owner and Admin.', 'تفاصيل العقد متاحة للمالك ومدير النظام.')}</p>;

  const result = lookup?.employeeId === employeeId ? lookup : undefined;
  if (!result) return <p role="status" className="text-sm text-slate-600">{text('Loading contract…', 'جارٍ تحميل العقد…')}</p>;
  if ('failed' in result) return <p role="alert" className="text-sm text-slate-700">{text('Contract details could not be loaded.', 'تعذّر تحميل تفاصيل العقد.')}</p>;

  if (result.assignment === undefined) return <p className="text-sm text-slate-600">{text(
    'Shared contract assignments are not available yet.', 'ربط العقود المشتركة غير متاح بعد.',
  )}</p>;

  const assignment = result.assignment;
  const missing = text('Not recorded', 'غير مسجل');
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <div>
        <dt className="text-xs text-slate-600">{text('Contract template', 'قالب العقد')}</dt>
        <dd className="mt-1 break-words text-sm font-semibold text-slate-900">
          {assignment?.hr_contract_templates?.contract_title ?? (assignment?.contract_template_id
            ? text('Linked template unavailable', 'القالب المرتبط غير متاح')
            : missing)}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-slate-600">{text('Agreed shift hours', 'ساعات الوردية المتفق عليها')}</dt>
        <dd className="mt-1 text-sm font-semibold tabular-nums text-slate-900">{assignment?.shift_hours ?? missing}</dd>
      </div>
    </dl>
  );
}

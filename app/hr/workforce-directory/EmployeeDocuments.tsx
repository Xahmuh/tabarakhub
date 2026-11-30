import type { Employee } from '../../../services/workforceService';
import { employeeDocumentValues, type PharmacistDocuments } from './employeeDocuments';

export function EmployeeDocuments({ employee, pharmacist, isRtl }: {
  employee: Employee;
  pharmacist?: PharmacistDocuments;
  isRtl: boolean;
}) {
  const values = employeeDocumentValues(employee, pharmacist);
  const fields = [
    [isRtl ? 'رقم جواز السفر' : 'Passport number', values.passport],
    [isRtl ? 'انتهاء جواز السفر' : 'Passport expiry', values.passportExpiry],
    [isRtl ? 'انتهاء تصريح العمل' : 'Work permit expiry', values.permitExpiry],
  ] as const;
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(([label, { own, external }]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-slate-600">{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-slate-800">
            {own && <span className="block">{own}{external && <small className="ms-1 text-slate-600">{isRtl ? 'من سجل الموظف' : 'from employee record'}</small>}</span>}
            {external && <span className="block">{external} <small className="text-slate-600">{isRtl ? 'من سجل الصيدلي' : 'from pharmacist record'}</small></span>}
            {!own && !external && <span className="text-slate-500">{isRtl ? 'غير مسجل' : 'Not recorded'}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

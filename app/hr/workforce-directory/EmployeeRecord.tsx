import { Briefcase, Contact, FileCheck, FileText, MapPin, Pencil, StickyNote, Truck, Wallet } from 'lucide-react';
import { EmployeeContractRecord } from './EmployeeContractRecord';
import { EmployeeDocuments } from './EmployeeDocuments';
import type { PharmacistDocuments } from './employeeDocuments';
import React, { useState } from 'react';
import type { Employee } from '../../../services/workforceService';
import type { Branch, DeliveryDriver } from '../../../types';
import { deliveryService } from '../../../services/deliveryService';
import { BahrainLicensePlate } from '../../operational-expenses/components/BahrainLicensePlate';
import { getCategoryMeta } from './workforceHelpers';

type Field = [string, string, React.ReactNode];
interface Props {
  employee: Employee;
  pharmacistDocuments?: PharmacistDocuments;
  branches: Partial<Branch>[];
  isRtl: boolean;
  canReadSalary: boolean;
  contractPicker?: React.ReactNode;
  onQuickEdit: () => void;
  onEdit: () => void;
  onHrLetter: () => void;
  onDelete: () => void;
  onCopyCpr: (event: React.MouseEvent) => void;
  copied: boolean;
}

export const EmployeeRecord: React.FC<Props> = ({ employee, pharmacistDocuments, branches, isRtl, canReadSalary, contractPicker, onQuickEdit, onEdit, onHrLetter, onDelete, onCopyCpr, copied }) => {
  const m = employee.salary_matrix ?? {};
  const [fleet, setFleet] = useState<DeliveryDriver | null>();
  const [loadingFleet, setLoadingFleet] = useState(false);
  const text = (en: string, ar: string) => isRtl ? ar : en;
  const missing = text('Not recorded', 'غير مسجل');
  const value = (item: React.ReactNode) => item == null || (typeof item === 'string' && !item.trim()) ? missing : item;
  const category = getCategoryMeta(employee.category);
  const primaryAssignment = employee.assignments?.find(assignment => assignment.is_primary);
  const primaryBranch = primaryAssignment?.branch_name || branches.find(branch => branch.id === primaryAssignment?.branch_id)?.name;
  const status = employee.status === 'Active' ? text('Active', 'نشط')
    : employee.status === 'OnLeave' ? text('On leave', 'في إجازة') : text('Inactive', 'غير نشط');

  const fields = (items: Field[]) => (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([en, ar, item]) => (
        <div key={en} className="min-w-0">
          <dt className="text-xs text-slate-500">{text(en, ar)}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-slate-800">{value(item)}</dd>
        </div>
      ))}
    </dl>
  );

  const loadFleet = async () => {
    if (!employee.driver_id) return;
    setLoadingFleet(true);
    try {
      const drivers = await deliveryService.drivers.list(true);
      setFleet(drivers.find(driver => driver.id === employee.driver_id) ?? null);
    } catch {
      setFleet(null);
    } finally {
      setLoadingFleet(false);
    }
  };

  const salary = (amount: number | undefined) => typeof amount === 'number' && Number.isFinite(amount)
    ? `${amount.toFixed(3)} BHD` : undefined;
  const salaryGroups: [string, string, Field[]][] = [
    ['Fixed', 'الثابت', [
      ['Basic salary', 'الراتب الأساسي', salary(m.basicSalary)], ['Housing', 'السكن', salary(m.housing)],
      ['Transportation', 'المواصلات', salary(m.transportation)], ['Total fixed', 'إجمالي الثابت', salary(m.totalFixed)]
    ]],
    ['Variable', 'المتغير', [
      ['Responsibility allowance', 'بدل المسؤولية', salary(m.jobResponsibilityBonus)],
      ['Long-shift incentive', 'حافز الوردية الطويلة', salary(m.longShiftIncentive)],
      ...(employee.category === 'Pharmacist' && (m.retentionBonus !== undefined || m.bonus !== undefined) ? [
        ['Retention bonus', 'مكافأة الاحتفاظ', salary(m.retentionBonus)],
        ['Bonus', 'المكافأة', salary(m.bonus)],
      ] as Field[] : []),
      ['Total variable', 'إجمالي المتغير', salary(m.totalVariable)]
    ]],
    ['Deductions', 'الاستقطاعات', [
      ['GOSI', 'التأمين الاجتماعي', salary(m.gosi1Pct)], ['EWA', 'الكهرباء والماء', salary(m.ewaFees)],
      ['Other deductions', 'استقطاعات أخرى', salary(m.othersDeduction)],
      ['Payroll loan', 'قرض الراتب', salary(m.payrollDedLoan)], ['Total deductions', 'إجمالي الاستقطاعات', salary(m.totalDeductions)]
    ]],
    ['Totals', 'الإجماليات', [
      ['Gross salary', 'إجمالي الراتب', salary(m.totalSalary)], ['Net salary', 'صافي الراتب', salary(m.netSalary)],
      ['IBAN', 'رقم الحساب المصرفي', m.iban]
    ]]
  ];

  const sections = [
    ['overview', text('Overview', 'نظرة عامة'), Contact],
    ['documents', text('Documents', 'المستندات'), FileCheck],
    ['contract', text('Contract', 'العقد'), Briefcase],
    ['branches', text('Branches', 'الفروع'), MapPin],
    ...(employee.category === 'Driver' ? [['fleet', text('Fleet', 'الأسطول'), Truck] as const] : []),
    ...(canReadSalary ? [['salary', text('Salary', 'الراتب'), Wallet] as const] : []),
    ['notes', text('Notes', 'الملاحظات'), StickyNote],
  ] as const;
  const section = (id: typeof sections[number][0], content: React.ReactNode) => {
    const item = sections.find(([key]) => key === id);
    if (!item) return null;
    const [, label, Icon] = item;
    return (
      <section id={`workforce-${id}`} aria-labelledby={`workforce-${id}-title`}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <h3 id={`workforce-${id}-title`} className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Icon aria-hidden="true" className="size-4 text-indigo-700" /> {label}
        </h3>
        {content}
      </section>
    );
  };
  const secondaryAction = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-600';

  return (
    <div aria-label={text('Employee profile', 'الملف الوظيفي')} className="workforce-profile space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-4 sm:p-6">
        <div className="min-w-0 space-y-2">
          <p className="font-mono text-xs font-semibold text-indigo-800">{employee.code}</p>
          <h2 className="break-words text-2xl font-semibold tracking-tight text-slate-950">{employee.full_name}</h2>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <span>{text(category.labelEn, category.labelAr)}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium">
              <span aria-hidden="true" className={`size-1.5 rounded-full ${employee.status === 'Active' ? 'bg-emerald-600' : employee.status === 'OnLeave' ? 'bg-amber-600' : 'bg-slate-500'}`} />
              {status}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onEdit} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-indigo-600 focus-visible:outline-offset-2">
            <Pencil aria-hidden="true" className="size-4" /> {text('Edit profile', 'تعديل الملف')}
          </button>
          <button type="button" onClick={onHrLetter} className={secondaryAction}>
            <FileText aria-hidden="true" className="size-4" /> {text('HR Letter', 'خطاب HR')}
          </button>
        </div>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label={text('Profile sections', 'أقسام الملف الوظيفي')}
          className="workforce-profile-nav z-10 grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-white p-2 lg:grid-cols-1">
          {sections.map(([id, label, Icon]) => (
            <a key={id} href={`#workforce-${id}`}
              className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 sm:px-3 sm:text-sm hover:text-indigo-800 focus-visible:outline-2 focus-visible:outline-indigo-600">
              <Icon aria-hidden="true" className="size-3.5 shrink-0 text-indigo-700 sm:size-4" /> {label}
            </a>
          ))}
        </nav>
        <div className="min-w-0 space-y-4">
          {section('overview', <>
            {fields([
              ['Email', 'البريد الإلكتروني', employee.email && <a href={`mailto:${employee.email}`}>{employee.email}</a>],
              ['Phone', 'الهاتف', employee.phone && <span className="flex flex-wrap gap-3">
                <a href={`tel:${employee.phone}`}>{employee.phone}</a>
                <a className="text-indigo-700" href={`https://wa.me/${employee.phone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              </span>],
              ['Primary branch', 'الفرع الرئيسي', primaryBranch],
            ])}
          </>)}
          {section('documents', <>
            <button type="button" onClick={onQuickEdit} className={secondaryAction}>
              {text('Quick compliance edit', 'تعديل الامتثال السريع')}
            </button>
            {fields([
              ['Gender', 'النوع', m.gender || employee.gender], ['Visa type', 'نوع الإقامة', m.visaType || employee.visa_type],
              ['LMRA EMS sponsor', 'الكفيل المسجل', m.company], ['LMRA registered CR no.', 'رقم السجل التجاري', m.cr],
              ['Expat CPR', 'الرقم الشخصي للوافد', (m.expatCpr || employee.cpr_number) && <span className="flex flex-wrap gap-2">
                {m.expatCpr || employee.cpr_number}
                {employee.cpr_number && <button type="button" onClick={onCopyCpr} className="text-xs text-indigo-700">{copied ? text('Copied', 'تم النسخ') : text('Copy', 'نسخ')}</button>}
              </span>],
              ['Nationality', 'الجنسية', employee.nationality || m.nationality],
            ])}
            <EmployeeDocuments employee={employee} pharmacist={pharmacistDocuments} isRtl={isRtl} />
            {employee.category === 'Pharmacist' && <>
              <h4 className="border-t border-slate-200 pt-4 text-sm font-semibold text-slate-800">NHRA</h4>
              {fields([['NHRA license', 'ترخيص NHRA', m.nhraLicenseNo], ['NHRA expiry', 'انتهاء ترخيص NHRA', m.nhraExpiryDate]])}
            </>}
          </>)}
          {section('contract', <>
            <EmployeeContractRecord employeeId={employee.id} canReadContract={canReadSalary} isRtl={isRtl} />
            {contractPicker}
          </>)}
          {section('branches', <>
            {employee.assignments?.length ? (
              <ul className="divide-y divide-slate-100 rounded border border-slate-200">
                {employee.assignments.map((assignment, index) => (
                  <li key={assignment.id ?? `${assignment.branch_id}-${index}`} className="flex flex-wrap gap-x-4 gap-y-1 px-3 py-2 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">{assignment.branch_name || branches.find(branch => branch.id === assignment.branch_id)?.name || assignment.branch_id || missing}</span>
                    {assignment.is_primary && <span>{text('Primary', 'رئيسي')}</span>}
                    <span>{text('Radius', 'النطاق')}: {assignment.geofence_radius_meters == null ? missing : `${assignment.geofence_radius_meters} m`}</span>
                    <span>{text('Coordinates', 'الإحداثيات')}: {assignment.lat == null || assignment.lng == null ? missing : `${assignment.lat}, ${assignment.lng}`}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-500">{missing}</p>}
          </>)}
          {section('fleet', <>
            <div className="flex flex-wrap gap-2 text-sm text-slate-600">
              {employee.assigned_vehicles?.length ? employee.assigned_vehicles.map(plate => (
                <BahrainLicensePlate key={plate} plateNumber={plate} size="xs" />
              )) : missing}
            </div>
            {employee.driver_id && (
              <>
                <button type="button" onClick={loadFleet} disabled={loadingFleet} className="text-sm font-medium text-indigo-700 underline underline-offset-2">
                  {loadingFleet ? text('Loading…', 'جاري التحميل…') : text('View linked driver record', 'عرض سجل السائق المرتبط')}
                </button>
                {fleet !== undefined && (fleet ? fields([
                  ['Driver code', 'كود السائق', fleet.driverCode], ['Driver name', 'اسم السائق', fleet.name],
                  ['Driver status', 'حالة السائق', fleet.isActive ? text('Active', 'نشط') : text('Inactive', 'غير نشط')]
                ]) : <p role="status" className="text-sm text-slate-600">{text('Driver record unavailable.', 'سجل السائق غير متاح.')}</p>)}
              </>
            )}
          </>)}
          {canReadSalary && section('salary', <div className="grid gap-3 xl:grid-cols-2">
            {salaryGroups.map(([en, ar, items]) => (
              <div key={en} className="space-y-2 rounded border border-slate-200 bg-slate-50 p-3">
                <h5 className="text-sm font-medium">{text(en, ar)}</h5>
                {fields(items)}
              </div>
            ))}
          </div>)}
          {section('notes', <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{value(employee.notes)}</p>)}
          <div className="flex justify-end">
            <button type="button" onClick={onDelete} className="min-h-11 rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-700">
              {text('Delete employee', 'حذف الموظف')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

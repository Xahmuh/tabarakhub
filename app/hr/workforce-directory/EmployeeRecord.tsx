import React, { useState } from 'react';
import type { Employee } from '../../../services/workforceService';
import type { Branch, DeliveryDriver } from '../../../types';
import { deliveryService } from '../../../services/deliveryService';
import { BahrainLicensePlate } from '../../operational-expenses/components/BahrainLicensePlate';
import { getCategoryMeta } from './workforceHelpers';

type Field = [string, string, React.ReactNode];
interface Props {
  employee: Employee;
  branches: Partial<Branch>[];
  isRtl: boolean;
  canReadSalary: boolean;
  onQuickEdit: () => void;
  onCopyCpr: (event: React.MouseEvent) => void;
  copied: boolean;
}

export function EmployeeRecord({ employee, branches, isRtl, canReadSalary, onQuickEdit, onCopyCpr, copied }: Props) {
  const m = employee.salary_matrix ?? {};
  const [fleet, setFleet] = useState<DeliveryDriver | null>();
  const [loadingFleet, setLoadingFleet] = useState(false);
  const text = (en: string, ar: string) => isRtl ? ar : en;
  const missing = text('Not recorded', 'غير مسجل');
  const value = (item: React.ReactNode) => item == null || (typeof item === 'string' && !item.trim()) ? missing : item;
  const category = getCategoryMeta(employee.category);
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

  const passportExpiry = m.expatPpExpiryDate || m.ppExpiryDate || employee.passport_expiry_date;
  const permitExpiry = m.wpExpiryDate || m.visaExpiryDate || employee.wp_expiry_date;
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

  return (
    <section aria-label={text('Employee profile', 'الملف الوظيفي')} className="space-y-5 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-900">{employee.full_name}</h3>
        <button type="button" onClick={onQuickEdit} className="rounded border border-slate-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-slate-50">
          {text('Quick compliance edit', 'تعديل الامتثال السريع')}
        </button>
      </div>
      {fields([
        ['Code', 'الكود', employee.code], ['Name', 'الاسم', employee.full_name],
        ['Category', 'الفئة', text(category.labelEn, category.labelAr)], ['Status', 'الحالة', status],
        ['Email', 'البريد الإلكتروني', employee.email && <a href={`mailto:${employee.email}`}>{employee.email}</a>],
        ['Phone', 'الهاتف', employee.phone && <span className="flex flex-wrap gap-3">
          <a href={`tel:${employee.phone}`}>{employee.phone}</a>
          <a className="text-indigo-700" href={`https://wa.me/${employee.phone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        </span>],
        ['Gender', 'النوع', m.gender || employee.gender], ['Visa type', 'نوع الإقامة', m.visaType || employee.visa_type],
        ['LMRA EMS sponsor', 'الكفيل المسجل', m.company], ['LMRA registered CR no.', 'رقم السجل التجاري', m.cr],
        ['Expat CPR', 'الرقم الشخصي للوافد', (m.expatCpr || employee.cpr_number) && <span className="flex flex-wrap gap-2">
          {m.expatCpr || employee.cpr_number}
          {employee.cpr_number && <button type="button" onClick={onCopyCpr} className="text-xs text-indigo-700">{copied ? text('Copied', 'تم النسخ') : text('Copy', 'نسخ')}</button>}
        </span>],
        ['Nationality', 'الجنسية', employee.nationality || m.nationality],
        ['Passport number', 'رقم جواز السفر', m.expatPp || employee.passport_number],
        ['Passport expiry', 'انتهاء جواز السفر', passportExpiry],
        ['Work permit expiry', 'انتهاء تصريح العمل', permitExpiry],
        ...(employee.category === 'Pharmacist' ? [
          ['NHRA license', 'ترخيص NHRA', m.nhraLicenseNo],
          ['NHRA expiry', 'انتهاء ترخيص NHRA', m.nhraExpiryDate]
        ] as Field[] : []),
        // Admin Control templates supply defaults to the form but are not assigned to employee records.
        ['Contract template', 'قالب العقد', undefined], ['Shift hours', 'ساعات الوردية', undefined],
        ['Notes', 'ملاحظات', employee.notes]
      ])}
      <div className="space-y-2 border-t border-slate-100 pt-4">
        <h4 className="text-sm font-semibold">{text('Assigned branches and geofence', 'الفروع المسندة والنطاق الجغرافي')}</h4>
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
      </div>
      {(employee.category === 'Driver' || employee.category === 'Worker') && (
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <h4 className="text-sm font-semibold">{text('Delivery Fleet vehicles', 'مركبات أسطول التوصيل')}</h4>
          <div className="flex flex-wrap gap-2 text-sm text-slate-600">
            {employee.assigned_vehicles?.length ? employee.assigned_vehicles.map(plate => (
              <BahrainLicensePlate key={plate} plateNumber={plate} size="xs" />
            )) : missing}
          </div>
          {employee.category === 'Driver' && employee.driver_id && (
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
        </div>
      )}
      {canReadSalary && (
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <h4 className="text-sm font-semibold">{text('Salary matrix', 'هيكل الراتب')}</h4>
          {salaryGroups.map(([en, ar, items]) => (
            <div key={en} className="space-y-2 rounded border border-slate-200 bg-slate-50 p-3">
              <h5 className="text-sm font-medium">{text(en, ar)}</h5>
              {fields(items)}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

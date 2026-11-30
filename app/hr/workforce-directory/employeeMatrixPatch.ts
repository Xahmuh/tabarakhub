import type { Employee, EmployeeSalaryMatrix } from '../../../services/workforceService';

const fixed = ['basicSalary', 'housing', 'transportation'] as const;
const variable = ['jobResponsibilityBonus', 'longShiftIncentive'] as const;
const deductions = ['gosi1Pct', 'ewaFees', 'othersDeduction', 'payrollDedLoan'] as const;
const numericFields = [...fixed, ...variable, ...deductions] as const;
type NumericField = typeof numericFields[number];
type MatrixInput = Record<NumericField, string> & {
  company: string; cr: string; expatCpr: string; expatPp: string;
  expatPpExpiryDate: string; wpExpiryDate: string;
  gender: NonNullable<EmployeeSalaryMatrix['gender']>; visaType: NonNullable<EmployeeSalaryMatrix['visaType']>;
  nationality: string; iban: string; nhraLicenseNo: string; nhraExpiryDate: string;
  assigned_vehicles: string[];
};

export function employeeMatrixInput(employee?: Employee | null): MatrixInput {
  const matrix = employee?.salary_matrix ?? {};
  const numeric = Object.fromEntries(numericFields.map(key => [
    key, String(matrix[key] ?? '')
  ])) as Record<NumericField, string>;
  return {
    ...numeric,
    company: matrix.company ?? '',
    cr: matrix.cr ?? '',
    expatCpr: matrix.expatCpr || employee?.cpr_number || '',
    expatPp: matrix.expatPp || employee?.passport_number || '',
    expatPpExpiryDate: matrix.expatPpExpiryDate || matrix.ppExpiryDate || employee?.passport_expiry_date || '',
    wpExpiryDate: matrix.wpExpiryDate || matrix.visaExpiryDate || employee?.wp_expiry_date || '',
    gender: matrix.gender || employee?.gender || 'Male',
    visaType: matrix.visaType || employee?.visa_type || 'Internal',
    nationality: employee?.nationality || matrix.nationality || 'Egyptian / مصري',
    iban: matrix.iban ?? '',
    nhraLicenseNo: matrix.nhraLicenseNo ?? '',
    nhraExpiryDate: matrix.nhraExpiryDate ?? '',
    assigned_vehicles: employee?.assigned_vehicles ?? matrix.assigned_vehicles ?? [],
  };
}

export function buildEmployeeMatrixPatch(before: MatrixInput, after: MatrixInput, canEditSalary = true): EmployeeSalaryMatrix {
  const patch: EmployeeSalaryMatrix = {};
  const textFields = ['company', 'cr', 'expatCpr', 'expatPp', 'expatPpExpiryDate', 'wpExpiryDate',
    'nationality', 'iban', 'nhraLicenseNo', 'nhraExpiryDate'] as const;
  for (const key of textFields) {
    if (key === 'iban' && !canEditSalary) continue;
    if (before[key].trim() !== after[key].trim()) patch[key] = after[key].trim();
  }
  if ('expatPpExpiryDate' in patch) patch.ppExpiryDate = patch.expatPpExpiryDate;
  if ('wpExpiryDate' in patch) patch.visaExpiryDate = patch.wpExpiryDate;
  if (before.gender !== after.gender) patch.gender = after.gender;
  if (before.visaType !== after.visaType) patch.visaType = after.visaType;
  if (JSON.stringify(before.assigned_vehicles) !== JSON.stringify(after.assigned_vehicles)) {
    patch.assigned_vehicles = after.assigned_vehicles;
  }
  if (!canEditSalary) return patch;

  const readNumber = (value: string) => {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  };
  const changed = (key: NumericField) => readNumber(before[key]) !== readNumber(after[key]);
  for (const key of numericFields) if (changed(key)) patch[key] = readNumber(after[key]);
  const sum = (keys: readonly NumericField[]) => keys.reduce((total, key) => total + (readNumber(after[key]) ?? 0), 0);
  const fixedChanged = fixed.some(changed);
  const variableChanged = variable.some(changed);
  const deductionsChanged = deductions.some(changed);
  if (fixedChanged) patch.totalFixed = sum(fixed);
  if (variableChanged) patch.totalVariable = sum(variable);
  if (deductionsChanged) patch.totalDeductions = sum(deductions);
  if (fixedChanged || variableChanged) patch.totalSalary = sum(fixed) + sum(variable);
  if (fixedChanged || variableChanged || deductionsChanged) patch.netSalary = sum(fixed) + sum(variable) - sum(deductions);
  return patch;
}

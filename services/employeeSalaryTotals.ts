import type { EmployeeSalaryMatrix } from './workforceService';

export const fixedSalaryKeys = ['basicSalary', 'housing', 'transportation'] as const;
export const variableSalaryKeys = ['jobResponsibilityBonus', 'longShiftIncentive', 'retentionBonus', 'bonus'] as const;
export const salaryDeductionKeys = ['gosi1Pct', 'ewaFees', 'othersDeduction', 'payrollDedLoan'] as const;
export const salaryComponentKeys = [...fixedSalaryKeys, ...variableSalaryKeys, ...salaryDeductionKeys] as const;
export type SalaryComponentKey = typeof salaryComponentKeys[number];

export function salaryTotals(matrix: Partial<Record<SalaryComponentKey, string | number>>) {
  const sum = (keys: readonly SalaryComponentKey[]) => keys.reduce((total, key) => {
    const value = Number(matrix[key]);
    return total + (Number.isFinite(value) ? Math.round(value * 1000) : 0);
  }, 0);
  const fixed = sum(fixedSalaryKeys);
  const variable = sum(variableSalaryKeys);
  const deductions = sum(salaryDeductionKeys);
  return { totalFixed: fixed / 1000, totalVariable: variable / 1000, totalDeductions: deductions / 1000,
    totalSalary: (fixed + variable) / 1000, netSalary: (fixed + variable - deductions) / 1000 };
}

export function mergeEmployeeSalaryMatrix(current: EmployeeSalaryMatrix | null | undefined, patch?: EmployeeSalaryMatrix) {
  const matrix = { ...current, ...patch };
  const changed = (keys: readonly SalaryComponentKey[]) => keys.some(key =>
    patch && Object.hasOwn(patch, key) && current?.[key] !== patch[key]);
  const fixedChanged = changed(fixedSalaryKeys);
  const variableChanged = changed(variableSalaryKeys);
  const deductionsChanged = changed(salaryDeductionKeys);
  const totals = salaryTotals(matrix);
  // Totals carried by an older edit form describe its snapshot. Derive them from the
  // same current components protected by the database compare-and-set.
  if (patch) {
    for (const key of Object.keys(totals) as (keyof typeof totals)[]) {
      if (current && Object.hasOwn(current, key)) matrix[key] = current[key];
      else delete matrix[key];
    }
  }
  if (fixedChanged) matrix.totalFixed = totals.totalFixed;
  if (variableChanged) matrix.totalVariable = totals.totalVariable;
  if (deductionsChanged) matrix.totalDeductions = totals.totalDeductions;
  if (fixedChanged || variableChanged) matrix.totalSalary = totals.totalSalary;
  if (fixedChanged || variableChanged || deductionsChanged) matrix.netSalary = totals.netSalary;
  return matrix;
}

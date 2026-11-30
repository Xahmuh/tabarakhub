export const fixedKeys = ['basicSalary', 'housing', 'transportation'] as const;
export const variableKeys = ['jobResponsibilityBonus', 'longShiftIncentive', 'retentionBonus', 'bonus'] as const;
export const deductionKeys = ['gosi1Pct', 'ewaFees', 'othersDeduction', 'payrollDedLoan'] as const;
export const salaryKeys = [...fixedKeys, ...variableKeys, ...deductionKeys] as const;
export type SalaryKey = typeof salaryKeys[number];
export type SalaryDraft = Record<SalaryKey, string>;
type Baseline = Partial<Record<SalaryKey, unknown>>;
export type Assignment = { contract_template_id: string | null; shift_hours: number | null };

export type Template = {
  id: string; category: string; contract_title: string; shift_hours: number;
  default_basic_bhd: number; housing_bhd: number; transportation_bhd: number;
  responsibility_bonus_bhd: number; long_shift_incentive_bhd: number;
  retention_bonus_bhd: number; bonus_bhd: number;
  basic_deduction_percent: number; basic_deduction_bhd: number;
};

const editableTemplateKeys = [
  'contract_title', 'shift_hours', 'default_basic_bhd', 'housing_bhd', 'transportation_bhd',
  'responsibility_bonus_bhd', 'long_shift_incentive_bhd', 'retention_bonus_bhd', 'bonus_bhd',
  'basic_deduction_percent', 'basic_deduction_bhd',
] as const;
const map = {
  basicSalary: 'default_basic_bhd', housing: 'housing_bhd', transportation: 'transportation_bhd',
  jobResponsibilityBonus: 'responsibility_bonus_bhd', longShiftIncentive: 'long_shift_incentive_bhd',
  retentionBonus: 'retention_bonus_bhd', bonus: 'bonus_bhd', gosi1Pct: 'basic_deduction_bhd',
} as const satisfies Partial<Record<SalaryKey, keyof Template>>;

export function toFils(raw: string): number {
  const match = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(raw.trim());
  if (!match) throw new Error('Enter a non-negative BHD amount precise to a fils.');
  return Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0'));
}
const display = (v: unknown) => v == null ? '' : String(v);

export function salaryDraftFromMatrix(stored: Baseline | null): SalaryDraft {
  return Object.fromEntries(salaryKeys.map(key => [key, display(stored?.[key])])) as SalaryDraft;
}

export function fillEditableDraft(current: SalaryDraft, employeeCategory: string, template: Template): SalaryDraft {
  if (employeeCategory !== 'Pharmacist' || template.category !== employeeCategory) {
    throw new Error('Choose a template matching this pharmacist record.');
  }
  const next = { ...current };
  for (const key of Object.keys(map) as (keyof typeof map)[]) {
    next[key] = (toFils(String(template[map[key]])) / 1000).toFixed(3);
  }
  return next;
}

export function deductionForBasicEdit(basic: string, template: Template): string {
  if (!basic.trim()) return '';
  const rate = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(String(template.basic_deduction_percent));
  if (!rate) throw new Error('The template deduction percentage is invalid.');
  const hundredthsOfPercent = Number(rate[1]) * 100 + Number((rate[2] ?? '').padEnd(2, '0'));
  if (hundredthsOfPercent > 10000) throw new Error('The template deduction percentage is invalid.');
  const fils = (BigInt(toFils(basic)) * BigInt(hundredthsOfPercent) + 5000n) / 10000n;
  return (Number(fils) / 1000).toFixed(3);
}

export function salaryDraftTotals(draft: SalaryDraft) {
  const sum = (keys: readonly SalaryKey[]) => keys.reduce((total, key) =>
    total + (draft[key].trim() ? toFils(draft[key]) : 0), 0);
  const fixed = sum(fixedKeys);
  const variable = sum(variableKeys);
  const deductions = sum(deductionKeys);
  return { fixed, variable, deductions, gross: fixed + variable, net: fixed + variable - deductions };
}

export function salaryChangeRequest(stored: Baseline | null, draft: SalaryDraft) {
  const changes: Partial<Record<SalaryKey, number | null>> = {};
  const expected: Baseline = {};
  for (const key of salaryKeys) {
    const after = draft[key].trim();
    const prior = stored?.[key];
    if (after === display(prior).trim()) continue;
    const newValue = after === '' ? null : toFils(after) / 1000;
    if (newValue !== null && (typeof prior === 'number' || typeof prior === 'string') &&
      /^(\d{1,9})(?:\.(\d{1,3}))?$/.test(String(prior).trim()) && toFils(String(prior)) / 1000 === newValue) continue;
    if (stored && Object.hasOwn(stored, key)) expected[key] = prior;
    changes[key] = newValue;
  }
  return { changes, expected };
}

export function makeContractSalaryArgs(input: {
  employeeId: string; employeeCategory: string; template: Template;
  assignment: Assignment | null; desiredShiftHours: number | null;
  baseline: Baseline | null; draft: SalaryDraft;
}) {
  const { employeeId, employeeCategory, template, assignment, desiredShiftHours, baseline, draft } = input;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(employeeId) ||
    employeeCategory !== 'Pharmacist' || template.category !== employeeCategory) {
    throw new Error('A saved pharmacist employee and a matching template are required.');
  }
  const { changes, expected } = salaryChangeRequest(baseline, draft);
  return {
    p_employee_id: employeeId,
    p_template_id: template.id,
    p_expected_template: Object.fromEntries(editableTemplateKeys.map(key => [key, template[key]])),
    p_expected_assignment: assignment,
    p_shift_hours: desiredShiftHours,
    p_expected_values: expected,
    p_changes: changes,
  };
}

type Result = { employee_id: string; salary_matrix: Record<string, unknown> | null; assignment: Assignment };
type RpcCall = (args: ReturnType<typeof makeContractSalaryArgs>) => PromiseLike<{ data: unknown; error: unknown }>;
export async function saveContractSalary(
  call: RpcCall,
  input: Parameters<typeof makeContractSalaryArgs>[0],
): Promise<Result> {
  const { data, error } = await call(makeContractSalaryArgs(input));
  if (error) throw error;
  if (!data || typeof data !== 'object' || !('employee_id' in data) || data.employee_id !== input.employeeId ||
    !('assignment' in data) || !data.assignment || typeof data.assignment !== 'object' ||
    !('contract_template_id' in data.assignment) || data.assignment.contract_template_id !== input.template.id) {
    throw new Error('Contract salary save returned no matching record.');
  }
  return data as Result;
}

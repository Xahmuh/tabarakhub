import { isMissingContractTable } from '../../../lib/sharedContractStorage';
import { supabaseClient } from '../../../lib/supabaseClient';
import { readContractAssignment } from '../../project-settings/sharedContractTemplates';
import type { EmployeeSalaryMatrix } from '../../../services/workforceService';
import { saveContractSalary, type Template } from './contractSalaryDraft';

export const contractSalaryEditEnabled = import.meta.env?.VITE_WORKFORCE_CONTRACT_SALARY_EDIT_ENABLED === 'true';
export const isContractSalaryEmployeeId = (id: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export async function listPharmacistSalaryTemplates(): Promise<Template[] | null> {
  const { data, error } = await supabaseClient.from('hr_contract_templates')
    .select('id,category,contract_title,shift_hours,default_basic_bhd,housing_bhd,transportation_bhd,responsibility_bonus_bhd,long_shift_incentive_bhd,retention_bonus_bhd,bonus_bhd,basic_deduction_percent,basic_deduction_bhd')
    .eq('category', 'Pharmacist').order('shift_hours').order('template_number').returns<Template[]>();
  if (error && isMissingContractTable(error)) return null;
  if (error) throw error;
  return data ?? [];
}

export async function readContractSalarySnapshot(employeeId: string) {
  if (!isContractSalaryEmployeeId(employeeId)) throw new Error('A saved pharmacist employee is required.');
  const [{ data, error }, assignment] = await Promise.all([
    supabaseClient.from('employees').select('id,category,salary_matrix')
      .eq('id', employeeId).eq('category', 'Pharmacist')
      .maybeSingle<{ id: string; category: string; salary_matrix: EmployeeSalaryMatrix | null }>(),
    readContractAssignment(employeeId),
  ]);
  if (error) throw error;
  if (!data) throw new Error('Pharmacist employee record is unavailable.');
  return { employee: data, assignment };
}

export function persistContractSalary(input: Parameters<typeof saveContractSalary>[1]) {
  return saveContractSalary(args => supabaseClient.rpc('save_pharmacist_contract_salary', args), input);
}

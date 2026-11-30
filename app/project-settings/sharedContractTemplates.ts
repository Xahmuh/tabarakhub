import { isMissingContractTable } from '../../lib/sharedContractStorage';
import { supabaseClient } from '../../lib/supabaseClient';

export type SharedContractTemplate = {
  id: string;
  contract_title: string;
  category: string;
  shift_hours: number;
  total_salary_bhd: number;
  basic_deduction_percent: number;
  basic_deduction_bhd: number;
  net_salary_bhd: number;
};

type Assignment = { contract_template_id: string | null; shift_hours: number | null };

export async function listSharedContractTemplates(): Promise<SharedContractTemplate[] | null> {
  const { data, error } = await supabaseClient.from('hr_contract_templates')
    .select('id,contract_title,category,shift_hours,total_salary_bhd,basic_deduction_percent,basic_deduction_bhd,net_salary_bhd')
    .order('category').order('shift_hours').order('template_number');
  if (error && isMissingContractTable(error)) return null;
  if (error) throw error;
  return data ?? [];
}

export async function findContractEmployee(code: string) {
  const { data, error } = await supabaseClient.from('employees').select('id,code,full_name,category')
    .eq('code', code.trim().toUpperCase()).maybeSingle();
  if (error) throw error;
  return data;
}

export async function readContractAssignment(employeeId: string): Promise<Assignment | null> {
  const { data, error } = await supabaseClient.from('hr_employee_contract_assignments')
    .select('contract_template_id,shift_hours').eq('employee_id', employeeId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveContractAssignment(employeeId: string, assignment: Assignment, previous: Assignment | null) {
  const table = supabaseClient.from('hr_employee_contract_assignments');
  const write = !previous
    ? table.insert({ employee_id: employeeId, ...assignment })
    : table.update(assignment).eq('employee_id', employeeId)
      .filter('contract_template_id', previous.contract_template_id === null ? 'is' : 'eq', previous.contract_template_id)
      .filter('shift_hours', previous.shift_hours === null ? 'is' : 'eq', previous.shift_hours);
  const { data, error } = await write.select('contract_template_id,shift_hours').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('The assignment is unavailable or has changed. Search again before saving.');
  return data as Assignment;
}

export function normalizeAssignment(templateId: string, hours: string): Assignment {
  const shiftHours = hours.trim() ? Number(hours) : null;
  if (shiftHours !== null && (!Number.isFinite(shiftHours) || shiftHours <= 0 || shiftHours >= 1000 ||
    Math.abs(shiftHours * 100 - Math.round(shiftHours * 100)) > 1e-8)) {
    throw new Error('Enter a positive shift length with at most two decimal places.');
  }
  return { contract_template_id: templateId || null, shift_hours: shiftHours };
}

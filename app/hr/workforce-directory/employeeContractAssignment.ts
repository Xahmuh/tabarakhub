import { supabaseClient } from '../../../lib/supabaseClient';
import { isMissingContractTable } from '../../../lib/sharedContractStorage';

type ContractAssignmentRecord = {
  contract_template_id: string | null;
  shift_hours: number | null;
  hr_contract_templates: { contract_title: string } | null;
};

const employeeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function readProfileContractAssignment(employeeId: string): Promise<ContractAssignmentRecord | null | undefined> {
  if (!employeeUuid.test(employeeId)) return null;
  const { data, error } = await supabaseClient.from('hr_employee_contract_assignments')
    .select('contract_template_id,shift_hours,hr_contract_templates(contract_title)')
    .eq('employee_id', employeeId).maybeSingle<ContractAssignmentRecord>();
  if (error && isMissingContractTable(error)) return undefined;
  if (error) throw error;
  return data;
}

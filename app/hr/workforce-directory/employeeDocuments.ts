import type { Employee } from '../../../services/workforceService';

export type PharmacistDocuments = {
  id: string;
  passport_number: string | null;
  pp_expiry_date: string | null;
  wp_expiry_date: string | null;
};

export function employeeDocumentValues(employee: Employee, pharmacist?: PharmacistDocuments) {
  const matrix = employee.salary_matrix;
  const linked = employee.pharmacist_id && pharmacist?.id === employee.pharmacist_id ? pharmacist : undefined;
  const compare = (employeeValue?: string, pharmacistValue?: string | null) => {
    const own = employeeValue?.trim() || undefined;
    const external = pharmacistValue?.trim() || undefined;
    return { own, external: own === external ? undefined : external };
  };

  return {
    passport: compare(matrix?.expatPp || employee.passport_number, linked?.passport_number),
    passportExpiry: compare(matrix?.expatPpExpiryDate || matrix?.ppExpiryDate || employee.passport_expiry_date, linked?.pp_expiry_date),
    permitExpiry: compare(matrix?.wpExpiryDate || matrix?.visaExpiryDate || employee.wp_expiry_date, linked?.wp_expiry_date),
  };
}

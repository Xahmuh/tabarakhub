import type { RegisteredCr } from './crEntities';

const groupFooterAddresses: Record<string, string> = {
  '127506': 'Flat/Shop 0, Building 775, Road 77, Block 729, Jerdab, Kingdom of Bahrain',
  '106723': 'Flat/Shop 0, Building 109J, Road 11, Block 711, Tubli, Kingdom of Bahrain',
  '145842': 'Flat/Shop 0, Building 69A, Road 45, Block 743, Sanad, Kingdom of Bahrain',
  '172593': 'Flat/Shop 4, Building 1255, Road 1725, Block 1017, Damistan, Kingdom of Bahrain'
};

export function companyFooterAddress(company: RegisteredCr) {
  for (const cr of [company.cr_number, company.parent_cr_number]) {
    const group = cr?.trim().match(/^(\d+)(?:\s*[-–]\s*\d+)?$/)?.[1];
    const address = group && groupFooterAddresses[group];
    if (address) return address;
  }
  const address = company.address_en?.trim() || '';
  if (!address || /^(?:kingdom of )?bahrain[.,]*$/i.test(address) || /\p{Script=Arabic}/u.test(address)) return '';
  return address;
}

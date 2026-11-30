export function isMissingContractTable(error: { code: string }): boolean {
  return error.code === 'PGRST205' || error.code === '42P01';
}

export function activeDeliveryDrivers<T extends { isActive: boolean }>(drivers: readonly T[]): T[] {
  return drivers.filter(driver => driver.isActive === true);
}

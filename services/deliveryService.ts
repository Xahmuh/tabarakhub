import { supabaseClient } from '../lib/supabaseClient';
import { excludeVoidedDeliveryOrders } from './deliveryOrderVisibility';
import {
  BranchClassification,
  DeliveryArea,
  DeliveryBlock,
  DeliveryCostSetting,
  DeliveryDriver,
  DeliveryDriverMonthlyTarget,
  DeliveryDriverDutyReportRow,
  DeliveryLifecycleStatus,
  DeliveryMobileAppSettings,
  DeliveryOrder,
  DeliveryOrderEvent,
  DeliveryOrderLifecycleInput,
  DeliveryOrderInput,
  DeliveryPaymentCollectionStatus,
  DeliveryPaymentTypeConfig,
  DeliverySupervisor
} from '../types';
import {
  DEFAULT_DELIVERY_PAYMENT_TYPES,
  normalizeDeliveryPaymentCode,
  normalizeDeliveryPaymentLabel
} from '../lib/deliveryPaymentTypes';
import { generateUUID } from '../utils/uuid';
import { toBhdStorageValue } from '../utils/money';
import { toRecordingPayload } from '../lib/deliveryRecording';

const LIFECYCLE_STATUSES: DeliveryLifecycleStatus[] = ['recorded', 'assigned', 'picked_up', 'delivered', 'cancelled'];
const PAYMENT_COLLECTION_STATUSES: DeliveryPaymentCollectionStatus[] = ['paid', 'collect_on_delivery', 'partial'];
const DRIVER_MOBILE_ASSETS_BUCKET = 'driver-mobile-assets';
const DEFAULT_DELIVERY_MOBILE_APP_SETTINGS: DeliveryMobileAppSettings = {
  id: 'global',
  loginLogoUrl: '',
  footerLogoUrl: '',
  footerCredit: 'Developed by Ahmed Elsherbini',
  androidMinimumBuild: 1,
  androidLatestBuild: 1,
  androidLatestVersion: '0.1.0',
  androidApkUrl: '',
  targetCardEnabled: false,
  forceUpdateEnabled: false,
  forceUpdateTitle: 'Update required',
  forceUpdateMessage: 'A new driver app version is available. Please install the latest APK to continue.',
  updatedAt: null,
  updatedBy: null
};

const isValidDateKey = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
};

const toPaymentTypeConfig = (row: any): DeliveryPaymentTypeConfig => ({
  code: normalizeDeliveryPaymentCode(row.code),
  label: normalizeDeliveryPaymentLabel(row.label) || normalizeDeliveryPaymentCode(row.code),
  requiresBlock: row.requires_block !== false,
  isActive: row.is_active !== false,
  displayOrder: Number(row.sort_order ?? 100),
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const toDriver = (row: any, branchIds: string[] = []): DeliveryDriver => ({
  id: row.id,
  driverCode: row.driver_code || undefined,
  name: row.name,
  phone: row.phone || undefined,
  notes: row.notes || undefined,
  isActive: row.is_active,
  branchIds,
  authUserId: row.auth_user_id || null,
  isOnline: !!row.is_online,
  statusChangedAt: row.status_changed_at || null,
  lastSeenAt: row.last_seen_at || null,
  createdAt: row.created_at || null,
  updatedAt: row.updated_at || null
});

export interface DeliveryDriverDutyStatus {
  driverId: string;
  isIn: boolean;
  inBranchCode: string | null;
}

const toArea = (row: any): DeliveryArea => {
  return {
    id: row.id,
    name: row.name,
    governorate: row.governorate,
    supervisorId: null,
    supervisorName: undefined,
    supervisorUserId: null,
    notes: row.notes || undefined,
    isActive: row.is_active
  };
};

const getAreaAssignment = async (areaId?: string | null) => {
  if (!areaId) {
    return {
      areaId: null,
      areaName: null,
      governorate: null,
      supervisorId: null,
      supervisorName: null,
      supervisorUserId: null
    };
  }

  const { data, error } = await supabaseClient
    .from('delivery_areas')
    .select('id, name, governorate')
    .eq('id', areaId)
    .maybeSingle();
  if (error) throw error;

  return {
    areaId: data?.id || null,
    areaName: data?.name || null,
    governorate: data?.governorate || null,
    supervisorId: null,
    supervisorName: null,
    supervisorUserId: null
  };
};

const listPaymentTypes = async (includeInactive = false): Promise<DeliveryPaymentTypeConfig[]> => {
  const { data, error } = await supabaseClient
    .from('delivery_payment_types')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('label', { ascending: true });
  if (error || !data) {
    console.warn('Delivery payment types load failed; using safe defaults.', error);
    return DEFAULT_DELIVERY_PAYMENT_TYPES.filter(type => includeInactive || type.isActive);
  }
  const types = data.map(toPaymentTypeConfig);
  return types.filter(type => (includeInactive || type.isActive) && (includeInactive || type.code !== 'INTERNAL_TRANSFER'));
};

const resolvePaymentType = async (paymentType: string | null | undefined) => {
  const code = normalizeDeliveryPaymentCode(paymentType);
  if (!code) throw new Error('A valid payment type is required.');
  const config = (await listPaymentTypes(true)).find(type => type.code === code);
  if (!config) throw new Error('Payment type is not configured. Add it in Delivery Settings first.');
  if (!config.isActive) throw new Error('Selected payment type is inactive.');
  return config;
};

const normalizeBhd = (value: number | string | null | undefined) => toBhdStorageValue(value);

const toPaymentCollectionStatus = (value: string | null | undefined): DeliveryPaymentCollectionStatus =>
  PAYMENT_COLLECTION_STATUSES.includes(value as DeliveryPaymentCollectionStatus)
    ? value as DeliveryPaymentCollectionStatus
    : 'paid';

const isBenefitPayPayment = (paymentType: string | null | undefined) =>
  normalizeDeliveryPaymentCode(paymentType) === 'BP';

const normalizeBenefitPayReceivedTime = (
  paymentType: string | null | undefined,
  value: string | null | undefined
) => {
  if (!isBenefitPayPayment(paymentType)) return null;
  const text = String(value || '').trim();
  if (!text) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(text);
  if (!match) throw new Error('Benefit Pay received time must use HH:mm format.');
  return `${match[1]}:${match[2]}`;
};

const normalizeOrderInput = async (input: DeliveryOrderInput): Promise<DeliveryOrderInput> => {
  const branchId = input.branchId?.trim();
  const orderDate = input.orderDate?.trim();
  const paymentTypeConfig = await resolvePaymentType(input.paymentType);
  const paymentType = paymentTypeConfig.code;
  const usesExternalChannel = !paymentTypeConfig.requiresBlock;
  const valueBhd = Number(normalizeBhd(input.valueBhd));
  const blockNumber = input.blockNumber?.trim() || null;
  const benefitPayReceivedTime = normalizeBenefitPayReceivedTime(paymentType, input.benefitPayReceivedTime);
  const paymentCollectionStatus = usesExternalChannel ? 'paid' : toPaymentCollectionStatus(input.paymentCollectionStatus);
  let amountReceivedInput: number | string = input.amountReceivedBhd === null || input.amountReceivedBhd === undefined
    ? paymentCollectionStatus === 'paid' ? input.valueBhd : 0
    : input.amountReceivedBhd;
  let amountReceivedBhd = Number(normalizeBhd(amountReceivedInput));
  const cashHandedToDriverInput = usesExternalChannel ? 0 : input.cashHandedToDriverBhd || 0;
  const cashHandedToDriverBhd = Number(normalizeBhd(cashHandedToDriverInput));
  const driverPaymentNote = usesExternalChannel ? null : input.driverPaymentNote?.trim() || null;

  if (!branchId) throw new Error('Branch is required for delivery orders.');
  if (!orderDate || !isValidDateKey(orderDate)) throw new Error('A valid order date is required.');
  if (!Number.isFinite(valueBhd) || valueBhd <= 0) throw new Error('Order value must be greater than zero.');
  if (!Number.isFinite(cashHandedToDriverBhd) || cashHandedToDriverBhd < 0) {
    throw new Error('Cash handed to driver must be zero or greater.');
  }
  if (paymentTypeConfig.requiresBlock && !blockNumber) {
    throw new Error(`Block number is required for ${paymentTypeConfig.label} delivery orders.`);
  }
  if (paymentCollectionStatus === 'paid') {
    amountReceivedInput = input.valueBhd;
    amountReceivedBhd = valueBhd;
  } else if (paymentCollectionStatus === 'collect_on_delivery') {
    amountReceivedInput = 0;
    amountReceivedBhd = 0;
  } else {
    if (!Number.isFinite(amountReceivedBhd) || amountReceivedBhd <= 0 || amountReceivedBhd >= valueBhd) {
      throw new Error('Partial payment requires the received amount to be greater than zero and less than the order value.');
    }
  }

  return {
    ...input,
    branchId,
    orderDate,
    valueBhd: normalizeBhd(input.valueBhd),
    paymentType,
    paymentCollectionStatus,
    amountReceivedBhd: normalizeBhd(amountReceivedInput),
    cashHandedToDriverBhd: normalizeBhd(cashHandedToDriverInput),
    benefitPayReceivedTime,
    driverPaymentNote,
    pharmacistId: input.pharmacistId || null,
    pharmacistName: input.pharmacistName?.trim() || null,
    driverId: usesExternalChannel ? null : input.driverId || null,
    blockNumber: paymentTypeConfig.requiresBlock ? blockNumber : null,
    notes: input.notes?.trim() || undefined
  };
};

const resolveActivePharmacistForBranch = async (branchId: string, pharmacistId?: string | null) => {
  if (!pharmacistId) return null;

  const { data: assignment, error: assignmentError } = await supabaseClient
    .from('pharmacist_branches')
    .select('pharmacist_id')
    .eq('branch_id', branchId)
    .eq('pharmacist_id', pharmacistId)
    .maybeSingle();
  if (assignmentError) throw assignmentError;
  if (!assignment) throw new Error('Selected pharmacist is not assigned to this branch.');

  const { data: pharmacist, error: pharmacistError } = await supabaseClient
    .from('pharmacists')
    .select('name, is_active')
    .eq('id', pharmacistId)
    .maybeSingle();
  if (pharmacistError) throw pharmacistError;
  if (!pharmacist?.is_active) throw new Error('Selected pharmacist is inactive or unavailable.');
  return pharmacist.name as string;
};

const resolveActiveDriverForBranch = async (branchId: string, driverId?: string | null) => {
  if (!driverId) return;

  const { data: assignment, error: assignmentError } = await supabaseClient
    .from('delivery_driver_branches')
    .select('driver_id')
    .eq('branch_id', branchId)
    .eq('driver_id', driverId)
    .maybeSingle();
  if (assignmentError) throw assignmentError;
  if (!assignment) {
    const { count: branchAssignmentCount, error: branchAssignmentError } = await supabaseClient
      .from('delivery_driver_branches')
      .select('driver_id', { count: 'exact', head: true })
      .eq('branch_id', branchId);
    if (branchAssignmentError) throw branchAssignmentError;
    if ((branchAssignmentCount || 0) > 0) {
      throw new Error('Selected driver is not assigned to this branch. Assign drivers from Access Control before recording or dispatching orders.');
    }
  }

  const { data, error } = await supabaseClient
    .from('delivery_drivers')
    .select('id, is_active')
    .eq('id', driverId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.is_active) throw new Error('Selected driver is inactive or unavailable.');
};

const toLifecycleStatus = (value: string | null | undefined): DeliveryLifecycleStatus =>
  LIFECYCLE_STATUSES.includes(value as DeliveryLifecycleStatus)
    ? value as DeliveryLifecycleStatus
    : 'recorded';

const toOrderKind = (value: string | null | undefined) =>
  value === 'internal_transfer' ? 'internal_transfer' : 'actual_delivery';

const toOrder = (row: any): DeliveryOrder => ({
  externalSource: row.external_source || null,
  externalOrderId: row.external_order_id || null,
  dispatchMode: row.dispatch_mode || 'system',
  locationUrl: null,
  customerAddress: null,
  id: row.id,
  orderNumber: row.order_number || null,
  branchId: row.branch_id,
  branchName: row.branch?.name,
  orderDate: row.order_date,
  orderTime: row.order_time || null,
  valueBhd: Number(row.value_bhd || 0),
  paymentType: row.payment_type,
  paymentCollectionStatus: toPaymentCollectionStatus(row.payment_collection_status),
  amountReceivedBhd: Number(row.amount_received_bhd ?? row.value_bhd ?? 0),
  amountToCollectBhd: Number(row.amount_to_collect_bhd || 0),
  cashHandedToDriverBhd: Number(row.cash_handed_to_driver_bhd || 0),
  benefitPayReceivedTime: row.benefit_pay_received_time || null,
  benefitPayAutoConfirmedAt: row.benefit_pay_auto_confirmed_at || null,
  driverPaymentNote: row.driver_payment_note || null,
  driverPaymentCollectedAt: row.driver_payment_collected_at || null,
  driverPaymentCollectedAmountBhd: Number(row.driver_payment_collected_amount_bhd || 0),
  driverReconciliationExpectedBhd: Number(row.driver_reconciliation_expected_bhd || 0),
  driverReconciliationReturnedBhd: Number(row.driver_reconciliation_returned_bhd || 0),
  driverReconciliationVarianceBhd: Number(row.driver_reconciliation_variance_bhd || 0),
  driverReconciledAt: row.driver_reconciled_at || null,
  driverReconciledBy: row.driver_reconciled_by || null,
  driverReconciliationNote: row.driver_reconciliation_note || null,
  orderKind: toOrderKind(row.order_kind),
  pharmacistId: row.pharmacist_id,
  pharmacistName: row.pharmacist_name || row.pharmacist?.name || null,
  driverId: row.driver_id,
  driverCode: row.driver?.driver_code || null,
  driverName: row.driver?.name || (row.driver_id ? row.driver_name : null) || null,
  recordedDriverId: row.recorded_driver_id || null,
  recordedDriverCode: row.recorded_driver?.driver_code || null,
  recordedDriverName: row.recorded_driver?.name || null,
  transferFromBranchId: row.transfer_from_branch_id || null,
  transferFromBranchCode: row.transfer_from_branch?.code || null,
  transferFromBranchName: row.transfer_from_branch?.name || null,
  transferToBranchId: row.transfer_to_branch_id || null,
  transferToBranchCode: row.transfer_to_branch?.code || null,
  transferToBranchName: row.transfer_to_branch?.name || null,
  blockNumber: row.block_number,
  areaName: row.area_name,
  governorate: row.governorate,
  isOutsideGovernorate: !!row.is_outside_governorate,
  notes: row.notes || undefined,
  createdAt: row.created_at,
  deliveryStatus: toLifecycleStatus(row.delivery_status),
  assignedAt: row.assigned_at || null,
  pickedUpAt: row.picked_up_at || null,
  deliveredAt: row.delivered_at || null,
  cancelledAt: row.cancelled_at || null,
  cancelledReason: row.cancelled_reason || null,
  pickupBatchId: row.pickup_batch_id || null,
  batchDeliverySequence: row.batch_delivery_sequence ?? null,
  lifecycleUpdatedAt: row.lifecycle_updated_at || null
});

const toOrderEvent = (row: any): DeliveryOrderEvent => ({
  id: row.id,
  orderId: row.order_id,
  branchId: row.branch_id,
  branchName: row.branch?.name || null,
  eventType: toLifecycleStatus(row.event_type),
  previousStatus: row.previous_status ? toLifecycleStatus(row.previous_status) : null,
  newStatus: toLifecycleStatus(row.new_status),
  driverId: row.driver_id,
  driverCode: row.driver?.driver_code || null,
  driverName: row.driver?.name || null,
  actorUserId: row.actor_user_id,
  actorRole: row.actor_role,
  notes: row.notes,
  idempotencyKey: row.idempotency_key,
  metadata: row.metadata || {},
  createdAt: row.created_at
});

const toBlock = (row: any): DeliveryBlock => ({
  blockNumber: row.block_number,
  areaId: row.area_id,
  areaName: row.area_name,
  governorate: row.governorate,
  isActive: row.is_active
});

const toDriverMonthlyTarget = (row: any): DeliveryDriverMonthlyTarget => ({
  id: row.id,
  driverId: row.driver_id,
  targetMonth: row.target_month,
  targetActualDeliveries: Number(row.target_actual_deliveries || 0),
  targetIncentiveBhd: Number(row.target_incentive_bhd || 0),
  overTargetIncentivePerOrderBhd: Number(row.over_target_incentive_per_order_bhd || 0),
  notes: row.notes || null,
  isActive: row.is_active !== false,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const toMobileAppSettings = (row: any): DeliveryMobileAppSettings => ({
  id: 'global',
  loginLogoUrl: row?.login_logo_url || '',
  footerLogoUrl: row?.footer_logo_url || '',
  footerCredit: row?.footer_credit || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.footerCredit,
  androidMinimumBuild: Number(row?.android_minimum_build || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.androidMinimumBuild),
  androidLatestBuild: Number(row?.android_latest_build || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.androidLatestBuild),
  androidLatestVersion: row?.android_latest_version || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.androidLatestVersion,
  androidApkUrl: row?.android_apk_url || '',
  targetCardEnabled: row?.target_card_enabled === true,
  forceUpdateEnabled: row?.force_update_enabled === true,
  forceUpdateTitle: row?.force_update_title || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.forceUpdateTitle,
  forceUpdateMessage: row?.force_update_message || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.forceUpdateMessage,
  updatedAt: row?.updated_at || null,
  updatedBy: row?.updated_by || null
});

const normalizeImageUrl = (value?: string | null) => value?.trim() || '';

const cleanBlockSearchTerm = (value: string) => value.trim().replace(/[,%()]/g, ' ').replace(/\s+/g, ' ');

const ORDER_SELECT_BASE = `
  *,
  branch:branches!delivery_orders_branch_id_fkey(code, name),
  driver:delivery_drivers(name, driver_code),
  pharmacist:pharmacists(name),
  transfer_from_branch:branches!delivery_orders_transfer_from_branch_id_fkey(code, name),
  transfer_to_branch:branches!delivery_orders_transfer_to_branch_id_fkey(code, name)
`;
const ORDER_SELECT = (import.meta as any).env?.VITE_DELIVERY_RECORDING_V1 === '1'
  ? ORDER_SELECT_BASE.replace('driver:delivery_drivers(', 'driver:delivery_drivers!driver_id(')
    + ', recorded_driver:delivery_drivers!recorded_driver_id(name, driver_code)'
  : ORDER_SELECT_BASE;

export interface DeliveryOrderFilters {
  branchId?: string;
  branchIds?: string[];
  dateFrom?: string;
  dateTo?: string;
  paymentType?: string;
  paymentTypes?: string[];
  driverIds?: string[];
  recordedDriverIds?: string[];
  pharmacistIds?: string[];
  governorates?: string[];
  orderKind?: string;
  driverId?: string;
  recordedDriverId?: string;
  pharmacistId?: string;
  governorate?: string;
}

export interface DeliveryOrderEventFilters {
  orderId?: string;
  branchId?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
}

export interface DeliveryDriverDutyFilters {
  driverId?: string;
  dateFrom: string;
  dateTo: string;
}

export const deliveryService = {
  orders: {
    list: async (filters: DeliveryOrderFilters = {}): Promise<DeliveryOrder[]> => {
      // Supabase query builders are mutable, so build a fresh one per page.
      const buildQuery = () => {
        let query = supabaseClient.from('delivery_orders').select(ORDER_SELECT);
        query = query.is('deleted_at', null);
        if (filters.branchIds && filters.branchIds.length > 0) {
          query = query.in('branch_id', filters.branchIds);
        } else if (filters.branchId && filters.branchId !== 'all') {
          query = query.eq('branch_id', filters.branchId);
        }
        if (filters.dateFrom) query = query.gte('order_date', filters.dateFrom);
        if (filters.dateTo) query = query.lte('order_date', filters.dateTo);
        if (filters.paymentTypes && filters.paymentTypes.length > 0) query = query.in('payment_type', filters.paymentTypes);
        else if (filters.paymentType && filters.paymentType !== 'all') query = query.eq('payment_type', filters.paymentType);
        if (filters.orderKind && filters.orderKind !== 'all') query = query.eq('order_kind', filters.orderKind);
        if (filters.driverIds && filters.driverIds.length > 0) query = query.in('driver_id', filters.driverIds);
        else if (filters.driverId && filters.driverId !== 'all') query = query.eq('driver_id', filters.driverId);
        if (filters.recordedDriverIds && filters.recordedDriverIds.length > 0) query = query.in('recorded_driver_id', filters.recordedDriverIds);
        else if (filters.recordedDriverId && filters.recordedDriverId !== 'all') query = query.eq('recorded_driver_id', filters.recordedDriverId);
        if (filters.pharmacistIds && filters.pharmacistIds.length > 0) query = query.in('pharmacist_id', filters.pharmacistIds);
        else if (filters.pharmacistId && filters.pharmacistId !== 'all') query = query.eq('pharmacist_id', filters.pharmacistId);
        if (filters.governorates && filters.governorates.length > 0) query = query.in('governorate', filters.governorates);
        else if (filters.governorate && filters.governorate !== 'all') query = query.eq('governorate', filters.governorate);
        return query;
      };

      const all: any[] = [];
      let from = 0;
      const pageSize = 1000;
      // Paginate to cover long ranges without silently truncating.
      for (;;) {
        const { data, error } = await buildQuery()
          .order('order_date', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        all.push(...data);
        if (data.length < pageSize || all.length >= 50000) break;
        from += pageSize;
      }
      return excludeVoidedDeliveryOrders(all.map(toOrder));
    },

    insert: async (input: DeliveryOrderInput): Promise<DeliveryOrder> => {
      if ((import.meta as any).env?.VITE_DELIVERY_RECORDING_V1 === '1' && input.orderKind !== 'internal_transfer') {
        if (!input.idempotencyKey) throw new Error('Save a stable recording request key before submission.');
        const payload = toRecordingPayload(input);
        const rpcName = 'customer_phone' in payload && payload.customer_phone
          ? 'app_delivery_record_customer_order' : 'app_record_delivery';
        const { data, error } = await supabaseClient.rpc(rpcName, {
          p_payload: payload, p_request_key: input.idempotencyKey,
        });
        if (error) throw error;
        return toOrder((data as any).order);
      }
      if (input.dispatchMode === 'log_only') throw new Error('Log Only requires the approved recording upgrade.');
      const normalized = await normalizeOrderInput(input);
      const pharmacistName = await resolveActivePharmacistForBranch(normalized.branchId, normalized.pharmacistId);
      await resolveActiveDriverForBranch(normalized.branchId, normalized.driverId);
      const { data: session } = await supabaseClient.auth.getSession();

      if (normalized.driverId) {
        const { data: orderId, error: assignError } = await supabaseClient.rpc('app_delivery_record_and_assign_order' as any, {
          p_branch_id: normalized.branchId,
          p_order_date: normalized.orderDate,
          p_value_bhd: normalized.valueBhd,
          p_payment_type: normalized.paymentType,
          p_pharmacist_id: normalized.pharmacistId || null,
          p_driver_id: normalized.driverId,
          p_block_number: normalized.blockNumber,
          p_notes: normalized.notes || null,
          p_payment_collection_status: normalized.paymentCollectionStatus || 'paid',
          p_amount_received_bhd: normalized.amountReceivedBhd ?? null,
          p_cash_handed_to_driver_bhd: normalized.cashHandedToDriverBhd ?? 0,
          p_driver_payment_note: normalized.driverPaymentNote || null,
          p_benefit_pay_received_time: normalized.benefitPayReceivedTime || null
        });
        if (assignError) throw assignError;

        const { data, error } = await supabaseClient
          .from('delivery_orders')
          .select(ORDER_SELECT)
          .eq('id', orderId as string)
          .single();
        if (error) throw error;
        return toOrder(data);
      }

      const payload = {
        branch_id: normalized.branchId,
        order_date: normalized.orderDate,
        value_bhd: normalized.valueBhd,
        payment_type: normalized.paymentType,
        payment_collection_status: normalized.paymentCollectionStatus || 'paid',
        amount_received_bhd: normalized.amountReceivedBhd ?? normalized.valueBhd,
        cash_handed_to_driver_bhd: normalized.cashHandedToDriverBhd ?? 0,
        benefit_pay_received_time: normalized.benefitPayReceivedTime || null,
        driver_payment_note: normalized.driverPaymentNote || null,
        order_kind: normalized.orderKind || 'actual_delivery',
        pharmacist_id: normalized.pharmacistId || null,
        pharmacist_name: pharmacistName || null,
        driver_id: normalized.driverId || null,
        block_number: normalized.blockNumber,
        notes: normalized.notes || null,
        created_by: session.session?.user?.id || null
      };
      const { data, error } = await supabaseClient
        .from('delivery_orders')
        .insert([payload])
        .select(ORDER_SELECT)
        .single();
      if (error) throw error;
      return toOrder(data);
    },

    update: async (id: string, input: Partial<DeliveryOrderInput>): Promise<DeliveryOrder> => {
      const { data: session } = await supabaseClient.auth.getSession();
      const payload: any = { updated_at: new Date().toISOString(), updated_by: session.session?.user?.id || null };
      let currentBranchId: string | null = null;
      const getCurrentBranchId = async () => {
        if (currentBranchId) return currentBranchId;
        const { data: current, error: currentError } = await supabaseClient
          .from('delivery_orders')
          .select('branch_id')
          .eq('id', id)
          .single();
        if (currentError) throw currentError;
        currentBranchId = current.branch_id;
        return currentBranchId;
      };
      if (input.orderDate !== undefined) {
        const orderDate = input.orderDate.trim();
        if (!isValidDateKey(orderDate)) throw new Error('A valid order date is required.');
        payload.order_date = orderDate;
      }
      if (input.valueBhd !== undefined) {
        const valueBhd = Number(normalizeBhd(input.valueBhd));
        if (!Number.isFinite(valueBhd) || valueBhd <= 0) throw new Error('Order value must be greater than zero.');
        payload.value_bhd = normalizeBhd(input.valueBhd);
      }
      if (input.paymentType !== undefined) {
        const paymentTypeConfig = await resolvePaymentType(input.paymentType);
        payload.payment_type = paymentTypeConfig.code;
        if (!paymentTypeConfig.requiresBlock) {
          payload.block_number = null;
          payload.driver_id = null;
          payload.payment_collection_status = 'paid';
          payload.cash_handed_to_driver_bhd = 0;
          payload.driver_payment_note = null;
          payload.benefit_pay_received_time = null;
        }
      }
      if (input.pharmacistId !== undefined) payload.pharmacist_id = input.pharmacistId;
      if (input.pharmacistName !== undefined) payload.pharmacist_name = input.pharmacistName;
      if (input.driverId !== undefined) {
        if (input.driverId) await resolveActiveDriverForBranch(await getCurrentBranchId(), input.driverId);
        payload.driver_id = input.driverId || null;
      }
      if (input.recordedDriverId !== undefined) payload.recorded_driver_id = input.recordedDriverId;
      if (input.blockNumber !== undefined) payload.block_number = input.blockNumber?.trim() || null;
      if (input.notes !== undefined) payload.notes = input.notes?.trim() || null;
      if (input.paymentCollectionStatus !== undefined) {
        payload.payment_collection_status = toPaymentCollectionStatus(input.paymentCollectionStatus);
      }
      if (input.amountReceivedBhd !== undefined) {
        const amountReceivedBhd = Number(normalizeBhd(input.amountReceivedBhd || 0));
        if (!Number.isFinite(amountReceivedBhd) || amountReceivedBhd < 0) {
          throw new Error('Received amount must be zero or greater.');
        }
        payload.amount_received_bhd = normalizeBhd(input.amountReceivedBhd || 0);
      }
      if (input.cashHandedToDriverBhd !== undefined) {
        const cashHandedToDriverBhd = Number(normalizeBhd(input.cashHandedToDriverBhd || 0));
        if (!Number.isFinite(cashHandedToDriverBhd) || cashHandedToDriverBhd < 0) {
          throw new Error('Cash handed to driver must be zero or greater.');
        }
        payload.cash_handed_to_driver_bhd = normalizeBhd(input.cashHandedToDriverBhd || 0);
      }
      if (input.benefitPayReceivedTime !== undefined) {
        payload.benefit_pay_received_time = normalizeBenefitPayReceivedTime(
          payload.payment_type || input.paymentType || 'BP',
          input.benefitPayReceivedTime
        );
      }
      if (input.driverPaymentNote !== undefined) payload.driver_payment_note = input.driverPaymentNote?.trim() || null;
      if (payload.payment_type) {
        const paymentTypeConfig = await resolvePaymentType(payload.payment_type);
        if (!paymentTypeConfig.requiresBlock) {
          payload.block_number = null;
          payload.driver_id = null;
          payload.payment_collection_status = 'paid';
          payload.cash_handed_to_driver_bhd = 0;
          payload.driver_payment_note = null;
          payload.benefit_pay_received_time = null;
        }
        if (!isBenefitPayPayment(paymentTypeConfig.code)) {
          payload.benefit_pay_received_time = null;
        }
      }

      if (input.pharmacistId) {
        payload.pharmacist_name = await resolveActivePharmacistForBranch(await getCurrentBranchId(), input.pharmacistId);
      } else if (input.pharmacistId === null) {
        payload.pharmacist_name = null;
      }

      const { data, error } = await supabaseClient
        .from('delivery_orders')
        .update(payload)
        .eq('id', id)
        .select(ORDER_SELECT)
        .single();
      if (error) throw error;
      return toOrder(data);
    },

    editAutoConfirmedBenefitPayTime: async (orderId: string, receivedTime: string): Promise<string> => {
      const { data, error } = await supabaseClient.rpc('app_delivery_edit_auto_confirmed_bp_time' as any, {
        p_order_id: orderId,
        p_received_time: receivedTime
      });
      if (error) throw error;
      if (typeof data !== 'string') throw new Error('Benefit Pay receipt time was not saved.');
      return data;
    },

    delete: async (id: string) => {
      const { error } = await supabaseClient.rpc('app_delivery_delete_recorded_order' as any, {
        p_order_id: id
      });
      if (error) throw error;
      return true;
    },

    voidRecordedOnly: async (id: string, reason: string) => {
      const { error } = await supabaseClient.rpc('app_delivery_void_recorded_only' as any, {
        p_order_id: id,
        p_reason: reason
      });
      if (error) throw error;
      return true;
    },

    voidTalabat: async (id: string, reason: string) => {
      const { error } = await supabaseClient.rpc('app_delivery_void_talabat_order' as any, {
        p_order_id: id,
        p_reason: reason
      });
      if (error) throw error;
      return true;
    },

    reconcilePayment: async (
      id: string,
      collectedAmountBhd?: number | null,
      driverReturnedBhd?: number | null,
      notes?: string | null
    ): Promise<DeliveryOrder> => {
      const { data: orderId, error: reconcileError } = await supabaseClient.rpc('app_delivery_reconcile_payment' as any, {
        p_order_id: id,
        p_collected_amount_bhd: collectedAmountBhd ?? null,
        p_notes: notes ?? null,
        p_driver_returned_bhd: driverReturnedBhd ?? null
      });
      if (reconcileError) throw reconcileError;

      const { data, error } = await supabaseClient
        .from('delivery_orders')
        .select(ORDER_SELECT)
        .eq('id', orderId as string)
        .single();
      if (error) throw error;
      return toOrder(data);
    },

    /** Possible duplicate: same branch/date/value/payment/driver created in the last N minutes. */
    findRecentDuplicate: async (input: DeliveryOrderInput, windowMinutes = 10): Promise<DeliveryOrder | null> => {
      const normalized = await normalizeOrderInput(input);
      const since = new Date(Date.now() - windowMinutes * 60 * 1000).toISOString();
      let query = supabaseClient
        .from('delivery_orders')
        .select(ORDER_SELECT)
        .eq('branch_id', normalized.branchId)
        .eq('order_date', normalized.orderDate)
        .eq('value_bhd', normalized.valueBhd)
        .eq('payment_type', normalized.paymentType)
        .gte('created_at', since)
        .limit(1);
      if (normalized.driverId) query = query.eq('driver_id', normalized.driverId);
      const { data, error } = await query;
      if (error) return null;
      return data && data.length > 0 ? toOrder(data[0]) : null;
    }
  },

  lifecycle: {
    listEvents: async (filters: DeliveryOrderEventFilters = {}): Promise<DeliveryOrderEvent[]> => {
      let query = supabaseClient
        .from('delivery_order_events')
        .select('*, driver:delivery_drivers(name, driver_code), branch:branches(name)')
        .order('created_at', { ascending: false })
        .limit(filters.limit || 200);
      if (filters.orderId) query = query.eq('order_id', filters.orderId);
      if (filters.branchId && filters.branchId !== 'all') query = query.eq('branch_id', filters.branchId);
      if (filters.dateFrom) query = query.gte('created_at', `${filters.dateFrom}T00:00:00`);
      if (filters.dateTo) query = query.lte('created_at', `${filters.dateTo}T23:59:59.999`);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(toOrderEvent);
    },

    transition: async (input: DeliveryOrderLifecycleInput): Promise<DeliveryOrderEvent> => {
      if (!input.orderId) throw new Error('Delivery order is required.');
      if (!LIFECYCLE_STATUSES.includes(input.nextStatus)) throw new Error('A valid delivery status is required.');
      if (input.driverId) {
        const { data: current, error: currentError } = await supabaseClient
          .from('delivery_orders')
          .select('branch_id')
          .eq('id', input.orderId)
          .single();
        if (currentError) throw currentError;
        await resolveActiveDriverForBranch(current.branch_id, input.driverId);
      }
      const { data, error } = await supabaseClient.rpc('app_delivery_transition_order', {
        p_order_id: input.orderId,
        p_next_status: input.nextStatus,
        p_driver_id: input.driverId || null,
        p_notes: input.notes?.trim() || null,
        p_idempotency_key: input.idempotencyKey || null
      });
      if (error) throw error;
      return toOrderEvent(data);
    },

    returnOrder: async (input: Omit<DeliveryOrderLifecycleInput, 'nextStatus' | 'driverId'>): Promise<DeliveryOrderEvent> => {
      if (!input.orderId) throw new Error('Delivery order is required.');
      const { data, error } = await supabaseClient.rpc('app_delivery_return_order' as any, {
        p_order_id: input.orderId,
        p_notes: input.notes?.trim() || null,
        p_idempotency_key: input.idempotencyKey || null
      });
      if (error) throw error;
      return toOrderEvent(data);
    },

    customerReturnCompletedOrder: async (orderId: string, notes?: string | null): Promise<boolean> => {
      const { error } = await supabaseClient.rpc('app_delivery_customer_return_completed_order' as any, {
        p_order_id: orderId, p_notes: notes?.trim() || null
      });
      if (error) throw error;
      return true;
    },

    cancelCustomerOrder: async (input: Pick<DeliveryOrderLifecycleInput, 'orderId' | 'notes'>): Promise<boolean> => {
      if (!input.orderId) throw new Error('Delivery order is required.');
      const { error } = await supabaseClient.rpc('app_delivery_cancel_customer_order' as any, {
        p_order_id: input.orderId,
        p_notes: input.notes?.trim() || null
      });
      if (error) throw error;
      return true;
    },

    cancelRecordedOnlyOrder: async (input: Pick<DeliveryOrderLifecycleInput, 'orderId' | 'notes'>): Promise<boolean> => {
      if (!input.orderId) throw new Error('Delivery order is required.');
      const { error } = await supabaseClient.rpc('app_delivery_cancel_recorded_only_order' as any, {
        p_order_id: input.orderId,
        p_notes: input.notes?.trim() || null
      });
      if (error) throw error;
      return true;
    }
  },

  paymentTypes: {
    list: listPaymentTypes,
    upsert: async (paymentType: Partial<DeliveryPaymentTypeConfig>): Promise<DeliveryPaymentTypeConfig> => {
      const code = normalizeDeliveryPaymentCode(paymentType.code || paymentType.label);
      const label = normalizeDeliveryPaymentLabel(paymentType.label || code);
      if (!code) throw new Error('Payment code is required.');
      if (!label) throw new Error('Payment label is required.');
      const payload = {
        code,
        label,
        requires_block: paymentType.requiresBlock !== false,
        is_active: paymentType.isActive ?? true,
        sort_order: Number.isFinite(paymentType.displayOrder) ? paymentType.displayOrder : 100,
        updated_at: new Date().toISOString()
      };
      const { data, error } = await supabaseClient
        .from('delivery_payment_types')
        .upsert(payload, { onConflict: 'code' })
        .select()
        .single();
      if (error) throw error;
      return toPaymentTypeConfig(data);
    }
  },

  drivers: {
    listDropdownDutyStatus: async (branchId: string): Promise<DeliveryDriverDutyStatus[]> => {
      const { data, error } = await supabaseClient.rpc('app_delivery_driver_dropdown_status' as any, {
        p_branch_id: branchId
      });
      if (error) throw error;
      return ((data || []) as Array<{ driver_id: string; is_in: boolean; in_branch_code: string | null }>).map(row => ({
        driverId: row.driver_id,
        isIn: row.is_in === true,
        inBranchCode: row.is_in ? row.in_branch_code : null
      }));
    },
    list: async (includeInactive = false): Promise<DeliveryDriver[]> => {
      let query = supabaseClient.from('delivery_drivers').select('*').order('name');
      if (!includeInactive) query = query.eq('is_active', true);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(d => toDriver(d));
    },
    listByBranch: async (branchId: string, includeInactive = false): Promise<DeliveryDriver[]> => {
      if (!branchId) return [];
      const { data: assignments, error: assignmentError } = await supabaseClient
        .from('delivery_driver_branches')
        .select('driver_id')
        .eq('branch_id', branchId);
      if (assignmentError) throw assignmentError;

      const driverIds = Array.from(new Set((assignments || [])
        .map((row: any) => row.driver_id)
        .filter(Boolean)));
      if (driverIds.length === 0) {
        return deliveryService.drivers.list(includeInactive);
      }

      let query = supabaseClient
        .from('delivery_drivers')
        .select('*')
        .in('id', driverIds)
        .order('name');
      if (!includeInactive) query = query.eq('is_active', true);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(driver => toDriver(driver, [branchId]));
    },
    upsert: async (driver: Partial<DeliveryDriver>): Promise<DeliveryDriver> => {
      const payload: any = {
        name: driver.name?.trim(),
        phone: driver.phone || null,
        notes: driver.notes || null,
        is_active: driver.isActive ?? true,
        updated_at: new Date().toISOString()
      };
      if (driver.id) payload.id = driver.id;
      const { data, error } = await supabaseClient.from('delivery_drivers').upsert(payload).select().single();
      if (error) throw error;
      return toDriver(data);
    },
    delete: async (id: string) => {
      const { error } = await supabaseClient.from('delivery_drivers').delete().eq('id', id);
      if (error) {
        const message = String(error.message || '');
        if (
          message.toLowerCase().includes('foreign key')
          || message.toLowerCase().includes('violates')
          || error.code === '23503'
        ) {
          throw new Error('This driver has delivery history or pickup batches. Deactivate the driver instead to preserve audit records.');
        }
        throw error;
      }
      return true;
    },
    deactivate: async (id: string) => {
      const { error } = await supabaseClient.from('delivery_drivers').update({ is_active: false }).eq('id', id);
      if (error) throw error;
      return true;
    }
  },

  driverTargets: {
    list: async (targetMonth: string, driverId?: string | null): Promise<DeliveryDriverMonthlyTarget[]> => {
      if (!isValidDateKey(targetMonth)) throw new Error('A valid target month is required.');
      let query = supabaseClient
        .from('delivery_driver_monthly_targets')
        .select('*')
        .eq('target_month', targetMonth)
        .order('target_month', { ascending: false });
      if (driverId) query = query.eq('driver_id', driverId);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(toDriverMonthlyTarget);
    },
    upsert: async (target: DeliveryDriverMonthlyTarget): Promise<DeliveryDriverMonthlyTarget> => {
      if (!target.driverId) throw new Error('Driver is required for monthly target.');
      if (!isValidDateKey(target.targetMonth)) throw new Error('A valid target month is required.');
      const targetActualDeliveries = Math.max(0, Math.floor(Number(target.targetActualDeliveries || 0)));
      const targetIncentiveBhd = Math.max(0, Number(target.targetIncentiveBhd || 0));
      const overTargetIncentivePerOrderBhd = Math.max(0, Number(target.overTargetIncentivePerOrderBhd || 0));
      const payload = {
        driver_id: target.driverId,
        target_month: target.targetMonth,
        target_actual_deliveries: targetActualDeliveries,
        target_incentive_bhd: targetIncentiveBhd,
        over_target_incentive_per_order_bhd: overTargetIncentivePerOrderBhd,
        notes: target.notes?.trim() || null,
        is_active: target.isActive,
        updated_at: new Date().toISOString()
      };
      const { data, error } = await supabaseClient
        .from('delivery_driver_monthly_targets')
        .upsert(payload, { onConflict: 'driver_id,target_month' })
        .select()
        .single();
      if (error) throw error;
      return toDriverMonthlyTarget(data);
    }
  },

  driverDuty: {
    list: async (filters: DeliveryDriverDutyFilters): Promise<DeliveryDriverDutyReportRow[]> => {
      const { data, error } = await supabaseClient.rpc('app_driver_get_duty_report' as any, {
        p_date_from: filters.dateFrom,
        p_date_to: filters.dateTo,
        p_driver_id: filters.driverId && filters.driverId !== 'all' ? filters.driverId : null
      });
      if (error) throw error;
      const todayKey = new Date().toISOString().slice(0, 10);

      return (data || []).map((row: any) => {
        let firstOnlineAt = row.first_online_at || null;
        let lastOfflineAt = row.last_offline_at || null;
        let totalWorkingMinutes = Number(row.total_working_minutes || 0);
        let isMissingPunch = false;
        let notes = '';

        if (firstOnlineAt && (!lastOfflineAt || totalWorkingMinutes > 720 || row.stat_date < todayKey)) {
          if (!lastOfflineAt || totalWorkingMinutes > 720 || row.stat_date < todayKey) {
            isMissingPunch = !row.last_offline_at || totalWorkingMinutes > 720;
            if (isMissingPunch) {
              totalWorkingMinutes = Math.min(totalWorkingMinutes > 0 ? totalWorkingMinutes : 720, 720);
              if (!lastOfflineAt) {
                const startDate = new Date(firstOnlineAt);
                const fallbackDate = new Date(startDate.getTime() + totalWorkingMinutes * 60 * 1000);
                lastOfflineAt = fallbackDate.toISOString();
                notes = '⚠️ Missing Clock-out: Auto-closed based on 12h max limit / last activity.';
              } else {
                notes = '⚠️ Excessive Duration: Exceeded 12h limit (Missing Punch flagged).';
              }
            }
          }
        }

        return {
          driverId: row.driver_id,
          driverCode: row.driver_code || null,
          driverName: row.driver_name || 'Unknown driver',
          statDate: row.stat_date,
          firstOnlineAt,
          lastOfflineAt,
          startedBranchName: row.started_branch_name || null,
          startedLat: row.started_lat === null || row.started_lat === undefined ? null : Number(row.started_lat),
          startedLng: row.started_lng === null || row.started_lng === undefined ? null : Number(row.started_lng),
          startedDistanceM: row.started_distance_m === null || row.started_distance_m === undefined ? null : Number(row.started_distance_m),
          shiftCount: Number(row.shift_count || 0),
          totalWorkingMinutes,
          assignedCount: Number(row.assigned_count || 0),
          pickedUpCount: Number(row.picked_up_count || 0),
          deliveredCount: Number(row.delivered_count || 0),
          cancelledCount: Number(row.cancelled_count || 0),
          actualDeliveryCount: Number(row.actual_delivery_count || 0),
          internalTransferCount: Number(row.internal_transfer_count || 0),
          isMissingPunch,
          notes
        };
      });
    },

    updateShift: async (params: {
      driverId: string;
      statDate: string;
      firstOnlineAt?: string | null;
      lastOfflineAt?: string | null;
      notes?: string | null;
    }): Promise<void> => {
      const { error } = await supabaseClient.rpc('app_admin_update_driver_duty_shift' as any, {
        p_driver_id: params.driverId,
        p_shift_date: params.statDate,
        p_started_at: params.firstOnlineAt || null,
        p_ended_at: params.lastOfflineAt || null,
        p_notes: params.notes || null
      });
      if (error) throw error;
    }
  },

  areas: {
    list: async (includeInactive = false): Promise<DeliveryArea[]> => {
      let query = supabaseClient.from('delivery_areas').select('*').order('name');
      if (!includeInactive) query = query.eq('is_active', true);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(toArea);
    },
    upsert: async (area: Partial<DeliveryArea>): Promise<DeliveryArea> => {
      const payload: any = {
        name: area.name?.trim(),
        governorate: area.governorate,
        notes: area.notes || null,
        is_active: area.isActive ?? true,
        updated_at: new Date().toISOString()
      };
      if (area.id) payload.id = area.id;
      const { data, error } = await supabaseClient
        .from('delivery_areas')
        .upsert(payload)
        .select()
        .single();
      if (error) throw error;
      return toArea(data);
    }
  },

  supervisors: {
    list: async (includeInactive = false): Promise<DeliverySupervisor[]> => {
      let query = supabaseClient.from('delivery_supervisors').select('*').order('name');
      if (!includeInactive) query = query.eq('is_active', true);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []).map(s => ({
        id: s.id,
        name: s.name,
        phone: s.phone || undefined,
        email: s.email || undefined,
        userId: s.user_id,
        notes: s.notes || undefined,
        isActive: s.is_active
      }));
    },
    upsert: async (supervisor: Partial<DeliverySupervisor>): Promise<DeliverySupervisor> => {
      const payload: any = {
        name: supervisor.name?.trim(),
        phone: supervisor.phone || null,
        email: supervisor.email || null,
        user_id: supervisor.userId || null,
        notes: supervisor.notes || null,
        is_active: supervisor.isActive ?? true,
        updated_at: new Date().toISOString()
      };
      if (supervisor.id) payload.id = supervisor.id;
      const { data, error } = await supabaseClient.from('delivery_supervisors').upsert(payload).select().single();
      if (error) throw error;
      return {
        id: data.id,
        name: data.name,
        phone: data.phone || undefined,
        email: data.email || undefined,
        userId: data.user_id,
        notes: data.notes || undefined,
        isActive: data.is_active
      };
    }
  },

  blocks: {
    list: async (includeInactive = false): Promise<DeliveryBlock[]> => {
      const all: any[] = [];
      let from = 0;
      const pageSize = 1000;
      for (;;) {
        let query = supabaseClient.from('delivery_blocks').select('*').order('block_number');
        if (!includeInactive) query = query.eq('is_active', true);
        const { data, error } = await query.range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        all.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      return all.map(toBlock);
    },
    search: async (queryStr: string, limit = 12): Promise<DeliveryBlock[]> => {
      const trimmed = cleanBlockSearchTerm(queryStr);
      if (!trimmed) return [];
      const { data, error } = await supabaseClient
        .from('delivery_blocks')
        .select('*')
        .or(`block_number.ilike.%${trimmed}%,area_name.ilike.%${trimmed}%,governorate.ilike.%${trimmed}%`)
        .eq('is_active', true)
        .order('block_number')
        .limit(limit);
      if (error || !data) return [];
      const normalized = trimmed.toLowerCase();
      return data
        .map(toBlock)
        .sort((a, b) => {
          const aExact = a.blockNumber.toLowerCase() === normalized ? 0 : 1;
          const bExact = b.blockNumber.toLowerCase() === normalized ? 0 : 1;
          return aExact - bExact || a.blockNumber.localeCompare(b.blockNumber, undefined, { numeric: true });
        });
    },
    resolve: async (queryStr: string): Promise<DeliveryBlock | null> => {
      const { data, error } = await supabaseClient.from('delivery_blocks').select('*')
        .eq('block_number', queryStr.trim()).eq('is_active', true).maybeSingle();
      if (error) throw error;
      return data ? toBlock(data) : null;
    },
    upsert: async (block: DeliveryBlock) => {
      const { error } = await supabaseClient.from('delivery_blocks').upsert({
        block_number: block.blockNumber.trim(),
        area_id: block.areaId || null,
        area_name: block.areaName.trim(),
        governorate: block.governorate,
        is_active: block.isActive,
        updated_at: new Date().toISOString()
      });
      if (error) throw error;
      return true;
    }
  },

  classifications: {
    list: async (): Promise<BranchClassification[]> => {
      const { data, error } = await supabaseClient.from('branch_classifications').select('*');
      if (error) return [];
      return (data || []).map(c => ({
        branchId: c.branch_id,
        areaId: c.area_id,
        area: c.area || undefined,
        supervisorId: c.supervisor_id,
        supervisorName: c.supervisor_name || undefined,
        supervisorUserId: c.supervisor_user_id,
        governorate: c.governorate
      }));
    },
    upsert: async (classification: BranchClassification) => {
      const areaAssignment = await getAreaAssignment(classification.areaId);

      const { error } = await supabaseClient.from('branch_classifications').upsert({
        branch_id: classification.branchId,
        area_id: areaAssignment.areaId,
        area: areaAssignment.areaName,
        supervisor_id: areaAssignment.supervisorId,
        supervisor_name: areaAssignment.supervisorName,
        supervisor_user_id: areaAssignment.supervisorUserId,
        governorate: areaAssignment.governorate,
        updated_at: new Date().toISOString()
      });
      if (error) throw error;
      const { error: syncError } = await supabaseClient.rpc('app_sync_supervisor_zone_access');
      if (syncError) throw syncError;
      return true;
    }
  },

  costSettings: {
    list: async (): Promise<DeliveryCostSetting[]> => {
      const { data, error } = await supabaseClient.from('delivery_cost_settings').select('*');
      if (error) return [];
      return (data || []).map(s => ({
        id: s.id,
        driverId: s.driver_id,
        monthlyCostBhd: Number(s.monthly_cost_bhd || 0),
        workingDaysPerMonth: Number(s.working_days_per_month || 26),
        targetOrdersPerDay: Number(s.target_orders_per_day || 15),
        assumedMarginPct: s.assumed_margin_pct === null ? null : Number(s.assumed_margin_pct)
      }));
    },
    upsert: async (setting: DeliveryCostSetting) => {
      const payload: any = {
        driver_id: setting.driverId,
        monthly_cost_bhd: setting.monthlyCostBhd,
        working_days_per_month: setting.workingDaysPerMonth,
        target_orders_per_day: setting.targetOrdersPerDay,
        assumed_margin_pct: setting.assumedMarginPct ?? null,
        updated_at: new Date().toISOString()
      };
      const { error } = await supabaseClient
        .from('delivery_cost_settings')
        .upsert(payload, { onConflict: 'driver_id' });
      if (error) throw error;
      return true;
    }
  },

  mobileAppSettings: {
    get: async (): Promise<DeliveryMobileAppSettings> => {
      const { data, error } = await supabaseClient
        .from('delivery_mobile_app_settings')
        .select('id, login_logo_url, footer_logo_url, footer_credit, android_minimum_build, android_latest_build, android_latest_version, android_apk_url, target_card_enabled, force_update_enabled, force_update_title, force_update_message, updated_at, updated_by')
        .eq('id', 'global')
        .maybeSingle();
      if (error) {
        console.warn('Delivery mobile app settings load failed; using local defaults.', error);
        return DEFAULT_DELIVERY_MOBILE_APP_SETTINGS;
      }
      return toMobileAppSettings(data);
    },
    upsert: async (settings: Partial<DeliveryMobileAppSettings>): Promise<DeliveryMobileAppSettings> => {
      const { data: session } = await supabaseClient.auth.getSession();
      const payload = {
        id: 'global',
        login_logo_url: normalizeImageUrl(settings.loginLogoUrl),
        footer_logo_url: normalizeImageUrl(settings.footerLogoUrl),
        footer_credit: settings.footerCredit?.trim() || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.footerCredit,
        android_minimum_build: Math.max(1, Math.floor(Number(settings.androidMinimumBuild || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.androidMinimumBuild))),
        android_latest_build: Math.max(
          Math.max(1, Math.floor(Number(settings.androidMinimumBuild || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.androidMinimumBuild))),
          Math.floor(Number(settings.androidLatestBuild || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.androidLatestBuild))
        ),
        android_latest_version: settings.androidLatestVersion?.trim() || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.androidLatestVersion,
        android_apk_url: settings.androidApkUrl?.trim() || '',
        target_card_enabled: settings.targetCardEnabled === true,
        force_update_enabled: settings.forceUpdateEnabled === true,
        force_update_title: settings.forceUpdateTitle?.trim() || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.forceUpdateTitle,
        force_update_message: settings.forceUpdateMessage?.trim() || DEFAULT_DELIVERY_MOBILE_APP_SETTINGS.forceUpdateMessage,
        updated_by: session.session?.user?.id || null,
        updated_at: new Date().toISOString()
      };
      const { data, error } = await supabaseClient
        .from('delivery_mobile_app_settings')
        .upsert(payload, { onConflict: 'id' })
        .select('id, login_logo_url, footer_logo_url, footer_credit, android_minimum_build, android_latest_build, android_latest_version, android_apk_url, target_card_enabled, force_update_enabled, force_update_title, force_update_message, updated_at, updated_by')
        .single();
      if (error) throw error;
      return toMobileAppSettings(data);
    },
    uploadLogo: async (file: File, slot: 'login' | 'footer'): Promise<string> => {
      if (!file.type.startsWith('image/')) throw new Error('Please upload an image file.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Logo image must be 5MB or smaller.');

      const extension = file.name.split('.').pop()?.toLowerCase() || 'png';
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filePath = `logos/${slot}/${generateUUID()}_${safeName || `logo.${extension}`}`;
      const { error } = await supabaseClient.storage
        .from(DRIVER_MOBILE_ASSETS_BUCKET)
        .upload(filePath, file, {
          cacheControl: '3600',
          contentType: file.type,
          upsert: true
        });
      if (error) throw error;

      const { data } = supabaseClient.storage
        .from(DRIVER_MOBILE_ASSETS_BUCKET)
        .getPublicUrl(filePath);
      return data.publicUrl;
    }
  },

  auditLogs: {
    listForOrder: async (orderId: string) => {
      const { data, error } = await supabaseClient
        .from('delivery_order_audit_logs')
        .select('*')
        .eq('order_id', orderId)
        .order('changed_at', { ascending: false });
      if (error) return [];
      return data || [];
    },
    listRecent: async (limit = 200) => {
      const { data, error } = await supabaseClient
        .from('delivery_order_audit_logs')
        .select('*')
        .order('changed_at', { ascending: false })
        .limit(limit);
      if (error) return [];
      return data || [];
    }
  }
};

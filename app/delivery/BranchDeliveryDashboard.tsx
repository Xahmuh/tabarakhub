import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, Printer, Package, Wallet, ShoppingBag } from 'lucide-react';
import { deliveryService } from '../../services/deliveryService';
import { Branch, DeliveryOrder, DeliveryPaymentTypeConfig } from '../../types';
import { PeriodFilter } from './components/PeriodFilter';
import { PeriodPreset, formatBhd, getPresetRange, periodLabel, sumValue, todayKey } from './utils';
import { exportOrdersToExcel, printReport } from './exports';
import { isModuleEnabled } from '../../config/clientConfig';
import { getDeliveryPaymentLabel, isTalabatDeliveryPayment } from '../../lib/deliveryPaymentTypes';
import Swal from 'sweetalert2';
import { runAfterNextPaint } from '../../utils/uiPerformance';
import { PaginationControls } from '../shared';
import { formatBhdAmount } from '../../utils/money';
import { deliveryPaymentOrderLabel } from '../../lib/deliveryRecording';
import { deliveryPaymentRowStyle } from './utils/paymentRowStyle';

type ViewMode = 'all' | 'whatsapp' | 'talabat' | 'online';
const DELIVERY_DASHBOARD_PAGE_SIZE = 20;

const deliveryOrderNumber = (order: DeliveryOrder) => order.orderNumber || `#${order.id.slice(0, 8)}`;
const isTalabatOrder = (order: DeliveryOrder) => isTalabatDeliveryPayment(order.paymentType);
const bahrainTodayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bahrain' });
const canDeleteRecordedOrder = (order: DeliveryOrder) => {
  if (isTalabatOrder(order) || order.externalSource === 'talabat') return true;
  if (order.externalSource === 'woocommerce') return false;
  if (order.dispatchMode === 'log_only' && order.deliveryStatus !== 'recorded') return false;
  const status = order.deliveryStatus || 'recorded';
  const isRecordingDelete =
    ['recorded', 'assigned'].includes(status)
    && !order.pickedUpAt
    && !order.deliveredAt
    && !order.cancelledAt;
  const isTodayCancelledDelete =
    status === 'cancelled'
    && order.orderDate === bahrainTodayKey()
    && !order.deliveredAt
    && Boolean(order.cancelledAt);

  return isRecordingDelete || isTodayCancelledDelete;
};
const paymentBadgeClass = (order: DeliveryOrder) =>
  isTalabatOrder(order)
    ? 'border-orange-200 bg-orange-50 text-orange-700'
    : 'border-brand/10 bg-brand/5 text-brand';

const KpiCard: React.FC<{ label: string; value: string; sub?: string; icon: React.ReactNode }> = ({ label, value, sub, icon }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <div className="flex items-center justify-between">
      <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">{label}</p>
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/5 text-brand">{icon}</div>
    </div>
    <p className="mt-2 text-2xl font-black tracking-tight text-slate-950 tabular-nums">{value}</p>
    {sub && <p className="mt-1 text-xs font-bold text-slate-500">{sub}</p>}
  </div>
);

interface BranchDeliveryDashboardProps {
  branch: Branch;
  canEdit?: boolean;
  onEdit?: (order: DeliveryOrder) => void;
}

export const BranchDeliveryDashboard: React.FC<BranchDeliveryDashboardProps> = ({ branch, canEdit, onEdit }) => {
  const [preset, setPreset] = useState<PeriodPreset>('today');
  const [customFrom, setCustomFrom] = useState(todayKey());
  const [customTo, setCustomTo] = useState(todayKey());
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [paymentTypes, setPaymentTypes] = useState<DeliveryPaymentTypeConfig[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [view, setView] = useState<ViewMode>('all');
  const [recordsPage, setRecordsPage] = useState(1);

  const range = getPresetRange(preset, customFrom, customTo);
  const label = periodLabel(preset, range.from, range.to);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      try {
        const [data, paymentTypeRows] = await Promise.all([
          deliveryService.orders.list({
            branchId: branch.id,
            dateFrom: range.from,
            dateTo: range.to,
            orderKind: 'actual_delivery'
          }),
          deliveryService.paymentTypes.list(true).catch(error => {
            console.warn('Delivery payment types load failed', error);
            return [] as DeliveryPaymentTypeConfig[];
          })
        ]);
        if (!cancelled) setOrders(data);
        if (!cancelled) setPaymentTypes(paymentTypeRows);
      } catch (e) {
        console.error('Delivery dashboard load failed', e);
        if (!cancelled) setOrders([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [branch.id, range.from, range.to]);

  const talabatOrders = useMemo(() => orders.filter(isTalabatOrder), [orders]);
  const onlineOrders = useMemo(
    () => orders.filter(order => !isTalabatOrder(order) && order.externalSource === 'woocommerce'),
    [orders]
  );
  const whatsappOrders = useMemo(
    () => orders.filter(order => !isTalabatOrder(order) && order.externalSource !== 'woocommerce'),
    [orders]
  );

  const visibleOrders = useMemo(
    () => view === 'all'
      ? orders
      : view === 'talabat'
        ? talabatOrders
        : view === 'online'
          ? onlineOrders
          : whatsappOrders,
    [onlineOrders, orders, talabatOrders, view, whatsappOrders]
  );
  const totalOrderPages = Math.max(1, Math.ceil(visibleOrders.length / DELIVERY_DASHBOARD_PAGE_SIZE));
  const currentRecordsPage = Math.min(recordsPage, totalOrderPages);
  const paginatedVisibleOrders = useMemo(() => {
    const start = (currentRecordsPage - 1) * DELIVERY_DASHBOARD_PAGE_SIZE;
    return visibleOrders.slice(start, start + DELIVERY_DASHBOARD_PAGE_SIZE);
  }, [currentRecordsPage, visibleOrders]);

  useEffect(() => {
    setRecordsPage(1);
  }, [branch.id, range.from, range.to, view]);

  useEffect(() => {
    if (recordsPage > totalOrderPages) setRecordsPage(totalOrderPages);
  }, [recordsPage, totalOrderPages]);

  const handlePeriodChange = (p: PeriodPreset, from?: string, to?: string) => {
    setPreset(p);
    if (from !== undefined) setCustomFrom(from);
    if (to !== undefined) setCustomTo(to);
  };

  const handleExcel = () => {
    runAfterNextPaint(() => exportOrdersToExcel(
      visibleOrders.map(o => ({ ...o, branchName: o.branchName || branch.name })),
      `${branch.name} — Delivery Orders — ${label}`,
      `Delivery_${branch.code}_${range.from}_${range.to}`
    )).catch(err => console.error(err));
  };

  const handlePrint = () => {
    runAfterNextPaint(printReport).catch(err => console.error(err));
  };

  const handleDelete = async (order: DeliveryOrder) => {
    const isTalabat = isTalabatOrder(order) || order.externalSource === 'talabat';
    const isRecordedOnly = order.dispatchMode === 'log_only' && !isTalabat;
    const isAuditedVoid = isTalabat || isRecordedOnly;
    if (!canDeleteRecordedOrder(order)) {
      Swal.fire(
        'Delete unavailable',
        'This order is already active, picked up, delivered, or outside the allowed delete window. Use Dispatch actions instead.',
        'info'
      );
      return;
    }

    const confirm = await Swal.fire({
      title: isTalabat ? 'Void Talabat order?' : isRecordedOnly ? 'Void Recorded only order?' : 'Delete recorded invoice?',
      text: isRecordedOnly
        ? `Remove this order (${formatBhd(order.valueBhd)}) from active views and preserve an audit record.`
        : isTalabat
          ? `Keep this Talabat order in the audited financial history and hide it from active lists?`
        : `Delete this recorded invoice (${formatBhd(order.valueBhd)}) from recording and dispatch?`,
      ...(isAuditedVoid ? {
        input: 'textarea' as const,
        inputPlaceholder: 'Reason for voiding this order',
        inputAttributes: { 'aria-label': 'Reason for voiding this order' },
        inputValidator: (value: string) => !value.trim() || value.trim().length < 3
          ? 'Enter a reason with at least 3 characters.'
          : undefined
      } : {}),
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: isAuditedVoid ? 'Void order' : 'Delete order',
      confirmButtonColor: '#B91c1c'
    });
    if (!confirm.isConfirmed) return;
    try {
      if (isTalabat) await deliveryService.orders.voidTalabat(order.id, String(confirm.value || '').trim());
      else if (isRecordedOnly) await deliveryService.orders.voidRecordedOnly(order.id, String(confirm.value || '').trim());
      else await deliveryService.orders.delete(order.id);
      setOrders(prev => prev.filter(o => o.id !== order.id));
    } catch (e: any) {
      Swal.fire(isAuditedVoid ? 'Void failed' : 'Delete failed', e?.message || 'Could not update this recorded delivery invoice.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <PeriodFilter preset={preset} customFrom={customFrom} customTo={customTo} onChange={handlePeriodChange} />
        <div className="flex items-center gap-2">
          {isModuleEnabled('excelExport') && (
            <button onClick={handleExcel} className="btn-secondary text-[10px] uppercase tracking-widest">
              <FileDown className="h-3.5 w-3.5" /> Excel
            </button>
          )}
          <button onClick={handlePrint} className="btn-secondary text-[10px] uppercase tracking-widest">
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
        </div>
      </div>

      {/* Print header — only visible on paper */}
      <div className="hidden print:block">
        <h1 className="text-xl font-black">{branch.name} — Delivery Report</h1>
        <p className="text-sm">{label}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <KpiCard label="Registered orders" value={String(orders.length)} sub={label} icon={<Package className="h-4 w-4" />} />
        <KpiCard label="Registered value" value={formatBhd(sumValue(orders))} icon={<Wallet className="h-4 w-4" />} />
        <KpiCard
          label="WhatsApp"
          value={String(whatsappOrders.length)}
          sub={formatBhd(sumValue(whatsappOrders))}
          icon={<Package className="h-4 w-4" />}
        />
        <KpiCard
          label="Talabat"
          value={String(talabatOrders.length)}
          sub={formatBhd(sumValue(talabatOrders))}
          icon={<ShoppingBag className="h-4 w-4" />}
        />
        <KpiCard
          label="Online"
          value={String(onlineOrders.length)}
          sub={formatBhd(sumValue(onlineOrders))}
          icon={<ShoppingBag className="h-4 w-4" />}
        />
      </div>

      <section className="operational-panel p-4 md:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex bg-slate-100/60 p-1 rounded-lg border border-slate-200/50">
            {([
              { id: 'all', label: 'All' },
              { id: 'whatsapp', label: 'WhatsApp' },
              { id: 'talabat', label: 'Talabat' },
              { id: 'online', label: 'Online' }
            ] as Array<{ id: ViewMode; label: string }>).map(v => (
              <button
                key={v.id}
                onClick={() => setView(v.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                  view === v.id ? 'bg-white text-brand shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <p className="text-xs font-bold text-slate-400">{visibleOrders.length} orders · {formatBhd(sumValue(visibleOrders))}</p>
        </div>

        {isLoading ? (
          <div className="flex h-40 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-slate-100 border-t-brand"></div>
          </div>
        ) : visibleOrders.length === 0 ? (
          <p className="py-10 text-center text-xs font-bold text-slate-400">No delivery orders in this period.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[10px] font-black uppercase tracking-widest text-slate-400">
                  <th className="py-2 pr-3">Order / date</th>
                  <th className="py-2 pr-3 text-right">Value (BHD)</th>
                  <th className="py-2 px-3">Payment / order type</th>
                  <th className="py-2 pr-3">Pharmacist</th>
                  <th className="py-2 pr-3">Driver</th>
                  <th className="py-2 pr-3">Block</th>
                  <th className="py-2 pr-3">Area</th>
                  {canEdit && <th className="py-2 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {paginatedVisibleOrders.map(order => (
                  <tr key={order.id} className={deliveryPaymentRowStyle(order.paymentType) || 'hover:bg-slate-50/50'}>
                    <td className="py-2 pr-3 text-xs font-bold text-slate-400">
                      <span className="block font-black text-brand">{deliveryOrderNumber(order)}</span>
                      <span className="block text-slate-600">{order.orderDate}{order.orderTime ? ` ${order.orderTime.slice(0, 5)}` : ''}</span>
                    </td>
                    <td className="py-2 pr-3 text-right font-black text-slate-900 tabular-nums">{formatBhdAmount(order.valueBhd)}</td>
                    <td className="py-2 px-3">
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${paymentBadgeClass(order)}`}>
                        {deliveryPaymentOrderLabel(getDeliveryPaymentLabel(order.paymentType, paymentTypes), order.externalSource, order.paymentType)}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-xs font-bold text-slate-500">{order.pharmacistName || '—'}</td>
                    <td className="py-2 pr-3 text-xs font-bold text-slate-500">{order.dispatchMode === 'log_only' ? (order.recordedDriverName ? `${order.recordedDriverName} · recorded only` : '—') : order.driverName || '—'}</td>
                    <td className="py-2 pr-3 text-xs font-bold text-slate-500">{order.blockNumber || '—'}</td>
                    <td className="py-2 pr-3 text-xs font-bold text-slate-500">
                      {order.areaName || '—'}
                      {order.isOutsideGovernorate && (
                        <span className="ml-1.5 rounded-md border border-amber-200 bg-amber-50 px-1 py-0.5 text-[9px] font-black text-amber-700">OUT</span>
                      )}
                    </td>
                    {canEdit && (
                      <td className="py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          {onEdit && (
                            <button onClick={() => onEdit(order)} className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-100" title="Edit" aria-label="Edit order">
                              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                            </button>
                          )}
                          {(
                            <button onClick={() => handleDelete(order)} className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 shadow-sm transition hover:border-red-300 hover:bg-red-100" title={order.dispatchMode === 'log_only' ? 'Void Recorded only order' : 'Delete recording'} aria-label={order.dispatchMode === 'log_only' ? 'Void Recorded only order' : 'Delete recording'}>
                              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
            <PaginationControls
              currentPage={currentRecordsPage}
              totalItems={visibleOrders.length}
              pageSize={DELIVERY_DASHBOARD_PAGE_SIZE}
              onPageChange={setRecordsPage}
              itemLabel="orders"
            />
          </>
        )}
      </section>
    </div>
  );
};

import { useEffect, useState, type FormEvent } from 'react';
import {
  findContractEmployee, listSharedContractTemplates, normalizeAssignment,
  readContractAssignment, saveContractAssignment, type SharedContractTemplate,
} from './sharedContractTemplates';
import { ContractTypesSection } from './ContractTypesSection';

const message = (error: unknown) =>
  typeof error === 'object' && error && 'message' in error && typeof error.message === 'string'
    ? error.message : 'The shared contract request failed.';

export function SharedContractTemplates({ canWrite }: { canWrite: boolean }) {
  const [templates, setTemplates] = useState<SharedContractTemplate[] | null | undefined>(undefined);
  const [catalogError, setCatalogError] = useState('');
  const [code, setCode] = useState('');
  const [employee, setEmployee] = useState<Awaited<ReturnType<typeof findContractEmployee>>>(null);
  const [previous, setPrevious] = useState<Awaited<ReturnType<typeof readContractAssignment>>>(null);
  const [templateId, setTemplateId] = useState('');
  const [hours, setHours] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [legacyPresent] = useState(() => {
    try { return Boolean(window.localStorage.getItem('tabarak_contract_types')); }
    catch { return false; }
  });

  useEffect(() => {
    let active = true;
    void listSharedContractTemplates().then(rows => {
      if (active) setTemplates(rows);
    }).catch(reason => {
      if (active) setCatalogError(message(reason));
    });
    return () => { active = false; };
  }, []);

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setEmployee(null);
    setStatus('');
    setError('');
    try {
      const found = await findContractEmployee(code);
      if (!found) throw new Error('No visible employee matches this code.');
      const assignment = await readContractAssignment(found.id);
      setPrevious(assignment);
      setTemplateId(assignment?.contract_template_id ?? '');
      setHours(assignment?.shift_hours == null ? '' : String(assignment.shift_hours));
      setEmployee(found);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || !employee || !templates) return;
    setBusy(true);
    setStatus('');
    setError('');
    try {
      const desired = normalizeAssignment(templateId, hours);
      if (!previous && desired.contract_template_id === null && desired.shift_hours === null) return;
      const saved = await saveContractAssignment(employee.id, desired, previous);
      setPrevious(saved);
      setStatus('Contract assignment saved.');
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  if (templates === null) return <ContractTypesSection />;

  return (
    <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="font-semibold text-slate-900">Shared contract templates</h2>
      {legacyPresent && <p role="status" className="rounded border border-slate-200 p-3 text-sm">
        Browser-local templates exist. They require separate review before import and have not been copied or overwritten.
      </p>}
      {catalogError ? <p role="alert" className="text-sm text-red-700">{catalogError}</p>
        : !templates ? <p role="status">Loading shared templates…</p>
        : <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead><tr>{['Template', 'Category', 'Hours', 'Gross (BHD)', 'Basic deduction (BHD)', 'Net (BHD)'].map(label =>
              <th key={label} scope="col" className="p-2 text-start">{label}</th>)}</tr></thead>
            <tbody>{templates.map(template => (
              <tr key={template.id} className="border-t border-slate-200">
                <th scope="row" className="p-2 text-start font-medium">{template.contract_title}</th>
                <td className="p-2">{template.category}</td><td className="p-2">{template.shift_hours}</td>
                <td className="p-2 tabular-nums">{template.total_salary_bhd}</td>
                <td className="p-2 tabular-nums">{template.basic_deduction_bhd} ({template.basic_deduction_percent}%)</td>
                <td className="p-2 tabular-nums">{template.net_salary_bhd}</td>
              </tr>
            ))}</tbody>
          </table>
          {templates.length === 0 && <p className="p-2 text-sm text-slate-600">No shared templates found.</p>}
        </div>}
      {templates !== undefined && <>
        <h3 className="font-semibold">Employee contract assignment</h3>
        <form onSubmit={lookup} className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">Employee code
            <input required value={code} onChange={event => {
              setCode(event.target.value);
              setEmployee(null);
              setStatus('');
              setError('');
            }} disabled={busy} className="block rounded border border-slate-300 p-2" />
          </label>
          <button type="submit" disabled={busy} className="rounded border border-slate-300 px-3 py-2">Find employee</button>
        </form>
        {employee && (
          <form onSubmit={save} className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3">
            <p className="w-full text-sm font-medium">{employee.full_name} · {employee.code}</p>
            <label className="text-sm">Contract template
              <select value={templateId} onChange={event => setTemplateId(event.target.value)}
                disabled={busy || !canWrite || !templates} className="block max-w-full rounded border border-slate-300 p-2">
                <option value="">Not assigned</option>
                {!templates?.some(template => template.id === templateId) && templateId &&
                  <option value={templateId}>Existing assignment (template unavailable)</option>}
                {templates?.filter(template => template.category === employee.category || template.id === templateId)
                  .map(template => <option key={template.id} value={template.id}>{template.contract_title}</option>)}
              </select>
            </label>
            <label className="text-sm">Agreed shift hours
              <input type="number" min="0.01" max="999.99" step="0.01" value={hours} onChange={event => setHours(event.target.value)}
                disabled={busy || !canWrite || !templates} className="block rounded border border-slate-300 p-2" />
            </label>
            {canWrite && <button type="submit" disabled={busy || !templates} className="btn-primary">Save assignment</button>}
          </form>
        )}
      </>}
      {status && <p role="status" className="text-sm">{status}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </section>
  );
}

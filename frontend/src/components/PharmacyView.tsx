import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Pill,
  Plus,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

interface MedicineStockItem {
  id: string;
  name: string;
  genericName: string;
  batchNo: string;
  expiryDate: string;
  stockQty: number;
  minStockAlert: number;
  purchasePrice: number;
  mrp: number;
  supplier: string;
}

interface PharmacyEntry {
  id: string;
  type: 'purchase' | 'sale';
  medicineName: string;
  batchNo: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  partyName: string;
  createdAt: string;
}

interface PharmacyViewProps {
  token: string;
}

export const PharmacyView: React.FC<PharmacyViewProps> = ({ token }) => {
  const [stock, setStock] = useState<MedicineStockItem[]>([]);
  const [entries, setEntries] = useState<PharmacyEntry[]>([]);
  const [lowStock, setLowStock] = useState<MedicineStockItem[]>([]);
  const [expiringSoon, setExpiringSoon] = useState<MedicineStockItem[]>([]);
  const [tab, setTab] = useState<'stock' | 'purchase' | 'sale' | 'ledger'>('stock');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Purchase form
  const [pName, setPName] = useState('');
  const [pGeneric, setPGeneric] = useState('');
  const [pBatch, setPBatch] = useState('');
  const [pExpiry, setPExpiry] = useState('2027-12-31');
  const [pQty, setPQty] = useState(50);
  const [pCost, setPCost] = useState(100);
  const [pMrp, setPMrp] = useState(150);
  const [pSupplier, setPSupplier] = useState('MedPlus Distributors');

  // Sale form
  const [sMedId, setSMedId] = useState('');
  const [sQty, setSQty] = useState(1);
  const [sPatient, setSPatient] = useState('');

  const loadData = useCallback(async () => {
    try {
      const res = await apiFetch<{
        stock: MedicineStockItem[];
        entries: PharmacyEntry[];
        alerts: { lowStock: MedicineStockItem[]; expiringSoon: MedicineStockItem[] };
      }>('/pharmacy', { token });
      setStock(res.stock);
      setEntries(res.entries);
      setLowStock(res.alerts.lowStock);
      setExpiringSoon(res.alerts.expiringSoon);
      if (!sMedId && res.stock[0]) setSMedId(res.stock[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load pharmacy data.');
    }
  }, [token, sMedId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/pharmacy/purchase', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: pName,
          genericName: pGeneric,
          batchNo: pBatch,
          expiryDate: pExpiry,
          quantity: Number(pQty),
          purchasePrice: Number(pCost),
          mrp: Number(pMrp),
          supplier: pSupplier,
        }),
      });
      setFeedback(res.message);
      setPName('');
      setPGeneric('');
      setPBatch('');
      setTab('stock');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase entry failed.');
    }
  };

  const handleSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/pharmacy/sale', {
        method: 'POST',
        token,
        body: JSON.stringify({
          medicineId: sMedId,
          quantity: Number(sQty),
          patientName: sPatient || 'Walk-In Patient',
        }),
      });
      setFeedback(res.message);
      setSPatient('');
      setSQty(1);
      setTab('stock');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sale entry failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <Pill className="h-3.5 w-3.5" /> Pharmacy &amp; Inventory
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Pharmacy Stock, Alerts &amp; Dispensing
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'stock', label: `Medicine Stock (${stock.length})` },
            { id: 'purchase', label: 'Purchase Entry' },
            { id: 'sale', label: 'Sales Entry' },
            { id: 'ledger', label: `Ledger (${entries.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                tab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Low Stock & Expiry Alerts */}
      {(lowStock.length > 0 || expiringSoon.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {lowStock.length > 0 && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
              <div className="font-semibold flex items-center gap-1.5 mb-1">
                <AlertTriangle className="h-4 w-4 text-amber-600" /> Low Stock Alert ({lowStock.length})
              </div>
              <div className="space-y-1">
                {lowStock.map((m) => (
                  <div key={m.id}>
                    {m.name} ({m.batchNo}) — <strong>{m.stockQty} left</strong> (Min {m.minStockAlert})
                  </div>
                ))}
              </div>
            </div>
          )}
          {expiringSoon.length > 0 && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-900">
              <div className="font-semibold flex items-center gap-1.5 mb-1">
                <Clock className="h-4 w-4 text-rose-600" /> Expiry Alert ({expiringSoon.length})
              </div>
              <div className="space-y-1">
                {expiringSoon.map((m) => (
                  <div key={m.id}>
                    {m.name} ({m.batchNo}) — Expires <strong>{m.expiryDate}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-700">
          {error}
        </div>
      )}

      {tab === 'stock' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3">Medicine</th>
                <th className="px-4 py-3">Batch &amp; Expiry</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">MRP</th>
                <th className="px-4 py-3">Supplier</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stock.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{m.name}</div>
                    <div className="text-[11px] text-slate-500">{m.genericName}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono-code text-slate-800">{m.batchNo}</div>
                    <div className="text-[11px] text-slate-500">Exp: {m.expiryDate}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        m.stockQty <= m.minStockAlert
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {m.stockQty} units
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-900">₹{m.mrp}</td>
                  <td className="px-4 py-3 text-slate-600">{m.supplier}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'purchase' && (
        <form
          onSubmit={handlePurchase}
          className="bg-white rounded-2xl border border-slate-200/80 p-5 max-w-2xl space-y-4 text-xs"
        >
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Plus className="h-4 w-4 text-emerald-600" /> Record Medicine Purchase
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              placeholder="Medicine Name *"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              value={pGeneric}
              onChange={(e) => setPGeneric(e.target.value)}
              placeholder="Generic / Salt"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              required
              value={pBatch}
              onChange={(e) => setPBatch(e.target.value)}
              placeholder="Batch No *"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="date"
              required
              value={pExpiry}
              onChange={(e) => setPExpiry(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="number"
              min={1}
              required
              value={pQty}
              onChange={(e) => setPQty(Number(e.target.value))}
              placeholder="Quantity *"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="number"
              min={0}
              required
              value={pCost}
              onChange={(e) => setPCost(Number(e.target.value))}
              placeholder="Purchase Price (₹)"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="number"
              min={0}
              required
              value={pMrp}
              onChange={(e) => setPMrp(Number(e.target.value))}
              placeholder="MRP (₹)"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              value={pSupplier}
              onChange={(e) => setPSupplier(e.target.value)}
              placeholder="Supplier"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-slate-900 text-white font-medium cursor-pointer"
          >
            Save Purchase Entry
          </button>
        </form>
      )}

      {tab === 'sale' && (
        <form
          onSubmit={handleSale}
          className="bg-white rounded-2xl border border-slate-200/80 p-5 max-w-xl space-y-4 text-xs"
        >
          <h2 className="text-sm font-semibold text-slate-900">Dispense / Sales Entry</h2>
          <select
            value={sMedId}
            onChange={(e) => setSMedId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2"
          >
            {stock.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.stockQty} in stock · ₹{m.mrp})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="number"
              min={1}
              required
              value={sQty}
              onChange={(e) => setSQty(Number(e.target.value))}
              placeholder="Quantity *"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              value={sPatient}
              onChange={(e) => setSPatient(e.target.value)}
              placeholder="Patient Name"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-medium cursor-pointer"
          >
            Complete Sale &amp; Deduct Stock
          </button>
        </form>
      )}

      {tab === 'ledger' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
          {entries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No pharmacy purchase or sales entries recorded yet.
            </div>
          ) : (
            entries.map((e) => (
              <div key={e.id} className="px-5 py-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2.5">
                  {e.type === 'purchase' ? (
                    <ArrowDownLeft className="h-4 w-4 text-sky-600" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                  )}
                  <div>
                    <div className="font-semibold text-slate-900">
                      {e.type === 'purchase' ? 'Purchase' : 'Sale'}: {e.quantity}x {e.medicineName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {e.partyName} · Batch {e.batchNo} · {new Date(e.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="font-semibold text-slate-900">₹{e.totalAmount}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

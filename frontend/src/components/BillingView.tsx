import React, { useCallback, useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  Landmark,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser } from '../types/clinic';

type PaymentMethod = 'upi' | 'cash' | 'card' | 'net_banking' | 'insurance';

interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  patientName: string;
  patientPhone: string;
  gstin: string;
  items: Array<{ description: string; qty: number; unitPrice: number }>;
  subtotal: number;
  discountAmount: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  refundedAmount: number;
  paymentMethod: PaymentMethod | null;
  status: 'pending' | 'paid' | 'partial' | 'refunded';
  issuedAt: string;
}

interface PaymentTx {
  id: string;
  invoiceNumber: string;
  patientName: string;
  txType: 'payment' | 'refund';
  method: PaymentMethod;
  amount: number;
  referenceNo: string;
  note: string;
  createdAt: string;
}

interface RevenueSummary {
  dailyCollection: number;
  monthlyCollection: number;
  outstandingAmount: number;
  totalRefunds: number;
  byMethod: Record<PaymentMethod, number>;
}

interface BillingViewProps {
  user: AuthUser;
  token: string;
}

export const BillingView: React.FC<BillingViewProps> = ({ user, token }) => {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [transactions, setTransactions] = useState<PaymentTx[]>([]);
  const [summary, setSummary] = useState<RevenueSummary | null>(null);
  const [tab, setTab] = useState<'invoices' | 'outstanding' | 'history' | 'create'>('invoices');

  // Create invoice state
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [items, setItems] = useState<Array<{ description: string; qty: number; unitPrice: number }>>([
    { description: 'Consultation Fee', qty: 1, unitPrice: 600 },
  ]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [gstRate, setGstRate] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [markPaid, setMarkPaid] = useState(true);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const [editItems, setEditItems] = useState<Array<{ description: string; qty: number; unitPrice: number }>>([]);
  const [editDiscount, setEditDiscount] = useState(0);
  const [editGstRate, setEditGstRate] = useState(0);
  const [editGstin, setEditGstin] = useState('');

  const canManage = user.permissions.includes('billing:manage');

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<{
        invoices: InvoiceRecord[];
        transactions: PaymentTx[];
        settings?: { defaultConsultationGstRate: number; clinicGstin: string };
        summary: RevenueSummary;
      }>('/billing', { token });
      setInvoices(res.invoices);
      setTransactions(res.transactions);
      setSummary(res.summary);
      if (res.settings) {
        setGstRate(res.settings.defaultConsultationGstRate ?? 0);
        if (res.settings.clinicGstin) setGstin(res.settings.clinicGstin);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load billing data.');
    }
  }, [token]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/billing/invoices', {
        method: 'POST',
        token,
        body: JSON.stringify({
          patientName,
          patientPhone,
          gstin,
          items: items.map((it) => ({
            description: it.description,
            qty: Number(it.qty),
            unitPrice: Number(it.unitPrice),
          })),
          discountAmount: Number(discountAmount),
          gstRate: Number(gstRate),
          paymentMethod,
          markPaid,
        }),
      });
      setFeedback(res.message);
      setPatientName('');
      setPatientPhone('');
      setTab('invoices');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create invoice.');
    }
  };

  const handleSettle = async (inv: InvoiceRecord, method: PaymentMethod) => {
    if (payingInvoiceId) return;
    const due = Number(Math.max(0, inv.totalAmount - inv.paidAmount).toFixed(2));
    if (due <= 0) return;
    setPayingInvoiceId(inv.id);
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>(`/billing/invoices/${inv.id}/pay`, {
        method: 'POST',
        token,
        body: JSON.stringify({ method, amount: due }),
      });
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setPayingInvoiceId(null);
    }
  };

  const handleBulkDeleteInvoices = async () => {
    if (selectedInvoiceIds.length === 0) return;
    if (
      !window.confirm(
        `Move ${selectedInvoiceIds.length} selected invoice(s) to the Recycle Bin? They will be removed from all screens and revenue totals.`
      )
    ) {
      return;
    }
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>('/billing/invoices/bulk-delete', {
        method: 'POST',
        token,
        body: JSON.stringify({ ids: selectedInvoiceIds }),
      });
      setSelectedInvoiceIds([]);
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk delete failed.');
    }
  };

  const openEditInvoice = (inv: InvoiceRecord) => {
    setEditingInvoice(inv);
    setEditItems(inv.items.map((it) => ({ ...it })));
    setEditDiscount(inv.discountAmount);
    setEditGstRate(inv.gstRate);
    setEditGstin(inv.gstin || '');
  };

  const handleSaveEditInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice) return;
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>(
        `/billing/invoices/${editingInvoice.id}`,
        {
          method: 'PUT',
          token,
          body: JSON.stringify({
            gstin: editGstin,
            items: editItems.map((it) => ({
              description: it.description,
              qty: Number(it.qty),
              unitPrice: Number(it.unitPrice),
            })),
            discountAmount: Number(editDiscount),
            gstRate: Number(editGstRate),
          }),
        }
      );
      setEditingInvoice(null);
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update invoice.');
    }
  };

  const handleDeleteInvoice = async (inv: InvoiceRecord) => {
    if (
      !window.confirm(
        `Delete unpaid invoice ${inv.invoiceNumber} for ${inv.patientName} (₹${inv.totalAmount})?`
      )
    ) {
      return;
    }
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>(`/billing/invoices/${inv.id}`, {
        method: 'DELETE',
        token,
      });
      setFeedback(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete invoice.');
    }
  };

  const handleRefund = async (inv: InvoiceRecord) => {
    const refundable = Math.max(0, inv.paidAmount - inv.refundedAmount);
    if (refundable <= 0) return;
    const res = await apiFetch<{ message: string }>(`/billing/invoices/${inv.id}/refund`, {
      method: 'POST',
      token,
      body: JSON.stringify({ amount: refundable, reason: 'Patient refund processed' }),
    });
    setFeedback(res.message);
    await loadAll();
  };

  const downloadInvoicePdf = (inv: InvoiceRecord) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Aurelia Health — GST Tax Invoice', 14, 18);
    doc.setFontSize(10);
    doc.text(`Invoice #: ${inv.invoiceNumber}`, 14, 28);
    doc.text(`Date: ${new Date(inv.issuedAt).toLocaleDateString()}`, 150, 28);
    doc.text(`Patient: ${inv.patientName} (${inv.patientPhone})`, 14, 35);
    if (inv.gstin) doc.text(`Clinic GSTIN: ${inv.gstin}`, 14, 41);
    doc.line(14, 46, 196, 46);

    let y = 55;
    inv.items.forEach((it, idx) => {
      doc.text(`${idx + 1}. ${it.description} (x${it.qty})`, 14, y);
      doc.text(`INR ${(it.qty * it.unitPrice).toFixed(2)}`, 160, y);
      y += 7;
    });
    doc.line(14, y, 196, y);
    y += 8;
    doc.text(`Subtotal: INR ${inv.subtotal.toFixed(2)}`, 130, y);
    y += 6;
    doc.text(`Discount: -INR ${inv.discountAmount.toFixed(2)}`, 130, y);
    y += 6;
    doc.text(`GST (${inv.gstRate}%): INR ${inv.gstAmount.toFixed(2)}`, 130, y);
    y += 7;
    doc.setFontSize(12);
    doc.text(`Total: INR ${inv.totalAmount.toFixed(2)}`, 130, y);
    doc.setFontSize(10);
    doc.text(`Status: ${inv.status.toUpperCase()}`, 14, y);
    doc.save(`${inv.invoiceNumber}.pdf`);
  };

  const outstandingInvoices = invoices.filter(
    (i) => i.status === 'pending' || i.status === 'partial'
  );

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <Wallet className="h-3.5 w-3.5" /> Phase 12 · GST Billing &amp; Revenue
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Billing, GST Invoices &amp; Revenue Dashboard
          </h1>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setTab('create')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Create GST Invoice
          </button>
        )}
      </div>

      {/* Revenue Dashboard KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="text-xs text-slate-500">Daily Collection</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1">
            ₹{(summary?.dailyCollection ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1">Today&apos;s settled receipts</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="text-xs text-slate-500">Monthly Collection</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1">
            ₹{(summary?.monthlyCollection ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Current month gross</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="text-xs text-slate-500">Outstanding Payments</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1">
            ₹{(summary?.outstandingAmount ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {outstandingInvoices.length} pending invoice(s)
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="text-xs text-slate-500">Refunds Issued</div>
          <div className="text-2xl font-semibold text-rose-700 mt-1">
            ₹{(summary?.totalRefunds ?? 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">UPI · Cash · Card · NetBanking</div>
        </div>
      </div>

      {/* Payment Mode Breakdown */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'UPI', amount: summary.byMethod.upi, icon: QrCode },
            { label: 'Cash', amount: summary.byMethod.cash, icon: Banknote },
            { label: 'Card', amount: summary.byMethod.card, icon: CreditCard },
            { label: 'Net Banking', amount: summary.byMethod.net_banking, icon: Landmark },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <div
                key={m.label}
                className="bg-white rounded-xl border border-slate-200/70 px-4 py-3 flex items-center justify-between text-xs"
              >
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <Icon className="h-4 w-4 text-emerald-600" /> {m.label}
                </span>
                <span className="font-mono-code font-semibold text-slate-900">
                  ₹{m.amount.toLocaleString()}
                </span>
              </div>
            );
          })}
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200/80 pb-2">
        {[
          { id: 'invoices', label: `All Invoices (${invoices.length})` },
          { id: 'outstanding', label: `Outstanding (${outstandingInvoices.length})` },
          { id: 'history', label: `Payment History (${transactions.length})` },
          ...(canManage ? [{ id: 'create', label: '+ New GST Invoice' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as 'invoices' | 'outstanding' | 'history' | 'create')}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
              tab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* INVOICES & OUTSTANDING LIST */}
      {(tab === 'invoices' || tab === 'outstanding') && (
        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
          {(user.role === 'doctor' || user.role === 'admin') &&
            (tab === 'outstanding' ? outstandingInvoices : invoices).length > 0 && (
              <div className="px-4 py-2.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      (tab === 'outstanding' ? outstandingInvoices : invoices).length > 0 &&
                      (tab === 'outstanding' ? outstandingInvoices : invoices).every((i) =>
                        selectedInvoiceIds.includes(i.id)
                      )
                    }
                    onChange={(e) => {
                      const list = tab === 'outstanding' ? outstandingInvoices : invoices;
                      setSelectedInvoiceIds(e.target.checked ? list.map((i) => i.id) : []);
                    }}
                  />
                  <span>Select All</span>
                </label>
                {selectedInvoiceIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkDeleteInvoices}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Selected ({selectedInvoiceIds.length})
                  </button>
                )}
              </div>
            )}
          {(tab === 'outstanding' ? outstandingInvoices : invoices).map((inv) => (
            <div
              key={inv.id}
              className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {(user.role === 'doctor' || user.role === 'admin') && (
                    <input
                      type="checkbox"
                      checked={selectedInvoiceIds.includes(inv.id)}
                      onChange={(e) =>
                        setSelectedInvoiceIds((prev) =>
                          e.target.checked
                            ? [...prev, inv.id]
                            : prev.filter((id) => id !== inv.id)
                        )
                      }
                      className="cursor-pointer"
                    />
                  )}
                  <span className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                    {inv.invoiceNumber}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">{inv.patientName}</span>
                  <span
                    className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                      inv.status === 'paid'
                        ? 'bg-emerald-50 text-emerald-700'
                        : inv.status === 'refunded'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {inv.status}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1 text-[11px] bg-slate-50 rounded-xl p-2.5">
                  <div>
                    <div className="text-slate-400">Fee</div>
                    <div className="font-semibold text-slate-800">₹{inv.subtotal}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Discount</div>
                    <div className="font-semibold text-slate-800">₹{inv.discountAmount}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Tax ({inv.gstRate}%)</div>
                    <div className="font-semibold text-slate-800">₹{inv.gstAmount}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Total</div>
                    <div className="font-semibold text-slate-900">₹{inv.totalAmount}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Paid</div>
                    <div className="font-semibold text-emerald-700">₹{inv.paidAmount}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Balance</div>
                    <div className="font-semibold text-amber-700">
                      ₹{Math.max(0, Number((inv.totalAmount - inv.paidAmount).toFixed(2)))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadInvoicePdf(inv)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> GST PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const clean = inv.patientPhone.replace(/\D/g, '');
                    const num = clean.length === 10 ? `91${clean}` : clean;
                    const text = `Hello ${inv.patientName}, your clinic invoice ${inv.invoiceNumber} for ₹${inv.totalAmount} (${inv.status.toUpperCase()}) is ready.`;
                    window.open(
                      `https://wa.me/${num}?text=${encodeURIComponent(text)}`,
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium hover:bg-emerald-100 cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                </button>
                {canManage && inv.status !== 'paid' && inv.status !== 'refunded' && (
                  <>
                    {(['upi', 'cash', 'card', 'insurance'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={payingInvoiceId === inv.id}
                        onClick={() => handleSettle(inv, m)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-medium uppercase cursor-pointer disabled:opacity-40"
                      >
                        {payingInvoiceId === inv.id ? 'Saving…' : `Pay ${m}`}
                      </button>
                    ))}
                  </>
                )}
                {canManage && inv.status === 'pending' && inv.paidAmount === 0 && (
                  <button
                    type="button"
                    onClick={() => openEditInvoice(inv)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-medium cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                )}
                {canManage && inv.status === 'paid' && inv.refundedAmount === 0 && (
                  <button
                    type="button"
                    onClick={() => handleRefund(inv)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Refund
                  </button>
                )}
                {(user.role === 'doctor' || user.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => handleDeleteInvoice(inv)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-medium cursor-pointer"
                    title="Move invoice to Recycle Bin"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PAYMENT HISTORY */}
      {tab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 shadow-2xs">
          {transactions.map((tx) => (
            <div key={tx.id} className="p-4 flex items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900">
                  {tx.invoiceNumber} · {tx.patientName} ({tx.txType.toUpperCase()})
                </div>
                <div className="text-slate-500">
                  Method: {tx.method.toUpperCase()} · Ref: {tx.referenceNo} · {tx.note}
                </div>
              </div>
              <span
                className={`font-mono-code font-semibold ${
                  tx.txType === 'refund' ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {tx.txType === 'refund' ? '-' : '+'}₹{tx.amount}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* CREATE GST INVOICE */}
      {tab === 'create' && canManage && (
        <form
          onSubmit={handleCreateInvoice}
          className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4 max-w-2xl shadow-2xs"
        >
          <h2 className="text-base font-semibold text-slate-900">New GST-Ready Invoice</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              placeholder="Patient Name"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="tel"
              required
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              placeholder="Phone"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="Clinic GSTIN"
              className="rounded-xl border border-slate-200 px-3 py-2 font-mono-code"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Itemised Services</span>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [...prev, { description: '', qty: 1, unitPrice: 0 }])
                }
                className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
              >
                + Add Service
              </button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                <input
                  type="text"
                  required
                  value={item.description}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row))
                    )
                  }
                  placeholder="Service Description"
                  className="sm:col-span-6 rounded-xl border border-slate-200 px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={item.qty}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, qty: Number(e.target.value) } : row))
                    )
                  }
                  placeholder="Qty"
                  className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  required
                  value={item.unitPrice}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, unitPrice: Number(e.target.value) } : row
                      )
                    )
                  }
                  placeholder="Fee (₹)"
                  className="sm:col-span-3 rounded-xl border border-slate-200 px-3 py-2"
                />
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 text-rose-600 hover:underline text-xs cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              type="number"
              min={0}
              value={discountAmount}
              onChange={(e) => setDiscountAmount(Number(e.target.value))}
              placeholder="Discount"
              className="rounded-xl border border-slate-200 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-center">
            <select
              value={gstRate}
              onChange={(e) => setGstRate(Number(e.target.value))}
              className="rounded-xl border border-slate-200 px-3 py-2"
            >
              <option value={0}>GST 0% (Exempt)</option>
              <option value={5}>GST 5%</option>
              <option value={12}>GST 12%</option>
              <option value={18}>GST 18%</option>
            </select>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="rounded-xl border border-slate-200 px-3 py-2"
            >
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="net_banking">Net Banking</option>
            </select>
            <label className="inline-flex items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={markPaid}
                onChange={(e) => setMarkPaid(e.target.checked)}
              />
              <span>Mark as Paid Now</span>
            </label>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
          >
            Issue GST Invoice
          </button>
        </form>
      )}

      {/* EDIT UNPAID INVOICE MODAL */}
      {editingInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditInvoice}
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Edit Unpaid Invoice — {editingInvoice.invoiceNumber}
                </h2>
                <p className="text-xs text-slate-500">{editingInvoice.patientName}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingInvoice(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {editItems.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 text-xs">
                  <input
                    required
                    value={it.description}
                    onChange={(e) =>
                      setEditItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, description: e.target.value } : row
                        )
                      )
                    }
                    placeholder="Service / Fee"
                    className="col-span-6 rounded-xl border border-slate-200 px-3 py-2"
                  />
                  <input
                    type="number"
                    min={1}
                    value={it.qty}
                    onChange={(e) =>
                      setEditItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, qty: Number(e.target.value) } : row
                        )
                      )
                    }
                    className="col-span-2 rounded-xl border border-slate-200 px-2 py-2"
                  />
                  <input
                    type="number"
                    min={0}
                    value={it.unitPrice}
                    onChange={(e) =>
                      setEditItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, unitPrice: Number(e.target.value) } : row
                        )
                      )
                    }
                    className="col-span-3 rounded-xl border border-slate-200 px-2 py-2"
                  />
                  <button
                    type="button"
                    disabled={editItems.length <= 1}
                    onClick={() =>
                      setEditItems((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 rounded-xl border border-slate-200 text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setEditItems((prev) => [
                    ...prev,
                    { description: 'Additional Service', qty: 1, unitPrice: 0 },
                  ])
                }
                className="text-xs font-medium text-emerald-700 cursor-pointer"
              >
                + Add Line Item
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Discount (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={editDiscount}
                  onChange={(e) => setEditDiscount(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">GST (%)</label>
                <select
                  value={editGstRate}
                  onChange={(e) => setEditGstRate(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                >
                  <option value={0}>0% (Exempt)</option>
                  <option value={5}>5%</option>
                  <option value={12}>12%</option>
                  <option value={18}>18%</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">GSTIN</label>
                <input
                  type="text"
                  value={editGstin}
                  onChange={(e) => setEditGstin(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingInvoice(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

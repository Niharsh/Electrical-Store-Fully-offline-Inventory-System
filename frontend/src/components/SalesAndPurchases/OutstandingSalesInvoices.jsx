import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, Eye, MessageCircle, Pencil, Save, X } from 'lucide-react';
import { useInvoices } from '../../context/InvoiceContext';

const OutstandingSalesInvoices = ({ onPaymentUpdated }) => {
  const { invoices, updateInvoicePayment } = useInvoices();
  const navigate = useNavigate();
  const [editingId, setEditingId] = useState(null);
  const [amountPaid, setAmountPaid] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [unpaidOpen, setUnpaidOpen] = useState(false);
  const [paidOpen, setPaidOpen] = useState(false);

  const outstandingInvoices = invoices.filter((invoice) => Number(invoice.amount_due) > 0);
  const paidInvoices = invoices.filter((invoice) => (
    invoice.payment_status === 'paid' &&
    Number(invoice.amount_due) <= 0 &&
    Number(invoice.amount_paid) >= Number(invoice.total_amount)
  ));

  const formatCurrency = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
  };

  const formatDate = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const startEditing = (invoice) => {
    setError('');
    setNotice('');
    setEditingId(invoice.id);
    setAmountPaid(String(invoice.amount_paid || 0));
  };

  const cancelEditing = () => {
    setEditingId(null);
    setAmountPaid('');
    setError('');
  };

  const savePayment = async (invoice) => {
    const paid = Number(amountPaid);
    if (!Number.isFinite(paid) || paid < 0 || paid > Number(invoice.total_amount)) {
      setError('Amount paid must be between zero and the invoice total.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await updateInvoicePayment(invoice.id, paid);
      setEditingId(null);
      setAmountPaid('');
      setNotice(`Payment updated for ${invoice.invoice_number || `INV-${invoice.id}`}.`);
      await onPaymentUpdated?.();
      setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      setError(err.message || 'Failed to update invoice payment.');
    } finally {
      setSaving(false);
    }
  };

  const openWhatsApp = async (invoice) => {
    const phoneNumber = invoice.customer_phone || invoice.bill_to_phone;
    if (!phoneNumber) {
      setError(`No phone number is saved for ${invoice.customer_name || 'this customer'}.`);
      return;
    }
    setError('');
    try {
      const response = await window.api.openCustomerWhatsApp(phoneNumber);
      if (!response?.success) {
        throw new Error(response?.message || 'Could not open WhatsApp.');
      }
    } catch (err) {
      setError(err.message || 'Could not open WhatsApp.');
    }
  };

  const renderInvoiceTable = (invoiceRows) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1050px] border-collapse text-sm">
        <thead>
          <tr className="border-b-2 bg-gray-100 text-left text-gray-700">
            <th className="px-3 py-3">Invoice #</th>
            <th className="px-3 py-3">Date</th>
            <th className="px-3 py-3">Customer</th>
            <th className="px-3 py-3">Phone</th>
            <th className="px-3 py-3 text-right">Bill Amount</th>
            <th className="px-3 py-3 text-right">Amount Paid</th>
            <th className="px-3 py-3 text-right">Amount Due</th>
            <th className="px-3 py-3 text-center">Actions</th>
          </tr>
        </thead>
        <tbody>
          {invoiceRows.map((invoice) => (
            <tr key={invoice.id} className="border-b hover:bg-gray-50">
              <td className="px-3 py-3 font-semibold">{invoice.invoice_number || `INV-${invoice.id}`}</td>
              <td className="px-3 py-3 text-gray-600">{formatDate(invoice.created_at)}</td>
              <td className="px-3 py-3">{invoice.customer_name || invoice.bill_to_name || '-'}</td>
              <td className="px-3 py-3">{invoice.customer_phone || invoice.bill_to_phone || '-'}</td>
              <td className="px-3 py-3 text-right font-medium">₹{formatCurrency(invoice.total_amount)}</td>
              <td className="px-3 py-3 text-right">
                {editingId === invoice.id ? (
                  <input
                    type="number"
                    aria-label={`Amount paid for ${invoice.invoice_number || `invoice ${invoice.id}`}`}
                    value={amountPaid}
                    onChange={(event) => setAmountPaid(event.target.value)}
                    min="0"
                    max={invoice.total_amount}
                    step="0.01"
                    className="w-32 rounded border border-gray-300 px-2 py-1.5 text-right"
                  />
                ) : (
                  <span className="font-semibold text-green-700">₹{formatCurrency(invoice.amount_paid)}</span>
                )}
              </td>
              <td className="px-3 py-3 text-right font-semibold text-orange-700">₹{formatCurrency(invoice.amount_due)}</td>
              <td className="px-3 py-3">
                <div className="flex items-center justify-center gap-2">
                  {editingId === invoice.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => savePayment(invoice)}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <Save size={14} /> Save
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditing}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded bg-gray-500 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-gray-600"
                      >
                        <X size={14} /> Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startEditing(invoice)}
                      className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      <Pencil size={14} /> Edit Payment
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openWhatsApp(invoice)}
                    disabled={!invoice.customer_phone && !invoice.bill_to_phone}
                    title="Open WhatsApp chat with customer"
                    className="inline-flex items-center gap-1 rounded bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <MessageCircle size={14} /> WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/billing/invoices/${invoice.id}`)}
                    className="inline-flex items-center gap-1 rounded bg-slate-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                  >
                    <Eye size={14} /> Invoice
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <section className="card">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Sales Invoices & Payments</h2>
          <p className="mt-1 text-sm text-gray-600">
            Review unpaid bills, completed payments, and invoice details.
          </p>
        </div>
      </div>

      {error && <p role="alert" className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded border border-green-300 bg-green-50 p-3 text-sm text-green-700">{notice}</p>}

      <div className="space-y-3">
        <section className="overflow-hidden rounded-lg border border-orange-200">
          <button
            type="button"
            aria-expanded={unpaidOpen}
            onClick={() => setUnpaidOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 bg-orange-50 px-4 py-3 text-left hover:bg-orange-100"
          >
            <span className="flex items-center gap-2 font-semibold text-orange-900">
              {unpaidOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              Unpaid / Partial Bills
              <span className="rounded-full bg-orange-200 px-2 py-0.5 text-xs">{outstandingInvoices.length}</span>
            </span>
            <span className="text-sm font-semibold text-orange-800">
              Due: ₹{formatCurrency(outstandingInvoices.reduce((total, invoice) => total + Number(invoice.amount_due || 0), 0))}
            </span>
          </button>
          {unpaidOpen && (
            <div className="p-3">
              {outstandingInvoices.length > 0
                ? renderInvoiceTable(outstandingInvoices)
                : <p className="rounded bg-green-50 p-4 text-center text-sm text-green-800">There are no unpaid or partial sales invoices.</p>}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-lg border border-green-200">
          <button
            type="button"
            aria-expanded={paidOpen}
            onClick={() => setPaidOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 bg-green-50 px-4 py-3 text-left hover:bg-green-100"
          >
            <span className="flex items-center gap-2 font-semibold text-green-900">
              {paidOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
              Paid Bills
              <span className="rounded-full bg-green-200 px-2 py-0.5 text-xs">{paidInvoices.length}</span>
            </span>
            <span className="text-sm font-semibold text-green-800">
              Received: ₹{formatCurrency(paidInvoices.reduce((total, invoice) => total + Number(invoice.amount_paid || 0), 0))}
            </span>
          </button>
          {paidOpen && (
            <div className="p-3">
              {paidInvoices.length > 0
                ? renderInvoiceTable(paidInvoices)
                : <p className="rounded bg-gray-50 p-4 text-center text-sm text-gray-600">There are no fully paid sales invoices.</p>}
            </div>
          )}
        </section>
      </div>
    </section>
  );
};

export default OutstandingSalesInvoices;

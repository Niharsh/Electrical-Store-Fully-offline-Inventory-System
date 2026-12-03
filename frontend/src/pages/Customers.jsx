import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, FileText, MessageCircle, Pencil, Phone, Search, X } from 'lucide-react';

const EMPTY_CUSTOMER = {
  customer_name: '',
  phone_number: '',
  bill_to_address: '',
  bill_to_gstin: '',
  bill_to_state: '',
  ship_to_name: '',
  ship_to_phone: '',
  ship_to_address: '',
  ship_to_gstin: '',
  ship_to_state: '',
  discount: '0',
  notes: '',
};

const Customers = () => {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [invoiceError, setInvoiceError] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerInvoices, setCustomerInvoices] = useState([]);
  const [dialogMode, setDialogMode] = useState(null);
  const [formData, setFormData] = useState(EMPTY_CUSTOMER);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!window?.api?.getAllCustomers) {
        throw new Error('Customer list API is not available');
      }
      const response = await window.api.getAllCustomers();
      if (!response?.success) {
        throw new Error(response?.message || 'Failed to load customers');
      }
      setCustomers(response.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter((customer) => (
      [customer.customer_name, customer.phone_number, customer.bill_to_gstin]
        .some((value) => String(value || '').toLowerCase().includes(query))
    ));
  }, [customers, search]);

  const openCustomer = async (customer, mode) => {
    setSelectedCustomer(customer);
    setFormData({
      customer_name: customer.customer_name || '',
      phone_number: customer.phone_number || '',
      bill_to_address: customer.bill_to_address || '',
      bill_to_gstin: customer.bill_to_gstin || '',
      bill_to_state: customer.bill_to_state || '',
      ship_to_name: customer.ship_to_name || '',
      ship_to_phone: customer.ship_to_phone || '',
      ship_to_address: customer.ship_to_address || '',
      ship_to_gstin: customer.ship_to_gstin || '',
      ship_to_state: customer.ship_to_state || '',
      discount: String(customer.discount ?? 0),
      notes: customer.notes || '',
    });
    setCustomerInvoices([]);
    setInvoiceError('');
    setDialogMode(mode);
    setLoadingInvoices(true);
    try {
      if (!window?.api?.getCustomerInvoices) {
        throw new Error('Customer invoice history API is not available');
      }
      const response = await window.api.getCustomerInvoices(customer.id);
      if (!response?.success) {
        throw new Error(response?.message || 'Failed to load customer invoices');
      }
      setCustomerInvoices(response.data || []);
    } catch (err) {
      setInvoiceError(err.message || 'Failed to load customer invoices');
    } finally {
      setLoadingInvoices(false);
    }
  };

  const closeDialog = () => {
    setDialogMode(null);
    setSelectedCustomer(null);
    setFormData(EMPTY_CUSTOMER);
    setCustomerInvoices([]);
    setInvoiceError('');
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const discount = Number(formData.discount);
    if (!formData.customer_name.trim()) {
      setError('Customer name is required');
      return;
    }
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      setError('Discount must be between 0 and 100 percent');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...formData,
        customer_name: formData.customer_name.trim(),
        phone_number: formData.phone_number.trim(),
        bill_to_address: formData.bill_to_address.trim(),
        bill_to_gstin: formData.bill_to_gstin.trim(),
        bill_to_state: formData.bill_to_state.trim(),
        ship_to_name: formData.ship_to_name.trim(),
        ship_to_phone: formData.ship_to_phone.trim(),
        ship_to_address: formData.ship_to_address.trim(),
        ship_to_gstin: formData.ship_to_gstin.trim(),
        ship_to_state: formData.ship_to_state.trim(),
        discount,
        notes: formData.notes.trim(),
      };
      const response = await window.api.updateCustomer(selectedCustomer.id, payload);
      if (!response?.success || !response.data) {
        throw new Error(response?.message || 'Failed to update customer');
      }
      setCustomers((current) => current.map((customer) => (
        customer.id === selectedCustomer.id
          ? { ...customer, ...response.data }
          : customer
      )));
      setSelectedCustomer((current) => ({ ...current, ...response.data }));
      setFormData((current) => ({ ...current, ...response.data, discount: String(response.data.discount ?? 0) }));
      setDialogMode('view');
      setNotice('Customer details updated');
      setTimeout(() => setNotice(''), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update customer');
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsApp = async (customer) => {
    setError('');
    setNotice('');
    try {
      const response = await window.api.openCustomerWhatsApp(customer.phone_number);
      if (!response?.success) {
        throw new Error(response?.message || 'Could not open WhatsApp');
      }
      setNotice(`Opened WhatsApp for ${customer.customer_name}. You can start a message or call in WhatsApp.`);
      setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      setError(err.message || 'Could not open WhatsApp');
    }
  };

  const handleCall = async (customer) => {
    setError('');
    try {
      const response = await window.api.callCustomer(customer.phone_number);
      if (!response?.success) {
        throw new Error(response?.message || 'Could not open the phone calling app');
      }
    } catch (err) {
      setError(err.message || 'Could not open the phone calling app');
    }
  };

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

  const updateFormField = (field, value) => {
    setFormData((current) => ({ ...current, [field]: value }));
  };

  const customerFields = [
    ['customer_name', 'Customer name', 'text'],
    ['phone_number', 'Phone number', 'tel'],
    ['bill_to_address', 'Billing address', 'textarea'],
    ['bill_to_gstin', 'Billing GSTIN', 'text'],
    ['bill_to_state', 'Billing state', 'text'],
    ['discount', 'Discount (%)', 'number'],
    ['ship_to_name', 'Shipping contact name', 'text'],
    ['ship_to_phone', 'Shipping phone', 'tel'],
    ['ship_to_address', 'Shipping address', 'textarea'],
    ['ship_to_gstin', 'Shipping GSTIN', 'text'],
    ['ship_to_state', 'Shipping state', 'text'],
    ['notes', 'Notes', 'textarea'],
  ];

  const renderCustomerDetails = (field, label, type) => (
    <label key={field} className="block text-sm font-medium text-gray-700">
      {label}
      {dialogMode === 'edit' ? (
        type === 'textarea' ? (
          <textarea
            value={formData[field] || ''}
            onChange={(event) => updateFormField(field, event.target.value)}
            rows={field.includes('address') || field === 'notes' ? 2 : 1}
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-normal"
          />
        ) : (
          <input
            type={type}
            value={formData[field] ?? ''}
            onChange={(event) => updateFormField(field, event.target.value)}
            min={field === 'discount' ? '0' : undefined}
            max={field === 'discount' ? '100' : undefined}
            step={field === 'discount' ? '0.01' : undefined}
            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-normal"
          />
        )
      ) : (
        <div className="mt-1 min-h-10 rounded-md bg-gray-50 px-3 py-2 font-normal text-gray-900 whitespace-pre-wrap">
          {field === 'discount'
            ? `${Number(formData.discount) || 0}%`
            : formData[field] || '-'}
        </div>
      )}
    </label>
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-gray-900">Customers</h1>
        <p className="mt-2 text-gray-600">View customer details, invoice history, and contact options.</p>
      </header>

      {error && <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded border border-green-300 bg-green-50 p-3 text-green-700">{notice}</div>}

      <section className="rounded-lg bg-white p-5 shadow">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">Customer List</h2>
            <p className="mt-1 text-sm text-gray-500">{customers.length} saved customers</p>
          </div>
          <label className="relative block w-full md:max-w-sm">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, phone, or GSTIN"
              className="w-full rounded-md border border-gray-300 py-2 pl-10 pr-3"
            />
          </label>
        </div>

        {loading ? (
          <p className="py-8 text-center text-gray-500">Loading customers...</p>
        ) : filteredCustomers.length === 0 ? (
          <p className="py-8 text-center text-gray-500">
            {customers.length === 0 ? 'No saved customers yet.' : 'No customers match your search.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-sm">
              <thead>
                <tr className="border-b-2 bg-gray-100 text-left text-gray-700">
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Phone</th>
                  <th className="px-3 py-3">Billing address</th>
                  <th className="px-3 py-3 text-center">Invoices</th>
                  <th className="px-3 py-3 text-right">Total billed</th>
                  <th className="px-3 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map((customer) => (
                  <tr key={customer.id} className="border-b hover:bg-gray-50">
                    <td className="px-3 py-3 font-medium">{customer.customer_name}</td>
                    <td className="px-3 py-3">{customer.phone_number || '-'}</td>
                    <td className="max-w-xs truncate px-3 py-3 text-gray-600" title={customer.bill_to_address || ''}>
                      {customer.bill_to_address || '-'}
                    </td>
                    <td className="px-3 py-3 text-center">{customer.invoice_count || 0}</td>
                    <td className="px-3 py-3 text-right font-medium">₹{formatCurrency(customer.total_invoiced)}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => openCustomer(customer, 'view')}
                          className="inline-flex items-center gap-1 rounded bg-slate-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                        >
                          <Eye size={14} /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => openCustomer(customer, 'edit')}
                          className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                        >
                          <Pencil size={14} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWhatsApp(customer)}
                          disabled={!customer.phone_number}
                          title="Open WhatsApp chat to message or call this customer"
                          className="inline-flex items-center gap-1 rounded bg-green-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <MessageCircle size={14} /> WhatsApp
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCall(customer)}
                          disabled={!customer.phone_number}
                          title="Call using your computer's default phone app"
                          className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Phone size={14} /> Call
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {dialogMode && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-dialog-title"
            className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="customer-dialog-title" className="text-xl font-semibold">
                {dialogMode === 'edit' ? 'Edit Customer' : 'Customer Details'}
              </h2>
              <button type="button" onClick={closeDialog} aria-label="Close dialog" className="rounded p-2 text-gray-500 hover:bg-gray-100">
                <X size={20} />
              </button>
            </div>

            {dialogMode === 'edit' ? (
              <form onSubmit={handleSave} className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  {customerFields.map(([field, label, type]) => renderCustomerDetails(field, label, type))}
                </div>
                {error && <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</div>}
                <div className="flex justify-end gap-3">
                  <button type="button" onClick={closeDialog} className="rounded bg-gray-200 px-4 py-2 text-gray-700 hover:bg-gray-300">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:bg-gray-400">
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {customerFields.map(([field, label, type]) => renderCustomerDetails(field, label, type))}
              </div>
            )}

            <section className="mt-8">
              <div className="mb-3 flex items-center gap-2">
                <FileText size={19} className="text-blue-600" />
                <h3 className="text-lg font-semibold">Invoice History ({customerInvoices.length})</h3>
              </div>
              {loadingInvoices ? (
                <p className="py-5 text-center text-sm text-gray-500">Loading invoice history...</p>
              ) : invoiceError ? (
                <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{invoiceError}</p>
              ) : customerInvoices.length === 0 ? (
                <p className="rounded bg-gray-50 p-3 text-sm text-gray-600">No invoices found for this customer.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-sm">
                    <thead>
                      <tr className="border-b bg-gray-100 text-left">
                        <th className="p-3">Invoice #</th>
                        <th className="p-3">Date</th>
                        <th className="p-3 text-center">Items</th>
                        <th className="p-3 text-right">Amount</th>
                        <th className="p-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customerInvoices.map((invoice) => (
                        <tr key={invoice.id} className="border-b">
                          <td className="p-3 font-medium">{invoice.invoice_number || `INV-${invoice.id}`}</td>
                          <td className="p-3 text-gray-600">{formatDate(invoice.created_at)}</td>
                          <td className="p-3 text-center">{invoice.item_count || 0}</td>
                          <td className="p-3 text-right">₹{formatCurrency(invoice.total_amount)}</td>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                closeDialog();
                                navigate(`/billing/invoices/${invoice.id}`);
                              }}
                              className="rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                            >
                              View Invoice
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};

export default Customers;

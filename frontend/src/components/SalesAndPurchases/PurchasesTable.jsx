import React, { useEffect, useState } from 'react';
import { usePurchaseBills } from '../../context/PurchaseBillsContext';

const emptyBill = {
  bill_number: '',
  purchase_date: '',
  wholesaler_name: '',
  wholesaler_contact: '',
  total_amount: '',
  amount_paid: '',
  notes: '',
  items: [],
};

const PurchasesTable = ({ period = 'month' }) => {
  const {
    purchaseBills,
    loading,
    error,
    fetchPurchaseBills,
    getPurchaseBillById,
    updatePurchaseBill,
    deletePurchaseBill,
  } = usePurchaseBills();
  const [dialogMode, setDialogMode] = useState(null);
  const [billData, setBillData] = useState(emptyBill);
  const [loadingBillId, setLoadingBillId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchPurchaseBills();
  }, [period, fetchPurchaseBills]);

  const handleOpenBill = async (bill, mode) => {
    setLoadingBillId(bill.id);
    setDialogError('');
    try {
      const details = await getPurchaseBillById(bill.id);
      setBillData({
        ...details,
        total_amount: String(details.total_amount ?? ''),
        amount_paid: String(details.amount_paid ?? ''),
        items: (details.items || []).map((item) => ({
          ...item,
          quantity: String(item.quantity ?? ''),
          cost_price: String(item.cost_price ?? ''),
          selling_rate: String(item.selling_rate ?? ''),
          mrp: String(item.mrp ?? ''),
        })),
      });
      setDialogMode(mode);
    } catch (err) {
      setMessage(`Failed to load purchase bill: ${err.message}`);
    } finally {
      setLoadingBillId(null);
    }
  };

  const handleItemChange = (index, field, value) => {
    setBillData((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
      )),
    }));
  };

  const handleRemoveItem = (index) => {
    const item = billData.items[index];
    if (!window.confirm(
      `Remove ${item.product_name} from this bill? Saving will deduct its received quantity from current stock.`,
    )) return;
    setBillData((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setDialogError('');

    const totalAmount = Number(billData.total_amount);
    const amountPaid = Number(billData.amount_paid);
    if (!billData.wholesaler_name?.trim()) {
      setDialogError('Wholesaler name is required');
      return;
    }
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      setDialogError('Total amount must be greater than 0');
      return;
    }
    if (!Number.isFinite(amountPaid) || amountPaid < 0 || amountPaid > totalAmount) {
      setDialogError('Amount paid must be between 0 and the total amount');
      return;
    }
    for (const item of billData.items) {
      if (!item.product_name?.trim() || !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0) {
        setDialogError('Every product needs a name and a quantity greater than 0');
        return;
      }
      if (['cost_price', 'selling_rate', 'mrp'].some((field) => (
        !Number.isFinite(Number(item[field])) || Number(item[field]) < 0
      ))) {
        setDialogError('Product prices must be valid non-negative amounts');
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await updatePurchaseBill(billData.id, {
        bill_number: billData.bill_number,
        purchase_date: billData.purchase_date,
        wholesaler_name: billData.wholesaler_name.trim(),
        wholesaler_contact: billData.wholesaler_contact,
        total_amount: totalAmount,
        amount_paid: amountPaid,
        notes: billData.notes,
        items: billData.items.map((item) => ({
          id: item.id,
          product_name: item.product_name.trim(),
          hsn_code: item.hsn_code || '',
          unit: item.unit || 'PCS',
          quantity: Number(item.quantity),
          cost_price: Number(item.cost_price),
          selling_rate: Number(item.selling_rate),
          mrp: Number(item.mrp),
        })),
      });
      setBillData({
        ...updated,
        total_amount: String(updated.total_amount),
        amount_paid: String(updated.amount_paid),
        items: (updated.items || []).map((item) => ({
          ...item,
          quantity: String(item.quantity),
          cost_price: String(item.cost_price),
          selling_rate: String(item.selling_rate),
          mrp: String(item.mrp),
        })),
      });
      setDialogMode('view');
      setMessage('Purchase bill and inventory updated successfully');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setDialogError(err.message || 'Failed to update purchase bill');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (billId) => {
    if (!window.confirm('Are you sure you want to delete this purchase bill?')) return;
    try {
      await deletePurchaseBill(billId);
      setMessage('Purchase bill deleted successfully');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setMessage(`Failed to delete purchase bill: ${err.message}`);
    }
  };

  const closeDialog = () => {
    setDialogMode(null);
    setBillData(emptyBill);
    setDialogError('');
  };

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return Number.isNaN(date.getTime()) ? dateString : date.toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatCurrency = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
  };

  const renderBillField = (label, field, type = 'text') => (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      {dialogMode === 'edit' && field !== 'payment_status' && field !== 'amount_due' ? (
        <input
          type={type}
          value={billData[field] ?? ''}
          onChange={(event) => setBillData((current) => ({ ...current, [field]: event.target.value }))}
          className="mt-1 w-full rounded border border-gray-300 px-3 py-2 font-normal"
          step={type === 'number' ? '0.01' : undefined}
          min={type === 'number' ? '0' : undefined}
        />
      ) : (
        <div className="mt-1 rounded bg-gray-50 px-3 py-2 font-normal text-gray-900">
          {field === 'total_amount' || field === 'amount_paid' || field === 'amount_due'
            ? `₹${formatCurrency(field === 'amount_due'
              ? Number(billData.total_amount) - Number(billData.amount_paid)
              : billData[field])}`
            : field === 'purchase_date'
              ? formatDate(billData[field])
              : field === 'payment_status'
                ? Number(billData.amount_paid) >= Number(billData.total_amount)
                  ? 'Paid'
                  : Number(billData.amount_paid) > 0
                    ? 'Partial'
                    : 'Unpaid'
                : billData[field] || '-'}
        </div>
      )}
    </label>
  );

  if (loading) {
    return <div className="text-center py-4">Loading purchase data...</div>;
  }

  return (
    <div className="space-y-4">
      {message && (
        <div className={`p-3 rounded ${message.includes('Failed') ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
          {message}
        </div>
      )}
      {error && <div className="bg-red-100 text-red-700 p-3 rounded">Error: {error}</div>}

      {purchaseBills.length === 0 ? (
        <div className="text-center py-8 text-gray-600">No purchase bills found for this period.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-100 border-b-2 border-gray-300">
                <th className="text-left py-3 px-4">Bill #</th>
                <th className="text-left py-3 px-4">Date</th>
                <th className="text-left py-3 px-4">Wholesaler</th>
                <th className="text-left py-3 px-4">Contact</th>
                <th className="text-right py-3 px-4">Total Amount</th>
                <th className="text-right py-3 px-4">Amount Paid</th>
                <th className="text-right py-3 px-4">Amount Due</th>
                <th className="text-center py-3 px-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {purchaseBills.map((bill) => (
                <tr key={bill.id} className="border-b border-gray-200 hover:bg-gray-50">
                  <td className="py-3 px-4 font-semibold">{bill.bill_number || '-'}</td>
                  <td className="py-3 px-4 text-gray-600">{formatDate(bill.purchase_date)}</td>
                  <td className="py-3 px-4">{bill.wholesaler_name}</td>
                  <td className="py-3 px-4 text-sm text-gray-600">{bill.wholesaler_contact || '-'}</td>
                  <td className="py-3 px-4 text-right font-semibold">₹{formatCurrency(bill.total_amount)}</td>
                  <td className="py-3 px-4 text-right font-semibold text-green-600">₹{formatCurrency(bill.amount_paid)}</td>
                  <td className={`py-3 px-4 text-right font-semibold ${Number(bill.amount_due) > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                    ₹{formatCurrency(bill.amount_due)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex justify-center gap-2">
                      <button
                        onClick={() => handleOpenBill(bill, 'view')}
                        disabled={loadingBillId === bill.id}
                        className="px-3 py-1 bg-gray-600 text-white rounded hover:bg-gray-700 text-xs disabled:opacity-50"
                      >
                        {loadingBillId === bill.id ? 'Loading...' : 'View'}
                      </button>
                      <button
                        onClick={() => handleOpenBill(bill, 'edit')}
                        disabled={loadingBillId === bill.id}
                        className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-xs disabled:opacity-50"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(bill.id)}
                        className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-xs"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="text-sm text-gray-600 mt-4">Total Bills: {purchaseBills.length}</div>

      {dialogMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="purchase-bill-dialog-title"
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl"
          >
            <div className="mb-5 flex items-center justify-between gap-4">
              <h3 id="purchase-bill-dialog-title" className="text-xl font-semibold">
                {dialogMode === 'edit' ? 'Edit Purchase Bill' : 'Purchase Bill Details'}
              </h3>
              <button onClick={closeDialog} className="rounded px-3 py-1 text-gray-600 hover:bg-gray-100">
                Close
              </button>
            </div>

            {dialogError && <div className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">{dialogError}</div>}

            <div className="grid gap-4 md:grid-cols-2">
              {renderBillField('Bill Number', 'bill_number')}
              {renderBillField('Purchase Date', 'purchase_date', 'date')}
              {renderBillField('Wholesaler', 'wholesaler_name')}
              {renderBillField('Contact Number', 'wholesaler_contact', 'tel')}
              {renderBillField('Total Amount', 'total_amount', 'number')}
              {renderBillField('Amount Paid', 'amount_paid', 'number')}
              {renderBillField('Amount Due', 'amount_due')}
              {renderBillField('Payment Status', 'payment_status')}
            </div>

            <label className="mt-4 block text-sm font-medium text-gray-700">
              Notes
              {dialogMode === 'edit' ? (
                <textarea
                  value={billData.notes || ''}
                  onChange={(event) => setBillData((current) => ({ ...current, notes: event.target.value }))}
                  rows="3"
                  className="mt-1 w-full rounded border border-gray-300 px-3 py-2 font-normal"
                />
              ) : (
                <div className="mt-1 min-h-10 rounded bg-gray-50 px-3 py-2 font-normal text-gray-900">{billData.notes || '-'}</div>
              )}
            </label>

            <div className="mt-6">
              <h4 className="mb-2 text-lg font-semibold">Products added to inventory</h4>
              {billData.items.length > 0 ? (
                <>
                  {dialogMode === 'edit' && (
                    <p className="mb-3 text-sm text-blue-800">
                      Quantity changes adjust current stock by the difference, preserving units already sold. Product name, HSN, and unit changes update the linked inventory product.
                    </p>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1050px] border-collapse text-sm">
                      <thead>
                        <tr className="border-b-2 bg-gray-100 text-left">
                          <th className="p-2">Product</th>
                          <th className="p-2">HSN</th>
                          <th className="p-2">Unit</th>
                          <th className="p-2">Qty received</th>
                          <th className="p-2">Current stock</th>
                          <th className="p-2">Cost price</th>
                          <th className="p-2">Selling rate</th>
                          <th className="p-2">List Price</th>
                          {dialogMode === 'edit' && <th className="p-2">Action</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {billData.items.map((item, index) => (
                          <tr key={item.id} className="border-b">
                            {[
                              ['product_name', 'Product name', 'text'],
                              ['hsn_code', 'HSN', 'text'],
                              ['unit', 'Unit', 'text'],
                              ['quantity', 'Qty received', 'number'],
                            ].map(([field, label, type]) => (
                              <td key={field} className="p-2">
                                {dialogMode === 'edit' ? (
                                  <input
                                    aria-label={`${label}, product ${index + 1}`}
                                    type={type}
                                    value={item[field] ?? ''}
                                    onChange={(event) => handleItemChange(index, field, event.target.value)}
                                    min={field === 'quantity' ? '0' : undefined}
                                    step={field === 'quantity' ? 'any' : undefined}
                                    className="w-full min-w-24 rounded border border-gray-300 px-2 py-1.5"
                                  />
                                ) : field === 'product_name' ? item.product_name : item[field] || '-'}
                              </td>
                            ))}
                            <td className="p-2">{item.inventory_quantity ?? 0}</td>
                            {[
                              ['cost_price', 'Cost price'],
                              ['selling_rate', 'Selling rate'],
                              ['mrp', 'List Price'],
                            ].map(([field, label]) => (
                              <td key={field} className="p-2">
                                {dialogMode === 'edit' ? (
                                  <input
                                    aria-label={`${label}, product ${index + 1}`}
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={item[field] ?? ''}
                                    onChange={(event) => handleItemChange(index, field, event.target.value)}
                                    className="w-full min-w-24 rounded border border-gray-300 px-2 py-1.5"
                                  />
                                ) : `₹${formatCurrency(item[field])}`}
                              </td>
                            ))}
                            {dialogMode === 'edit' && (
                              <td className="p-2">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(index)}
                                  className="rounded px-2 py-1 text-red-600 hover:bg-red-50"
                                >
                                  Remove
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="rounded border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
                  No product-to-inventory details are recorded for this bill, so its inventory items cannot be edited here.
                </p>
              )}
            </div>

            {dialogMode === 'edit' && (
              <form onSubmit={handleSave} className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={closeDialog} className="rounded bg-gray-200 px-4 py-2 text-gray-700 hover:bg-gray-300">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:bg-gray-400">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PurchasesTable;

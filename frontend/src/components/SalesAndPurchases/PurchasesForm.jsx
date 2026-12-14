import React, { useState } from 'react';
import { usePurchaseBills } from '../../context/PurchaseBillsContext';
import PDFImportWidget from './PDFImportWidget';

const PurchasesForm = ({ onSuccess }) => {
  const { createPurchaseBill, loading, error: contextError } = usePurchaseBills();
  const [formData, setFormData] = useState({
    bill_number: '',
    purchase_date: new Date().toISOString().split('T')[0],
    wholesaler_name: '',
    contact_number: '',
    total_amount: '',
    amount_paid: '0',
    notes: ''
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [validationErrors, setValidationErrors] = useState({});
  const [pdfConfidence, setPdfConfidence] = useState(null);
  const [importedProducts, setImportedProducts] = useState([]);
  const [pdfReviewed, setPdfReviewed] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (pdfConfidence !== null) {
      setPdfReviewed(false);
    }
    // Clear validation error for this field when user edits it
    if (validationErrors[name]) {
      setValidationErrors(prev => {
        const updated = { ...prev };
        delete updated[name];
        return updated;
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setValidationErrors({});

    // Validation
    const errors = {};

    if (!formData.wholesaler_name.trim()) {
      errors.wholesaler_name = 'Wholesaler name is required';
    }
    if (!formData.total_amount || parseFloat(formData.total_amount) <= 0) {
      errors.total_amount = 'Total amount must be greater than 0';
    }
    if (parseFloat(formData.amount_paid) < 0) {
      errors.amount_paid = 'Amount paid cannot be negative';
    }
    if (parseFloat(formData.total_amount) > 0 && parseFloat(formData.amount_paid) > parseFloat(formData.total_amount)) {
      errors.amount_paid = 'Amount paid cannot exceed total amount';
    }

    if (pdfConfidence !== null && !pdfReviewed) {
      errors.pdf_review = 'Please review the imported invoice details and confirm before continuing';
    }

    importedProducts.forEach((product, index) => {
      if (!product.product_name?.trim()) {
        errors[`product_${index}_product_name`] = 'Product name is required';
      }
      if (!Number.isFinite(Number(product.quantity)) || Number(product.quantity) <= 0) {
        errors[`product_${index}_quantity`] = 'Quantity must be greater than 0';
      }
      ['mrp', 'selling_rate', 'cost_price'].forEach((field) => {
        if (product[field] === '' || !Number.isFinite(Number(product[field])) || Number(product[field]) < 0) {
          errors[`product_${index}_${field}`] = 'Enter a valid amount';
        }
      });
    });

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }

    try {
      const payload = {
        wholesaler_name: formData.wholesaler_name.trim(),
        total_amount: parseFloat(formData.total_amount),
        amount_paid: parseFloat(formData.amount_paid) || 0,
      };

      // Only include optional fields if they have values
      if (formData.bill_number.trim()) {
        payload.bill_number = formData.bill_number.trim();
      }
      if (formData.purchase_date) {
        payload.purchase_date = formData.purchase_date;
      }
      if (formData.contact_number.trim()) {
        payload.contact_number = formData.contact_number.trim();
      }
      if (formData.notes.trim()) {
        payload.notes = formData.notes.trim();
      }

      payload.items = importedProducts.map((product) => ({
        product_name: product.product_name.trim(),
        hsn_code: product.hsn_code || '',
        unit: product.unit || 'PCS',
        quantity: Number(product.quantity),
        mrp: Number(product.mrp),
        selling_rate: Number(product.selling_rate),
        cost_price: Number(product.cost_price),
      }));

      await createPurchaseBill(payload);
      setMessage(importedProducts.length > 0
        ? `✅ Purchase bill created. ${importedProducts.length} products added to inventory.`
        : '✅ Purchase bill created successfully');

      setImportedProducts([]);
      setPdfConfidence(null);
      setPdfReviewed(false);
      setFormData({
        bill_number: '',
        purchase_date: new Date().toISOString().split('T')[0],
        wholesaler_name: '',
        contact_number: '',
        total_amount: '',
        amount_paid: '0',
        notes: ''
      });
      if (onSuccess) onSuccess();
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      // Extract backend validation errors
      const backendErrors = err.response?.data;
      if (backendErrors && typeof backendErrors === 'object') {
        // If it's an object with field errors
        if (backendErrors.wholesaler_name) {
          setError('Wholesaler: ' + (Array.isArray(backendErrors.wholesaler_name) ? backendErrors.wholesaler_name[0] : backendErrors.wholesaler_name));
        } else if (backendErrors.total_amount) {
          setError('Amount: ' + (Array.isArray(backendErrors.total_amount) ? backendErrors.total_amount[0] : backendErrors.total_amount));
        } else if (backendErrors.amount_paid) {
          setError('Payment: ' + (Array.isArray(backendErrors.amount_paid) ? backendErrors.amount_paid[0] : backendErrors.amount_paid));
        } else {
          setError('Error: ' + JSON.stringify(backendErrors));
        }
      } else {
        setError('Failed to create purchase bill: ' + (err.response?.data?.detail || err.message));
      }
      console.error('Purchase bill creation error:', err);
    }
  };

  const getConfidenceBadgeColor = (score) => {
    if (score >= 80) return 'bg-green-50 border-green-200 text-green-700';
    if (score >= 50) return 'bg-yellow-50 border-yellow-200 text-yellow-700';
    return 'bg-red-50 border-red-200 text-red-700';
  };

  const getConfidenceText = (score) => {
    if (score >= 80) return '✅ Extracted successfully';
    if (score >= 50) return '⚠️ Partially extracted — please review';
    return '❌ Low confidence — check all fields';
  };

  const handleImportSuccess = (pdfData) => {
    setPdfConfidence(pdfData.confidence || 0);
    setPdfReviewed(false);
    setImportedProducts((pdfData.products || []).map((product) => ({
      ...product,
      quantity: String(product.quantity ?? ''),
      mrp: String(product.mrp ?? ''),
      selling_rate: String(product.selling_rate ?? ''),
      cost_price: String(product.cost_price ?? ''),
    })));

    setFormData(prev => ({
      ...prev,
      wholesaler_name: pdfData.wholesaler_name || prev.wholesaler_name,
      bill_number: pdfData.bill_number || prev.bill_number,
      purchase_date: pdfData.bill_date || prev.purchase_date,
      total_amount: pdfData.total_amount != null
        ? String(pdfData.total_amount)
        : prev.total_amount,
    }));

    setMessage(`✅ PDF imported successfully (Confidence: ${pdfData.confidence}%)`);
    setTimeout(() => setMessage(''), 5000);
  };

  const updateImportedProduct = (index, field, value) => {
    setImportedProducts((products) => products.map((product, productIndex) => (
      productIndex === index ? { ...product, [field]: value } : product
    )));
    setValidationErrors((errors) => {
      const updated = { ...errors };
      delete updated[`product_${index}_${field}`];
      return updated;
    });
    setPdfReviewed(false);
  };

  const handleImportError = (errorMsg) => {
    setError(`Failed to import PDF: ${errorMsg}`);
    setTimeout(() => setError(''), 5000);
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow">
      <h3 className="text-lg font-semibold mb-6">Create Purchase Bill</h3>

      {/* PDF Import Widget */}
      <PDFImportWidget 
        onImportSuccess={handleImportSuccess}
        onImportError={handleImportError}
      />

      {/* Confidence Badge */}
      {pdfConfidence !== null && (
        <div className={`mb-6 p-3 border rounded-lg ${getConfidenceBadgeColor(pdfConfidence)}`}>
          <p className="text-sm font-medium">{getConfidenceText(pdfConfidence)}</p>
          <p className="text-xs mt-1">Review and correct the invoice details and each product below before saving.</p>
        </div>
      )}

      {message && <div className="mb-4 p-3 bg-green-100 text-green-700 rounded border border-green-300">{message}</div>}
      {error && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded border border-red-300">{error}</div>}
      {contextError && <div className="mb-4 p-3 bg-red-100 text-red-700 rounded border border-red-300">{contextError}</div>}

      {pdfConfidence !== null && (
        <section className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-semibold text-gray-800">Review imported products</h4>
              <p className="text-sm text-gray-600">These products will be added to inventory when you create the purchase bill.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setImportedProducts((products) => [...products, {
                  product_name: '',
                  hsn_code: '',
                  quantity: '',
                  unit: 'PCS',
                  mrp: '',
                  selling_rate: '',
                  cost_price: '',
                }]);
                setPdfReviewed(false);
              }}
              className="rounded border border-blue-300 bg-white px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-100"
            >
              Add product
            </button>
          </div>

          {importedProducts.length === 0 ? (
            <p className="rounded border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
              No products were detected. Add invoice products here if they should be added to inventory.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-blue-200 text-gray-600">
                    <th className="p-2">Product name *</th>
                    <th className="p-2">HSN</th>
                    <th className="p-2">Qty *</th>
                    <th className="p-2">Unit</th>
                    <th className="p-2">Cost price</th>
                    <th className="p-2">Selling rate</th>
                    <th className="p-2">List Price</th>
                    <th className="p-2"><span className="sr-only">Remove</span></th>
                  </tr>
                </thead>
                <tbody>
                  {importedProducts.map((product, index) => (
                    <tr key={index} className="border-b border-blue-100 last:border-0">
                      {[
                        ['product_name', 'text', 'Product name'],
                        ['hsn_code', 'text', 'HSN code'],
                        ['quantity', 'number', 'Quantity'],
                        ['unit', 'text', 'Unit'],
                        ['cost_price', 'number', 'Cost price'],
                        ['selling_rate', 'number', 'Selling rate'],
                        ['mrp', 'number', 'List Price'],
                      ].map(([field, type, label]) => (
                        <td key={field} className="p-2 align-top">
                          <input
                            type={type}
                            aria-label={`${label}, product ${index + 1}`}
                            value={product[field] ?? ''}
                            onChange={(event) => updateImportedProduct(index, field, event.target.value)}
                            step={type === 'number' ? (field === 'quantity' ? 'any' : '0.01') : undefined}
                            min={type === 'number' ? '0' : undefined}
                            className={`w-full rounded border px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                              validationErrors[`product_${index}_${field}`] ? 'border-red-500' : 'border-gray-300'
                            }`}
                          />
                          {validationErrors[`product_${index}_${field}`] && (
                            <p className="mt-1 text-xs text-red-600">{validationErrors[`product_${index}_${field}`]}</p>
                          )}
                        </td>
                      ))}
                      <td className="p-2 align-top">
                        <button
                          type="button"
                          aria-label={`Remove product ${index + 1}`}
                          onClick={() => {
                            setImportedProducts((products) => products.filter((_, productIndex) => productIndex !== index));
                            setPdfReviewed(false);
                          }}
                          className="rounded px-2 py-1 text-red-600 hover:bg-red-100"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </section>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold mb-2">Bill Number</label>
            <input
              type="text"
              name="bill_number"
              value={formData.bill_number}
              onChange={handleChange}
              placeholder="e.g., PB-2026-001"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Purchase Date</label>
            <input
              type="date"
              name="purchase_date"
              value={formData.purchase_date}
              onChange={handleChange}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Wholesaler Name *</label>
            <input
              type="text"
              name="wholesaler_name"
              value={formData.wholesaler_name}
              onChange={handleChange}
              placeholder="e.g., ABC Electrical Wholesale"
              className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                validationErrors.wholesaler_name ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
              }`}
              required
            />
            {validationErrors.wholesaler_name && (
              <p className="text-red-600 text-sm mt-1">{validationErrors.wholesaler_name}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Contact Number</label>
            <input
              type="tel"
              name="contact_number"
              value={formData.contact_number}
              onChange={handleChange}
              placeholder="e.g., 9876543210"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Total Amount *</label>
            <input
              type="number"
              name="total_amount"
              value={formData.total_amount}
              onChange={handleChange}
              placeholder="0.00"
              step="0.01"
              min="0"
              className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                validationErrors.total_amount ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
              }`}
              required
            />
            {validationErrors.total_amount && (
              <p className="text-red-600 text-sm mt-1">{validationErrors.total_amount}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold mb-2">Amount Paid</label>
            <input
              type="number"
              name="amount_paid"
              value={formData.amount_paid}
              onChange={handleChange}
              placeholder="0.00"
              step="0.01"
              min="0"
              className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                validationErrors.amount_paid ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
              }`}
            />
            {validationErrors.amount_paid && (
              <p className="text-red-600 text-sm mt-1">{validationErrors.amount_paid}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-2">Notes</label>
          <textarea
            name="notes"
            value={formData.notes}
            onChange={handleChange}
            placeholder="Any additional notes about this purchase..."
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            rows="3"
          />
        </div>

        {pdfConfidence !== null && (
          <div>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={pdfReviewed}
                onChange={(event) => setPdfReviewed(event.target.checked)}
                className="mt-1"
              />
              <span>I have reviewed the invoice and all product rows above. Add these products to inventory when creating this bill.</span>
            </label>
            {validationErrors.pdf_review && (
              <p className="mt-2 text-sm text-red-600">{validationErrors.pdf_review}</p>
            )}
          </div>
        )}

        <button 
          type="submit" 
          disabled={loading}
          className="w-full bg-blue-600 text-white font-semibold py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 transition-colors"
        >
          {loading ? 'Creating...' : 'Create Purchase Bill'}
        </button>
      </form>
    </div>
  );
};

export default PurchasesForm;


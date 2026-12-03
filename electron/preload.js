const { contextBridge, ipcRenderer } = require("electron");

console.log("Preload loaded successfully");

contextBridge.exposeInMainWorld("electron", {
  platform: process.platform,
  arch: process.arch,
});

// File dialog wrapper
const { dialog } = require("electron");

contextBridge.exposeInMainWorld("api", {
  // File dialogs
  showOpenDialog: (options) => ipcRenderer.invoke("show-open-dialog", options),

  // Authentication
  checkOwnerExists: () => ipcRenderer.invoke("check-owner-exists"),
  verifyOwnerExists: (username) =>
    ipcRenderer.invoke("verify-owner-exists", username),
  registerOwner: (username, email, password, firstName, lastName) =>
    ipcRenderer.invoke(
      "register-owner",
      username,
      email,
      password,
      firstName,
      lastName,
    ),
  loginOwner: (username, password) =>
    ipcRenderer.invoke("login-owner", username, password),
  getOwner: () => ipcRenderer.invoke("get-owner"),
  resetPasswordRecovery: (username, recoveryCode, newPassword) =>
    ipcRenderer.invoke(
      "reset-password-recovery",
      username,
      recoveryCode,
      newPassword,
    ),

  // Database Management
  backupDatabase: () => ipcRenderer.invoke("backup-database"),
  restoreDatabase: () => ipcRenderer.invoke("restore-database"),
  // ✅ REMOVED: print - replaced by printInvoice below

  // Products
  addProduct: (productData) => ipcRenderer.invoke("add-product", productData),
  getProducts: () => ipcRenderer.invoke("get-products"),
  searchProducts: (query) => ipcRenderer.invoke("search-products", query),
  updateProduct: (productId, productData) =>
    ipcRenderer.invoke("update-product", productId, productData),
  deleteProduct: (productId) => ipcRenderer.invoke("delete-product", productId),

  // Wholesalers
  addWholesaler: (wholesalerData) =>
    ipcRenderer.invoke("add-wholesaler", wholesalerData),
  getWholesalers: () => ipcRenderer.invoke("get-wholesalers"),
  updateWholesaler: (id, wholesalerData) =>
    ipcRenderer.invoke("update-wholesaler", id, wholesalerData),
  deleteWholesaler: (id) => ipcRenderer.invoke("delete-wholesaler", id),

  // Settings
  getSettings: () => ipcRenderer.invoke("get-settings"),
  saveSettings: (settingsData) =>
    ipcRenderer.invoke("save-settings", settingsData),
  pickQrImage: () => ipcRenderer.invoke("pick-qr-image"),
  saveQrImage: (sourcePath) => ipcRenderer.invoke("save-qr-image", sourcePath),
  getQrImage: () => ipcRenderer.invoke("get-qr-image"),

  // Product Types
  addProductType: (typeData) =>
    ipcRenderer.invoke("add-product-type", typeData),
  getProductTypes: () => ipcRenderer.invoke("get-product-types"),
  deleteProductType: (typeId) =>
    ipcRenderer.invoke("delete-product-type", typeId),

  // HSN Codes
  addHSNCode: (hsnData) => ipcRenderer.invoke("add-hsn-code", hsnData),
  getHSNCodes: () => ipcRenderer.invoke("get-hsn-codes"),
  updateHSNCode: (hsnCode, hsnData) =>
    ipcRenderer.invoke("update-hsn-code", hsnCode, hsnData),
  deleteHSNCode: (hsnCode) => ipcRenderer.invoke("delete-hsn-code", hsnCode),
  // HSN GST Report
  getHSNGSTReport: (params) => ipcRenderer.invoke("get-hsn-gst-report", params),
  downloadHSNReport: (payload) =>
    ipcRenderer.invoke("download-hsn-report", payload),
  // Invoices
  createInvoice: (invoiceData) =>
    ipcRenderer.invoke("create-invoice", invoiceData),
  getInvoices: () => ipcRenderer.invoke("get-invoices"),
  getInvoiceById: (invoiceId) =>
    ipcRenderer.invoke("get-invoice-by-id", invoiceId),
  updateInvoicePayment: (invoiceId, amountPaid) =>
    ipcRenderer.invoke("update-invoice-payment", invoiceId, amountPaid),
  deleteInvoice: (invoiceId) => ipcRenderer.invoke("delete-invoice", invoiceId),
  updateInvoice: (invoiceId, invoiceData) =>
    ipcRenderer.invoke("update-invoice", invoiceId, invoiceData),
  getNextInvoiceNumber: () => ipcRenderer.invoke("get-next-invoice-number"),
  printInvoice: () => ipcRenderer.invoke("print-invoice"), // ✅ Already correct
  downloadInvoice: () => ipcRenderer.invoke("download-invoice"),
  downloadAllInvoices: () => ipcRenderer.invoke("download-all-invoices"),
  downloadInvoiceSilent: () => ipcRenderer.invoke("download-invoice-silent"),
  shareWhatsapp: (payload) => ipcRenderer.invoke("share-whatsapp", payload),

  // Customers
  getAllCustomers: () => ipcRenderer.invoke("get-all-customers"),
  getCustomerInvoices: (customerId) =>
    ipcRenderer.invoke("get-customer-invoices", customerId),
  getCustomerById: (customerId) =>
    ipcRenderer.invoke("get-customer-by-id", customerId),
  searchCustomers: (searchTerm) =>
    ipcRenderer.invoke("search-customers", searchTerm),
  saveOrUpdateCustomer: (customerData) =>
    ipcRenderer.invoke("save-or-update-customer", customerData),
  updateCustomer: (customerId, customerData) =>
    ipcRenderer.invoke("update-customer", customerId, customerData),
  openCustomerWhatsApp: (phoneNumber) =>
    ipcRenderer.invoke("open-customer-whatsapp", phoneNumber),
  callCustomer: (phoneNumber) =>
    ipcRenderer.invoke("call-customer", phoneNumber),

  // Dashboard
  getDashboardSummary: () => ipcRenderer.invoke("get-dashboard-summary"),
  getLowStockItems: () => ipcRenderer.invoke("get-low-stock-items"),
  // getExpiryOverview - REMOVED (not applicable to electric shop)
  getSalesOverview: (period) =>
    ipcRenderer.invoke("get-sales-overview", period),
  getPurchaseOverview: (period) =>
    ipcRenderer.invoke("get-purchase-overview", period),
  getRecentInvoices: (limit) =>
    ipcRenderer.invoke("get-recent-invoices", limit),

  // Purchase Bills
  createPurchaseBill: (billData) =>
    ipcRenderer.invoke("create-purchase-bill", billData),
  getPurchaseBills: () => ipcRenderer.invoke("get-purchase-bills"),
  getPurchaseBillById: (billId) =>
    ipcRenderer.invoke("get-purchase-bill-by-id", billId),
  updatePurchaseBill: (billId, billData) =>
    ipcRenderer.invoke("update-purchase-bill", billId, billData),
  deletePurchaseBill: (billId) =>
    ipcRenderer.invoke("delete-purchase-bill", billId),
  importPurchasePdf: (filePath) =>
    ipcRenderer.invoke("import-purchase-pdf", filePath),
});

// ✅ REMOVED: window.print override - was breaking popup print

// Forward renderer errors to main
window.addEventListener("error", (e) => {
  try {
    ipcRenderer.send("renderer-error", {
      message: e.message,
      filename: e.filename,
      lineno: e.lineno,
      colno: e.colno,
      stack: e.error && e.error.stack,
    });
  } catch (err) {
    console.error("preload: failed to forward renderer error", err);
  }
});

window.addEventListener("unhandledrejection", (e) => {
  try {
    const reason = e.reason;
    ipcRenderer.send("renderer-error", {
      message: reason && reason.message ? reason.message : String(reason),
      stack: reason && reason.stack ? reason.stack : undefined,
    });
  } catch (err) {
    console.error("preload: failed to forward unhandledrejection", err);
  }
});

// Import Firebase functions from firebase-config.js
import { 
    db, 
    collection, 
    addDoc, 
    updateDoc, 
    deleteDoc, 
    doc, 
    onSnapshot, 
    orderBy, 
    query, 
    serverTimestamp,
    getDocs 
} from './firebase-config.js';

// DOM Elements
const loginPage = document.getElementById('login-page');
const appContainer = document.getElementById('app');
const currentDateEl = document.getElementById('current-date');
const currentYearEl = document.getElementById('current-year');
const navItems = document.querySelectorAll('.nav-menu li');
const contentSections = document.querySelectorAll('.content-section');
const orderForm = document.getElementById('order-form');
const addProductForm = document.getElementById('add-product-form');
const ordersTableBody = document.querySelector('#orders-table tbody');
const recentOrdersTableBody = document.querySelector('#recent-orders-table tbody');
const reportTableBody = document.querySelector('#report-table tbody');
const pendingPaymentsTableBody = document.querySelector('#pending-payments-table tbody');
const productsContainer = document.getElementById('products-container');
const productListSidebar = document.getElementById('product-list-sidebar');

// Dashboard elements
const totalOrdersEl = document.getElementById('total-orders');
const totalRevenueEl = document.getElementById('total-revenue');
const todayOrdersEl = document.getElementById('today-orders');
const todayRevenueEl = document.getElementById('today-revenue');
const dashboardTodayRevenueEl = document.getElementById('dashboard-today-revenue');
const activeShopsEl = document.getElementById('active-shops');
const dashboardPendingPaymentsEl = document.getElementById('dashboard-pending-payments');
const paidAmountEl = document.getElementById('paid-amount');
const sidebarPendingPaymentsEl = document.getElementById('pending-payments');

// View Orders Filter Summary elements
const filteredOrdersCountEl = document.getElementById('filtered-orders-count');
const filteredTotalRevenueEl = document.getElementById('filtered-total-revenue');
const filteredPaidAmountEl = document.getElementById('filtered-paid-amount');
const filteredPendingAmountEl = document.getElementById('filtered-pending-amount');

// Report elements
const reportTotalOrdersEl = document.getElementById('report-total-orders');
const reportTotalRevenueEl = document.getElementById('report-total-revenue');
const reportAvgOrderEl = document.getElementById('report-avg-order');
const reportPaidAmountEl = document.getElementById('report-paid-amount');
const reportPendingAmountEl = document.getElementById('report-pending-amount');

// Form elements
const quantityInput = document.getElementById('quantity');
const rateInput = document.getElementById('rate');
const totalInput = document.getElementById('total');
const productSelect = document.getElementById('product');
const filterProductSelect = document.getElementById('filter-product');
const updateProductSelect = document.getElementById('update-product');
const paymentStatusSelect = document.getElementById('payment-status');
const paidDateInput = document.getElementById('paid-date');

// Report buttons
const generateReportBtn = document.getElementById('generate-report');
const exportPdfBtn = document.getElementById('export-pdf');
const exportFilteredPdfBtn = document.getElementById('export-filtered-pdf');

// Login elements
const loginForm = document.getElementById('login-form');
const userNameEl = document.getElementById('user-name');
const userRoleEl = document.getElementById('user-role');
const sidebarUserNameEl = document.getElementById('sidebar-user-name');
const sidebarUserRoleEl = document.getElementById('sidebar-user-role');
const logoutBtn = document.getElementById('logoutBtn');
const sidebarLogoutBtn = document.getElementById('sidebarLogoutBtn');
const loginTabs = document.querySelectorAll('.login-tab');
const loginRoleSelect = document.getElementById('login-role');

// Product toggle button
const toggleAddProductBtn = document.getElementById('toggle-add-product');
const addProductSection = document.getElementById('add-product-section');

// Theme toggle
const themeToggle = document.getElementById('themeToggle');

// Chart
let salesChart;

// Global variables
let allOrders = [];
let filteredOrders = [];
let allProducts = [];
let productPrices = {};
let currentReportOrders = [];
let currentReportStartDate = '';
let currentReportEndDate = '';
let currentFilteredOrders = [];
let currentUser = null;

// Auth state
const AUTH_STATE = {
    isLoggedIn: false,
    role: 'guest',
    username: 'Guest'
};

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    // Check for saved theme
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
        const moonIcon = themeToggle.querySelector('.fa-moon');
        const sunIcon = themeToggle.querySelector('.fa-sun');
        if (moonIcon) moonIcon.style.display = 'none';
        if (sunIcon) sunIcon.style.display = 'block';
    }

    // Setup event listeners
    setupEventListeners();
    
    // Initialize chart
    initializeChart();
    
    // Check for saved login state
    const savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
        const user = JSON.parse(savedUser);
        loginUser(user.username, user.role);
    }
});

// Setup event listeners
function setupEventListeners() {
    // Login form
    loginForm.addEventListener('submit', function(e) {
        e.preventDefault();
        handleLogin();
    });
    
    // Login tabs
    loginTabs.forEach(tab => {
        tab.addEventListener('click', function() {
            loginTabs.forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            loginRoleSelect.value = this.dataset.role;
        });
    });
    
    // Navigation
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            if (!AUTH_STATE.isLoggedIn) {
                showNotification('Please login first', 'warning');
                return;
            }
            
            const sectionId = item.getAttribute('data-section');
            const isAdminOnly = item.classList.contains('admin-only');
            
            if (isAdminOnly && AUTH_STATE.role !== 'admin') {
                showNotification('You do not have permission to access this section', 'warning');
                return;
            }
            
            switchSection(sectionId);
            
            // Update active nav item
            navItems.forEach(navItem => navItem.classList.remove('active'));
            item.classList.add('active');
        });
    });
    
    // Order form
    quantityInput.addEventListener('input', calculateTotal);
    rateInput.addEventListener('input', calculateTotal);
    productSelect.addEventListener('change', updateRateByProduct);
    
    orderForm.addEventListener('submit', function(e) {
        e.preventDefault();
        if (!checkAdminPermission('add orders')) return;
        saveOrder();
    });
    
    // Add product form
    addProductForm.addEventListener('submit', function(e) {
        e.preventDefault();
        if (!checkAdminPermission('add products')) return;
        addProduct();
    });
    
    // Toggle Add Product Form
    if (toggleAddProductBtn) {
        toggleAddProductBtn.addEventListener('click', function() {
            if (!checkAdminPermission('add products')) return;
            
            if (addProductSection.style.display === 'none' || addProductSection.style.display === '') {
                addProductSection.style.display = 'block';
                this.innerHTML = '<i class="fas fa-times"></i> Cancel Add Product';
                this.classList.remove('btn-primary');
                this.classList.add('btn-secondary');
            } else {
                addProductSection.style.display = 'none';
                this.innerHTML = '<i class="fas fa-plus"></i> Add New Product';
                this.classList.remove('btn-secondary');
                this.classList.add('btn-primary');
                addProductForm.reset();
            }
        });
    }
    
    // Toggle Paid Date based on Payment Status
    paymentStatusSelect.addEventListener('change', function() {
        if (this.value === 'paid') {
            paidDateInput.required = true;
            paidDateInput.disabled = false;
            if (!paidDateInput.value) {
                paidDateInput.valueAsDate = new Date();
            }
        } else {
            paidDateInput.required = false;
            paidDateInput.disabled = true;
            paidDateInput.value = '';
        }
    });
    
    // Color selection for new product
    document.querySelectorAll('.color-option').forEach(option => {
        option.addEventListener('click', function() {
            document.querySelectorAll('.color-option').forEach(opt => opt.classList.remove('selected'));
            this.classList.add('selected');
            document.getElementById('new-product-color').value = this.getAttribute('data-color');
        });
    });
    
    // Icon selection for new product
    document.querySelectorAll('.icon-option').forEach(option => {
        option.addEventListener('click', function() {
            document.querySelectorAll('.icon-option').forEach(opt => opt.classList.remove('selected'));
            this.classList.add('selected');
            document.getElementById('new-product-icon').value = this.getAttribute('data-icon');
        });
    });
    
    // Filter controls
    document.getElementById('filter-date').addEventListener('change', filterOrders);
    filterProductSelect.addEventListener('change', filterOrders);
    document.getElementById('filter-shop').addEventListener('input', filterOrders);
    document.getElementById('filter-payment-status').addEventListener('change', filterOrders);
    document.getElementById('clear-filters').addEventListener('click', clearFilters);
    
    // Export filtered orders as PDF
    exportFilteredPdfBtn.addEventListener('click', function() {
        if (!checkAdminPermission('export PDF')) return;
        exportFilteredOrdersPDF();
    });
    
    // Report controls
    document.querySelectorAll('.btn-period').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.btn-period').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            setReportPeriod(this.getAttribute('data-period'));
        });
    });
    
    generateReportBtn.addEventListener('click', function() {
        if (!AUTH_STATE.isLoggedIn) {
            showNotification('Please login first', 'warning');
            return;
        }
        generateReport();
    });
    
    // PDF Export button
    exportPdfBtn.addEventListener('click', function() {
        if (!checkAdminPermission('export PDF')) return;
        showPDFExportModal();
    });
    
    // Update product price
    document.getElementById('update-price-btn').addEventListener('click', function() {
        if (!checkAdminPermission('update prices')) return;
        updateProductPrice();
    });
    
    // Logout buttons
    logoutBtn.addEventListener('click', handleLogout);
    sidebarLogoutBtn.addEventListener('click', handleLogout);
    
    // Theme toggle
    themeToggle.addEventListener('click', toggleTheme);
    
    // Modal close buttons
    document.querySelector('.close-modal').addEventListener('click', closeModal);
    document.querySelector('.close-product-modal').addEventListener('click', closeProductModal);
    document.getElementById('cancel-export').addEventListener('click', closePDFExportModal);
    
    // Close modals when clicking outside
    window.addEventListener('click', function(e) {
        if (e.target === document.getElementById('edit-modal')) {
            closeModal();
        }
        if (e.target === document.getElementById('edit-product-modal')) {
            closeProductModal();
        }
        if (e.target === document.getElementById('pdf-export-modal')) {
            closePDFExportModal();
        }
    });
}

// Toggle theme
function toggleTheme() {
    document.body.classList.toggle('dark-mode');
    const moonIcon = themeToggle.querySelector('.fa-moon');
    const sunIcon = themeToggle.querySelector('.fa-sun');
    
    if (document.body.classList.contains('dark-mode')) {
        moonIcon.style.display = 'none';
        sunIcon.style.display = 'block';
        localStorage.setItem('theme', 'dark');
    } else {
        moonIcon.style.display = 'block';
        sunIcon.style.display = 'none';
        localStorage.setItem('theme', 'light');
    }
}

// Handle login
function handleLogin() {
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const role = loginRoleSelect.value;
    
    // Demo credentials - In production, this should be server-side authentication
    if (role === 'admin' && username === 'admin' && password === 'admin123') {
        loginUser(username, 'admin');
    } else if (role === 'user' && username === 'user' && password === 'user123') {
        loginUser(username, 'user');
    } else {
        showNotification('Invalid username or password', 'error');
    }
}

// Login user
function loginUser(username, role) {
    AUTH_STATE.isLoggedIn = true;
    AUTH_STATE.role = role;
    AUTH_STATE.username = username;
    
    // Hide login page, show app
    loginPage.style.display = 'none';
    appContainer.style.display = 'flex';
    
    // Set current date and year
    const now = new Date();
    currentDateEl.textContent = now.toLocaleDateString('en-US', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
    });
    currentYearEl.textContent = now.getFullYear();
    
    // Set default dates
    document.getElementById('order-date').valueAsDate = now;
    document.getElementById('filter-date').valueAsDate = now;
    
    // Set report dates (default to current week)
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    document.getElementById('report-start-date').valueAsDate = startOfWeek;
    document.getElementById('report-end-date').valueAsDate = now;
    
    // Update UI
    userNameEl.textContent = username;
    userRoleEl.textContent = role === 'admin' ? 'Administrator' : 'User (View Only)';
    sidebarUserNameEl.textContent = username;
    sidebarUserRoleEl.textContent = role === 'admin' ? 'Administrator' : 'Viewer';
    
    logoutBtn.style.display = 'block';
    sidebarLogoutBtn.style.display = 'block';
    
    // Save to localStorage
    localStorage.setItem('currentUser', JSON.stringify({ username, role }));
    
    // Update UI based on role
    updatePermissions();
    
    showNotification(`Welcome ${username}! Logged in as ${role}`, 'success');
    
    // Load data
    loadProducts();
    loadOrders();
}

// Handle logout
function handleLogout() {
    AUTH_STATE.isLoggedIn = false;
    AUTH_STATE.role = 'guest';
    AUTH_STATE.username = 'Guest';
    
    // Show login page, hide app
    loginPage.style.display = 'flex';
    appContainer.style.display = 'none';
    
    // Reset login form
    document.getElementById('login-form').reset();
    
    // Remove from localStorage
    localStorage.removeItem('currentUser');
    
    // Clear data
    allOrders = [];
    allProducts = [];
    
    showNotification('Logged out successfully', 'info');
}

// Check admin permission
function checkAdminPermission(action) {
    if (!AUTH_STATE.isLoggedIn) {
        showNotification('Please login first', 'warning');
        return false;
    }
    
    if (AUTH_STATE.role !== 'admin') {
        showNotification(`You need administrator permission to ${action}`, 'warning');
        return false;
    }
    
    return true;
}

// Update permissions based on role
function updatePermissions() {
    const isAdmin = AUTH_STATE.role === 'admin';
    
    // Show/hide admin-only navigation items
    document.querySelectorAll('.nav-menu li.admin-only').forEach(item => {
        item.style.display = isAdmin ? 'flex' : 'none';
    });
    
    // Show/hide add product button
    if (toggleAddProductBtn) {
        toggleAddProductBtn.style.display = isAdmin ? 'inline-flex' : 'none';
    }
    
    // Disable edit buttons for non-admin
    if (!isAdmin) {
        // Disable all action buttons
        document.querySelectorAll('.edit-order, .delete-order, .mark-paid, .btn-edit-product, .btn-delete-product, .btn-collect, #update-price-btn').forEach(btn => {
            btn.style.opacity = '0.5';
            btn.style.cursor = 'not-allowed';
            btn.disabled = true;
        });
        
        // Disable update price section
        document.querySelectorAll('.update-prices-section input, .update-prices-section select').forEach(el => {
            el.disabled = true;
        });
        
        // Disable PDF export buttons
        if (exportFilteredPdfBtn) exportFilteredPdfBtn.disabled = true;
        if (exportPdfBtn) exportPdfBtn.disabled = true;
    }
}

// Initialize PDF Export Modal
function initPDFExportModal() {
    const pdfOptionBtns = document.querySelectorAll('.pdf-option-btn');
    
    pdfOptionBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            const exportType = this.getAttribute('data-type');
            exportToPDF(exportType);
        });
    });
}

// Show PDF Export Modal
function showPDFExportModal() {
    if (currentReportOrders.length === 0) {
        showNotification('Please generate a report first before exporting.', 'warning');
        return;
    }
    
    document.getElementById('pdf-export-modal').style.display = 'flex';
}

// Close PDF Export Modal
function closePDFExportModal() {
    document.getElementById('pdf-export-modal').style.display = 'none';
}

// Export to PDF
function exportToPDF(exportType = 'both') {
    try {
        // Check if jsPDF is loaded
        if (typeof window.jspdf === 'undefined') {
            showNotification('PDF library not loaded. Please check your internet connection.', 'error');
            return;
        }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        
        // Show loading indicator
        const originalText = exportPdfBtn.innerHTML;
        exportPdfBtn.innerHTML = '<div class="loading"></div>Exporting...';
        exportPdfBtn.disabled = true;
        
        // Set up document
        doc.setFontSize(20);
        doc.setTextColor(75, 53, 42);
        doc.text('MG PRODUCTS - Sales Report', 105, 20, { align: 'center' });
        
        doc.setFontSize(12);
        doc.setTextColor(0, 0, 0);
        doc.text(`Report Period: ${formatDate(currentReportStartDate)} to ${formatDate(currentReportEndDate)}`, 105, 30, { align: 'center' });
        doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 105, 36, { align: 'center' });
        doc.text(`Generated by: ${AUTH_STATE.username} (${AUTH_STATE.role})`, 105, 42, { align: 'center' });
        
        let yPos = 50;
        
        if (exportType === 'summary' || exportType === 'both') {
            // Add summary section
            doc.setFontSize(16);
            doc.setTextColor(75, 53, 42);
            doc.text('Report Summary', 20, yPos);
            
            doc.setFontSize(12);
            doc.setTextColor(0, 0, 0);
            yPos += 10;
            
            // Calculate summary data
            const totalOrders = currentReportOrders.length;
            const totalRevenue = currentReportOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
            const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
            
            // Calculate paid vs non-paid
            const paidOrders = currentReportOrders.filter(order => {
                const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
                return paymentStatus === 'paid';
            });
            const nonPaidOrders = currentReportOrders.filter(order => {
                const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
                return paymentStatus === 'non-paid';
            });
            const paidAmount = paidOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
            const pendingAmount = nonPaidOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
            
            // Create summary table
            doc.autoTable({
                startY: yPos,
                head: [['Metric', 'Value']],
                body: [
                    ['Total Orders', totalOrders.toString()],
                    ['Total Revenue', `Rs. ${totalRevenue.toFixed(2)}`],
                    ['Average Order Value', `Rs. ${avgOrderValue.toFixed(2)}`],
                    ['Paid Amount', `Rs. ${paidAmount.toFixed(2)}`],
                    ['Pending Amount', `Rs. ${pendingAmount.toFixed(2)}`]
                ],
                theme: 'grid',
                headStyles: { fillColor: [75, 53, 42] },
                margin: { left: 20, right: 20 }
            });
            
            yPos = doc.lastAutoTable.finalY + 15;
        }
        
        if (exportType === 'detailed' || exportType === 'both') {
            // Add detailed report section
            if (exportType === 'both') {
                doc.addPage();
                yPos = 20;
            }
            
            doc.setFontSize(16);
            doc.setTextColor(75, 53, 42);
            doc.text('Detailed Orders Report', 20, yPos);
            
            // Prepare table data
            const tableData = currentReportOrders.map(order => {
                const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
                return [
                    formatDate(order.date),
                    order.shopName || '',
                    order.product || '',
                    (order.quantity || 0).toString(),
                    `Rs. ${(order.rate || 0).toFixed(2)}`,
                    `Rs. ${parseFloat(order.total || 0).toFixed(2)}`,
                    paymentStatus === 'paid' ? 'Paid' : 'Pending'
                ];
            });
            
            // Add autoTable
            doc.autoTable({
                startY: yPos + 10,
                head: [['Date', 'Shop', 'Product', 'Qty', 'Rate', 'Total', 'Status']],
                body: tableData,
                theme: 'grid',
                headStyles: { fillColor: [75, 53, 42] },
                columnStyles: {
                    0: { cellWidth: 25 },
                    1: { cellWidth: 30 },
                    2: { cellWidth: 25 },
                    3: { cellWidth: 15 },
                    4: { cellWidth: 20 },
                    5: { cellWidth: 25 },
                    6: { cellWidth: 20 }
                },
                margin: { left: 15, right: 15 },
                styles: { fontSize: 9 }
            });
            
            // Add summary at the end of detailed report
            if (exportType === 'detailed') {
                yPos = doc.lastAutoTable.finalY + 10;
                const totalRevenue = currentReportOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
                doc.setFontSize(12);
                doc.text(`Total Orders: ${currentReportOrders.length}`, 15, yPos);
                doc.text(`Total Revenue: Rs. ${totalRevenue.toFixed(2)}`, 15, yPos + 7);
            }
        }
        
        // Add footer
        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(10);
            doc.setTextColor(128, 128, 128);
            doc.text(`Page ${i} of ${pageCount}`, 105, 285, { align: 'center' });
            doc.text('MG PRODUCTS Shop Management System', 105, 290, { align: 'center' });
        }
        
        // Save the PDF
        const fileName = `MG_PRODUCTS_Report_${currentReportStartDate}_to_${currentReportEndDate}.pdf`;
        doc.save(fileName);
        
        // Close modal
        closePDFExportModal();
        
        // Show success message
        showNotification('PDF exported successfully!', 'success');
        
    } catch (error) {
        console.error('Error exporting PDF:', error);
        showNotification('Error exporting PDF. Please try again.', 'error');
    } finally {
        // Restore button
        if (exportPdfBtn) {
            exportPdfBtn.innerHTML = '<i class="fas fa-file-pdf"></i> Export PDF';
            exportPdfBtn.disabled = false;
        }
    }
}

// Export filtered orders as PDF
function exportFilteredOrdersPDF() {
    if (currentFilteredOrders.length === 0) {
        showNotification('No filtered orders to export.', 'warning');
        return;
    }
    
    try {
        // Check if jsPDF is loaded
        if (typeof window.jspdf === 'undefined') {
            showNotification('PDF library not loaded. Please check your internet connection.', 'error');
            return;
        }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        
        // Show loading indicator
        const originalText = exportFilteredPdfBtn.innerHTML;
        exportFilteredPdfBtn.innerHTML = '<div class="loading"></div>Exporting...';
        exportFilteredPdfBtn.disabled = true;
        
        // Set up document
        doc.setFontSize(20);
        doc.setTextColor(75, 53, 42);
        doc.text('MG PRODUCTS - Filtered Orders Report', 105, 20, { align: 'center' });
        
        doc.setFontSize(12);
        doc.setTextColor(0, 0, 0);
        doc.text(`Report Generated on: ${new Date().toLocaleDateString()}`, 105, 30, { align: 'center' });
        doc.text(`Generated by: ${AUTH_STATE.username} (${AUTH_STATE.role})`, 105, 36, { align: 'center' });
        
        // Add filter summary
        doc.setFontSize(14);
        doc.setTextColor(75, 53, 42);
        doc.text('Filter Summary', 20, 45);
        
        doc.setFontSize(12);
        doc.setTextColor(0, 0, 0);
        
        // Calculate filtered data
        const totalOrders = currentFilteredOrders.length;
        const totalRevenue = currentFilteredOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
        
        // Calculate paid vs non-paid
        const paidOrders = currentFilteredOrders.filter(order => {
            const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
            return paymentStatus === 'paid';
        });
        const nonPaidOrders = currentFilteredOrders.filter(order => {
            const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
            return paymentStatus === 'non-paid';
        });
        const paidAmount = paidOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
        const pendingAmount = nonPaidOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
        
        // Create summary table
        doc.autoTable({
            startY: 55,
            head: [['Metric', 'Value']],
            body: [
                ['Total Orders', totalOrders.toString()],
                ['Total Revenue', `Rs. ${totalRevenue.toFixed(2)}`],
                ['Paid Amount', `Rs. ${paidAmount.toFixed(2)}`],
                ['Pending Amount', `Rs. ${pendingAmount.toFixed(2)}`]
            ],
            theme: 'grid',
            headStyles: { fillColor: [75, 53, 42] },
            margin: { left: 20, right: 20 }
        });
        
        let yPos = doc.lastAutoTable.finalY + 15;
        
        // Add detailed orders
        doc.setFontSize(16);
        doc.setTextColor(75, 53, 42);
        doc.text('Filtered Orders Details', 20, yPos);
        
        // Prepare table data
        const tableData = currentFilteredOrders.map(order => {
            const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
            return [
                formatDate(order.date),
                order.shopName || '',
                order.product || '',
                order.billNumber || '',
                (order.quantity || 0).toString(),
                `Rs. ${(order.rate || 0).toFixed(2)}`,
                `Rs. ${parseFloat(order.total || 0).toFixed(2)}`,
                order.paidDate ? formatDate(order.paidDate) : '-',
                paymentStatus === 'paid' ? 'Paid' : 'Pending',
                order.note || '-'
            ];
        });
        
        // Add autoTable
        doc.autoTable({
            startY: yPos + 10,
            head: [['Date', 'Shop', 'Product', 'Bill No.', 'Qty', 'Rate', 'Total', 'Paid Date', 'Status', 'Note']],
            body: tableData,
            theme: 'grid',
            headStyles: { fillColor: [75, 53, 42] },
            columnStyles: {
                0: { cellWidth: 20 },
                1: { cellWidth: 25 },
                2: { cellWidth: 20 },
                3: { cellWidth: 20 },
                4: { cellWidth: 15 },
                5: { cellWidth: 18 },
                6: { cellWidth: 20 },
                7: { cellWidth: 20 },
                8: { cellWidth: 15 },
                9: { cellWidth: 25 }
            },
            margin: { left: 10, right: 10 },
            styles: { fontSize: 8 }
        });
        
        // Add footer
        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(10);
            doc.setTextColor(128, 128, 128);
            doc.text(`Page ${i} of ${pageCount}`, 105, 285, { align: 'center' });
            doc.text('MG PRODUCTS Shop Management System', 105, 290, { align: 'center' });
        }
        
        // Save the PDF
        const fileName = `MG_PRODUCTS_Filtered_Orders_${new Date().toISOString().split('T')[0]}.pdf`;
        doc.save(fileName);
        
        // Show success message
        showNotification('Filtered orders PDF exported successfully!', 'success');
        
    } catch (error) {
        console.error('Error exporting filtered orders PDF:', error);
        showNotification('Error exporting PDF. Please try again.', 'error');
    } finally {
        // Restore button
        if (exportFilteredPdfBtn) {
            exportFilteredPdfBtn.innerHTML = '<i class="fas fa-file-pdf"></i> Export Filtered Report';
            exportFilteredPdfBtn.disabled = false;
        }
    }
}

// Load products from Firebase
function loadProducts() {
    if (!AUTH_STATE.isLoggedIn) return;
    
    const productsQuery = query(collection(db, "products"), orderBy("name"));
    
    const unsubscribe = onSnapshot(productsQuery, (querySnapshot) => {
        allProducts = [];
        productPrices = {};
        
        querySnapshot.forEach((doc) => {
            const product = doc.data();
            product.id = doc.id;
            allProducts.push(product);
            productPrices[product.name] = product.price;
        });
        
        // Update product displays
        updateProductSelects();
        updateProductCards();
        updateProductPricesDisplay();
        updateProductListSidebar();
        
        // Save product prices to localStorage
        localStorage.setItem('productPrices', JSON.stringify(productPrices));
        
    }, (error) => {
        console.error("Error loading products: ", error);
        
        // If no products exist, create default products
        if (error.code === 'failed-precondition' && AUTH_STATE.role === 'admin') {
            createDefaultProducts();
        }
    });
}

// Create default products if none exist
async function createDefaultProducts() {
    if (AUTH_STATE.role !== 'admin') return;
    
    const defaultProducts = [
        {
            name: "Watalappan",
            price: 95,
            description: "Traditional Sri Lankan dessert made with coconut milk, jaggery, and eggs.",
            color: "#8B4513",
            icon: "fa-utensils",
            createdAt: serverTimestamp()
        },
        {
            name: "Jelly-Pudding",
            price: 95,
            description: "Refreshing jelly-based pudding with layers of fruit flavors.",
            color: "#6B8E23",
            icon: "fa-cookie-bite",
            createdAt: serverTimestamp()
        },
        {
            name: "Biscuit Pudding",
            price: 100,
            description: "Delicious layered pudding made with biscuits and cream.",
            color: "#CD853F",
            icon: "fa-birthday-cake",
            createdAt: serverTimestamp()
        }
    ];
    
    try {
        for (const product of defaultProducts) {
            await addDoc(collection(db, "products"), product);
        }
        console.log("Default products created successfully");
    } catch (error) {
        console.error("Error creating default products: ", error);
    }
}

// Update product selects in forms
function updateProductSelects() {
    // Update product select in add order form
    productSelect.innerHTML = '<option value="">Select a product</option>';
    filterProductSelect.innerHTML = '<option value="">All Products</option>';
    updateProductSelect.innerHTML = '<option value="">Select product</option>';
    
    allProducts.forEach(product => {
        // Add to order form select
        const option = document.createElement('option');
        option.value = product.name;
        option.textContent = product.name;
        productSelect.appendChild(option);
        
        // Add to filter select
        const filterOption = document.createElement('option');
        filterOption.value = product.name;
        filterOption.textContent = product.name;
        filterProductSelect.appendChild(filterOption);
        
        // Add to update price select
        const updateOption = document.createElement('option');
        updateOption.value = product.name;
        updateOption.textContent = product.name;
        updateProductSelect.appendChild(updateOption);
    });
}

// Update product cards display
function updateProductCards() {
    productsContainer.innerHTML = '';
    
    if (allProducts.length === 0) {
        productsContainer.innerHTML = `
            <div class="empty-products">
                <i class="fas fa-box-open"></i>
                <p>No products added yet. Click "Add New Product" to add your first product!</p>
            </div>
        `;
        return;
    }
    
    allProducts.forEach(product => {
        const productCard = document.createElement('div');
        productCard.className = 'product-card';
        productCard.innerHTML = `
            <div class="product-header" style="background-color: ${product.color};">
                <i class="fas ${product.icon}"></i>
                <h3>${product.name}</h3>
            </div>
            <div class="product-body">
                <p>${product.description || 'No description available.'}</p>
                <div class="product-price">
                    <span>Price:</span>
                    <strong>Rs. ${product.price}</strong>
                </div>
                <div class="product-actions">
                    <button class="btn-edit-product" data-id="${product.id}" ${AUTH_STATE.role !== 'admin' ? 'disabled' : ''}>
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="btn-delete-product" data-id="${product.id}" ${AUTH_STATE.role !== 'admin' ? 'disabled' : ''}>
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </div>
            </div>
        `;
        
        productsContainer.appendChild(productCard);
    });
    
    // Add event listeners to product buttons
    if (AUTH_STATE.role === 'admin') {
        document.querySelectorAll('.btn-edit-product').forEach(btn => {
            btn.addEventListener('click', function() {
                const productId = this.getAttribute('data-id');
                editProduct(productId);
            });
        });
        
        document.querySelectorAll('.btn-delete-product').forEach(btn => {
            btn.addEventListener('click', function() {
                const productId = this.getAttribute('data-id');
                deleteProduct(productId);
            });
        });
    }
}

// Update product prices display in sidebar
function updateProductPricesDisplay() {
    // Update sidebar product list
    updateProductListSidebar();
}

// Update product list in sidebar
function updateProductListSidebar() {
    productListSidebar.innerHTML = '';
    
    allProducts.forEach(product => {
        const li = document.createElement('li');
        li.innerHTML = `
            ${product.name}: <span class="price">Rs. ${product.price}</span>
        `;
        productListSidebar.appendChild(li);
    });
}

// Add new product
async function addProduct() {
    if (!checkAdminPermission('add products')) return;
    
    const name = document.getElementById('new-product-name').value.trim();
    const price = parseFloat(document.getElementById('new-product-price').value);
    const description = document.getElementById('new-product-description').value.trim();
    const color = document.getElementById('new-product-color').value;
    const icon = document.getElementById('new-product-icon').value;
    
    // Validate
    if (!name || !price || price <= 0) {
        showNotification('Please enter a valid product name and price.', 'warning');
        return;
    }
    
    // Check if product already exists
    if (allProducts.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        showNotification('A product with this name already exists.', 'warning');
        return;
    }
    
    const product = {
        name,
        price,
        description,
        color,
        icon,
        createdAt: serverTimestamp()
    };
    
    try {
        const docRef = await addDoc(collection(db, "products"), product);
        console.log("Product added with ID: ", docRef.id);
        showNotification('Product added successfully!', 'success');
        
        // Reset and hide form
        addProductForm.reset();
        addProductSection.style.display = 'none';
        toggleAddProductBtn.innerHTML = '<i class="fas fa-plus"></i> Add New Product';
        toggleAddProductBtn.classList.remove('btn-secondary');
        toggleAddProductBtn.classList.add('btn-primary');
        
    } catch (error) {
        console.error("Error adding product: ", error);
        showNotification('Error adding product. Please try again.', 'error');
    }
}

// Edit product - Using same UI as Add Product
function editProduct(productId) {
    if (!checkAdminPermission('edit products')) return;
    
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;
    
    const modalBody = document.querySelector('#edit-product-modal .modal-body');
    modalBody.innerHTML = `
        <form id="edit-product-form">
            <div class="form-row">
                <div class="form-group">
                    <label for="edit-product-name"><i class="fas fa-tag"></i> Product Name</label>
                    <input type="text" id="edit-product-name" value="${product.name}" placeholder="Enter product name" required>
                </div>
                <div class="form-group">
                    <label for="edit-product-price"><i class="fas fa-money-bill"></i> Price (Rs.)</label>
                    <input type="number" id="edit-product-price" min="1" value="${product.price}" placeholder="Enter price" required>
                </div>
            </div>
            
            <div class="form-row">
                <div class="form-group">
                    <label for="edit-product-description"><i class="fas fa-align-left"></i> Description</label>
                    <textarea id="edit-product-description" rows="2" placeholder="Enter product description">${product.description || ''}</textarea>
                </div>
            </div>
            
            <div class="form-row">
                <div class="form-group">
                    <label for="edit-product-color"><i class="fas fa-palette"></i> Box Color</label>
                    <div class="color-options">
                        <div class="color-option" data-color="#8B4513" style="background-color: #8B4513;"></div>
                        <div class="color-option" data-color="#6B8E23" style="background-color: #6B8E23;"></div>
                        <div class="color-option" data-color="#CD853F" style="background-color: #CD853F;"></div>
                        <div class="color-option" data-color="#8FBC8F" style="background-color: #8FBC8F;"></div>
                        <div class="color-option" data-color="#D2691E" style="background-color: #D2691E;"></div>
                        <div class="color-option" data-color="#2E8B57" style="background-color: #2E8B57;"></div>
                        <div class="color-option" data-color="#A0522D" style="background-color: #A0522D;"></div>
                        <div class="color-option" data-color="#808080" style="background-color: #808080;"></div>
                    </div>
                    <input type="hidden" id="edit-product-color" value="${product.color || '#8B4513'}" required>
                </div>
                
                <div class="form-group">
                    <label for="edit-product-icon"><i class="fas fa-icons"></i> Product Icon</label>
                    <div class="icon-options">
                        <div class="icon-option" data-icon="fa-utensils"><i class="fas fa-utensils"></i></div>
                        <div class="icon-option" data-icon="fa-cookie-bite"><i class="fas fa-cookie-bite"></i></div>
                        <div class="icon-option" data-icon="fa-birthday-cake"><i class="fas fa-birthday-cake"></i></div>
                        <div class="icon-option" data-icon="fa-ice-cream"><i class="fas fa-ice-cream"></i></div>
                        <div class="icon-option" data-icon="fa-mug-hot"><i class="fas fa-mug-hot"></i></div>
                        <div class="icon-option" data-icon="fa-bread-slice"><i class="fas fa-bread-slice"></i></div>
                        <div class="icon-option" data-icon="fa-pie-chart"><i class="fas fa-pie-chart"></i></div>
                        <div class="icon-option" data-icon="fa-cheese"><i class="fas fa-cheese"></i></div>
                        <div class="icon-option" data-icon="fa-candy-cane"><i class="fas fa-candy-cane"></i></div>
                        <div class="icon-option" data-icon="fa-wine-bottle"><i class="fas fa-wine-bottle"></i></div>
                    </div>
                    <input type="hidden" id="edit-product-icon" value="${product.icon || 'fa-utensils'}" required>
                </div>
            </div>
            
            <div class="form-actions">
                <button type="submit" class="btn btn-primary">
                    <i class="fas fa-save"></i> Update Product
                </button>
                <button type="button" class="btn btn-secondary close-product-modal">
                    <i class="fas fa-times"></i> Cancel
                </button>
            </div>
        </form>
    `;
    
    // Set selected color and icon
    document.querySelectorAll('.color-option').forEach(opt => {
        opt.classList.remove('selected');
        if (opt.getAttribute('data-color') === product.color) {
            opt.classList.add('selected');
        }
    });
    
    document.querySelectorAll('.icon-option').forEach(opt => {
        opt.classList.remove('selected');
        if (opt.getAttribute('data-icon') === product.icon) {
            opt.classList.add('selected');
        }
    });
    
    // Color selection
    document.querySelectorAll('#edit-product-form .color-option').forEach(option => {
        option.addEventListener('click', function() {
            document.querySelectorAll('#edit-product-form .color-option').forEach(opt => opt.classList.remove('selected'));
            this.classList.add('selected');
            document.getElementById('edit-product-color').value = this.getAttribute('data-color');
        });
    });
    
    // Icon selection
    document.querySelectorAll('#edit-product-form .icon-option').forEach(option => {
        option.addEventListener('click', function() {
            document.querySelectorAll('#edit-product-form .icon-option').forEach(opt => opt.classList.remove('selected'));
            this.classList.add('selected');
            document.getElementById('edit-product-icon').value = this.getAttribute('data-icon');
        });
    });
    
    // Form submission
    document.getElementById('edit-product-form').addEventListener('submit', function(e) {
        e.preventDefault();
        updateProductInFirebase(productId);
    });
    
    // Cancel button
    document.querySelector('#edit-product-form .close-product-modal').addEventListener('click', closeProductModal);
    
    // Show modal
    document.getElementById('edit-product-modal').style.display = 'flex';
}

// Update product in Firebase
async function updateProductInFirebase(productId) {
    if (!checkAdminPermission('update products')) return;
    
    const name = document.getElementById('edit-product-name').value.trim();
    const price = parseFloat(document.getElementById('edit-product-price').value);
    const description = document.getElementById('edit-product-description').value.trim();
    const color = document.getElementById('edit-product-color').value;
    const icon = document.getElementById('edit-product-icon').value;
    
    // Validate
    if (!name || !price || price <= 0) {
        showNotification('Please enter a valid product name and price.', 'warning');
        return;
    }
    
    // Check if product name already exists (excluding current product)
    if (allProducts.some(p => p.id !== productId && p.name.toLowerCase() === name.toLowerCase())) {
        showNotification('A product with this name already exists.', 'warning');
        return;
    }
    
    const updatedProduct = {
        name,
        price,
        description,
        color,
        icon,
        updatedAt: serverTimestamp()
    };
    
    try {
        await updateDoc(doc(db, "products", productId), updatedProduct);
        showNotification('Product updated successfully!', 'success');
        closeProductModal();
        
        // Also update any existing orders with the old product name
        await updateOrdersWithNewProductName(productId, name, price);
        
    } catch (error) {
        console.error("Error updating product: ", error);
        showNotification('Error updating product. Please try again.', 'error');
    }
}

// Update orders when product name changes
async function updateOrdersWithNewProductName(productId, newName, newPrice) {
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;
    
    const oldName = product.name;
    
    if (oldName === newName) return; // No change in name
    
    try {
        // Get all orders with the old product name
        const ordersQuery = query(collection(db, "orders"));
        const querySnapshot = await getDocs(ordersQuery);
        
        const updatePromises = [];
        querySnapshot.forEach((orderDoc) => {
            const order = orderDoc.data();
            if (order.product === oldName) {
                updatePromises.push(
                    updateDoc(doc(db, "orders", orderDoc.id), {
                        product: newName,
                        rate: newPrice,
                        total: order.quantity * newPrice,
                        updatedAt: serverTimestamp()
                    })
                );
            }
        });
        
        await Promise.all(updatePromises);
        console.log(`Updated ${updatePromises.length} orders with new product name`);
        
    } catch (error) {
        console.error("Error updating orders with new product name: ", error);
    }
}

// Delete product
async function deleteProduct(productId) {
    if (!checkAdminPermission('delete products')) return;
    
    const product = allProducts.find(p => p.id === productId);
    if (!product) return;
    
    if (!confirm(`Are you sure you want to delete "${product.name}"? This will also delete all orders for this product.`)) {
        return;
    }
    
    try {
        // First, delete all orders for this product
        const ordersQuery = query(collection(db, "orders"));
        const querySnapshot = await getDocs(ordersQuery);
        
        const deletePromises = [];
        querySnapshot.forEach((orderDoc) => {
            const order = orderDoc.data();
            if (order.product === product.name) {
                deletePromises.push(deleteDoc(doc(db, "orders", orderDoc.id)));
            }
        });
        
        // Wait for all orders to be deleted
        await Promise.all(deletePromises);
        
        // Then delete the product
        await deleteDoc(doc(db, "products", productId));
        
        showNotification('Product and related orders deleted successfully!', 'success');
        
    } catch (error) {
        console.error("Error deleting product: ", error);
        showNotification('Error deleting product. Please try again.', 'error');
    }
}

// Update product price from update form
async function updateProductPrice() {
    if (!checkAdminPermission('update prices')) return;
    
    const productName = updateProductSelect.value;
    const newPrice = parseFloat(document.getElementById('new-price').value);
    
    if (!productName || !newPrice || newPrice <= 0) {
        showNotification('Please select a product and enter a valid price.', 'warning');
        return;
    }
    
    const product = allProducts.find(p => p.name === productName);
    if (!product) {
        showNotification('Product not found.', 'error');
        return;
    }
    
    try {
        // Update product price
        await updateDoc(doc(db, "products", product.id), {
            price: newPrice,
            updatedAt: serverTimestamp()
        });
        
        // Also update all orders with this product
        const ordersQuery = query(collection(db, "orders"));
        const querySnapshot = await getDocs(ordersQuery);
        
        const updatePromises = [];
        querySnapshot.forEach((orderDoc) => {
            const order = orderDoc.data();
            if (order.product === productName) {
                updatePromises.push(
                    updateDoc(doc(db, "orders", orderDoc.id), {
                        rate: newPrice,
                        total: order.quantity * newPrice,
                        updatedAt: serverTimestamp()
                    })
                );
            }
        });
        
        await Promise.all(updatePromises);
        
        showNotification(`Price updated for ${productName} and all related orders!`, 'success');
        
        // Clear form
        updateProductSelect.value = '';
        document.getElementById('new-price').value = '';
        
    } catch (error) {
        console.error("Error updating product price: ", error);
        showNotification('Error updating product price. Please try again.', 'error');
    }
}

// Close product modal
function closeProductModal() {
    document.getElementById('edit-product-modal').style.display = 'none';
}

// Close modal
function closeModal() {
    document.getElementById('edit-modal').style.display = 'none';
}

// Switch between sections
function switchSection(sectionId) {
    contentSections.forEach(section => {
        section.classList.remove('active');
        if (section.id === sectionId) {
            section.classList.add('active');
        }
    });
    
    // Refresh data for certain sections
    if (sectionId === 'dashboard') {
        updateDashboard();
    } else if (sectionId === 'view-orders') {
        displayOrders(allOrders);
    }
}

// Calculate total amount
function calculateTotal() {
    const quantity = parseInt(quantityInput.value) || 0;
    const rate = parseFloat(rateInput.value) || 0;
    const total = quantity * rate;
    totalInput.value = total.toFixed(2);
}

// Update rate based on selected product
function updateRateByProduct() {
    const selectedProduct = productSelect.value;
    if (selectedProduct && productPrices[selectedProduct]) {
        rateInput.value = productPrices[selectedProduct];
        calculateTotal();
    }
}

// Load orders from Firebase
function loadOrders() {
    if (!AUTH_STATE.isLoggedIn) return;
    
    const ordersQuery = query(collection(db, "orders"), orderBy("date", "desc"));
    
    const unsubscribe = onSnapshot(ordersQuery, (querySnapshot) => {
        allOrders = [];
        querySnapshot.forEach((doc) => {
            const order = doc.data();
            order.id = doc.id;
            allOrders.push(order);
        });
        
        displayOrders(allOrders);
        updateDashboard();
        updatePendingPayments();
        
        // Update recent orders
        updateRecentOrders(allOrders.slice(0, 5));
    }, (error) => {
        console.error("Error loading orders: ", error);
        showNotification('Error loading orders. Please check your internet connection.', 'error');
    });
}

// Display orders in table
function displayOrders(orders) {
    ordersTableBody.innerHTML = '';
    filteredOrders = orders;
    currentFilteredOrders = orders;
    
    if (orders.length === 0) {
        ordersTableBody.innerHTML = `
            <tr>
                <td colspan="11" style="text-align: center; padding: 2rem;">
                    <i class="fas fa-inbox" style="font-size: 3rem; color: #ccc; margin-bottom: 1rem;"></i>
                    <p>No orders found</p>
                </td>
            </tr>
        `;
        updateFilterSummary(orders);
        return;
    }
    
    orders.forEach(order => {
        const row = document.createElement('tr');
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        const statusText = paymentStatus === 'paid' ? 'Paid' : 'Non-Paid';
        const statusBadge = `<span class="payment-badge ${paymentStatus}">${statusText}</span>`;
        
        // Disable action buttons for non-admin users
        const editDisabled = AUTH_STATE.role !== 'admin' ? 'disabled' : '';
        const deleteDisabled = AUTH_STATE.role !== 'admin' ? 'disabled' : '';
        const markPaidDisabled = AUTH_STATE.role !== 'admin' ? 'disabled' : '';
        
        row.innerHTML = `
            <td>${formatDate(order.date)}</td>
            <td>${order.shopName}</td>
            <td>${order.product}</td>
            <td>${order.billNumber}</td>
            <td>${order.quantity}</td>
            <td>Rs. ${order.rate}</td>
            <td>Rs. ${order.total}</td>
            <td>${order.paidDate ? formatDate(order.paidDate) : '-'}</td>
            <td>${statusBadge}</td>
            <td>${order.note || '-'}</td>
            <td>
                <button class="btn-action edit-order" data-id="${order.id}" ${editDisabled}>
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn-action delete-order" data-id="${order.id}" ${deleteDisabled}>
                    <i class="fas fa-trash"></i>
                </button>
                <button class="btn-action mark-paid" data-id="${order.id}" data-status="${paymentStatus}" ${markPaidDisabled}>
                    <i class="fas ${paymentStatus === 'paid' ? 'fa-undo' : 'fa-check'}"></i>
                </button>
            </td>
        `;
        
        ordersTableBody.appendChild(row);
    });
    
    // Add event listeners to action buttons for admin only
    if (AUTH_STATE.role === 'admin') {
        attachOrderActionListeners();
    }
    
    // Update filter summary
    updateFilterSummary(orders);
}

// Update filter summary
function updateFilterSummary(orders) {
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
    
    // Calculate paid vs non-paid
    const paidOrders = orders.filter(order => {
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        return paymentStatus === 'paid';
    });
    const nonPaidOrders = orders.filter(order => {
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        return paymentStatus === 'non-paid';
    });
    const paidAmount = paidOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
    const pendingAmount = nonPaidOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
    
    // Update UI
    filteredOrdersCountEl.textContent = totalOrders;
    filteredTotalRevenueEl.textContent = `Rs. ${totalRevenue.toFixed(2)}`;
    filteredPaidAmountEl.textContent = `Rs. ${paidAmount.toFixed(2)}`;
    filteredPendingAmountEl.textContent = `Rs. ${pendingAmount.toFixed(2)}`;
    
    // Enable/disable export button
    exportFilteredPdfBtn.disabled = totalOrders === 0 || AUTH_STATE.role !== 'admin';
}

// Attach event listeners to order action buttons
function attachOrderActionListeners() {
    if (AUTH_STATE.role !== 'admin') return;
    
    document.querySelectorAll('.edit-order').forEach(btn => {
        btn.addEventListener('click', function() {
            const orderId = this.getAttribute('data-id');
            editOrder(orderId);
        });
    });
    
    document.querySelectorAll('.delete-order').forEach(btn => {
        btn.addEventListener('click', function() {
            const orderId = this.getAttribute('data-id');
            deleteOrder(orderId);
        });
    });
    
    document.querySelectorAll('.mark-paid').forEach(btn => {
        btn.addEventListener('click', function() {
            const orderId = this.getAttribute('data-id');
            const currentStatus = this.getAttribute('data-status');
            togglePaymentStatus(orderId, currentStatus);
        });
    });
}

// Update pending payments table in dashboard
function updatePendingPayments() {
    pendingPaymentsTableBody.innerHTML = '';
    
    // Get non-paid orders
    const nonPaidOrders = allOrders.filter(order => {
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        return paymentStatus === 'non-paid';
    });
    
    if (nonPaidOrders.length === 0) {
        pendingPaymentsTableBody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 1.5rem;">
                    <i class="fas fa-check-circle" style="font-size: 2rem; color: #6B8E23; margin-bottom: 1rem;"></i>
                    <p>No pending payments! All orders are paid.</p>
                </td>
            </tr>
        `;
        return;
    }
    
    nonPaidOrders.forEach(order => {
        const row = document.createElement('tr');
        const orderDate = new Date(order.date);
        const today = new Date();
        const daysPending = Math.floor((today - orderDate) / (1000 * 60 * 60 * 24));
        const daysClass = daysPending > 7 ? 'overdue' : '';
        
        const collectDisabled = AUTH_STATE.role !== 'admin' ? 'disabled' : '';
        
        row.innerHTML = `
            <td><strong>${order.shopName}</strong></td>
            <td>${formatDate(order.date)}</td>
            <td>${order.product}</td>
            <td>${order.quantity}</td>
            <td><strong>Rs. ${order.total}</strong></td>
            <td><span class="days-pending ${daysClass}">${daysPending} days</span></td>
            <td>
                <button class="btn-collect" data-id="${order.id}" ${collectDisabled}>
                    <i class="fas fa-money-bill-wave"></i> Mark as Paid
                </button>
            </td>
        `;
        
        pendingPaymentsTableBody.appendChild(row);
    });
    
    // Add event listeners to collect buttons for admin only
    if (AUTH_STATE.role === 'admin') {
        document.querySelectorAll('.btn-collect').forEach(btn => {
            btn.addEventListener('click', function() {
                const orderId = this.getAttribute('data-id');
                markAsPaid(orderId);
            });
        });
    }
}

// Mark order as paid (for dashboard quick action)
async function markAsPaid(orderId) {
    if (!checkAdminPermission('mark orders as paid')) return;
    
    const order = allOrders.find(o => o.id === orderId);
    if (!order) return;
    
    const paidDate = new Date().toISOString().split('T')[0];
    
    const updatedOrder = {
        paymentStatus: 'paid',
        paidDate: paidDate,
        updatedAt: serverTimestamp()
    };
    
    try {
        await updateDoc(doc(db, "orders", orderId), updatedOrder);
        showNotification(`Payment collected from ${order.shopName}!`, 'success');
    } catch (error) {
        console.error("Error updating payment status: ", error);
        showNotification('Error updating payment status. Please try again.', 'error');
    }
}

// Toggle payment status
async function togglePaymentStatus(orderId, currentStatus) {
    if (!checkAdminPermission('update payment status')) return;
    
    const order = allOrders.find(o => o.id === orderId);
    if (!order) return;
    
    const newStatus = currentStatus === 'paid' ? 'non-paid' : 'paid';
    const paidDate = newStatus === 'paid' ? new Date().toISOString().split('T')[0] : null;
    
    const updatedOrder = {
        paymentStatus: newStatus,
        paidDate: paidDate,
        updatedAt: serverTimestamp()
    };
    
    try {
        await updateDoc(doc(db, "orders", orderId), updatedOrder);
        const statusText = newStatus === 'paid' ? 'Paid' : 'Non-Paid';
        showNotification(`Order marked as ${statusText} successfully!`, 'success');
    } catch (error) {
        console.error("Error updating payment status: ", error);
        showNotification('Error updating payment status. Please try again.', 'error');
    }
}

// Update recent orders
function updateRecentOrders(orders) {
    recentOrdersTableBody.innerHTML = '';
    
    if (orders.length === 0) {
        recentOrdersTableBody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 1rem;">
                    No recent orders
                </td>
            </tr>
        `;
        return;
    }
    
    orders.forEach(order => {
        const row = document.createElement('tr');
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        const statusText = paymentStatus === 'paid' ? 'Paid' : 'Non-Paid';
        const statusBadge = `<span class="payment-badge ${paymentStatus}">${statusText}</span>`;
        
        const markPaidDisabled = AUTH_STATE.role !== 'admin' ? 'disabled' : '';
        
        row.innerHTML = `
            <td>${formatDate(order.date)}</td>
            <td>${order.shopName}</td>
            <td>${order.product}</td>
            <td>${order.quantity}</td>
            <td>Rs. ${order.total}</td>
            <td>${statusBadge}</td>
            <td>
                <button class="btn-action mark-paid" data-id="${order.id}" data-status="${paymentStatus}" style="padding: 3px 6px; font-size: 0.8rem;" ${markPaidDisabled}>
                    <i class="fas ${paymentStatus === 'paid' ? 'fa-undo' : 'fa-check'}"></i> ${paymentStatus === 'paid' ? 'Mark Unpaid' : 'Mark Paid'}
                </button>
            </td>
        `;
        
        recentOrdersTableBody.appendChild(row);
    });
    
    // Add event listeners to mark as paid buttons in recent orders for admin only
    if (AUTH_STATE.role === 'admin') {
        document.querySelectorAll('#recent-orders-table .mark-paid').forEach(btn => {
            btn.addEventListener('click', function() {
                const orderId = this.getAttribute('data-id');
                const currentStatus = this.getAttribute('data-status');
                togglePaymentStatus(orderId, currentStatus);
            });
        });
    }
}

// Update dashboard
function updateDashboard() {
    if (allOrders.length === 0) {
        resetDashboard();
        return;
    }
    
    // Calculate totals
    const totalOrders = allOrders.length;
    const totalRevenue = allOrders.reduce((sum, order) => sum + parseFloat(order.total), 0);
    
    // Today's data
    const today = new Date().toISOString().split('T')[0];
    const todayOrders = allOrders.filter(order => order.date === today);
    const todayRevenue = todayOrders.reduce((sum, order) => sum + parseFloat(order.total), 0);
    
    // Active shops (unique shops with orders)
    const activeShops = [...new Set(allOrders.map(order => order.shopName))].length;
    
    // Payment analysis
    const paidOrders = allOrders.filter(order => {
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        return paymentStatus === 'paid';
    });
    
    const nonPaidOrders = allOrders.filter(order => {
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        return paymentStatus === 'non-paid';
    });
    
    const paidAmount = paidOrders.reduce((sum, order) => sum + parseFloat(order.total), 0);
    const pendingAmount = nonPaidOrders.reduce((sum, order) => sum + parseFloat(order.total), 0);
    
    // Update UI
    totalOrdersEl.textContent = totalOrders;
    totalRevenueEl.textContent = `Rs. ${totalRevenue.toFixed(2)}`;
    todayOrdersEl.textContent = todayOrders.length;
    todayRevenueEl.textContent = `Rs. ${todayRevenue.toFixed(2)}`;
    dashboardTodayRevenueEl.textContent = `Rs. ${todayRevenue.toFixed(2)}`;
    activeShopsEl.textContent = activeShops;
    dashboardPendingPaymentsEl.textContent = `Rs. ${pendingAmount.toFixed(2)}`;
    paidAmountEl.textContent = `Rs. ${paidAmount.toFixed(2)}`;
    sidebarPendingPaymentsEl.textContent = `Rs. ${pendingAmount.toFixed(2)}`;
}

// Reset dashboard when no orders
function resetDashboard() {
    totalOrdersEl.textContent = '0';
    totalRevenueEl.textContent = 'Rs. 0';
    todayOrdersEl.textContent = '0';
    todayRevenueEl.textContent = 'Rs. 0';
    dashboardTodayRevenueEl.textContent = 'Rs. 0';
    activeShopsEl.textContent = '0';
    dashboardPendingPaymentsEl.textContent = 'Rs. 0';
    paidAmountEl.textContent = 'Rs. 0';
    sidebarPendingPaymentsEl.textContent = 'Rs. 0';
}

// Save order to Firebase
async function saveOrder() {
    if (!checkAdminPermission('save orders')) return;
    
    const shopName = document.getElementById('shop-name').value;
    const orderDate = document.getElementById('order-date').value;
    const product = document.getElementById('product').value;
    const billNumber = document.getElementById('bill-number').value;
    const quantity = parseInt(document.getElementById('quantity').value);
    const rate = parseFloat(document.getElementById('rate').value);
    const total = parseFloat(document.getElementById('total').value);
    const paymentStatus = document.getElementById('payment-status').value;
    const paidDate = paymentStatus === 'paid' ? document.getElementById('paid-date').value : null;
    const note = document.getElementById('note').value;
    
    const order = {
        shopName,
        date: orderDate,
        product,
        billNumber,
        quantity,
        rate,
        total,
        paymentStatus,
        paidDate,
        note,
        createdAt: serverTimestamp()
    };
    
    try {
        const docRef = await addDoc(collection(db, "orders"), order);
        console.log("Order saved with ID: ", docRef.id);
        showNotification('Order saved successfully!', 'success');
        
        // Auto reset form
        orderForm.reset();
        
        // Reset form dates
        const now = new Date();
        document.getElementById('order-date').valueAsDate = now;
        document.getElementById('payment-status').value = 'non-paid';
        paidDateInput.disabled = true;
        
        // Switch to dashboard
        switchSection('dashboard');
        navItems.forEach(item => {
            if (item.getAttribute('data-section') === 'dashboard') {
                item.classList.add('active');
            } else {
                item.classList.remove('active');
            }
        });
    } catch (error) {
        console.error("Error saving order: ", error);
        showNotification('Error saving order. Please try again.', 'error');
    }
}

// Edit order
function editOrder(orderId) {
    if (!checkAdminPermission('edit orders')) return;
    
    const order = allOrders.find(o => o.id === orderId);
    if (!order) return;
    
    const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
    
    const modalBody = document.querySelector('.modal-body');
    modalBody.innerHTML = `
        <form id="edit-order-form">
            <div class="form-row">
                <div class="form-group">
                    <label for="edit-shop-name">Shop Name</label>
                    <input type="text" id="edit-shop-name" value="${order.shopName}" required>
                </div>
                <div class="form-group">
                    <label for="edit-order-date">Order Date</label>
                    <input type="date" id="edit-order-date" value="${order.date}" required>
                </div>
            </div>
            
            <div class="form-row">
                <div class="form-group">
                    <label for="edit-product">Product</label>
                    <select id="edit-product" required>
                        ${allProducts.map(p => `<option value="${p.name}" ${order.product === p.name ? 'selected' : ''}>${p.name}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group">
                    <label for="edit-bill-number">Bill Number</label>
                    <input type="text" id="edit-bill-number" value="${order.billNumber}" required>
                </div>
            </div>
            
            <div class="form-row">
                <div class="form-group">
                    <label for="edit-quantity">Quantity</label>
                    <input type="number" id="edit-quantity" min="1" value="${order.quantity}" required>
                </div>
                <div class="form-group">
                    <label for="edit-rate">Rate per Product (Rs.)</label>
                    <input type="number" id="edit-rate" min="1" value="${order.rate}" required>
                </div>
            </div>
            
            <div class="form-row">
                <div class="form-group">
                    <label for="edit-total">Total Amount (Rs.)</label>
                    <input type="number" id="edit-total" value="${order.total}" readonly>
                </div>
                <div class="form-group">
                    <label for="edit-payment-status">Payment Status</label>
                    <select id="edit-payment-status" required>
                        <option value="non-paid" ${paymentStatus === 'non-paid' ? 'selected' : ''}>Non-Paid</option>
                        <option value="paid" ${paymentStatus === 'paid' ? 'selected' : ''}>Paid</option>
                    </select>
                </div>
            </div>
            
            <div class="form-row">
                <div class="form-group">
                    <label for="edit-paid-date">Paid Date</label>
                    <input type="date" id="edit-paid-date" value="${order.paidDate || ''}" ${paymentStatus === 'paid' ? 'required' : ''}>
                </div>
            </div>
            
            <div class="form-group full-width">
                <label for="edit-note">Note</label>
                <textarea id="edit-note" rows="3">${order.note || ''}</textarea>
            </div>
            
            <div class="form-actions">
                <button type="submit" class="btn btn-primary">
                    <i class="fas fa-save"></i> Update Order
                </button>
                <button type="button" class="btn btn-secondary close-modal">
                    <i class="fas fa-times"></i> Cancel
                </button>
            </div>
        </form>
    `;
    
    // Calculate total when quantity or rate changes
    document.getElementById('edit-quantity').addEventListener('input', calculateEditTotal);
    document.getElementById('edit-rate').addEventListener('input', calculateEditTotal);
    
    // Toggle Paid Date based on Payment Status
    const editPaymentStatus = document.getElementById('edit-payment-status');
    const editPaidDate = document.getElementById('edit-paid-date');
    
    editPaymentStatus.addEventListener('change', function() {
        if (this.value === 'paid') {
            editPaidDate.required = true;
            editPaidDate.disabled = false;
            if (!editPaidDate.value) {
                editPaidDate.valueAsDate = new Date();
            }
        } else {
            editPaidDate.required = false;
            editPaidDate.disabled = true;
            editPaidDate.value = '';
        }
    });
    
    // Set initial state
    if (paymentStatus === 'non-paid') {
        editPaidDate.disabled = true;
        editPaidDate.required = false;
    }
    
    // Form submission
    document.getElementById('edit-order-form').addEventListener('submit', function(e) {
        e.preventDefault();
        updateOrder(orderId);
    });
    
    // Cancel button
    document.querySelector('#edit-order-form .close-modal').addEventListener('click', closeModal);
    
    // Show modal
    document.getElementById('edit-modal').style.display = 'flex';
}

// Calculate total for edit form
function calculateEditTotal() {
    const quantity = parseInt(document.getElementById('edit-quantity').value) || 0;
    const rate = parseFloat(document.getElementById('edit-rate').value) || 0;
    const total = quantity * rate;
    document.getElementById('edit-total').value = total.toFixed(2);
}

// Update order in Firebase
async function updateOrder(orderId) {
    if (!checkAdminPermission('update orders')) return;
    
    const shopName = document.getElementById('edit-shop-name').value;
    const orderDate = document.getElementById('edit-order-date').value;
    const product = document.getElementById('edit-product').value;
    const billNumber = document.getElementById('edit-bill-number').value;
    const quantity = parseInt(document.getElementById('edit-quantity').value);
    const rate = parseFloat(document.getElementById('edit-rate').value);
    const total = parseFloat(document.getElementById('edit-total').value);
    const paymentStatus = document.getElementById('edit-payment-status').value;
    const paidDate = paymentStatus === 'paid' ? document.getElementById('edit-paid-date').value : null;
    const note = document.getElementById('edit-note').value;
    
    const updatedOrder = {
        shopName,
        date: orderDate,
        product,
        billNumber,
        quantity,
        rate,
        total,
        paymentStatus,
        paidDate,
        note,
        updatedAt: serverTimestamp()
    };
    
    try {
        await updateDoc(doc(db, "orders", orderId), updatedOrder);
        console.log("Order updated successfully");
        showNotification('Order updated successfully!', 'success');
        closeModal();
    } catch (error) {
        console.error("Error updating order: ", error);
        showNotification('Error updating order. Please try again.', 'error');
    }
}

// Delete order
async function deleteOrder(orderId) {
    if (!checkAdminPermission('delete orders')) return;
    
    if (confirm('Are you sure you want to delete this order?')) {
        try {
            await deleteDoc(doc(db, "orders", orderId));
            console.log("Order deleted successfully");
            showNotification('Order deleted successfully!', 'success');
        } catch (error) {
            console.error("Error deleting order: ", error);
            showNotification('Error deleting order. Please try again.', 'error');
        }
    }
}

// Filter orders
function filterOrders() {
    const filterDate = document.getElementById('filter-date').value;
    const filterProduct = filterProductSelect.value;
    const filterShop = document.getElementById('filter-shop').value.toLowerCase();
    const filterPaymentStatus = document.getElementById('filter-payment-status').value;
    
    let filtered = allOrders;
    
    if (filterDate) {
        filtered = filtered.filter(order => order.date === filterDate);
    }
    
    if (filterProduct) {
        filtered = filtered.filter(order => order.product === filterProduct);
    }
    
    if (filterShop) {
        filtered = filtered.filter(order => 
            order.shopName.toLowerCase().includes(filterShop)
        );
    }
    
    if (filterPaymentStatus) {
        filtered = filtered.filter(order => {
            const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
            return paymentStatus === filterPaymentStatus;
        });
    }
    
    currentFilteredOrders = filtered;
    displayOrders(filtered);
}

// Clear filters
function clearFilters() {
    document.getElementById('filter-date').value = '';
    filterProductSelect.value = '';
    document.getElementById('filter-shop').value = '';
    document.getElementById('filter-payment-status').value = '';
    currentFilteredOrders = allOrders;
    displayOrders(allOrders);
}

// Set report period
function setReportPeriod(period) {
    const endDate = new Date();
    let startDate = new Date();
    
    switch(period) {
        case 'daily':
            startDate = new Date();
            break;
        case 'weekly':
            startDate.setDate(endDate.getDate() - 7);
            break;
        case 'monthly':
            startDate.setMonth(endDate.getMonth() - 1);
            break;
    }
    
    document.getElementById('report-start-date').valueAsDate = startDate;
    document.getElementById('report-end-date').valueAsDate = endDate;
    
    // Generate report
    generateReport();
}

// Generate report
function generateReport() {
    if (!AUTH_STATE.isLoggedIn) return;
    
    const startDate = document.getElementById('report-start-date').value;
    const endDate = document.getElementById('report-end-date').value;
    
    if (!startDate || !endDate) {
        showNotification('Please select both start and end dates.', 'warning');
        return;
    }
    
    // Show loading
    const originalText = generateReportBtn.innerHTML;
    generateReportBtn.innerHTML = '<div class="loading"></div>Generating...';
    generateReportBtn.disabled = true;
    
    // Store current report data for PDF export
    currentReportStartDate = startDate;
    currentReportEndDate = endDate;
    
    // Filter orders by date range
    currentReportOrders = allOrders.filter(order => {
        const orderDate = new Date(order.date);
        const start = new Date(startDate);
        const end = new Date(endDate);
        end.setHours(23, 59, 59); // Include entire end day
        
        return orderDate >= start && orderDate <= end;
    });
    
    // Update report summary
    const totalOrders = currentReportOrders.length;
    const totalRevenue = currentReportOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    
    // Calculate paid vs non-paid
    const paidOrders = currentReportOrders.filter(order => {
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        return paymentStatus === 'paid';
    });
    const nonPaidOrders = currentReportOrders.filter(order => {
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        return paymentStatus === 'non-paid';
    });
    const paidAmount = paidOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
    const pendingAmount = nonPaidOrders.reduce((sum, order) => sum + parseFloat(order.total || 0), 0);
    
    reportTotalOrdersEl.textContent = totalOrders;
    reportTotalRevenueEl.textContent = `Rs. ${totalRevenue.toFixed(2)}`;
    reportAvgOrderEl.textContent = `Rs. ${avgOrderValue.toFixed(2)}`;
    reportPaidAmountEl.textContent = `Rs. ${paidAmount.toFixed(2)}`;
    reportPendingAmountEl.textContent = `Rs. ${pendingAmount.toFixed(2)}`;
    
    // Update report table
    updateReportTable(currentReportOrders);
    
    // Update chart
    updateChart(currentReportOrders, startDate, endDate);
    
    // Enable PDF export button
    exportPdfBtn.disabled = AUTH_STATE.role !== 'admin';
    
    // Restore button
    generateReportBtn.innerHTML = originalText;
    generateReportBtn.disabled = false;
    
    showNotification('Report generated successfully!', 'success');
}

// Update report table
function updateReportTable(orders) {
    reportTableBody.innerHTML = '';
    
    if (orders.length === 0) {
        reportTableBody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; padding: 2rem;">
                    <i class="fas fa-chart-line" style="font-size: 3rem; color: #ccc; margin-bottom: 1rem;"></i>
                    <p>No data for the selected period</p>
                </td>
            </tr>
        `;
        return;
    }
    
    orders.forEach(order => {
        const row = document.createElement('tr');
        const paymentStatus = order.paymentStatus || (order.paidDate ? 'paid' : 'non-paid');
        const statusText = paymentStatus === 'paid' ? 'Paid' : 'Non-Paid';
        const statusBadge = `<span class="payment-badge ${paymentStatus}">${statusText}</span>`;
        
        row.innerHTML = `
            <td>${formatDate(order.date)}</td>
            <td>${order.shopName || ''}</td>
            <td>${order.product || ''}</td>
            <td>${order.quantity || 0}</td>
            <td>Rs. ${(order.total || 0).toFixed(2)}</td>
            <td>${statusBadge}</td>
        `;
        
        reportTableBody.appendChild(row);
    });
}

// Initialize chart
function initializeChart() {
    const ctx = document.getElementById('sales-chart').getContext('2d');
    
    salesChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: 'Daily Revenue (Rs.)',
                data: [],
                borderColor: '#4B352A',
                backgroundColor: 'rgba(75, 53, 42, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return 'Rs. ' + value;
                        }
                    }
                }
            }
        }
    });
}

// Update chart with data
function updateChart(orders, startDate, endDate) {
    // Group orders by date
    const ordersByDate = {};
    
    // Initialize all dates in range
    const start = new Date(startDate);
    const end = new Date(endDate);
    const current = new Date(start);
    
    while (current <= end) {
        const dateStr = current.toISOString().split('T')[0];
        ordersByDate[dateStr] = 0;
        current.setDate(current.getDate() + 1);
    }
    
    // Sum totals by date
    orders.forEach(order => {
        if (ordersByDate.hasOwnProperty(order.date)) {
            ordersByDate[order.date] += parseFloat(order.total);
        }
    });
    
    // Prepare chart data
    const labels = Object.keys(ordersByDate).map(date => formatDate(date));
    const data = Object.values(ordersByDate);
    
    // Update chart
    salesChart.data.labels = labels;
    salesChart.data.datasets[0].data = data;
    salesChart.update();
}

// Format date for display
function formatDate(dateString) {
    if (!dateString) return '-';
    
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) {
            return dateString;
        }
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    } catch (error) {
        return dateString;
    }
}

// Show notification
function showNotification(message, type = 'info') {
    // Remove existing notification
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) {
        existingNotification.remove();
    }
    
    // Create notification
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button class="close-notification">&times;</button>
    `;
    
    // Add styles
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        border-radius: 5px;
        color: white;
        font-weight: 500;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 15px;
        z-index: 10000;
        min-width: 300px;
        box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        animation: slideIn 0.3s ease;
    `;
    
    // Set background color based on type
    if (type === 'success') {
        notification.style.backgroundColor = '#6B8E23';
    } else if (type === 'error') {
        notification.style.backgroundColor = '#f44336';
    } else if (type === 'warning') {
        notification.style.backgroundColor = '#D2691E';
    } else {
        notification.style.backgroundColor = '#4B352A';
    }
    
    // Add close button styles
    const closeBtn = notification.querySelector('.close-notification');
    closeBtn.style.cssText = `
        background: none;
        border: none;
        color: white;
        font-size: 1.5rem;
        cursor: pointer;
        padding: 0;
        line-height: 1;
    `;
    
    // Add keyframes for animation
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
    `;
    document.head.appendChild(style);
    
    // Add to page
    document.body.appendChild(notification);
    
    // Close button event
    closeBtn.addEventListener('click', () => {
        notification.remove();
    });
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.remove();
        }
    }, 5000);
}

// Initialize PDF export modal
initPDFExportModal();
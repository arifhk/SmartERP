// js/database.js

// Database Initialization
const db = new Dexie("SmartERP_OfflineDB");

// Database Schema (এখানে আমাদের সব টেবিল থাকবে)
db.version(1).stores({
    challans: 'challanNo, challanDate, shopName, postedBy, status, timestamp', // ডেসপ্যাচের জন্য
    inventory: 'itemCode, barcode, productName, category, currentStock, mrp',  // ইনভেন্টরির জন্য
    receives: 'receiveNo, challanNo, receiveDate, branchName, status'          // রিসিভ বা GRN এর জন্য
});

// Network Status Global Function
function checkNetworkStatus() {
    const badge = document.getElementById('network-status');
    if (badge) {
        if(navigator.onLine) {
            badge.className = "text-xs font-bold px-2 py-1 rounded bg-green-100 text-green-700 transition-all";
            badge.innerHTML = '<i class="fa-solid fa-wifi"></i> অনলাইন';
        } else {
            badge.className = "text-xs font-bold px-2 py-1 rounded bg-red-100 text-red-700 transition-all";
            badge.innerHTML = '<i class="fa-solid fa-wifi-slash"></i> অফলাইন';
        }
    }
}

window.addEventListener('online', checkNetworkStatus);
window.addEventListener('offline', checkNetworkStatus);
document.addEventListener('DOMContentLoaded', checkNetworkStatus);
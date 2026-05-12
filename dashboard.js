document.addEventListener('DOMContentLoaded', () => {
    
    const API_URL = 'http://localhost:5000/api';
    const currentUser = JSON.parse(localStorage.getItem('agri_user')) || null;
    const authToken = localStorage.getItem('agri_token') || null;

    // DOM Elements
    const userNameEl = document.getElementById('db-user-name');
    const userEmailEl = document.getElementById('db-user-email');
    const avatarEl = document.getElementById('db-avatar');
    const vehicleListEl = document.getElementById('my-vehicles-list');
    const cropListEl = document.getElementById('my-crops-list');
    
    const statVehicles = document.getElementById('stat-vehicles');
    const statCrops = document.getElementById('stat-crops');
    const statSince = document.getElementById('stat-member-since');

    // Toast Utility
    function showToast(message, type = 'success') {
        let toast = document.getElementById('auth-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'auth-toast';
            toast.className = 'auth-toast';
            document.body.appendChild(toast);
        }
        toast.className = `auth-toast ${type}`;
        toast.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-circle-check' : 'fa-circle-xmark'}"></i> ${message}`;
        requestAnimationFrame(() => toast.classList.add('show'));
        clearTimeout(toast._hideTimer);
        toast._hideTimer = setTimeout(() => toast.classList.remove('show'), 3500);
    }

    // Auth Guard
    if (!currentUser || !authToken) {
        window.location.href = 'index.html';
        return;
    }
    
    // Update User Info
    userNameEl.textContent = currentUser.name;
    userEmailEl.textContent = currentUser.email;
    const initial = (currentUser.name || 'U')[0].toUpperCase();
    
    if (currentUser.photoBase64) {
        avatarEl.innerHTML = `<img src="${currentUser.photoBase64}" alt="Profile">`;
    } else {
        avatarEl.textContent = initial;
    }

    // Fetch Data
    loadUserData();

    async function loadUserData() {
        try {
            const response = await fetch(`${API_URL}/my-listings`, {
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);

            // Update stats
            statVehicles.textContent = data.vehicles.length;
            statCrops.textContent = data.crops.length;
            statSince.textContent = new Date(data.user.createdAt).getFullYear();

            renderListings(data.vehicles, vehicleListEl, 'vehicles');
            renderListings(data.crops, cropListEl, 'crops');

        } catch (err) {
            console.error("Error loading dashboard data:", err);
            showToast('Failed to load data.', 'error');
        }
    }

    function renderListings(items, container, type) {
        if (items.length === 0) {
            container.innerHTML = `<div class="empty-state">
                <i class="fa-solid fa-${type === 'vehicles' ? 'tractor' : 'wheat-awn'}"></i>
                <p>No ${type} listed yet.</p>
            </div>`;
            return;
        }

        container.innerHTML = '';
        items.forEach(item => {
            const div = document.createElement('div');
            div.className = 'db-item';
            
            const priceText = type === 'vehicles' ? `₹${item.rate} ${item.unit}` : `₹${item.price}/qtl`;

            div.innerHTML = `
                <img src="${item.img || (type === 'vehicles' ? 'assets/tractor.png' : 'assets/wheat_farmer.png')}" alt="${item.name}">
                <div class="db-item-info">
                    <h4>${item.name}</h4>
                    <p>${priceText}</p>
                </div>
                <div class="db-item-actions">
                    <button class="action-btn delete-btn" onclick="deleteListing('${type}', '${item._id}')" title="Delete listing">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            `;
            container.appendChild(div);
        });
    }

    // Global delete function
    window.deleteListing = async (collection, id) => {
        if (confirm('Are you sure you want to delete this listing permanently from the database?')) {
            try {
                const response = await fetch(`${API_URL}/listings/${collection}/${id}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${authToken}` }
                });
                if (!response.ok) throw new Error('Delete failed');
                
                showToast('Listing deleted successfully!', 'success');
                loadUserData();
            } catch (err) {
                console.error("Delete failed:", err);
                showToast('Failed to delete. Try again.', 'error');
            }
        }
    };
});

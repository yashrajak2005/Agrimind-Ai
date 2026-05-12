/**
 * AgriMind AI - Authentication & Core API Interface
 * Consolidates all backend communication with Local Fallback support.
 */

window.API_URL = window.API_URL || 'http://localhost:5000/api';

const api = {
    // Core request helper
    async request(endpoint, options = {}) {
        const token = localStorage.getItem('agri_token');
        const headers = { 'Content-Type': 'application/json', ...options.headers };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        try {
            const response = await fetch(`${window.API_URL}${endpoint}`, { ...options, headers });
            
            // If server returns an error but is reachable
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || 'Request failed');
            }
            
            return await response.json();
        } catch (err) {
            console.warn(`API Error (${endpoint}):`, err.message);
            
            // If it's a connection error, attempt Local Fallback
            if (err.message.toLowerCase().includes('failed to fetch') || err.message.toLowerCase().includes('server connection error') || err.message.toLowerCase().includes('networkerror')) {
                return this.handleLocalFallback(endpoint, options);
            }
            throw err;
        }
    },

    // Handle operations when backend is offline
    async handleLocalFallback(endpoint, options) {
        console.info('🔌 Backend unreachable. Using Local Fallback Mode.');
        
        const method = (options.method || 'GET').toUpperCase();
        const body = options.body ? JSON.parse(options.body) : null;

        // 1. Auth Fallback
        if (endpoint === '/auth/login') {
            const users = JSON.parse(localStorage.getItem('mock_users') || '[]');
            const user = users.find(u => u.email === body.email);
            if (user) {
                // In mock mode, any password works or we can check simple equality
                return { token: 'mock_token_' + Date.now(), user };
            }
            throw new Error('User not found in local database');
        }

        if (endpoint === '/auth/register') {
            const users = JSON.parse(localStorage.getItem('mock_users') || '[]');
            if (users.find(u => u.email === body.email)) throw new Error('Email already registered');
            
            const newUser = { 
                ...body, 
                _id: 'local_' + Date.now(), 
                createdAt: new Date().toISOString() 
            };
            users.push(newUser);
            localStorage.setItem('mock_users', JSON.stringify(users));
            return { token: 'mock_token_' + Date.now(), user: newUser };
        }

        // 2. Data Fallback (Listings)
        if (endpoint === '/vehicles') {
            if (method === 'GET') return JSON.parse(localStorage.getItem('mock_vehicles') || '[]');
            if (method === 'POST') {
                const list = JSON.parse(localStorage.getItem('mock_vehicles') || '[]');
                const item = { 
                    ...body, 
                    _id: 'v_' + Date.now(), 
                    createdAt: new Date().toISOString(),
                    status: 'available',
                    queue: 0
                };
                list.unshift(item);
                localStorage.setItem('mock_vehicles', JSON.stringify(list));
                return item;
            }
        }

        if (endpoint === '/crops') {
            if (method === 'GET') return JSON.parse(localStorage.getItem('mock_crops') || '[]');
            if (method === 'POST') {
                const list = JSON.parse(localStorage.getItem('mock_crops') || '[]');
                const item = { ...body, _id: 'c_' + Date.now(), createdAt: new Date().toISOString() };
                list.unshift(item);
                localStorage.setItem('mock_crops', JSON.stringify(list));
                return item;
            }
        }

        if (endpoint === '/my-listings') {
            const vehicles = JSON.parse(localStorage.getItem('mock_vehicles') || '[]');
            const crops = JSON.parse(localStorage.getItem('mock_crops') || '[]');
            const user = JSON.parse(localStorage.getItem('agri_user'));
            return { 
                vehicles: vehicles.filter(v => v.userId === user?._id || v.owner === user?.name), 
                crops: crops.filter(c => c.userId === user?._id || c.farmer === user?.name),
                user 
            };
        }

        if (endpoint.startsWith('/listings/')) {
            if (method === 'DELETE') {
                const parts = endpoint.split('/');
                const coll = parts[2]; // vehicles or crops
                const id = parts[3];
                const key = `mock_${coll}`;
                let list = JSON.parse(localStorage.getItem(key) || '[]');
                list = list.filter(item => item._id !== id);
                localStorage.setItem(key, JSON.stringify(list));
                return { success: true };
            }
        }

        throw new Error('Endpoint not supported in offline mode');
    }
};

window.api = api; // Make it global

document.addEventListener('DOMContentLoaded', () => {
    // Redirection if logged in
    if (localStorage.getItem('agri_token') && window.location.pathname.includes('auth.html')) {
        window.location.href = 'index.html';
    }

    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const loginError = document.getElementById('login-error');
    const regError = document.getElementById('reg-error');

    // Tab Switching
    window.switchTab = (tab) => {
        document.querySelectorAll('.tab-btn, .auth-tab').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.auth-form').forEach(form => {
            form.classList.remove('active');
            form.style.display = 'none';
        });
        
        const activeBtn = document.querySelector(`.tab-btn[onclick*="${tab}"], .auth-tab[data-tab="${tab}"]`);
        const activeForm = document.getElementById(`${tab}-form`);
        
        if (activeBtn) activeBtn.classList.add('active');
        if (activeForm) {
            activeForm.classList.add('active');
            activeForm.style.display = 'block';
        }
        
        if (loginError) loginError.style.display = 'none';
        if (regError) regError.style.display = 'none';
    };

    // Form Submissions
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value;
            const password = document.getElementById('login-password').value;
            
            loginError.style.display = 'none';
            loginError.textContent = 'Signing in...';
            loginError.style.display = 'block';
            loginError.style.color = '#94a3b8';

            try {
                const data = await api.request('/auth/login', {
                    method: 'POST',
                    body: JSON.stringify({ email, password })
                });
                
                localStorage.setItem('agri_token', data.token);
                localStorage.setItem('agri_user', JSON.stringify(data.user));
                window.location.href = 'index.html';
            } catch (err) {
                loginError.textContent = err.message;
                loginError.style.display = 'block';
                loginError.style.color = '#f87171';
            }
        });
    }

    if (registerForm) {
        let regPhotoBase64 = null;
        const regPhotoInput = document.getElementById('reg-photo');
        const regPhotoPreview = document.getElementById('reg-photo-preview');

        if (regPhotoInput) {
            regPhotoInput.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        regPhotoBase64 = ev.target.result;
                        if (regPhotoPreview) regPhotoPreview.innerHTML = `<img src="${regPhotoBase64}" style="width:100%; height:100%; object-fit:cover;">`;
                    };
                    reader.readAsDataURL(file);
                }
            });
        }

        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('reg-name').value;
            const email = document.getElementById('reg-email').value;
            const phone = document.getElementById('reg-phone').value;
            const password = document.getElementById('reg-password').value;
            
            regError.style.display = 'none';
            
            try {
                const data = await api.request('/auth/register', {
                    method: 'POST',
                    body: JSON.stringify({ name, email, phone, password, photoBase64: regPhotoBase64 })
                });
                
                localStorage.setItem('agri_token', data.token);
                localStorage.setItem('agri_user', JSON.stringify(data.user));
                window.location.href = 'index.html';
            } catch (err) {
                regError.textContent = err.message;
                regError.style.display = 'block';
            }
        });
    }

    // Password Visibility Toggle
    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('toggle-password')) {
            const targetId = e.target.getAttribute('data-target');
            const input = document.getElementById(targetId);
            if (input) {
                const isPassword = input.type === 'password';
                input.type = isPassword ? 'text' : 'password';
                e.target.classList.toggle('fa-eye');
                e.target.classList.toggle('fa-eye-slash');
            }
        }
    });
});

import axios from 'axios';

const api = axios.create({
    baseURL: 'http://localhost:5000',
});

// This runs before EVERY request automatically
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
}, (error) => {
    return Promise.reject(error);
});

// This catches 401 errors globally — redirects to login
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login';  // redirect to login page
        }
        return Promise.reject(error);
    }
);

export default api;

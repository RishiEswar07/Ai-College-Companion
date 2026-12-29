import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT access token on every request when signed in
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('acc_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = String(error.config?.url || '');
    // Clear expired/invalid session on 401 except during explicit login/register attempts
    if (
      status === 401 &&
      !requestUrl.includes('/auth/login') &&
      !requestUrl.includes('/auth/register') &&
      localStorage.getItem('acc_token')
    ) {
      localStorage.removeItem('acc_token');
      window.dispatchEvent(new Event('acc:session-expired'));
    }

    let message = error.response?.data?.message;
    if (!message) {
      if (!error.response) {
        message = 'Cannot reach the backend server. Make sure the backend is running.';
      } else if (status === 500 && !error.response.data) {
        message =
          'Backend server is unreachable (make sure the API server is running on port 5000).';
      } else {
        message = error.message || 'An unexpected network error occurred.';
      }
    }
    return Promise.reject({ ...error, userMessage: message });
  }
);

export const checkBackendHealth = async () => {
  const { data } = await api.get('/health');
  return data;
};

export const authApi = {
  register: async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return data;
  },
  login: async (payload) => {
    const { data } = await api.post('/auth/login', payload);
    return data;
  },
  getProfile: async () => {
    const { data } = await api.get('/auth/profile');
    return data;
  },
  logout: async () => {
    const { data } = await api.post('/auth/logout');
    return data;
  },
  adminCheck: async () => {
    const { data } = await api.get('/auth/admin-check');
    return data;
  },
  getAdminStats: async () => {
    const { data } = await api.get('/auth/admin-stats');
    return data;
  },
};

export const profileApi = {
  get: async () => {
    const { data } = await api.get('/profile');
    return data;
  },
  update: async (payload) => {
    const { data } = await api.put('/profile', payload);
    return data;
  },
};

export const documentsApi = {
  list: async (params = {}) => {
    const { data } = await api.get('/documents', { params });
    return data;
  },
  getById: async (id) => {
    const { data } = await api.get(`/documents/${id}`);
    return data;
  },
  upload: async ({ file, category, isCollegeWide = false, onUploadProgress }) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('category', category);
    if (isCollegeWide) {
      formData.append('isCollegeWide', 'true');
    }
    const { data } = await api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
      onUploadProgress,
    });
    return data;
  },
  remove: async (id) => {
    const { data } = await api.delete(`/documents/${id}`);
    return data;
  },
};

export const chatApi = {
  ask: async (payload) => {
    const { data } = await api.post('/chat/ask', payload, { timeout: 60000 });
    return data;
  },
  getHistory: async (params = {}) => {
    const { data } = await api.get('/chat/history', { params });
    return data;
  },
  getById: async (id) => {
    const { data } = await api.get(`/chat/${id}`);
    return data;
  },
  remove: async (id) => {
    const { data } = await api.delete(`/chat/${id}`);
    return data;
  },
};

export const academicApi = {
  analyzeSyllabus: async (payload) => {
    const { data } = await api.post('/academic/important-topics', payload, { timeout: 60000 });
    return data;
  },
  generateStudyPlan: async (payload) => {
    const { data } = await api.post('/academic/study-plan', payload, { timeout: 60000 });
    return data;
  },
  getStudyPlans: async () => {
    const { data } = await api.get('/academic/study-plans');
    return data;
  },
  deleteStudyPlan: async (id) => {
    const { data } = await api.delete(`/academic/study-plans/${id}`);
    return data;
  },
  generatePracticeQuestions: async (payload) => {
    const { data } = await api.post('/academic/practice-questions', payload, { timeout: 60000 });
    return data;
  },
  ask: async (payload) => {
    const { data } = await api.post('/academic/chat', payload, { timeout: 60000 });
    return data;
  },
};

export const placementApi = {
  checkEligibility: async (payload) => {
    const { data } = await api.post('/placement/check-eligibility', payload, { timeout: 60000 });
    return data;
  },
  analyzeResume: async (payload) => {
    const { data } = await api.post('/placement/analyze-resume', payload, { timeout: 60000 });
    return data;
  },
  getRecommendations: async () => {
    const { data } = await api.get('/placement/recommendations');
    return data;
  },
  deleteCheck: async (id) => {
    const { data } = await api.delete(`/placement/checks/${id}`);
    return data;
  },
};

export const regulationsApi = {
  compare: async (payload) => {
    const { data } = await api.post('/regulations/compare', payload, { timeout: 75000 });
    return data;
  },
  explain: async (payload) => {
    const { data } = await api.post('/regulations/explain', payload, { timeout: 75000 });
    return data;
  },
};

export default api;

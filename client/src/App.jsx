import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppLayout } from './components/AppLayout';

import {
  Home,
  Login,
  Signup,
  PatientDashboard,
  AdminDashboard,
  AIDiagnostic,
  RiskAnalyzer,
  MediBot,
  HealthRecords,
  MedicineFinder,
  DietExercisePlanner,
  PharmacyDashboard,
} from './pages';

// Protected Route Wrapper
const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) return <div className="flex items-center justify-center p-12"><div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div></div>;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    // Redirect to their respective dashboard if they try to access wrong roles
    const redirects = { patient: '/patient', admin: '/admin', pharmacy: '/pharmacy' };
    return <Navigate to={redirects[user.role] || '/'} replace />;
  }

  return children;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppLayout>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            {/* Patient Routes */}
            <Route path="/patient" element={<ProtectedRoute allowedRoles={['patient']}><PatientDashboard /></ProtectedRoute>} />
            <Route path="/diagnostic" element={<ProtectedRoute allowedRoles={['patient']}><AIDiagnostic /></ProtectedRoute>} />
            <Route path="/risk" element={<ProtectedRoute allowedRoles={['patient']}><RiskAnalyzer /></ProtectedRoute>} />
            <Route path="/medibot" element={<ProtectedRoute allowedRoles={['patient']}><MediBot /></ProtectedRoute>} />
            <Route path="/records" element={<ProtectedRoute allowedRoles={['patient']}><HealthRecords /></ProtectedRoute>} />
            <Route path="/medicine" element={<ProtectedRoute allowedRoles={['patient']}><MedicineFinder /></ProtectedRoute>} />
            <Route path="/diet-exercise" element={<ProtectedRoute allowedRoles={['patient']}><DietExercisePlanner /></ProtectedRoute>} />

            {/* Pharmacy Routes */}
            <Route path="/pharmacy" element={<ProtectedRoute allowedRoles={['pharmacy']}><PharmacyDashboard /></ProtectedRoute>} />

            {/* Admin Routes */}
            <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['admin']}><div className="p-8"><h1 className="text-3xl font-bold">User Management</h1></div></ProtectedRoute>} />
            <Route path="/admin/stats" element={<ProtectedRoute allowedRoles={['admin']}><div className="p-8"><h1 className="text-3xl font-bold">System Statistics</h1></div></ProtectedRoute>} />

            {/* Catch All */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppLayout>
      </Router>
    </AuthProvider>
  );
}

export default App;

// ═══════════════════════════════════════════════════════
//  Route Guards + Error Pages
// ═══════════════════════════════════════════════════════
import { Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldAlert, Home, ArrowLeft } from 'lucide-react';
import { useAuth, useStore } from '@/store';
import { ROLE_REDIRECTS } from './guards.constants';
import type { UserRole } from '@/types';

// ─── Protected Route ──────────────────────────────────────

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

function SessionRestoration() {
  const dataError = useStore((state) => state.dataError);
  const isLoading = useStore((state) => state.isLoadingData);
  const fetchInitialData = useStore((state) => state.fetchInitialData);
  const logout = useStore((state) => state.logout);

  return (
    <div className="min-h-screen flex items-center justify-center bg-warm-100 p-6">
      <div className="text-center max-w-sm space-y-4">
        <p role={dataError ? 'alert' : 'status'} className="text-sm text-charcoal-700">
          {dataError || 'Sessiya xavfsizligi tekshirilmoqda…'}
        </p>
        {dataError && (
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" disabled={isLoading} onClick={() => void fetchInitialData()} className="min-h-11 px-4 rounded-[10px] bg-brand-500 text-white text-sm disabled:opacity-50">
              Qayta tekshirish
            </button>
            <button type="button" onClick={logout} className="min-h-11 px-4 rounded-[10px] border border-warm-300 text-charcoal-700 text-sm">
              Qayta tizimga kirish
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { currentUser, isAuthenticated, isRestoringSession } = useAuth();
  const location = useLocation();

  if (isAuthenticated && isRestoringSession) return <SessionRestoration />;

  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}

// ─── Role Redirect ────────────────────────────────────────

export function RoleRedirect() {
  const { currentUser, isAuthenticated, isRestoringSession } = useAuth();
  if (isAuthenticated && isRestoringSession) return <SessionRestoration />;
  if (!isAuthenticated || !currentUser) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_REDIRECTS[currentUser.role]} replace />;
}

// ─── 404 Page ─────────────────────────────────────────────

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="min-h-screen flex items-center justify-center bg-warm-100 p-6"
    >
      <div className="text-center max-w-sm">
        <div className="text-8xl font-black text-warm-300 mb-4 leading-none select-none">404</div>
        <h1 className="text-xl font-bold text-charcoal-900 mb-2">Sahifa topilmadi</h1>
        <p className="text-sm text-charcoal-400 mb-8">
          Siz qidirgan sahifa mavjud emas yoki ko'chirilgan bo'lishi mumkin.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 px-4 py-2 rounded-[10px] border border-warm-300 text-sm font-medium text-charcoal-700 hover:bg-warm-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Orqaga
          </button>
          <Link
            to="/"
            className="flex items-center gap-2 px-4 py-2 rounded-[10px] bg-brand-500 text-white text-sm font-medium hover:bg-brand-600 transition-colors"
          >
            <Home className="w-4 h-4" /> Bosh sahifa
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

// ─── 403 Page ─────────────────────────────────────────────

export function ForbiddenPage() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const redirectTo = currentUser ? ROLE_REDIRECTS[currentUser.role] : '/login';
  const hasWorkspace = redirectTo !== '/403';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="min-h-screen flex items-center justify-center bg-warm-100 p-6"
    >
      <div className="text-center max-w-sm">
        <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-6">
          <ShieldAlert className="w-9 h-9 text-rose-600" />
        </div>
        <h1 className="text-xl font-bold text-charcoal-900 mb-2">Ruxsat yo'q</h1>
        <p className="text-sm text-charcoal-400 mb-8">
          Sizda ushbu sahifani ko'rish huquqi mavjud emas. Iltimos administratorga murojaat qiling.
        </p>
        {hasWorkspace ? (
          <Link
            to={redirectTo}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-brand-500 text-white text-sm font-medium hover:bg-brand-600 transition-colors"
          >
            <Home className="w-4 h-4" /> Dashboardga qaytish
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => { logout(); navigate('/login', { replace: true }); }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-brand-500 text-white text-sm font-medium hover:bg-brand-600 transition-colors"
          >
            Boshqa hisob bilan kirish
          </button>
        )}
      </div>
    </motion.div>
  );
}

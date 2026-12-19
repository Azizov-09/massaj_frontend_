// ═══════════════════════════════════════════════════════
//  Sidebar Navigation
// ═══════════════════════════════════════════════════════
import { useEffect, useMemo, useRef } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { LayoutDashboard, Users, Baby, ClipboardList, Wallet, FileText, Bell, Settings, ChevronLeft, ChevronRight, LogOut, User, Heart, TrendingUp, X } from "lucide-react";
import { cn, getRoleLabel } from "@/utils";
import { useAuth, useSidebar, useStore } from "@/store";
import { Avatar } from "@/components/ui/primitives";

type NavItem = {
  label: string;
  path: string;
  icon: React.ReactNode;
  badge?: number;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

function getSuperAdminNav(): NavGroup[] {
  const base = "/dashboard/super-admin";
  return [
    {
      label: "Ish joyi",
      items: [
        {
          label: "Bosh sahifa",
          path: base,
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        {
          label: "Mijozlar",
          path: base + "/clients",
          icon: <Users className="w-4 h-4" />,
        },
        {
          label: "Qabul va davomat",
          path: base + "/attendance",
          icon: <ClipboardList className="w-4 h-4" />,
        },
        {
          label: "Xizmatlar",
          path: base + "/services",
          icon: <Heart className="w-4 h-4" />,
        },
        {
          label: "Kassa",
          path: base + "/cash",
          icon: <Wallet className="w-4 h-4" />,
        },
        {
          label: "Hisobotlar",
          path: base + "/reports",
          icon: <FileText className="w-4 h-4" />,
        },
        {
          label: "Sozlamalar",
          path: base + "/settings",
          icon: <Settings className="w-4 h-4" />,
        },
      ],
    },
  ];
}
function getParentNav(unreadCount: number): NavGroup[] {
  return [
    {
      label: "Umumiy",
      items: [
        {
          label: "Bosh sahifa",
          path: "/dashboard/parent",
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        {
          label: "Farzandlarim",
          path: "/dashboard/parent/children",
          icon: <Baby className="w-4 h-4" />,
        },
        {
          label: "Rivojlanish",
          path: "/dashboard/parent/progress",
          icon: <TrendingUp className="w-4 h-4" />,
        },
      ],
    },
    {
      label: "Moliya",
      items: [
        {
          label: "Hamyon va to'lovlar",
          path: "/dashboard/parent/balance",
          icon: <Wallet className="w-4 h-4" />,
        },
      ],
    },
    {
      label: "Hisob",
      items: [
        {
          label: "Bildirishnomalar",
          path: "/dashboard/parent/notifications",
          icon: <Bell className="w-4 h-4" />,
          badge: unreadCount || undefined,
        },
        {
          label: "Profilim",
          path: "/dashboard/parent/profile",
          icon: <User className="w-4 h-4" />,
        },
      ],
    },
  ];
}

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function Sidebar({ mobileOpen, onMobileClose }: SidebarProps) {
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const mobileCloseRef = useRef(onMobileClose);
  useEffect(() => {
    mobileCloseRef.current = onMobileClose;
  }, [onMobileClose]);
  useEffect(() => {
    if (!mobileOpen) return;
    const drawer = mobileDrawerRef.current;
    if (!drawer) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => Array.from(drawer.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    ));
    (focusable()[0] || drawer).focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        mobileCloseRef.current?.();
      } else if (event.key === "Tab") {
        const elements = focusable();
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (!first || !last) {
          event.preventDefault();
          drawer.focus();
        } else if (!drawer.contains(document.activeElement) || document.activeElement === drawer) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [mobileOpen]);
  const { currentUser, logout } = useAuth();
  const { collapsed, toggle } = useSidebar();
  const navigate = useNavigate();
  const notifications = useStore((s) => s.notifications);
  const notificationsUnreadCount = useStore((s) => s.notificationsUnreadCount);
  const authUserId = currentUser?.authUserId || currentUser?.id;
  const unreadCount =
    typeof notificationsUnreadCount === "number"
      ? notificationsUnreadCount
      : notifications.filter(
          (n) =>
            (n.userId === authUserId ||
              currentUser?.role === "SUPER_ADMIN" ||
              currentUser?.role === "ADMIN") &&
            !n.isRead,
        ).length;

  const navGroups = useMemo(() => {
    if (!currentUser) return [];
    switch (currentUser.role) {
      case "SUPER_ADMIN":
      case "ADMIN":
        return getSuperAdminNav();
      case "PARENT":
        return getParentNav(unreadCount);
      default:
        return [];
    }
  }, [currentUser, unreadCount]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div
        className={cn(
          "flex items-center px-4 py-5 border-b border-warm-100",
          !isMobile && collapsed && "justify-center px-3",
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-[10px] bg-brand-500 flex items-center justify-center flex-shrink-0 shadow-2xs">
            <Heart className="w-5 h-5 text-white" />
          </div>
          {(isMobile || !collapsed) && (
            <motion.div
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              className="min-w-0"
            >
              <p className="text-sm font-bold text-charcoal-900 leading-none">
                MASSAJ
              </p>
              <p className="text-[10px] text-charcoal-400 font-medium tracking-wider uppercase">
                CRM
              </p>
            </motion.div>
          )}
        </div>
        {isMobile ? (
          <button
            onClick={onMobileClose}
            className="ml-auto w-11 h-11 flex items-center justify-center rounded-[8px] text-charcoal-400 hover:text-charcoal-700 hover:bg-warm-100 active:bg-warm-200 transition-colors cursor-pointer"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          !collapsed && (
            <button
              onClick={toggle}
              className="ml-auto p-1 rounded-[8px] text-charcoal-400 hover:text-charcoal-700 hover:bg-warm-100 transition-colors"
              aria-label="Yopish"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      {/* Collapse button when collapsed on desktop */}
      {!isMobile && collapsed && (
        <button
          onClick={toggle}
          className="mx-auto mt-2 p-1.5 rounded-[8px] text-charcoal-400 hover:text-charcoal-700 hover:bg-warm-100 transition-colors"
          aria-label="Kengaytirish"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* Role badge */}
      {(isMobile || !collapsed) && currentUser && (
        <div className="px-4 py-2">
          <div className="px-2.5 py-1 rounded-[8px] bg-brand-50 inline-flex items-center gap-1.5 border border-brand-200/60">
            <div className="w-1.5 h-1.5 rounded-full bg-brand-500" />
            <span className="text-xs font-semibold text-brand-700">
              {getRoleLabel(currentUser.role)}
            </span>
          </div>
        </div>
      )}

      {/* Nav groups */}
      <nav
        className="flex-1 overflow-y-auto scrollbar-hide py-2 px-2"
        aria-label="Asosiy navigatsiya"
      >
        {navGroups.map((group) => (
          <div key={group.label} className="mb-1">
            {(isMobile || !collapsed) && (
              <p className="px-2.5 py-1.5 text-[10px] font-semibold text-charcoal-400 uppercase tracking-wider">
                {group.label}
              </p>
            )}
            {group.items.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path.split("/").length <= 3}
                onClick={onMobileClose}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2.5 rounded-[10px] font-medium transition-all duration-150 relative group",
                    isMobile
                      ? "min-h-11 px-3 py-2.5 text-sm"
                      : "px-2.5 py-2 text-sm",
                    !isMobile && collapsed && "justify-center px-2",
                    isActive
                      ? "bg-brand-500 text-white shadow-xs font-semibold"
                      : "text-charcoal-600 hover:bg-warm-100 hover:text-charcoal-900 active:bg-warm-200/60",
                  )
                }
                title={!isMobile && collapsed ? item.label : undefined}
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        "flex-shrink-0",
                        isActive
                          ? "text-white"
                          : "text-charcoal-400 group-hover:text-charcoal-700",
                      )}
                    >
                      {item.icon}
                    </span>
                    {(isMobile || !collapsed) && (
                      <span className="truncate">{item.label}</span>
                    )}
                    {(isMobile || !collapsed) &&
                      item.badge &&
                      item.badge > 0 && (
                        <span
                          className={cn(
                            "ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center",
                            isActive
                              ? "bg-white/20 text-white"
                              : "bg-brand-500 text-white",
                          )}
                        >
                          {item.badge > 99 ? "99+" : item.badge}
                        </span>
                      )}
                    {!isMobile && collapsed && item.badge && item.badge > 0 && (
                      <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-brand-500" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* User profile */}
      <div
        className={cn(
          "border-t border-warm-100 p-3",
          !isMobile && collapsed && "flex flex-col items-center",
        )}
      >
        {currentUser && (
          <div
            className={cn(
              "flex items-center gap-2.5 mb-2",
              !isMobile && collapsed && "justify-center",
            )}
          >
            <Avatar
              name={currentUser.fullName}
              src={currentUser.avatar}
              size="sm"
            />
            {(isMobile || !collapsed) && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-charcoal-900 truncate">
                  {currentUser.fullName}
                </p>
                <p className="text-[10px] text-charcoal-400 truncate">
                  {currentUser.phone}
                </p>
              </div>
            )}
          </div>
        )}
        <button
          onClick={handleLogout}
          className={cn(
            "flex items-center gap-2 text-xs font-medium text-charcoal-500 hover:text-rose-600 px-2 py-1.5 rounded-[8px] hover:bg-rose-50 transition-colors w-full cursor-pointer",
            !isMobile && collapsed && "justify-center",
          )}
          aria-label="Chiqish"
        >
          <LogOut className="w-3.5 h-3.5 flex-shrink-0" />
          {(isMobile || !collapsed) && "Chiqish"}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 64 : 240 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="hidden lg:flex flex-col bg-white border-r border-warm-200 h-screen sticky top-0 overflow-hidden flex-shrink-0"
        style={{ zIndex: 40 }}
      >
        {renderSidebarContent(false)}
      </motion.aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-charcoal-900/40 backdrop-blur-sm z-[60] lg:hidden"
              onClick={onMobileClose}
              aria-hidden
            />
            <motion.aside
              ref={mobileDrawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Asosiy menyu"
              tabIndex={-1}
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="fixed left-0 top-0 bottom-0 w-[290px] max-w-[85vw] bg-white border-r border-warm-200 z-[70] lg:hidden flex flex-col shadow-2xl safe-top safe-bottom"
            >
              {renderSidebarContent(true)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

// ═══════════════════════════════════════════════════════
//  Modal Dialog — Accessible, animated modal
// ═══════════════════════════════════════════════════════
import { useEffect, useRef, useId } from 'react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/utils';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  hideClose?: boolean;
  scrollable?: boolean;
}

const sizeClasses = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-[95vw]',
};

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  size = 'md',
  children,
  footer,
  className,
  bodyClassName,
  hideClose,
  scrollable = true,
}: ModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <ModalDialogFrame
          onClose={onClose}
          title={title}
          description={description}
          size={size}
          footer={footer}
          className={className}
          bodyClassName={bodyClassName}
          hideClose={hideClose}
          scrollable={scrollable}
        >
          {children}
        </ModalDialogFrame>
      )}
    </AnimatePresence>
  );
}

function ModalDialogFrame({
  onClose,
  title,
  description,
  size = 'md',
  children,
  footer,
  className,
  bodyClassName,
  hideClose,
  scrollable = true,
}: Omit<ModalProps, 'isOpen'>) {
  const isPresent = useIsPresent();
  const prefersReducedMotion = useReducedMotion();
  const duration = prefersReducedMotion ? 0 : 0.2;
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!isPresent) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      const toRestore = previousFocusRef.current;
      previousFocusRef.current = null;
      if (toRestore && toRestore.isConnected) toRestore.focus();
    };
  }, [isPresent]);

  useEffect(() => {
    if (!isPresent) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      // A child-card dialog can contain another dialog (sessions/clinical forms).
      // Only the last active rendered panel owns Escape and the keyboard focus trap.
      const panels = document.querySelectorAll('[data-modal-panel="true"]');
      if (e.defaultPrevented || panels[panels.length - 1] !== dialogRef.current) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusableElements = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusableElements.length === 0) return;
        const first = focusableElements[0];
        const last = focusableElements[focusableElements.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || document.activeElement === dialogRef.current) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPresent, onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] overflow-y-auto p-2.5 sm:p-4 flex min-h-full items-center justify-center safe-top safe-bottom"
      role={isPresent ? 'dialog' : undefined}
      aria-modal={isPresent ? 'true' : undefined}
      aria-hidden={isPresent ? undefined : true}
      aria-labelledby={isPresent && title ? titleId : undefined}
      aria-label={isPresent && !title ? 'Muloqot oynasi' : undefined}
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration }}
        className="fixed inset-0 bg-charcoal-900/30 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      {/* Panel */}
      <motion.div
        ref={dialogRef}
        data-modal-panel={isPresent ? 'true' : undefined}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration, ease: [0.16, 1, 0.3, 1] }}
        tabIndex={-1}
        className={cn(
          'relative z-10 w-full bg-white rounded-[16px] border border-warm-200/90 shadow-[0_20px_60px_-10px_rgb(0_0_0/0.18)] flex flex-col my-auto max-h-[94vh]',
          sizeClasses[size],
          className
        )}
      >
        {/* Header */}
        {(title || !hideClose) && (
          <div className="flex items-start justify-between px-4 sm:px-6 py-4 sm:py-5 border-b border-warm-100 rounded-t-[16px] flex-shrink-0">
            <div>
              {title && <h2 id={titleId} className="text-base font-semibold text-charcoal-900">{title}</h2>}
              {description && <p className="text-xs sm:text-sm text-charcoal-400 mt-0.5">{description}</p>}
            </div>
            {!hideClose && (
              <button
                onClick={onClose}
                className="ml-4 text-charcoal-400 hover:text-charcoal-700 rounded-full w-8 h-8 flex items-center justify-center hover:bg-warm-100 active:bg-warm-200 transition-colors flex-shrink-0 cursor-pointer"
                aria-label="Yopish"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
        {/* Body */}
        <div className={cn('flex-1 min-h-0 px-4 sm:px-6 py-4 sm:py-5 max-h-[calc(92vh-130px)]', scrollable ? 'overflow-y-auto' : 'overflow-hidden', bodyClassName)}>
          {children}
        </div>
        {/* Footer */}
        {footer && (
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-warm-100 bg-warm-50/50 rounded-b-[16px] flex flex-wrap items-center justify-center sm:justify-end gap-2 flex-shrink-0">
            {footer}
          </div>
        )}
      </motion.div>
    </div>
  );
}

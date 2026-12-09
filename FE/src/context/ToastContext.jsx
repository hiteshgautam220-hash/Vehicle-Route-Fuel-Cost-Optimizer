import { createContext, useCallback, useContext, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => removeToast(id), 4000);
  }, [removeToast]);

  const iconFor = (type) => {
    if (type === 'success') return 'fa-check-circle text-success';
    if (type === 'error') return 'fa-exclamation-circle text-danger';
    if (type === 'warning') return 'fa-exclamation-triangle text-warning';
    return 'fa-info-circle text-primary';
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="custom-toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`custom-toast toast-${t.type} animate-fade-in`}>
            <i className={`fas ${iconFor(t.type)} me-2`} />
            <span className="flex-grow-1 small fw-medium">{t.message}</span>
            <button
              type="button"
              className="btn-close btn-close-sm ms-2"
              aria-label="Close"
              onClick={() => removeToast(t.id)}
            />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

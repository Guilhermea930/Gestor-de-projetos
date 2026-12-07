import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  detail: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    detail: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'Ocorreu um erro inesperado na aplicação.';
    let detail: string | null = null;
    try {
      const parsed = JSON.parse(message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && typeof parsed === 'object' && parsed.error) {
        message = parsed.error;
        detail = [
          parsed.operationType ? `Operação: ${parsed.operationType}` : null,
          parsed.path ? `Caminho: ${parsed.path}` : null,
        ]
          .filter(Boolean)
          .join(' · ');
      }
    } catch {
      // plain text error message
    }
    return {
      hasError: true,
      message,
      detail,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0E1117] flex items-center justify-center p-6">
          <div className="w-full max-w-[460px] bg-white dark:bg-[#161B22] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#B91C1C] dark:text-[#FCA5A5]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h1 className="text-[15px] font-semibold text-[#111827] dark:text-[#F1F5F9]">
                Erro de sincronização ou permissão
              </h1>
            </div>
            <p className="text-[13px] text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
              {this.state.message}
            </p>
            {this.state.detail && (
              <div className="px-3 py-2 bg-[#F9FAFB] dark:bg-[#1C212B] border border-[#E4E6EB] dark:border-[#252C38] rounded-[2px] text-[11px] font-mono text-[#6B7280] dark:text-[#94A3B8]">
                {this.state.detail}
              </div>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3.5 py-2 text-[12px] font-medium bg-[#18191C] dark:bg-[#2563EB] text-white hover:bg-[#2C2E33] dark:hover:bg-[#3B82F6] rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recarregar MainProject</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

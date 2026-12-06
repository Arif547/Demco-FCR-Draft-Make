// src/components/common/ErrorBoundary.jsx
import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { reportError } from '../../utils/reportError';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        this.setState({ errorInfo });
        console.error('ErrorBoundary caught an error:', error, errorInfo);
        reportError(error);
    }

    handleReset = () => {
        this.setState({ hasError: false, error: null, errorInfo: null });
    };

    render() {
        if (this.state.hasError) {
            return (
                <div className="flex min-h-screen items-center justify-center bg-bg p-8 text-fg" role="alert">
                    <div className="animate-in w-full max-w-md text-center">
                        <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-bg-subtle">
                            <AlertCircle className="h-5 w-5 text-danger" />
                        </div>
                        <h2 className="heading-md mb-2">
                            Something went wrong
                        </h2>
                        <p className="copy mb-8 break-words">
                            {this.state.error?.message || 'An unexpected error occurred.'}
                        </p>
                        <button
                            type="button"
                            onClick={this.handleReset}
                            className="btn btn-primary"
                        >
                            <RefreshCw />
                            Try Again
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;

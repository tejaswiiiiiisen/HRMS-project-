'use client';

import { useRef } from 'react';
import { Provider } from 'react-redux';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PersistGate } from 'redux-persist/integration/react';
import { store, persistor } from './store';

export default function StoreProvider({
    children,
}: {
    children: React.ReactNode;
}) {
    // Using useRef ensures the store is only initialized once per request lifecycle
    const storeRef = useRef(store);
    const queryClientRef = useRef(
        new QueryClient({
            defaultOptions: {
                queries: {
                    retry: (failureCount, error: any) => {
                        const status = error?.response?.status || error?.status;
                        // Never retry 404/401/403 to prevent infinite network loops
                        if (status === 404 || status === 401 || status === 403) {
                            return false;
                        }
                        return failureCount < 1;
                    },
                    refetchOnWindowFocus: false,
                    refetchOnReconnect: false,
                    staleTime: 60 * 1000,
                },
            },
        })
    );

    return (
        <Provider store={storeRef.current}>
            <PersistGate loading={null} persistor={persistor}>
                <QueryClientProvider client={queryClientRef.current}>
                    {children}
                </QueryClientProvider>
            </PersistGate>
        </Provider>
    );
}
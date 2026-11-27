import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';



import { ThemeProvider } from '@/components/theme/ThemeProvider';
import StoreProvider from '@/store/StoreProvider';
import AuthInitializer from '@/components/auth/AuthInitializer';
import { Toaster } from 'sonner';
import { ConfirmProvider } from '@/providers/ConfirmProvider';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
    title: 'HRMS Portal',
    description: 'Human Resource Management System',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        // suppressHydrationWarning is REQUIRED here for next-themes to work properly
        <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
            <body className={inter.className} suppressHydrationWarning>
                <ThemeProvider>
                    <StoreProvider>
                        <ConfirmProvider>
                            <AuthInitializer>
                                <Toaster 
                                    position="top-right"
                                    richColors
                                    visibleToasts={5}
                                    expand={false}
                                    toastOptions={{
                                        style: {
                                            borderRadius: '16px',
                                            borderWidth: '1px',
                                            fontFamily: 'inherit',
                                            fontSize: '13px',
                                            fontWeight: '600',
                                            padding: '16px',
                                            boxShadow: '0 10px 30px -10px rgba(0,0,0,0.12)',
                                        },
                                        className: 'dark:bg-gray-900 dark:text-gray-100 dark:border-gray-800'
                                    }}
                                />
                                {children}
                            </AuthInitializer>
                        </ConfirmProvider>
                    </StoreProvider>
                </ThemeProvider>
               
            </body>

        </html>
    );
}
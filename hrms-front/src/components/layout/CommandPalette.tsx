'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useUserTheme } from '@/hooks/useUserTheme';
import { useAppSelector } from '@/store/hooks';
import { cn } from '@/utils/cn';
import { 
    Search, Sparkles, LayoutDashboard, Users, User, CalendarCheck, 
    Briefcase, CalendarDays, CalendarHeart, FileText, Bell, 
    Settings, LogOut, Sun, Moon, Keyboard, ShieldAlert, X 
} from 'lucide-react';

interface CommandItem {
    id: string;
    category: string;
    label: string;
    description: string;
    icon: React.ComponentType<any>;
    action: () => void;
}

export default function CommandPalette() {
    const router = useRouter();
    const { theme, setTheme, isDarkMode } = useUserTheme();
    const { user } = useAppSelector((state) => state.auth);
    const brandColor = useAppSelector((state) => state.settings.company?.brandColor) || '#3B82F6';

    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);

    const highlightText = (text: string, query: string) => {
        if (!query.trim()) return <span>{text}</span>;
        const parts = text.split(new RegExp(`(${query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi'));
        return (
            <span>
                {parts.map((part, index) => 
                    part.toLowerCase() === query.toLowerCase() 
                        ? <span key={index} className="font-extrabold" style={{ color: brandColor }}>{part}</span> 
                        : part
                )}
            </span>
        );
    };

    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    // Global Key Listener for Cmd+K / Ctrl+K and Escape
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                setIsOpen((prev) => !prev);
            } else if (e.key === 'Escape') {
                setIsOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    // Focus input on open
    useEffect(() => {
        if (isOpen) {
            setSearch('');
            setActiveIndex(0);
            setTimeout(() => inputRef.current?.focus(), 80);
        }
    }, [isOpen]);

    // Build Static commands list based on role
    const commands: CommandItem[] = useMemo(() => {
        const role = user?.role?.toLowerCase() || 'employee';
        const isAdminOrHR = role === 'admin' || role === 'hr' || role === 'superadmin';

        const list: CommandItem[] = [
            // Navigation
            {
                id: 'nav-dashboard',
                category: 'Navigation',
                label: 'Go to Dashboard',
                description: 'View dashboard metrics, work shifts and punch status',
                icon: LayoutDashboard,
                action: () => { router.push('/dashboard'); setIsOpen(false); }
            },
            {
                id: 'nav-ai',
                category: 'Navigation',
                label: 'Go to AI Assistant',
                description: 'Collaborate with Gemini AI on workforce focus topics',
                icon: Sparkles,
                action: () => { router.push('/ai-assistant'); setIsOpen(false); }
            },
            ...(isAdminOrHR ? [{
                id: 'nav-employees',
                category: 'Navigation',
                label: 'Go to Employees',
                description: 'Manage employee database, directory, and roles',
                icon: Users,
                action: () => { router.push('/employees'); setIsOpen(false); }
            }] : [{
                id: 'nav-profile',
                category: 'Navigation',
                label: 'Go to My Profile',
                description: 'View personal details, documents, and payroll',
                icon: User,
                action: () => { router.push('/profile'); setIsOpen(false); }
            }]),
            ...(isAdminOrHR ? [{
                id: 'nav-attendance',
                category: 'Navigation',
                label: 'Go to Attendance',
                description: 'Monitor organisation-wide employee punch registers',
                icon: CalendarCheck,
                action: () => { router.push('/attendance'); setIsOpen(false); }
            }] : []),
            {
                id: 'nav-projects',
                category: 'Navigation',
                label: 'Go to Projects',
                description: 'Explore team projects, tasks board, and assignments',
                icon: Briefcase,
                action: () => { router.push('/projects'); setIsOpen(false); }
            },
            {
                id: 'nav-leave',
                category: 'Navigation',
                label: 'Go to Leave',
                description: 'Apply for leaves, view records and approval balances',
                icon: CalendarDays,
                action: () => { router.push('/leave'); setIsOpen(false); }
            },
            {
                id: 'nav-holidays',
                category: 'Navigation',
                label: 'Go to Holidays Calendar',
                description: 'View upcoming national, regional, and company holidays',
                icon: CalendarHeart,
                action: () => { router.push('/holidays'); setIsOpen(false); }
            },
            {
                id: 'nav-notice',
                category: 'Navigation',
                label: 'Go to Notice Board',
                description: 'View recent company broadcasts and warning notifications',
                icon: Bell,
                action: () => { router.push('/notice'); setIsOpen(false); }
            },
            {
                id: 'nav-settings',
                category: 'Navigation',
                label: 'Go to Settings',
                description: 'Configure corporate profiles, theme settings, and parameters',
                icon: Settings,
                action: () => { router.push('/settings'); setIsOpen(false); }
            },

            // Theme toggling
            {
                id: 'action-theme-light',
                category: 'Theme',
                label: 'Switch to Light Theme',
                description: 'Apply clean layout scheme with high contrast values',
                icon: Sun,
                action: () => { setTheme('light'); setIsOpen(false); }
            },
            {
                id: 'action-theme-dark',
                category: 'Theme',
                label: 'Switch to Dark Theme',
                description: 'Apply deep cosmos space backdrop colors to save power',
                icon: Moon,
                action: () => { setTheme('dark'); setIsOpen(false); }
            },

            // Actions
            {
                id: 'action-logout',
                category: 'Actions',
                label: 'Log Out Session',
                description: 'Clean up authentication tokens and sign out securely',
                icon: LogOut,
                action: () => {
                    setIsOpen(false);
                    // trigger sidebar logout confirmation modal directly via DOM
                    const logoutBtn = document.querySelector('button[title="Logout"]') as HTMLButtonElement 
                        || document.querySelector('.p-4.border-t button') as HTMLButtonElement;
                    if (logoutBtn) logoutBtn.click();
                }
            }
        ];

        return list;
    }, [user, setTheme, router]);

    // Filtering logic
    const filteredCommands = useMemo(() => {
        if (!search.trim()) return commands;
        const query = search.toLowerCase();
        return commands.filter(
            (c) => c.label.toLowerCase().includes(query) || c.description.toLowerCase().includes(query)
        );
    }, [search, commands]);

    // Clamp active index on search queries
    useEffect(() => {
        setActiveIndex(0);
    }, [search]);

    // Handle Keyboard Navigation
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (prev + 1) % filteredCommands.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (filteredCommands[activeIndex]) {
                filteredCommands[activeIndex].action();
            }
        }
    };

    // Scroll active item into view
    useEffect(() => {
        const activeEl = listRef.current?.children[activeIndex] as HTMLElement;
        if (activeEl) {
            activeEl.scrollIntoView({ block: 'nearest' });
        }
    }, [activeIndex]);

    if (!isOpen) return null;

    return (
        <div 
            className="fixed inset-0 z-[999] flex items-start justify-center p-4 md:p-12 bg-slate-950/60 backdrop-blur-2xl animate-in fade-in duration-200"
            onClick={() => setIsOpen(false)}
        >
            {/* 1px neon gradient wrapper frame */}
            <div 
                className="w-full max-w-xl rounded-2xl p-[1px] shadow-[0_0_50px_-12px_rgba(139,92,246,0.35)] dark:shadow-[0_0_60px_-15px_rgba(139,92,246,0.5)] animate-in zoom-in-95 slide-in-from-top-4 duration-300"
                style={{
                    backgroundImage: `linear-gradient(to bottom right, ${brandColor}, #8B5CF6, ${brandColor})`
                }}
                onClick={(e) => e.stopPropagation()}
            >
                <div 
                    className="w-full rounded-[15px] bg-white/75 dark:bg-slate-950/75 backdrop-blur-3xl overflow-hidden flex flex-col max-h-[480px] border border-white/20 dark:border-slate-800/30"
                    onKeyDown={handleKeyDown}
                >
                    {/* Brand glowing accent line */}
                    <div 
                        className="h-1 w-full shrink-0" 
                        style={{
                            background: `linear-gradient(to right, ${brandColor}, #8B5CF6, ${brandColor})`
                        }}
                    />

                    {/* Search Bar */}
                    <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-150 dark:border-gray-800 shrink-0">
                        <Search className="w-5 h-5 text-gray-400 dark:text-gray-500 shrink-0" />
                        <input 
                            ref={inputRef}
                            type="text"
                            placeholder="Type a command or search shortcuts..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full text-sm bg-transparent border-none outline-none placeholder-gray-400 dark:placeholder-gray-500 text-gray-900 dark:text-gray-100"
                        />
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-gray-200 dark:border-gray-800 bg-white/80 dark:bg-gray-900 shadow-[0_1.5px_0_rgba(0,0,0,0.08)] dark:shadow-[0_1.5px_0_rgba(255,255,255,0.05)] text-[9px] text-gray-500 dark:text-gray-400 font-bold select-none tracking-wider shrink-0">
                            <Keyboard className="w-3.5 h-3.5" />
                            <span>Esc</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Close palette"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Commands list */}
                    <div 
                        ref={listRef}
                        className="flex-1 overflow-y-auto p-2 space-y-1 select-none"
                    >
                        {filteredCommands.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-center text-gray-400 dark:text-gray-500">
                                <ShieldAlert className="w-8 h-8 mb-2 opacity-50" />
                                <p className="text-sm font-semibold">No commands found</p>
                                <p className="text-xs mt-1">Try searching for other keywords</p>
                            </div>
                        ) : (
                            filteredCommands.map((cmd, idx) => {
                                const Icon = cmd.icon;
                                const isSelected = idx === activeIndex;

                                return (
                                    <button
                                        key={cmd.id}
                                        type="button"
                                        onClick={cmd.action}
                                        onMouseEnter={() => setActiveIndex(idx)}
                                        className={cn(
                                            "w-full flex items-center justify-between text-left p-3 rounded-xl transition-all duration-200 outline-none cursor-pointer transform hover:scale-[1.01] active:scale-99 border-l-4 border-l-transparent",
                                            isSelected 
                                                ? "bg-gray-100/70 dark:bg-gray-800/60 text-gray-900 dark:text-gray-100 shadow-sm" 
                                                : "text-gray-600 dark:text-gray-400"
                                        )}
                                        style={isSelected ? { borderLeftColor: brandColor } : undefined}
                                    >
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div 
                                                className={cn(
                                                    "p-2 rounded-lg transition-colors shrink-0",
                                                    isSelected 
                                                        ? "bg-white dark:bg-gray-700/50 text-primary" 
                                                        : "bg-gray-100/50 dark:bg-gray-800/40 text-gray-400 dark:text-gray-500"
                                                )}
                                                style={isSelected ? { color: brandColor } : undefined}
                                            >
                                                <Icon className="w-4 h-4" />
                                            </div>
                                             <div className="min-w-0">
                                                <p className="text-xs font-bold truncate leading-none mb-1">{highlightText(cmd.label, search)}</p>
                                                <p className="text-[10px] text-gray-400 dark:text-gray-500 font-medium truncate leading-none">{highlightText(cmd.description, search)}</p>
                                            </div>
                                        </div>

                                        {/* Action indicator tag */}
                                        <span 
                                            className={cn(
                                                "text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full select-none shrink-0 transition-opacity",
                                                isSelected ? "opacity-100" : "opacity-0"
                                            )}
                                            style={{ 
                                                background: `${brandColor}15`, 
                                                color: brandColor 
                                            }}
                                        >
                                            Jump
                                        </span>
                                    </button>
                                );
                            })
                        )}
                    </div>

                    {/* Footer instructions */}
                    <div className="px-4 py-3 bg-gray-50/50 dark:bg-gray-950/30 border-t border-gray-150 dark:border-gray-800 flex items-center justify-between text-[9px] text-gray-400 dark:text-gray-500 shrink-0 font-bold select-none uppercase tracking-widest">
                        <div className="flex items-center gap-2">
                            <span>Use</span>
                            <span className="px-2 py-0.5 rounded-md border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-[0_1.5px_0_rgba(0,0,0,0.08)] dark:shadow-[0_1.5px_0_rgba(255,255,255,0.05)] font-mono text-[10px]">↑↓</span>
                            <span>to navigate</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span>Press</span>
                            <span className="px-2 py-0.5 rounded-md border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-[0_1.5px_0_rgba(0,0,0,0.08)] dark:shadow-[0_1.5px_0_rgba(255,255,255,0.05)] font-mono text-[10px]">Enter</span>
                            <span>to execute</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

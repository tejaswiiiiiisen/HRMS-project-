"use client";

import React, { useCallback, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useUserTheme } from "@/hooks/useUserTheme";

import { playSound } from "@/utils/sound";

/* ─────────────────────────────────────────────────────────────
   Ripple overlay – a full-screen circle that expands from the
   click origin then fades out, giving the "paint-over-screen"
   theme-transition feel.
───────────────────────────────────────────────────────────── */
interface Ripple {
    id: number;
    x: number;
    y: number;
    isDark: boolean;
}

let rippleId = 0;

export function useThemeRipple() {
    const [ripples, setRipples] = useState<Ripple[]>([]);

    const trigger = useCallback((e: React.MouseEvent, goingDark: boolean) => {
        const id = ++rippleId;
        setRipples((prev) => [...prev, { id, x: e.clientX, y: e.clientY, isDark: goingDark }]);
        // Remove after animation ends (700 ms)
        setTimeout(() => setRipples((prev) => prev.filter((r) => r.id !== id)), 700);
    }, []);

    const RippleLayer = (
        <>
            {ripples.map((r) => (
                <span
                    key={r.id}
                    style={{
                        position: "fixed",
                        left: r.x,
                        top: r.y,
                        width: 10,
                        height: 10,
                        marginLeft: -5,
                        marginTop: -5,
                        borderRadius: "50%",
                        pointerEvents: "none",
                        zIndex: 9999,
                        background: r.isDark
                            ? "radial-gradient(circle, rgba(17,24,39,0.55) 0%, transparent 70%)"
                            : "radial-gradient(circle, rgba(255,255,255,0.65) 0%, transparent 70%)",
                        animation: "themeRippleExpand 0.65s cubic-bezier(0.22,1,0.36,1) forwards",
                    }}
                />
            ))}
            {/* Inject keyframe once */}
            <style>{`
                @keyframes themeRippleExpand {
                    0%   { transform: scale(1);   opacity: 1; }
                    80%  { opacity: 0.7; }
                    100% { transform: scale(260); opacity: 0; }
                }
            `}</style>
        </>
    );

    return { trigger, RippleLayer };
}

/* ─────────────────────────────────────────────────────────────
   ThemeToggle – the compact icon button used in the Header.
   Includes spin + crossfade sun↔moon icon animation.
───────────────────────────────────────────────────────────── */
export default function ThemeToggle() {
    const { theme, setTheme, isDarkMode, mounted } = useUserTheme();
    const { trigger, RippleLayer } = useThemeRipple();
    const [spinning, setSpinning] = useState(false);
    const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
        const next = isDarkMode ? "light" : "dark";
        
        // Stash the click coordinates and calculate max screen radius
        const x = e.clientX;
        const y = e.clientY;
        const w = window.innerWidth;
        const h = window.innerHeight;
        const r = Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
        
        document.documentElement.style.setProperty('--ripple-x', `${x}px`);
        document.documentElement.style.setProperty('--ripple-y', `${y}px`);
        document.documentElement.style.setProperty('--ripple-r', `${r}px`);

        trigger(e, next === "dark");
        setSpinning(true);
        playSound.toggle();
        setTimeout(() => setSpinning(false), 500);
        setTheme(next);
    };    return (
        <>
            {RippleLayer}
            <button
                onClick={handleToggle}
                disabled={!mounted}
                aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
                className="
                    relative p-2 rounded-xl
                    border border-[#5B4DF0]/60
                    bg-white dark:bg-gray-900
                    text-gray-800 dark:text-amber-300
                    hover:scale-110 hover:shadow-lg hover:shadow-[#5B4DF0]/20
                    active:scale-95
                    transition-all duration-300
                    overflow-hidden
                    focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4DF0]
                    disabled:opacity-50
                "
                style={{
                    background: isDarkMode
                        ? "linear-gradient(135deg, #1e1b4b 0%, #111827 100%)"
                        : "linear-gradient(135deg, #fefce8 0%, #ffffff 100%)",
                }}
            >
                {/* Animated icon wrapper */}
                <span
                    className="flex items-center justify-center"
                    style={{
                        transition: "transform 0.45s cubic-bezier(0.34,1.56,0.64,1), opacity 0.3s ease",
                        transform: spinning ? "rotate(180deg) scale(0.6)" : "rotate(0deg) scale(1)",
                        opacity: spinning ? 0.3 : 1,
                    }}
                >
                    {isDarkMode && mounted ? (
                        <Sun size={18} strokeWidth={2.2} className="text-amber-400" />
                    ) : (
                        <Moon size={18} strokeWidth={2.2} className="text-indigo-600 dark:text-indigo-400" />
                    )}
                </span>

                {/* Subtle inner glow on hover */}
                <span className="absolute inset-0 rounded-xl opacity-0 hover:opacity-100 transition-opacity duration-300"
                    style={{
                        background: isDarkMode
                            ? "radial-gradient(circle at center, rgba(251,191,36,0.15), transparent 70%)"
                            : "radial-gradient(circle at center, rgba(99,102,241,0.12), transparent 70%)",
                    }}
                />
            </button>
        </>
    );
}
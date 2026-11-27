'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Sparkles, Calendar, User } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { useUserTheme } from '@/hooks/useUserTheme';
import { aiService } from '@/services/aiService';

// ---------- Time-of-day phase detection ----------
type TimePhase = 'morning' | 'afternoon' | 'evening';

function getTimePhase(): TimePhase {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    return 'evening';
}

// ---------- Cosmos Stars Overlay (Evening/Night) ----------
interface Star {
    id: number;
    top: string;
    left: string;
    size: number;
    delay: number;
    duration: number;
    opacity: number;
}

function generateStars(count: number): Star[] {
    return Array.from({ length: count }, (_, i) => ({
        id: i,
        top: `${Math.random() * 96}%`,
        left: `${Math.random() * 98}%`,
        size: Math.random() < 0.3 ? 4 : Math.random() < 0.6 ? 3 : 2,
        delay: +(Math.random() * 3).toFixed(2),
        duration: +(1.5 + Math.random() * 2.5).toFixed(2),
        opacity: +(0.35 + Math.random() * 0.65).toFixed(2),
    }));
}

const STARS = generateStars(24);

function CosmosStars({ dark, brandColor }: { dark: boolean; brandColor: string }) {
    const hexToRgba = (hex: string, alpha: number) => {
        const cleanHex = hex.replace('#', '');
        const r = parseInt(cleanHex.substring(0, 2), 16);
        const g = parseInt(cleanHex.substring(2, 4), 16);
        const b = parseInt(cleanHex.substring(4, 6), 16);
        return `rgba(${r || 99}, ${g || 102}, ${b || 241}, ${alpha})`;
    };

    return (
        <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl z-0" aria-hidden>
            {STARS.map((star) => {
                const starStyle = dark 
                    ? {
                        top: star.top,
                        left: star.left,
                        width: star.size,
                        height: star.size,
                        opacity: star.opacity,
                        animation: `cosmosPulse ${star.duration}s ${star.delay}s ease-in-out infinite alternate`,
                        boxShadow: `0 0 ${star.size + 2}px ${star.size}px rgba(255,255,255,0.45)`,
                      }
                    : {
                        top: star.top,
                        left: star.left,
                        width: star.size,
                        height: star.size,
                        opacity: star.opacity + 0.1,
                        animation: `cosmosPulse ${star.duration}s ${star.delay}s ease-in-out infinite alternate`,
                        backgroundColor: brandColor,
                        boxShadow: `0 0 ${star.size + 2}px ${star.size - 0.5}px ${hexToRgba(brandColor, 0.45)}`,
                      };

                return (
                    <span
                        key={star.id}
                        className={`absolute rounded-full ${dark ? 'bg-white' : ''}`}
                        style={starStyle}
                    />
                );
            })}
            {/* Shooting star accent */}
            <span
                className="absolute"
                style={{
                    top: '18%',
                    left: '55%',
                    width: 60,
                    height: 1.5,
                    background: dark 
                        ? 'linear-gradient(to right, transparent, rgba(255,255,255,0.7), transparent)'
                        : `linear-gradient(to right, transparent, ${hexToRgba(brandColor, 0.7)}, transparent)`,
                    borderRadius: 9999,
                    opacity: dark ? 0.5 : 0.7,
                    transform: 'rotate(-20deg)',
                    animation: 'shootingStar 5s 1.5s ease-in-out infinite',
                }}
            />
        </div>
    );
}

// ---------- Morning Sunshine Overlay ----------
interface SunDust {
    id: number;
    top: string;
    left: string;
    size: number;
    delay: number;
    duration: number;
}

function generateSunDust(count: number): SunDust[] {
    return Array.from({ length: count }, (_, i) => ({
        id: i,
        top: `${5 + Math.random() * 50}%`,
        left: `${40 + Math.random() * 55}%`,
        size: Math.random() < 0.4 ? 4 : Math.random() < 0.7 ? 3 : 2,
        delay: +(Math.random() * 4).toFixed(2),
        duration: +(5 + Math.random() * 5).toFixed(2),
    }));
}

const SUN_DUST = generateSunDust(12);

const BIRDS = [
    { id: 1, top: '18%', delay: '0s', speed: '22s', scale: 0.85 },
    { id: 2, top: '32%', delay: '5s', speed: '28s', scale: 0.6 },
    { id: 3, top: '12%', delay: '9s', speed: '19s', scale: 0.7 },
    { id: 4, top: '45%', delay: '14s', speed: '32s', scale: 0.5 },
];

function SunshineOverlay({ dark, mousePos, isHovered, phase }: { dark: boolean; mousePos: { x: number; y: number }; isHovered: boolean; phase: TimePhase }) {
    // Parallax displacements - shift opposite to mouse to look like it has depth
    const shiftX = isHovered ? mousePos.x * -25 : 0;
    const shiftY = isHovered ? mousePos.y * -25 : 0;

    // Phase specific base offsets (morning has sun slightly lower/more left, afternoon has sun higher/more centered)
    const baseLeft = phase === 'morning' ? '-6rem' : '-2rem';
    const baseTop = phase === 'morning' ? '-6rem' : '-7rem';

    const isMorning = phase === 'morning';

    // Gradients & Colors based on phase
    let sunCoreBg = '';
    let sunDiskBg = '';

    if (isMorning) {
        // Sunrise: Warm pinks, soft ambers
        sunCoreBg = dark
            ? 'radial-gradient(circle, rgba(251,191,36,0.35) 0%, rgba(251,113,133,0.18) 50%, rgba(255,255,255,0) 75%)'
            : 'radial-gradient(circle, rgba(251,191,36,0.6) 0%, rgba(251,113,133,0.3) 45%, rgba(251,191,36,0.08) 60%, rgba(255,255,255,0) 80%)';
        sunDiskBg = dark
            ? 'radial-gradient(circle, rgba(255,253,230,0.85) 0%, rgba(251,191,36,0.5) 50%, rgba(251,191,36,0) 80%)'
            : 'radial-gradient(circle, rgba(255,252,204,1) 0%, rgba(251,191,36,0.8) 40%, rgba(245,158,11,0.35) 60%, rgba(251,191,36,0) 85%)';
    } else {
        // Afternoon: High intensity white-gold, sky-blue flares
        sunCoreBg = dark
            ? 'radial-gradient(circle, rgba(253,224,71,0.4) 0%, rgba(56,189,248,0.2) 45%, rgba(255,255,255,0) 70%)'
            : 'radial-gradient(circle, rgba(253,224,71,0.7) 0%, rgba(56,189,248,0.3) 40%, rgba(254,240,138,0.1) 60%, rgba(255,255,255,0) 80%)';
        sunDiskBg = dark
            ? 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(253,224,71,0.6) 45%, rgba(56,189,248,0) 75%)'
            : 'radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(253,224,71,0.9) 35%, rgba(56,189,248,0.45) 55%, rgba(253,224,71,0) 80%)';
    }

    return (
        <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl z-0" aria-hidden>
            {/* Glowing Sun Core */}
            <div
                className="absolute w-72 h-72 rounded-full blur-3xl transition-transform duration-500 ease-out"
                style={{
                    left: baseLeft,
                    top: baseTop,
                    transform: `translate(${shiftX}px, ${shiftY}px)`,
                    background: sunCoreBg,
                    animation: 'sunPulse 8s ease-in-out infinite alternate',
                }}
            />
            {/* Inner intense light disk */}
            <div
                className="absolute w-44 h-44 rounded-full blur-md transition-transform duration-500 ease-out"
                style={{
                    left: phase === 'morning' ? '-3rem' : '1rem',
                    top: phase === 'morning' ? '-3rem' : '-4rem',
                    transform: `translate(${shiftX * 1.2}px, ${shiftY * 1.2}px)`,
                    background: sunDiskBg,
                    animation: 'sunPulse 6s ease-in-out infinite alternate',
                }}
            />
            
            {/* Rotating Subtle Sun Rays */}
            <svg 
                className={`absolute w-88 h-88 animate-spin transition-transform duration-500 ease-out ${dark ? 'opacity-20' : 'opacity-55'}`}
                style={{ 
                    animationDuration: '100s',
                    left: phase === 'morning' ? '-9rem' : '-5rem',
                    top: phase === 'morning' ? '-9rem' : '-10rem',
                    transform: `translate(${shiftX * 0.8}px, ${shiftY * 0.8}px)`
                }}
                viewBox="0 0 100 100"
            >
                <g fill="none" stroke="url(#sunray-grad)" strokeWidth="1.2">
                    {Array.from({ length: 16 }).map((_, i) => {
                        const angle = (i * 2 * Math.PI) / 16;
                        return (
                            <line
                                key={i}
                                x1="50"
                                y1="50"
                                x2={50 + 44 * Math.cos(angle)}
                                y2={50 + 44 * Math.sin(angle)}
                            />
                        );
                    })}
                </g>
                <defs>
                    <linearGradient id="sunray-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                        {isMorning ? (
                            dark ? (
                                <>
                                    <stop offset="0%" stopColor="#fef08a" />
                                    <stop offset="60%" stopColor="#fbbf24" stopOpacity="0.45" />
                                    <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
                                </>
                            ) : (
                                <>
                                    <stop offset="0%" stopColor="#f59e0b" />
                                    <stop offset="50%" stopColor="#d97706" stopOpacity="0.7" />
                                    <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
                                </>
                            )
                        ) : (
                            dark ? (
                                <>
                                    <stop offset="0%" stopColor="#ffffff" />
                                    <stop offset="50%" stopColor="#fde047" stopOpacity="0.5" />
                                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                                </>
                            ) : (
                                <>
                                    <stop offset="0%" stopColor="#fde047" />
                                    <stop offset="50%" stopColor="#eab308" stopOpacity="0.75" />
                                    <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
                                </>
                            )
                        )}
                    </linearGradient>
                </defs>
            </svg>

            {/* Lens flare circle (Afternoon only) */}
            {!isMorning && (
                <div
                    className="absolute w-20 h-20 rounded-full blur-[2px] transition-transform duration-700 ease-out border-2 border-sky-400/20"
                    style={{
                        left: '70%',
                        top: '60%',
                        transform: `translate(${shiftX * -1.8}px, ${shiftY * -1.8}px)`,
                        background: 'radial-gradient(circle, rgba(255,255,255,0.4) 0%, rgba(56,189,248,0.15) 60%, rgba(255,255,255,0) 100%)',
                        mixBlendMode: 'screen',
                    }}
                />
            )}
            {/* Moving Birds */}
            {BIRDS.map((bird) => (
                <div
                    key={bird.id}
                    className="absolute left-0"
                    style={{
                        top: bird.top,
                        animation: `flyAcross ${bird.speed} linear ${bird.delay} infinite`,
                        transform: `scale(${bird.scale})`,
                        transformOrigin: 'left center',
                    }}
                >
                    <svg
                        width="24"
                        height="16"
                        viewBox="0 0 24 16"
                        className={dark ? 'text-amber-200/70 fill-current drop-shadow-[0_1px_3px_rgba(0,0,0,0.3)]' : 'text-slate-600/75 fill-current'}
                    >
                        <path
                            d="M 2 10 Q 7 2 12 7 Q 17 2 22 10 Q 12 5 2 10 Z"
                            style={{
                                transformOrigin: '12px 7px',
                                animation: 'birdFlap 0.5s ease-in-out infinite alternate',
                            }}
                        />
                    </svg>
                </div>
            ))}

            {/* Sun dust/particles */}
            {SUN_DUST.map((dust) => (
                <span
                    key={dust.id}
                    className={`absolute rounded-full blur-[0.2px] ${dark ? 'bg-amber-300/30' : 'bg-amber-500/50'}`}
                    style={{
                        top: dust.top,
                        left: dust.left,
                        width: dust.size,
                        height: dust.size,
                        animation: `sunDustFloat ${dust.duration}s ${dust.delay}s ease-in-out infinite`,
                    }}
                />
            ))}
        </div>
    );
}

// ---------- Phase-based visual configs ----------
interface PhaseConfig {
    bg: string;
    darkBg: string;
    border: string;
    darkBorder: string;
    glowA: string;
    glowB: string;
    badgeBg: string;
    darkBadgeBg: string;
    badgeText: string;
    darkBadgeText: string;
    badgeLabel: string;
    calendarBg: string;
    darkCalendarBg: string;
    calendarBorder: string;
    darkCalendarBorder: string;
}

const PHASE_CONFIG: Record<TimePhase, PhaseConfig> = {
    morning: {
        // Light: soft peach/rose/gold wash
        bg: 'linear-gradient(135deg, rgba(251,191,36,0.13) 0%, rgba(251,113,133,0.09) 50%, rgba(255,255,255,0.0) 100%)',
        // Dark: deeper amber/rose tones that work on dark canvas
        darkBg: 'linear-gradient(135deg, rgba(251,191,36,0.10) 0%, rgba(251,113,133,0.07) 50%, rgba(15,15,20,0.0) 100%)',
        border: 'rgba(251,191,36,0.30)',
        darkBorder: 'rgba(251,191,36,0.18)',
        glowA: 'rgba(251,191,36,0.22)',
        glowB: 'rgba(251,113,133,0.16)',
        badgeBg: 'rgba(251,191,36,0.14)',
        darkBadgeBg: 'rgba(251,191,36,0.12)',
        badgeText: '#b45309',
        darkBadgeText: '#fbbf24',
        badgeLabel: '🌅 Morning',
        calendarBg: 'linear-gradient(to bottom right, rgba(251,191,36,0.07), rgba(251,113,133,0.04))',
        darkCalendarBg: 'linear-gradient(to bottom right, rgba(251,191,36,0.08), rgba(251,113,133,0.05))',
        calendarBorder: 'rgba(251,191,36,0.20)',
        darkCalendarBorder: 'rgba(251,191,36,0.15)',
    },
    afternoon: {
        // Light: Bali Blue → Chiara → Lemon Yellow
        bg: 'linear-gradient(130deg, rgba(125,180,235,0.16) 0%, rgba(249,246,178,0.12) 55%, rgba(255,244,122,0.10) 100%)',
        // Dark: same palette but muted on dark
        darkBg: 'linear-gradient(130deg, rgba(125,180,235,0.10) 0%, rgba(249,246,178,0.06) 55%, rgba(255,244,122,0.05) 100%)',
        border: 'rgba(125,180,235,0.35)',
        darkBorder: 'rgba(125,180,235,0.20)',
        glowA: 'rgba(125,180,235,0.25)',
        glowB: 'rgba(255,244,122,0.20)',
        badgeBg: 'rgba(125,180,235,0.15)',
        darkBadgeBg: 'rgba(125,180,235,0.12)',
        badgeText: '#1d4ed8',
        darkBadgeText: '#7DB4EB',
        badgeLabel: '☀️ Afternoon',
        calendarBg: 'linear-gradient(to bottom right, rgba(125,180,235,0.08), rgba(255,244,122,0.05))',
        darkCalendarBg: 'linear-gradient(to bottom right, rgba(125,180,235,0.10), rgba(255,244,122,0.06))',
        calendarBorder: 'rgba(125,180,235,0.18)',
        darkCalendarBorder: 'rgba(125,180,235,0.14)',
    },
    evening: {
        // Light + Dark both use the cosmos look (indigo/violet)
        bg: 'linear-gradient(135deg, rgba(79,70,229,0.14) 0%, rgba(124,58,237,0.10) 45%, rgba(15,23,42,0.05) 100%)',
        darkBg: 'linear-gradient(135deg, rgba(79,70,229,0.22) 0%, rgba(124,58,237,0.16) 45%, rgba(15,23,42,0.12) 100%)',
        border: 'rgba(124,58,237,0.22)',
        darkBorder: 'rgba(124,58,237,0.35)',
        glowA: 'rgba(79,70,229,0.28)',
        glowB: 'rgba(124,58,237,0.20)',
        badgeBg: 'rgba(124,58,237,0.12)',
        darkBadgeBg: 'rgba(124,58,237,0.18)',
        badgeText: '#6d28d9',
        darkBadgeText: '#a78bfa',
        badgeLabel: '🌙 Evening',
        calendarBg: 'linear-gradient(to bottom right, rgba(79,70,229,0.10), rgba(124,58,237,0.06))',
        darkCalendarBg: 'linear-gradient(to bottom right, rgba(79,70,229,0.18), rgba(124,58,237,0.12))',
        calendarBorder: 'rgba(124,58,237,0.18)',
        darkCalendarBorder: 'rgba(124,58,237,0.28)',
    },
};

const START_DAY_QUOTES = [
    "Every morning brings new potential to build something great. Let's step forward today, write clean code, and tackle every challenge with focus.",
    "The secret of getting ahead is simply taking the first step. Focus your energy on what you can build today and make each hour of work count.",
    "Success is the sum of small, consistent actions repeated daily. Push yourself to learn something new today and take pride in your progress.",
    "Your talent defines what you can do, but your drive determines how far you'll go. Let's make today highly productive and build something great.",
    "Either you direct your day with focus, or the distractions will run you. Start with clear goals today and stay resilient through challenges.",
    "Great work is the result of showing up consistently with a growth mindset. Let's embrace today's opportunities and help each other succeed.",
    "The only limit to tomorrow's success is today's hesitation. Clear your mind, trust in your skills, and let's build robust solutions.",
    "A productive day starts with a positive outlook. Map out your high-priority tasks, focus on deep work, and celebrate the small wins."
];

const END_DAY_QUOTES = [
    "The day is done; it's time to close your tabs and step away from the screen. Tomorrow will bring fresh solutions and a renewed perspective.",
    "No matter what challenges remain unsolved, be proud of the effort you put in today. A peaceful rest is the key to rising stronger tomorrow.",
    "Unplugging from work is just as important as showing up. Give your mind the space it deserves to rest, recharge, and renew itself tonight.",
    "End today with a grateful heart for the obstacles you overcame. Rest well tonight; your hard work has paved the path for tomorrow's success.",
    "When the evening sets in, remember that done is always better than perfect. Let go of unfinished work and allow yourself to fully unwind.",
    "Every productive journey requires periods of quiet reflection and deep rest. Take this evening to recharge your creative energy and relax.",
    "Tomorrow is a completely fresh canvas, unburdened by today's bugs. Sleep deeply tonight knowing you did your absolute best throughout the day.",
    "Take a deep breath and step away from your workspace. You've worked hard today, now enjoy your personal space and let your mind rest."
];

function getQuoteForDay(phase: TimePhase, dateStr: string): string {
    let hash = 0;
    for (let i = 0; i < dateStr.length; i++) {
        hash = dateStr.charCodeAt(i) + ((hash << 5) - hash);
    }
    const quotes = phase === 'evening' ? END_DAY_QUOTES : START_DAY_QUOTES;
    const index = Math.abs(hash) % quotes.length;
    return quotes[index];
}

export default function WelcomePanel() {
    const { user } = useAppSelector((state) => state.auth);
    const brandColor = useAppSelector((state) => state.settings.company?.brandColor) || '#3B82F6';
    const { isDarkMode, mounted: themeMounted } = useUserTheme();

    const [aiGreeting, setAiGreeting] = useState<string>('');
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [phase, setPhase] = useState<TimePhase>(() => getTimePhase());

    // 1. Dynamic Greeting based on Local Time
    const timeGreeting = useMemo(() => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 17) return 'Good Afternoon';
        return 'Good Evening';
    }, [phase]);

    // Re-check time phase every minute
    useEffect(() => {
        const interval = setInterval(() => {
            setPhase(getTimePhase());
        }, 60_000);
        return () => clearInterval(interval);
    }, []);

    const [currentDateString, setCurrentDateString] = useState(() => new Date().toDateString());
    const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
    const [isHovered, setIsHovered] = useState(false);

    const quote = useMemo(() => {
        return getQuoteForDay(phase, currentDateString);
    }, [phase, currentDateString]);

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        setMousePos({ x, y });
    };

    // Periodic check to trigger a refresh if the date changes
    useEffect(() => {
        const interval = setInterval(() => {
            const todayStr = new Date().toDateString();
            if (todayStr !== currentDateString) {
                setCurrentDateString(todayStr);
            }
        }, 30000);
        return () => clearInterval(interval);
    }, [currentDateString]);

    // 2. Fetch AI Greeting on load or when day changes
    useEffect(() => {
        const fetchGreeting = async () => {
            const cacheKey = `ai_greeting_${user?.id}_${currentDateString}_${phase}`;
            const cachedGreeting = sessionStorage.getItem(cacheKey);

            if (cachedGreeting) {
                setAiGreeting(cachedGreeting);
                setIsLoading(false);
                return;
            }

            setIsLoading(true);
            try {
                const data = await aiService.getAIGreeting(phase);
                if (data && data.greeting) {
                    setAiGreeting(data.greeting);
                    sessionStorage.setItem(cacheKey, data.greeting);
                } else {
                    setAiGreeting("Focus on completing your highest-priority tasks today, review pending approvals, and ensure all critical activities are up to date.");
                }
            } catch (err) {
                console.warn('Failed to load dynamic AI greeting:', err);
                setAiGreeting("Focus on completing your highest-priority tasks today, review pending approvals, and ensure all critical activities are up to date.");
            } finally {
                setIsLoading(false);
            }
        };

        if (user) {
            fetchGreeting();
        }
    }, [user, currentDateString, phase]);

    // 3. Format Date details
    const formattedDate = useMemo(() => {
        const options: Intl.DateTimeFormatOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        return new Date().toLocaleDateString(undefined, options);
    }, []);

    const cfg = PHASE_CONFIG[phase];
    const isEvening = phase === 'evening';
    // Only apply dark mode logic after theme is mounted to avoid hydration mismatch
    const dark = themeMounted && isDarkMode;

    const cardBg = dark ? cfg.darkBg : cfg.bg;
    const cardBorder = dark ? cfg.darkBorder : cfg.border;
    const badgeBg = dark ? cfg.darkBadgeBg : cfg.badgeBg;
    const badgeText = dark ? cfg.darkBadgeText : cfg.badgeText;

    return (
        <>
            {/* Keyframe CSS injected once */}
            <style>{`
                @keyframes cosmosPulse {
                    0%   { opacity: 0.18; transform: scale(0.85); }
                    100% { opacity: 1;    transform: scale(1.15); }
                }
                @keyframes shootingStar {
                    0%   { opacity: 0; transform: translateX(-30px) rotate(-20deg); }
                    15%  { opacity: 0.7; }
                    40%  { opacity: 0; transform: translateX(80px) rotate(-20deg); }
                    100% { opacity: 0; transform: translateX(80px) rotate(-20deg); }
                }
                @keyframes floatGlow {
                    0%, 100% { transform: translate(0, 0) scale(1); }
                    50%       { transform: translate(12px, -10px) scale(1.08); }
                }
                @keyframes sunPulse {
                    0%   { transform: scale(0.95); opacity: 0.75; }
                    100% { transform: scale(1.05); opacity: 0.95; }
                }
                @keyframes sunDustFloat {
                    0%, 100% { transform: translate(0, 0) scale(0.8); opacity: 0.2; }
                    50%       { transform: translate(-30px, -20px) scale(1.25); opacity: 0.65; }
                }
                @keyframes flyAcross {
                    0% { transform: translateX(-5vw) translateY(5px); opacity: 0; }
                    10% { opacity: 0.95; }
                    90% { opacity: 0.95; }
                    100% { transform: translateX(105vw) translateY(-15px); opacity: 0; }
                }
                @keyframes birdFlap {
                    0% { transform: scaleY(0.25); }
                    100% { transform: scaleY(1.05); }
                }
            `}</style>

            <div
                onMouseMove={handleMouseMove}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => {
                    setIsHovered(false);
                    setMousePos({ x: 0, y: 0 });
                }}
                className="relative overflow-hidden rounded-3xl border backdrop-blur-xl shadow-xl dark:shadow-2xl dark:shadow-black/30 p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 transition-all duration-700"
                style={{
                    backgroundImage: cardBg,
                    borderColor: cardBorder,
                    // Give the dark card a proper dark base so gradient overlays look great
                    backgroundColor: dark ? 'rgba(15, 15, 25, 0.75)' : 'rgba(255, 255, 255, 0.72)',
                }}
            >
                {/* Evening: cosmos star overlay */}
                {isEvening && <CosmosStars dark={dark} brandColor={brandColor} />}

                {/* Sunshine overlay (morning & afternoon) */}
                {(phase === 'morning' || phase === 'afternoon') && (
                    <SunshineOverlay dark={dark} mousePos={mousePos} isHovered={isHovered} phase={phase} />
                )}

                {/* Dynamic floating glow blobs */}
                <div
                    className="absolute -top-20 -left-20 w-52 h-52 rounded-full blur-3xl pointer-events-none"
                    style={{
                        background: cfg.glowA,
                        animation: 'floatGlow 7s ease-in-out infinite',
                        opacity: dark ? 0.7 : 1,
                    }}
                />
                <div
                    className="absolute -bottom-16 right-8 w-40 h-40 rounded-full blur-2xl pointer-events-none"
                    style={{
                        background: cfg.glowB,
                        animation: 'floatGlow 9s 2s ease-in-out infinite',
                        opacity: dark ? 0.7 : 1,
                    }}
                />

                {/* Time-of-day badge */}
                <span
                    className="absolute top-4 right-5 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full z-10 select-none"
                    style={{ background: badgeBg, color: badgeText }}
                >
                    {cfg.badgeLabel}
                </span>

                {/* Left side: Greetings and AI Message */}
                <div className="flex-1 space-y-3 z-10">
                    <div className="flex items-center gap-2.5">
                        <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-lg"
                            style={{
                                background: `linear-gradient(to bottom right, ${brandColor}, ${brandColor}dd)`,
                                boxShadow: `0 4px 12px ${brandColor}30`
                            }}
                        >
                            <User className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-xl md:text-2xl font-black tracking-tight text-gray-900 dark:text-gray-100 transition-colors">
                                {timeGreeting}, <span className="font-extrabold" style={{ color: brandColor }}>{user?.name || 'Team Member'}!</span> 👋
                            </h2>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                Logged in as: <span className="text-gray-700 dark:text-gray-300">{user?.role || 'Employee'}</span>
                            </p>
                        </div>
                    </div>

                    <div className="pt-2 pl-0.5 flex items-start gap-2.5 max-w-2xl">
                        <div className="mt-1 flex-shrink-0">
                            <Sparkles className="w-4.5 h-4.5 animate-pulse" style={{ color: brandColor }} />
                        </div>
                        <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 dark:text-gray-500">
                                {phase === 'evening' ? 'Evening Reflection' : 'Daily Inspiration'}
                            </p>
                            <p className="text-xs md:text-sm leading-relaxed font-medium text-gray-600 dark:text-gray-300 transition-colors italic">
                                "{quote}"
                            </p>
                        </div>
                    </div>
                </div>

                {/* Right side: Calendar Quick card */}
                <div
                    className="w-full md:w-auto flex-shrink-0 p-5 rounded-2xl border flex items-center gap-4 z-10 transition-all duration-300"
                    style={{
                        backgroundImage: dark ? cfg.darkCalendarBg : cfg.calendarBg,
                        borderColor: dark ? cfg.darkCalendarBorder : cfg.calendarBorder,
                        backgroundColor: dark ? 'rgba(20, 20, 35, 0.60)' : 'rgba(255,255,255,0.50)',
                    }}
                >
                    <div className="p-3 rounded-xl shadow-sm border flex items-center justify-center bg-white/80 dark:bg-gray-900/70 border-gray-100 dark:border-gray-700/60 text-gray-700 dark:text-gray-300">
                        <Calendar className="w-5 h-5" style={{ color: brandColor }} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-gray-400 dark:text-gray-500">Workspace Date</p>
                        <p className="text-xs md:text-sm font-bold text-gray-800 dark:text-gray-200">{formattedDate}</p>
                        <p className="text-[10px] font-medium text-gray-500 dark:text-gray-400">Standard Shift: 9:00 AM – 6:00 PM</p>
                    </div>
                </div>
            </div>
        </>
    );
}

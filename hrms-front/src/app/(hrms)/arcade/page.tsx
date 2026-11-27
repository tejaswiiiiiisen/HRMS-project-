'use client';

import React, { useState } from 'react';
import {
    Gamepad2, Trophy, Award, Flame, CheckCircle2, Play, Sparkles,
    Star, ArrowRight, Zap, RefreshCw, Shield, Layers, HelpCircle
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import { playSound } from '@/utils/sound';

interface Challenge {
    id: string;
    title: string;
    description: string;
    category: string;
    points: number;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    completed: boolean;
    badgeName: string;
    questions: {
        question: string;
        options: string[];
        correctIndex: number;
    }[];
}

const INITIAL_CHALLENGES: Challenge[] = [
    {
        id: 'c1',
        title: 'Google Cloud & Security Fundamentals',
        description: 'Explore cloud architecture, IAM roles, and cloud security best practices.',
        category: 'Google Cloud',
        points: 250,
        difficulty: 'Easy',
        completed: false,
        badgeName: 'Cloud Explorer',
        questions: [
            {
                question: 'Which Google Cloud service provides serverless container execution?',
                options: ['Google Compute Engine', 'Cloud Run', 'Cloud Storage', 'BigQuery'],
                correctIndex: 1
            },
            {
                question: 'What is the principal of Least Privilege in IAM?',
                options: ['Grant all admin permissions', 'Grant minimum required permissions only', 'Disable all access', 'Use public access for all resources'],
                correctIndex: 1
            }
        ]
    },
    {
        id: 'c2',
        title: 'DevOps & CI/CD Pipeline Quest',
        description: 'Master automated building, testing, and multi-cloud deployment strategies.',
        category: 'DevOps',
        points: 400,
        difficulty: 'Medium',
        completed: false,
        badgeName: 'DevOps Knight',
        questions: [
            {
                question: 'What does CI/CD stand for in modern software engineering?',
                options: ['Continuous Integration / Continuous Deployment', 'Code Integration / Code Design', 'Cloud Infrastructure / Cloud Data', 'Central Index / Core Database'],
                correctIndex: 0
            }
        ]
    },
    {
        id: 'c3',
        title: 'AI & Generative LLM Mastery',
        description: 'Understand prompt engineering, RAG architecture, and fine-tuning AI agents.',
        category: 'Artificial Intelligence',
        points: 600,
        difficulty: 'Hard',
        completed: false,
        badgeName: 'AI Mastermind',
        questions: [
            {
                question: 'What does RAG stand for in Generative AI architectures?',
                options: ['Random Access Generation', 'Retrieval-Augmented Generation', 'Rapid Automated Guidance', 'Refactored Agent Graphics'],
                correctIndex: 1
            }
        ]
    }
];

const LEADERBOARD_USERS = [
    { rank: 1, name: 'Alex Rivers', title: 'Senior Cloud Architect', points: 2450, badges: 8, avatar: 'AR' },
    { rank: 2, name: 'Sophia Chen', title: 'DevOps Lead', points: 2100, badges: 6, avatar: 'SC' },
    { rank: 3, name: 'Donald Bernhard', title: 'HR Manager', points: 1850, badges: 5, avatar: 'DB' },
    { rank: 4, name: 'Tejaswi Sen', title: 'Full Stack Engineer', points: 1450, badges: 4, avatar: 'TS' }
];

export default function ArcadeAdventurePage() {
    const [challenges, setChallenges] = useState<Challenge[]>(INITIAL_CHALLENGES);
    const [activeChallenge, setActiveChallenge] = useState<Challenge | null>(null);
    const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
    const [selectedOption, setSelectedOption] = useState<number | null>(null);
    const [userPoints, setUserPoints] = useState(1450);
    const [userLevel, setUserLevel] = useState(4);
    const [earnedBadges, setEarnedBadges] = useState<string[]>(['Google Skills Arcade Jul 2026', 'Cloud Pioneer']);

    const handleStartChallenge = (challenge: Challenge) => {
        playSound.click();
        setActiveChallenge(challenge);
        setCurrentQuestionIdx(0);
        setSelectedOption(null);
    };

    const handleSelectOption = (index: number) => {
        playSound.click();
        setSelectedOption(index);
    };

    const handleSubmitAnswer = () => {
        if (!activeChallenge || selectedOption === null) return;

        const currentQ = activeChallenge.questions[currentQuestionIdx];
        if (selectedOption === currentQ.correctIndex) {
            playSound.toggle();
            toast.success('Correct Answer! +50 PTS');

            if (currentQuestionIdx + 1 < activeChallenge.questions.length) {
                setCurrentQuestionIdx(prev => prev + 1);
                setSelectedOption(null);
            } else {
                // Challenge completed!
                toast.success(`🎉 Challenge Completed! Awarded +${activeChallenge.points} PTS and '${activeChallenge.badgeName}' Badge!`);
                setUserPoints(prev => prev + activeChallenge.points);
                setEarnedBadges(prev => [...prev, activeChallenge.badgeName]);
                setChallenges(prev => prev.map(c => c.id === activeChallenge.id ? { ...c, completed: true } : c));
                setActiveChallenge(null);
            }
        } else {
            toast.error('Incorrect option. Try again!');
        }
    };

    return (
        <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-8 animate-in fade-in duration-300">
            {/* Header Title Section */}
            <div className="text-center space-y-3 py-6 bg-gradient-to-r from-gray-900 via-gray-950 to-gray-900 rounded-3xl border border-gray-800 p-8 shadow-2xl relative overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-yellow-500/10 via-transparent to-transparent pointer-events-none" />

                {/* Pixel Arcade Title */}
                <div className="inline-flex items-center gap-3 px-4 py-1.5 rounded-full bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 text-xs font-bold uppercase tracking-widest shadow-sm">
                    <Sparkles size={14} className="animate-spin text-yellow-400" />
                    Interactive Skill Challenge
                </div>

                <h1 className="text-3xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 via-amber-300 to-yellow-500 tracking-wider font-mono">
                    Arcade Adventure
                </h1>
                <p className="text-gray-300 font-semibold text-base sm:text-lg tracking-wide">
                    Play. Explore. Learn.
                </p>

                {/* Stat Bar */}
                <div className="pt-4 flex flex-wrap items-center justify-center gap-6 text-sm font-bold">
                    <div className="flex items-center gap-2 bg-gray-800/80 border border-gray-700 px-4 py-2 rounded-xl text-yellow-400">
                        <Zap size={18} className="fill-yellow-400" />
                        <span>{userPoints} PTS</span>
                    </div>
                    <div className="flex items-center gap-2 bg-gray-800/80 border border-gray-700 px-4 py-2 rounded-xl text-emerald-400">
                        <Trophy size={18} />
                        <span>Level {userLevel} Explorer</span>
                    </div>
                    <div className="flex items-center gap-2 bg-gray-800/80 border border-gray-700 px-4 py-2 rounded-xl text-orange-400">
                        <Flame size={18} className="fill-orange-400" />
                        <span>7 Day Streak</span>
                    </div>
                </div>
            </div>

            {/* Badge Showcase Card (Google Skills ARCADE ADVENTURE) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-1 border-gray-800 bg-gray-900 text-white shadow-xl overflow-hidden relative group">
                    <CardHeader className="border-b border-gray-800 pb-3">
                        <CardTitle className="text-sm font-bold text-gray-300 uppercase tracking-wider flex items-center gap-2">
                            <Award className="text-yellow-400" size={18} />
                            Featured Arcade Badge
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6 flex flex-col items-center justify-center text-center space-y-4">
                        {/* Google Skills ARCADE ADVENTURE Badge Graphic */}
                        <div className="w-56 h-64 rounded-3xl bg-black border-2 border-yellow-500/40 p-4 flex flex-col items-center justify-between relative shadow-2xl transition-all duration-300 group-hover:scale-105 group-hover:border-yellow-400 group-hover:shadow-yellow-500/20">
                            {/* Header */}
                            <div className="w-full flex items-center justify-between text-[11px] font-extrabold text-gray-300">
                                <span>Google Cloud</span>
                                <span className="text-blue-400 font-mono text-sm">+</span>
                            </div>

                            {/* Pixel Icons */}
                            <div className="flex items-center justify-around w-full">
                                <span className="text-2xl animate-bounce">⚽</span>
                                <span className="text-2xl animate-bounce delay-100">⚽</span>
                            </div>

                            {/* Google Skills ARCADE Title */}
                            <div className="space-y-1">
                                <p className="text-[11px] font-bold text-blue-400 tracking-wider">Google Skills</p>
                                <h3 className="text-xl font-black text-yellow-400 tracking-wider font-mono">
                                    ARCADE
                                </h3>
                                <h4 className="text-xs font-bold text-white tracking-widest font-mono">
                                    ADVENTURE
                                </h4>
                                <p className="text-[10px] font-bold text-blue-400 mt-1">JUL 2026</p>
                            </div>

                            {/* Decorative pixel elements */}
                            <div className="w-full flex justify-between items-center text-[10px] text-gray-500 font-mono">
                                <span className="text-emerald-400">+</span>
                                <span className="text-yellow-400">.</span>
                            </div>
                        </div>

                        <p className="text-xs text-gray-400">
                            Earn official Google Cloud Skill Badges by completing hands-on Arcade Adventure challenges.
                        </p>
                    </CardContent>
                </Card>

                {/* Challenges & Quiz Game Container */}
                <Card className="lg:col-span-2 border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm transition-colors">
                    <CardHeader className="border-b border-gray-100 dark:border-gray-800">
                        <CardTitle className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                            <Gamepad2 className="text-[#6D5DFD]" size={20} />
                            {activeChallenge ? `Active Quest: ${activeChallenge.title}` : 'Arcade Learning Quests'}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-6">
                        {activeChallenge ? (
                            /* Interactive Quiz Game Mode */
                            <div className="space-y-6 animate-in fade-in duration-200">
                                <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3 text-xs font-semibold text-gray-500">
                                    <span>Question {currentQuestionIdx + 1} of {activeChallenge.questions.length}</span>
                                    <span className="text-yellow-500 font-bold">+{activeChallenge.points} PTS Award</span>
                                </div>

                                <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">
                                    {activeChallenge.questions[currentQuestionIdx].question}
                                </h3>

                                <div className="space-y-3">
                                    {activeChallenge.questions[currentQuestionIdx].options.map((opt, idx) => {
                                        const isSelected = selectedOption === idx;
                                        return (
                                            <div
                                                key={idx}
                                                onClick={() => handleSelectOption(idx)}
                                                className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between text-xs font-semibold ${
                                                    isSelected
                                                        ? 'bg-blue-50 dark:bg-blue-950/60 border-[#6D5DFD] text-[#6D5DFD] dark:text-[#8B7BFF] shadow-sm'
                                                        : 'border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/50'
                                                }`}
                                            >
                                                <span>{opt}</span>
                                                <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                                                    isSelected ? 'border-[#6D5DFD] bg-[#6D5DFD] text-white' : 'border-gray-300 dark:border-gray-700'
                                                }`}>
                                                    {isSelected && <CheckCircle2 size={12} />}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="flex items-center justify-between pt-4 border-t border-gray-100 dark:border-gray-800">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setActiveChallenge(null)}
                                        className="text-xs"
                                    >
                                        Cancel Quest
                                    </Button>
                                    <Button
                                        onClick={handleSubmitAnswer}
                                        disabled={selectedOption === null}
                                        className="bg-[#6D5DFD] hover:bg-[#5b4eed] text-white text-xs h-9 px-5 font-bold shadow-md"
                                    >
                                        Submit Answer <ArrowRight size={14} className="ml-1" />
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            /* Quest List View */
                            <div className="space-y-4">
                                {challenges.map((challenge) => (
                                    <div
                                        key={challenge.id}
                                        className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                                            challenge.completed
                                                ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40'
                                                : 'bg-gray-50/50 dark:bg-gray-950/40 border-gray-200 dark:border-gray-800 hover:border-blue-300 dark:hover:border-blue-900/50'
                                        }`}
                                    >
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                                                    {challenge.category}
                                                </span>
                                                <span className="text-xs font-bold text-yellow-600 dark:text-yellow-400">
                                                    +{challenge.points} PTS
                                                </span>
                                            </div>
                                            <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                                {challenge.title}
                                            </h4>
                                            <p className="text-xs text-gray-500 dark:text-gray-400">
                                                {challenge.description}
                                            </p>
                                        </div>

                                        <div className="shrink-0">
                                            {challenge.completed ? (
                                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950 px-3 py-1.5 rounded-xl">
                                                    <CheckCircle2 size={14} /> Completed
                                                </span>
                                            ) : (
                                                <Button
                                                    size="sm"
                                                    onClick={() => handleStartChallenge(challenge)}
                                                    className="bg-[#6D5DFD] hover:bg-[#5b4eed] text-white text-xs h-9 px-4 font-bold shadow-sm gap-1.5"
                                                >
                                                    <Play size={14} className="fill-white" /> Start Quest
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Leaderboard Section */}
            <Card className="border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm transition-colors">
                <CardHeader className="border-b border-gray-100 dark:border-gray-800">
                    <CardTitle className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                        <Trophy className="text-yellow-500" size={20} />
                        Organization Arcade Leaderboard
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {LEADERBOARD_USERS.map((user) => (
                            <div
                                key={user.rank}
                                className="p-4 rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-950/40 flex items-center justify-between shadow-sm"
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs ${
                                        user.rank === 1 ? 'bg-yellow-400 text-black shadow-md' :
                                        user.rank === 2 ? 'bg-gray-300 text-black' :
                                        user.rank === 3 ? 'bg-amber-600 text-white' :
                                        'bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                                    }`}>
                                        #{user.rank}
                                    </div>
                                    <div>
                                        <h4 className="text-xs font-bold text-gray-900 dark:text-gray-100">{user.name}</h4>
                                        <p className="text-[11px] text-gray-500 dark:text-gray-400">{user.title}</p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-black text-yellow-600 dark:text-yellow-400">{user.points} PTS</p>
                                    <p className="text-[10px] text-gray-400 font-semibold">{user.badges} Badges</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

// src/app/(hrms)/recruitment/applicants/[id]/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useParams, useRouter } from "next/navigation";
import { useAppSelector } from "@/store/hooks";
import { useApplicantById, useUpdateApplicantStatus, useRescreenApplicant } from "@/hooks/api/useRecruitment";
import { 
    ArrowLeft, Briefcase, Calendar, FileText, Mail, Phone, MapPin, 
    GraduationCap, Building, Coins, Clock, ExternalLink, ChevronRight, 
    RefreshCw, ChevronDown, CheckCircle2, AlertCircle, X 
} from "lucide-react";
import { FaGithub, FaLinkedin } from "react-icons/fa";
import Link from "next/link";
import { cn } from "@/utils/cn";
import { toast } from "sonner";

const renderFormattedSummary = (text: string) => {
    if (!text) return null;
    const lines = text.split('\n');
    return (
        <div className="space-y-4">
            {lines.map((line, idx) => {
                const leadingSpaces = line.match(/^\s*/)?.[0].length || 0;
                const isNested = leadingSpaces > 2;
                const trimmed = line.trim();
                if (!trimmed) return null;
                
                const headerMatch = trimmed.match(/^[-*]?\s*\*\*(.*?)\*\*:(.*)$/) || trimmed.match(/^\*\*([^*]+)\*\*:(.*)$/);
                
                if (headerMatch) {
                    const title = headerMatch[1].trim();
                    const content = headerMatch[2].trim();
                    return (
                        <div key={idx} className="space-y-1.5 mt-4 first:mt-0">
                            <h5 className="text-[11px] font-extrabold text-primary dark:text-indigo-400 uppercase tracking-wider block border-l-2 border-primary dark:border-indigo-400 pl-2">
                                {title}
                            </h5>
                            {content && (
                                <p className="text-xs text-gray-755 dark:text-gray-300 font-semibold leading-relaxed pl-2 text-justify">
                                    {content}
                                </p>
                            )}
                        </div>
                    );
                }
                
                if (trimmed.startsWith('-') || trimmed.startsWith('*')) {
                    const content = trimmed.substring(1).trim();
                    const boldMatch = content.match(/^\*\*(.*?)\*\*(.*)/);
                    const paddingClass = isNested ? "pl-8" : "pl-3";
                    if (boldMatch) {
                        return (
                            <div key={idx} className={cn("flex items-start gap-2", paddingClass)}>
                                <span className="w-1.5 h-1.5 rounded-full bg-primary dark:bg-indigo-400 shrink-0 mt-1.5" />
                                <span className="text-xs text-gray-700 dark:text-gray-300 font-semibold leading-relaxed text-justify">
                                    <strong className="text-gray-900 dark:text-white font-bold">{boldMatch[1]}</strong>{boldMatch[2]}
                                </span>
                            </div>
                        );
                    }
                    return (
                        <div key={idx} className={cn("flex items-start gap-2", paddingClass)}>
                            <span className="w-1.5 h-1.5 rounded-full bg-primary dark:bg-indigo-400 shrink-0 mt-1.5" />
                            <span className="text-xs text-gray-700 dark:text-gray-300 font-semibold leading-relaxed text-justify">
                                {content}
                            </span>
                        </div>
                    );
                }
                
                return (
                    <p key={idx} className="text-xs text-gray-700 dark:text-gray-300 font-semibold leading-relaxed text-justify">
                        {trimmed}
                    </p>
                );
            })}
        </div>
    );
};

export default function ApplicantDetailPage() {
    const router = useRouter();
    const params = useParams();
    const id = params.id as string;

    const [openDropdown, setOpenDropdown] = useState(false);
    const [showAtsSummaryModal, setShowAtsSummaryModal] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        return () => setMounted(false);
    }, []);

    // 1. Strict RBAC Enforcement
    const { user, isAuthenticated } = useAppSelector((state) => state.auth);
    const role = user?.role?.toLowerCase() || "employee";
    const isAdminOrHR = role === "admin" || role === "hr" || role === "superadmin";

    useEffect(() => {
        if (isAuthenticated && !isAdminOrHR) {
            router.replace("/profile");
        }
    }, [isAuthenticated, isAdminOrHR, router]);

    // 2. Fetch Single Applicant Data
    const { data: applicant, isLoading, error } = useApplicantById(id);
    const updateStatusMutation = useUpdateApplicantStatus();
    const rescreenMutation = useRescreenApplicant();

    if (!isAuthenticated || !isAdminOrHR) return null;

    if (isLoading) {
        return (
            <div className="min-h-[calc(100vh-4rem)] bg-gray-50/50 dark:bg-[#0a0a0a] flex items-center justify-center">
                <div className="w-8 h-8 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
            </div>
        );
    }

    if (error || !applicant) {
        return (
            <div className="min-h-[calc(100vh-4rem)] bg-gray-50/50 dark:bg-[#0a0a0a] flex flex-col items-center justify-center text-center p-6">
                <AlertCircle className="w-12 h-12 text-red-500 mb-4 animate-pulse" />
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Applicant Not Found</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-2 max-w-sm">
                    The requested applicant record does not exist or you do not have permission to view it.
                </p>
                <Link 
                    href="/recruitment?tab=applicants"
                    className="mt-6 px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-md shadow-primary/20 hover:bg-primary-hover transition-all"
                >
                    Back to Recruitment
                </Link>
            </div>
        );
    }

    const isAtsUnavailable = !applicant.atsScore && (!applicant.atsSummary || applicant.atsSummary.toLowerCase().includes('unavailable') || applicant.atsSummary.toLowerCase().includes('in progress'));

    const handleUpdateStatus = (newStatus: typeof applicant.status) => {
        updateStatusMutation.mutate(
            { id: applicant.id || applicant._id || '', status: newStatus },
            {
                onSuccess: () => {
                    toast.success(`Status updated to ${newStatus}`);
                    setOpenDropdown(false);
                },
                onError: () => {
                    toast.error("Failed to update status.");
                }
            }
        );
    };

    const handleRescreenAts = () => {
        rescreenMutation.mutate(applicant.id || applicant._id || '', {
            onSuccess: (updated) => {
                toast.success(`ATS screening completed! Score: ${updated.atsScore}`);
            },
            onError: () => {
                toast.error("ATS screening failed. The AI service may be temporarily unavailable.");
            }
        });
    };

    const handleDownloadFile = (base64OrPath: string | undefined, fileName: string) => {
        if (!base64OrPath) {
            toast.error("File content not found.");
            return;
        }
        try {
            const link = document.createElement("a");
            let downloadUrl = base64OrPath;
            if (!base64OrPath.startsWith("data:")) {
                const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
                const originUrl = apiUrl.replace(/\/api$/, '');
                const cleanPath = base64OrPath.startsWith('/') ? base64OrPath : '/' + base64OrPath;
                downloadUrl = originUrl + cleanPath;
            }
            link.href = downloadUrl;
            link.download = fileName;
            link.target = "_blank";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast.success(`Downloading ${fileName}...`);
        } catch (e) {
            console.error("Failed to download file:", e);
            toast.error("Failed to download file.");
        }
    };

    return (
        <div className="min-h-[calc(100vh-4rem)] bg-gray-50/50 dark:bg-[#0a0a0a] text-gray-900 dark:text-gray-100 p-6 lg:p-8 transition-colors duration-300">
            <div className="max-w-6xl mx-auto space-y-6">
                {/* Back Button & Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <Link 
                            href="/recruitment?tab=applicants"
                            className="p-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-all text-gray-555 dark:text-gray-400"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                        <div>
                            <span className="text-[10px] font-extrabold text-primary dark:text-indigo-400 uppercase tracking-widest block mb-0.5">Applicant Profile</span>
                            <h2 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">{applicant.candidateName}</h2>
                        </div>
                    </div>

                    {/* Dynamic Status Dropdown */}
                    <div className="relative self-start sm:self-center">
                        <button 
                            onClick={() => setOpenDropdown(!openDropdown)}
                            className={cn(
                                "inline-flex items-center px-4 py-2 rounded-xl text-xs font-extrabold border transition-all shadow-sm gap-2 active:scale-95",
                                applicant.status === "Applied" && "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20",
                                applicant.status === "Shortlisted" && "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/10 dark:text-purple-400 dark:border-purple-500/20",
                                applicant.status === "Interview" && "bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-500/10 dark:text-yellow-400 dark:border-yellow-500/20",
                                applicant.status === "Selected" && "bg-green-50 text-green-700 border-green-200 dark:bg-green-500/10 dark:text-green-400 dark:border-green-500/20",
                                applicant.status === "Rejected" && "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400 dark:border-red-500/20"
                            )}
                        >
                            <span className={cn(
                                "w-2 h-2 rounded-full",
                                applicant.status === "Applied" && "bg-blue-500",
                                applicant.status === "Shortlisted" && "bg-purple-500",
                                applicant.status === "Interview" && "bg-yellow-500",
                                applicant.status === "Selected" && "bg-green-500",
                                applicant.status === "Rejected" && "bg-red-500"
                            )} />
                            {applicant.status}
                            <ChevronDown className="w-4 h-4 opacity-60" />
                        </button>
                        
                        {openDropdown && (
                            <div className="absolute right-0 mt-1.5 w-40 bg-white dark:bg-[#12141c] border border-gray-200 dark:border-gray-800 rounded-xl shadow-xl z-50 py-1 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
                                {(['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected'] as const).map((status) => (
                                    <button
                                        key={status}
                                        onClick={() => handleUpdateStatus(status)}
                                        className={cn(
                                            "w-full text-left px-4 py-2.5 text-xs font-semibold transition-all flex items-center gap-2 hover:bg-gray-50 dark:hover:bg-gray-805 text-gray-700 dark:text-gray-300",
                                            applicant.status === status && "bg-gray-55 dark:bg-gray-700 text-primary dark:text-white"
                                        )}
                                    >
                                        <span className={cn(
                                            "w-2 h-2 rounded-full",
                                            status === "Applied" && "bg-blue-500",
                                            status === "Shortlisted" && "bg-purple-500",
                                            status === "Interview" && "bg-yellow-500",
                                            status === "Selected" && "bg-green-500",
                                            status === "Rejected" && "bg-red-500"
                                        )} />
                                        {status}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Subtitle */}
                <div className="p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300 shadow-sm">
                    <Briefcase className="w-4 h-4 text-gray-400 shrink-0" />
                    <span>Applied for <strong className="text-gray-905 dark:text-white font-bold">{applicant.jobTitle}</strong></span>
                </div>

                {/* Split Content */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left 2 Columns */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Profile Details Grid */}
                        <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-4 shadow-sm">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555">Professional Profile</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="flex items-center gap-3.5 p-3.5 bg-gray-50/50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800/80 hover:shadow-sm hover:border-primary/20 dark:hover:border-primary/30 transition-all">
                                    <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                                        <MapPin className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-extrabold text-gray-400 dark:text-gray-555 block uppercase tracking-wider">Current Location</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">{applicant.currentLocation || "N/A"}</span>
                                    </div>
                                </div>
                                
                                <div className="flex items-center gap-3.5 p-3.5 bg-gray-50/50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800/80 hover:shadow-sm hover:border-primary/20 dark:hover:border-primary/30 transition-all">
                                    <div className="w-9 h-9 rounded-lg bg-purple-50 dark:bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
                                        <GraduationCap className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-extrabold text-gray-400 dark:text-gray-555 block uppercase tracking-wider">Qualification</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">{applicant.highestQualification || "N/A"}</span>
                                    </div>
                                </div>
                                
                                <div className="flex items-center gap-3.5 p-3.5 bg-gray-50/50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800/80 hover:shadow-sm hover:border-primary/20 dark:hover:border-primary/30 transition-all">
                                    <div className="w-9 h-9 rounded-lg bg-orange-55 dark:bg-orange-500/10 flex items-center justify-center text-orange-600 dark:text-orange-400 shrink-0">
                                        <Briefcase className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-extrabold text-gray-400 dark:text-gray-555 block uppercase tracking-wider">Experience</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                                            {applicant.yearsOfExperience === 0 ? "Fresher (0 Years)" : `${applicant.yearsOfExperience} Years`}
                                        </span>
                                    </div>
                                </div>
                                
                                <div className="flex items-center gap-3.5 p-3.5 bg-gray-50/50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800/80 hover:shadow-sm hover:border-primary/20 dark:hover:border-primary/30 transition-all">
                                    <div className="w-9 h-9 rounded-lg bg-green-50 dark:bg-green-500/10 flex items-center justify-center text-green-600 dark:text-green-400 shrink-0">
                                        <Calendar className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[10px] font-extrabold text-gray-400 dark:text-gray-555 block uppercase tracking-wider">Available Start Date</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                                            {applicant.availableStartDate ? new Date(applicant.availableStartDate).toLocaleDateString("en-US", {
                                                year: "numeric",
                                                month: "short",
                                                day: "numeric"
                                            }) : "N/A"}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Documents Section */}
                        <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-4 shadow-sm">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-550">Candidate Documents</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="bg-gray-50/50 dark:bg-gray-900/50 border border-gray-150 dark:border-gray-800 p-4 rounded-xl flex items-center justify-between shadow-sm hover:shadow-md transition-shadow">
                                    <div className="flex items-center gap-3 truncate pr-2">
                                        <div className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-500/10 flex items-center justify-center text-red-500 shrink-0">
                                            <FileText className="w-5 h-5" />
                                        </div>
                                        <div className="truncate">
                                            <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555 block">Candidate Resume</span>
                                            <span className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate block">{applicant.resumeName}</span>
                                        </div>
                                    </div>
                                    <button 
                                        onClick={() => handleDownloadFile(applicant.resumeData, applicant.resumeName)} 
                                        className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-primary hover:bg-primary-hover rounded-xl shadow-md shadow-primary/20 transition-all shrink-0 active:scale-95"
                                    >
                                        Download
                                    </button>
                                </div>

                                {applicant.coverLetterName ? (
                                    <div className="bg-gray-50/50 dark:bg-gray-900/50 border border-gray-150 dark:border-gray-800 p-4 rounded-xl flex items-center justify-between shadow-sm hover:shadow-md transition-shadow">
                                        <div className="flex items-center gap-3 truncate pr-2">
                                            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                                                <FileText className="w-5 h-5" />
                                            </div>
                                            <div className="truncate">
                                                <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555 block">Cover Letter File</span>
                                                <span className="text-xs font-bold text-gray-800 dark:text-gray-200 truncate block">{applicant.coverLetterName}</span>
                                            </div>
                                        </div>
                                        <button 
                                            onClick={() => handleDownloadFile(applicant.coverLetterData, applicant.coverLetterName!)} 
                                            className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-primary hover:bg-primary-hover rounded-xl shadow-md shadow-primary/20 transition-all shrink-0 active:scale-95"
                                        >
                                            Download
                                        </button>
                                    </div>
                                ) : (
                                    <div className="border border-dashed border-gray-200 dark:border-gray-800 p-4 rounded-xl flex items-center justify-center text-gray-400 dark:text-gray-400 text-xs italic bg-gray-50/50 dark:bg-gray-900/40">
                                        No cover letter file uploaded
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Screening Questions Section */}
                        <div className="bg-white dark:bg-gray-900 p-6 rounded-2xl border border-gray-200 dark:border-gray-800 space-y-4 shadow-sm">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-550">Screening Questions & Answers</h4>
                            {!applicant.screeningAnswers || applicant.screeningAnswers.length === 0 ? (
                                <p className="text-xs text-gray-400 dark:text-gray-555 italic p-6 bg-gray-50/50 dark:bg-gray-900/50 rounded-xl text-center border border-dashed border-gray-200 dark:border-gray-800">
                                    No screening questions were set for this position or answered by candidate.
                                </p>
                            ) : (
                                <div className="space-y-4">
                                    {applicant.screeningAnswers.map((ans, idx) => (
                                        <div key={ans.questionId || idx} className="p-5 bg-gray-50/30 dark:bg-gray-900/30 border border-gray-200 dark:border-gray-805 rounded-xl space-y-3 shadow-sm hover:shadow-md transition-all">
                                            <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-805 pb-2">
                                                <span className="text-[10px] font-extrabold px-2.5 py-1 bg-primary/10 text-primary rounded-lg uppercase tracking-wider">Question {idx + 1}</span>
                                                {!ans.answer && <span className="text-[9px] font-bold text-red-500 uppercase tracking-wide">Unanswered</span>}
                                            </div>
                                            <p className="text-sm font-bold text-gray-850 dark:text-gray-100 leading-snug">{ans.questionText}</p>
                                            <div className="bg-gray-55 dark:bg-gray-950 p-4 rounded-xl border border-gray-100 dark:border-gray-800/80 shadow-inner mt-2">
                                                <span className="text-[9px] font-extrabold uppercase tracking-wider text-gray-455 dark:text-gray-555 block mb-1.5">Candidate's Response:</span>
                                                <p className="text-xs text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed font-semibold">
                                                    {ans.answer || <span className="italic text-gray-450">Not answered by candidate.</span>}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Column */}
                    <div className="space-y-6">
                        {/* ATS Match Score */}
                        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-4">
                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-550">ATS Evaluation</h4>
                                <span className={cn(
                                    "inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider",
                                    (applicant.atsScore || 0) >= 80 ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400" :
                                    (applicant.atsScore || 0) >= 50 ? "bg-yellow-50 text-yellow-755 dark:bg-yellow-500/10 dark:text-yellow-450" :
                                    "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                                )}>
                                    {(applicant.atsScore || 0) >= 80 ? "High Match" :
                                     (applicant.atsScore || 0) >= 50 ? "Medium Match" : "Low Match"}
                                </span>
                            </div>
                            
                            <div className="flex items-center gap-4">
                                <div className="relative shrink-0 flex items-center justify-center">
                                    <div className="w-16 h-16 rounded-full border-4 border-gray-100 dark:border-gray-800 flex items-center justify-center ring-4 ring-primary/5">
                                        <span className="text-lg font-black text-gray-900 dark:text-white">
                                            {applicant.atsScore !== undefined ? applicant.atsScore : 0}
                                        </span>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-xs text-gray-550 dark:text-gray-400 block font-semibold">Match Score</span>
                                    <span className="text-[10px] text-gray-400 dark:text-gray-555 block font-medium">AI Suitability Screening</span>
                                </div>
                            </div>

                            {applicant.atsSummary && !isAtsUnavailable && (
                                <button
                                    onClick={() => setShowAtsSummaryModal(true)}
                                    className="w-full py-2.5 bg-gray-55 dark:bg-gray-850 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5 shadow-sm"
                                >
                                    <FileText className="w-3.5 h-3.5" />
                                    View ATS Summary
                                </button>
                            )}

                            {isAtsUnavailable && (
                                <button
                                    onClick={handleRescreenAts}
                                    disabled={rescreenMutation.isPending || !!applicant.atsSummary?.toLowerCase().includes('in progress')}
                                    className="w-full py-2.5 bg-primary/10 hover:bg-primary/20 border border-primary/20 text-primary rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
                                >
                                    <RefreshCw className={cn("w-3.5 h-3.5", (rescreenMutation.isPending || !!applicant.atsSummary?.toLowerCase().includes('in progress')) && "animate-spin")} />
                                    {rescreenMutation.isPending || !!applicant.atsSummary?.toLowerCase().includes('in progress') 
                                        ? "Screening in progress..." 
                                        : "Retry ATS Screening"}
                                </button>
                            )}
                        </div>

                        {/* Contact Info */}
                        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555">Contact Information</h4>
                            <div className="space-y-3">
                                <div className="flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center text-primary shrink-0 mt-0.5">
                                        <Mail className="w-4 h-4" />
                                    </div>
                                    <div className="truncate">
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555 block">Email Address</span>
                                        <a href={`mailto:${applicant.email}`} className="text-xs font-bold text-primary hover:underline truncate block">{applicant.email}</a>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-green-50 dark:bg-green-500/10 flex items-center justify-center text-green-600 dark:text-green-400 shrink-0 mt-0.5">
                                        <Phone className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-550 block">Phone Number</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-250 block">{applicant.phone}</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0 mt-0.5">
                                        <Calendar className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555 block">Applied Date</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block">
                                            {applicant.appliedDate ? new Date(applicant.appliedDate).toLocaleString("en-US", {
                                                year: "numeric",
                                                month: "short",
                                                day: "numeric",
                                                hour: "2-digit",
                                                minute: "2-digit"
                                            }) : "N/A"}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* CTC Details */}
                        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555">Employment & CTC</h4>
                            <div className="space-y-3">
                                <div className="flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 flex items-center justify-center text-indigo-500 shrink-0 mt-0.5">
                                        <Building className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-450 dark:text-gray-500 block">Current Company</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block">{applicant.currentCompany || "None (Fresher)"}</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                                        <Coins className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555 block">Current CTC</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block">{applicant.currentCtc || "N/A"}</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-450 shrink-0 mt-0.5">
                                        <Coins className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555 block">Expected CTC</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block">{applicant.expectedCtc || "N/A"}</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                                        <Clock className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555 block">Notice Period</span>
                                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block">{applicant.noticePeriod || "None"}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Profiles / Links */}
                        {(applicant.portfolioUrl || applicant.gitHubProfile || applicant.linkedInProfile) && (
                            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-3">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555">Profiles & Links</h4>
                                <div className="flex flex-col gap-2">
                                    {applicant.portfolioUrl && (
                                        <a 
                                            href={applicant.portfolioUrl} 
                                            target="_blank" 
                                            rel="noreferrer"
                                            className="flex items-center justify-between px-3 py-2 bg-blue-50/50 dark:bg-blue-500/5 hover:bg-blue-100/50 dark:hover:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl text-xs font-bold transition-all border border-blue-100/50 dark:border-blue-500/10 active:scale-95"
                                        >
                                            <span className="flex items-center gap-2">
                                                <ExternalLink className="w-3.5 h-3.5" />
                                                <span>Personal Portfolio</span>
                                            </span>
                                            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                                        </a>
                                    )}
                                    {applicant.gitHubProfile && (
                                        <a 
                                            href={applicant.gitHubProfile} 
                                            target="_blank" 
                                            rel="noreferrer"
                                            className="flex items-center justify-between px-3 py-2 bg-gray-55 dark:bg-gray-850/40 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-xl text-xs font-bold transition-all border border-gray-200 dark:border-gray-750 active:scale-95"
                                        >
                                            <span className="flex items-center gap-2">
                                                <FaGithub className="w-3.5 h-3.5" />
                                                <span>GitHub Profile</span>
                                            </span>
                                            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                                        </a>
                                    )}
                                    {applicant.linkedInProfile && (
                                        <a 
                                            href={applicant.linkedInProfile} 
                                            target="_blank" 
                                            rel="noreferrer"
                                            className="flex items-center justify-between px-3 py-2 bg-indigo-50/50 dark:bg-indigo-500/5 hover:bg-indigo-100/50 dark:hover:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-bold transition-all border border-indigo-100/50 dark:border-indigo-500/10 active:scale-95"
                                        >
                                            <span className="flex items-center gap-2">
                                                <FaLinkedin className="w-3.5 h-3.5" />
                                                <span>LinkedIn Profile</span>
                                            </span>
                                            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                                        </a>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Notes */}
                        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-555">Notes & Messages</h4>
                            <div className="p-3.5 bg-indigo-50/40 dark:bg-indigo-950/10 rounded-xl border border-indigo-100/40 dark:border-indigo-900/40 text-xs italic text-gray-700 dark:text-gray-300 leading-relaxed font-semibold shadow-inner border-l-4 border-l-primary">
                                "{applicant.notes || "No notes submitted by candidate."}"
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ATS Summary Big Modal */}
            {mounted && showAtsSummaryModal && applicant.atsSummary && createPortal(
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-300" onClick={() => setShowAtsSummaryModal(false)}>
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl w-full max-w-3xl overflow-hidden flex flex-col p-6 md:p-8 animate-in zoom-in-95 max-h-[85vh] shadow-2xl transition-all duration-300" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-4 mb-4">
                            <div className="flex items-center gap-2 text-primary">
                                <FileText className="w-5 h-5" />
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white font-black">AI ATS Suitability Analysis Summary</h3>
                            </div>
                            <button onClick={() => setShowAtsSummaryModal(false)} className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-850 rounded-xl transition-all">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                            {renderFormattedSummary(applicant.atsSummary)}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}

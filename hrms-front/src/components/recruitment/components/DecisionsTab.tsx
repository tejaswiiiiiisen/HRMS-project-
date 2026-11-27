// src/components/recruitment/components/DecisionsTab.tsx
"use client";

import React, { useState, useMemo } from "react";
import ReactDOM from "react-dom";
import { useRouter } from "next/navigation";
import { 
    Search, 
    Calendar, 
    FileText, 
    UserCheck
} from "lucide-react";
import { cn } from "@/utils/cn";
import { useInterviews, useSaveHiringDecision } from "@/hooks/api/useInterview";
import { recruitmentService } from "@/services/recruitmentService";
import { toast } from "sonner";
import { Interview } from "../types";

export default function DecisionsTab() {
    const router = useRouter();
    const { data: interviewsResponse, isLoading, refetch } = useInterviews();
    const saveDecisionMutation = useSaveHiringDecision();
    
    // UI Filters
    const [searchQuery, setSearchQuery] = useState("");
    const [decisionFilter, setDecisionFilter] = useState("");
    
    // Modal states
    const [selectedInterview, setSelectedInterview] = useState<Interview | null>(null);
    const [isDecisionModalOpen, setIsDecisionModalOpen] = useState(false);
    
    // Form states
    const [decisionStatus, setDecisionStatus] = useState<'Offered' | 'Rejected' | 'Hold' | 'Offer-Accepted' | 'Offer-Declined'>('Offered');
    const [offeredSalary, setOfferedSalary] = useState("");
    const [joiningDate, setJoiningDate] = useState("");
    
    const interviewsList = useMemo(() => {
        if (!interviewsResponse?.data || !Array.isArray(interviewsResponse.data)) return [];
        // Show all completed interviews, or interviews that already have decisions
        return interviewsResponse.data.filter(iv => 
            iv.status === 'Completed' || iv.status === 'Evaluation-Pending' || iv.hiringDecision
        );
    }, [interviewsResponse]);

    const filteredInterviews = useMemo(() => {
        return interviewsList.filter(iv => {
            const applicant = typeof iv.applicantId === 'object' ? iv.applicantId : null;
            const job = typeof iv.jobId === 'object' ? iv.jobId : null;
            
            const matchesSearch = 
                (applicant?.candidateName?.toLowerCase() || "").includes(searchQuery.toLowerCase()) ||
                (job?.title?.toLowerCase() || "").includes(searchQuery.toLowerCase());
            
            const currentStatus = iv.hiringDecision?.status || "Pending";
            const matchesFilter = !decisionFilter || currentStatus === decisionFilter;

            return matchesSearch && matchesFilter;
        });
    }, [interviewsList, searchQuery, decisionFilter]);

    const handleOpenDecisionModal = (interview: Interview) => {
        setSelectedInterview(interview);
        setDecisionStatus(interview.hiringDecision?.status || 'Offered');
        setOfferedSalary(interview.hiringDecision?.offeredSalary?.toString() || "");
        
        const existingDate = interview.hiringDecision?.joiningDate;
        setJoiningDate(existingDate ? new Date(existingDate).toISOString().split('T')[0] : "");
        setIsDecisionModalOpen(true);
    };

    const handleSaveDecision = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedInterview?._id) return;

        try {
            await saveDecisionMutation.mutateAsync({
                interviewId: selectedInterview._id,
                payload: {
                    status: decisionStatus,
                    offeredSalary: offeredSalary ? parseFloat(offeredSalary) : undefined,
                    joiningDate: joiningDate || undefined
                }
            });
            toast.success(`Hiring decision successfully recorded as "${decisionStatus}".`);
            setIsDecisionModalOpen(false);
            setSelectedInterview(null);
            refetch();
        } catch (err: any) {
            toast.error(err.response?.data?.message || "Failed to save hiring decision.");
        }
    };

    const handleTransitionToOnboarding = async (interview: Interview) => {
        const applicantId = typeof interview.applicantId === 'object' ? (interview.applicantId._id || (interview.applicantId as any).id) : null;
        if (!applicantId) return;

        try {
            await recruitmentService.updateApplicantStatus(applicantId, 'Selected');
            toast.success("Candidate transitioned to Selected. Redirecting to employee creation...");
            refetch();
            router.push("/employees");
        } catch (err: any) {
            toast.error(err.response?.data?.message || "Failed to transition candidate.");
        }
    };


    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[300px] space-y-3">
                <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <span className="text-xs text-gray-500 dark:text-gray-400 font-semibold tracking-widest uppercase">Loading decisions dashboard...</span>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-3 bg-white dark:bg-gray-900 p-4 border border-gray-200 dark:border-gray-800/80 rounded-2xl shadow-sm">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input 
                        type="text"
                        placeholder="Search candidate or job role..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-800 rounded-xl bg-gray-50 dark:bg-gray-950 text-sm text-gray-900 dark:text-white outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all duration-300"
                    />
                </div>
                <select
                    value={decisionFilter}
                    onChange={(e) => setDecisionFilter(e.target.value)}
                    className="px-4 py-2 border border-gray-200 dark:border-gray-800 rounded-xl bg-gray-50 dark:bg-gray-950 text-sm text-gray-700 dark:text-gray-300 outline-none focus:border-primary transition-all duration-300"
                >
                    <option value="">All Decision Statuses</option>
                    <option value="Pending">Pending Decision</option>
                    <option value="Offered">Offered</option>
                    <option value="Offer-Accepted">Offer Accepted</option>
                    <option value="Offer-Declined">Offer Declined</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Hold">Hold</option>
                </select>
            </div>

            {/* Main Decision Table */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800/80 rounded-2xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                        <thead>
                            <tr className="bg-gray-50 dark:bg-gray-950/60 border-b border-gray-200 dark:border-gray-850">
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Candidate / Info</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Applied Role</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider text-center">Overall Score</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">AI Rec</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Decision Status</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Joining Date / Compensation</th>
                                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-150 dark:divide-gray-850">
                            {filteredInterviews.length > 0 ? (
                                filteredInterviews.map((iv) => {
                                    const applicant = typeof iv.applicantId === 'object' ? iv.applicantId : null;
                                    const job = typeof iv.jobId === 'object' ? iv.jobId : null;
                                    const dec = iv.hiringDecision;

                                    return (
                                        <tr key={iv._id} className="hover:bg-gray-50/50 dark:hover:bg-gray-950/20 transition-colors">
                                            {/* Candidate */}
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                                                        {applicant?.candidateName?.[0] || 'C'}
                                                    </div>
                                                    <div>
                                                        <span className="font-bold text-gray-900 dark:text-white block text-sm">{applicant?.candidateName || 'Unknown'}</span>
                                                        <span className="text-[11px] text-gray-400 block mt-0.5">{applicant?.email || 'N/A'}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            {/* Job */}
                                            <td className="px-6 py-4">
                                                <div>
                                                    <span className="font-semibold text-gray-800 dark:text-gray-200 block text-sm">{job?.title || 'Unknown Role'}</span>
                                                    <span className="text-[11px] text-gray-400 block mt-0.5">{job?.department || 'N/A'}</span>
                                                </div>
                                            </td>
                                            {/* Score */}
                                            <td className="px-6 py-4 text-center">
                                                <div className="inline-flex flex-col items-center">
                                                    <span className={cn(
                                                        "text-sm font-bold px-2.5 py-1 rounded-full",
                                                        iv.overallScore >= 80 ? "bg-emerald-500/10 text-emerald-500" :
                                                        iv.overallScore >= 60 ? "bg-blue-500/10 text-blue-500" :
                                                        "bg-amber-500/10 text-amber-500"
                                                    )}>
                                                        {iv.overallScore || 0}%
                                                    </span>
                                                </div>
                                            </td>
                                            {/* AI Recommendation */}
                                            <td className="px-6 py-4">
                                                <span className={cn(
                                                    "text-[10px] font-bold px-2 py-0.5 rounded-md border",
                                                    iv.recommendation === 'Select' ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
                                                    iv.recommendation === 'Hold' ? "bg-amber-500/10 border-amber-500/20 text-amber-400" :
                                                    iv.recommendation === 'Reject' ? "bg-red-500/10 border-red-500/20 text-red-400" :
                                                    "bg-gray-500/10 border-gray-850 text-gray-400"
                                                )}>
                                                    {iv.recommendation || 'None'}
                                                </span>
                                            </td>
                                            {/* Decision Status */}
                                            <td className="px-6 py-4">
                                                <span className={cn(
                                                    "text-[10px] font-bold px-2 py-0.5 rounded-md border",
                                                    dec?.status === 'Offered' ? "bg-blue-500/10 border-blue-500/20 text-blue-400 animate-pulse" :
                                                    dec?.status === 'Offer-Accepted' ? "bg-green-500/10 border-green-500/20 text-green-400" :
                                                    dec?.status === 'Offer-Declined' ? "bg-gray-500/10 border-gray-850 text-gray-400" :
                                                    dec?.status === 'Rejected' ? "bg-red-500/10 border-red-500/20 text-red-400" :
                                                    dec?.status === 'Hold' ? "bg-amber-500/10 border-amber-500/20 text-amber-400" :
                                                    "bg-amber-500/5 border-amber-500/10 text-amber-500/80" // Pending
                                                )}>
                                                    {dec?.status ? dec.status.replace('-', ' ') : 'Pending Decision'}
                                                </span>
                                            </td>
                                            {/* Compensation / Joining Date */}
                                            <td className="px-6 py-4">
                                                {dec ? (
                                                    <div className="text-xs space-y-0.5 text-gray-600 dark:text-gray-300">
                                                        {dec.offeredSalary ? (
                                                            <span className="block font-medium">Salary: ₹{dec.offeredSalary.toLocaleString('en-IN')}</span>
                                                        ) : null}
                                                        {dec.joiningDate ? (
                                                            <span className="block font-mono text-gray-400">Join: {new Date(dec.joiningDate).toLocaleDateString()}</span>
                                                        ) : null}
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-gray-400 italic">No details set</span>
                                                )}
                                            </td>
                                            {/* Action buttons */}
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => handleOpenDecisionModal(iv)}
                                                        className="text-xs font-bold text-blue-400 hover:text-blue-300 border border-blue-500/20 hover:bg-blue-500/5 px-2.5 py-1.5 rounded-xl transition-all"
                                                        title="Update hiring decision details"
                                                    >
                                                        Decision
                                                    </button>
                                                    {(dec?.status === 'Offered' || dec?.status === 'Offer-Accepted') && applicant?.status !== 'Selected' && (
                                                        <button
                                                            onClick={() => handleTransitionToOnboarding(iv)}
                                                            className="text-xs font-bold bg-gradient-to-r from-emerald-600 to-green-600 text-white hover:from-emerald-500 hover:to-green-500 px-2.5 py-1.5 rounded-xl shadow-md transition-all active:scale-[0.98] flex items-center gap-1"
                                                            title="Transition candidate to company onboarding list"
                                                        >
                                                            Onboard <UserCheck className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center">
                                        <div className="max-w-[280px] mx-auto text-gray-500 dark:text-gray-400 space-y-2">
                                            <p className="font-bold">No evaluation decisions found</p>
                                            <p className="text-xs">Candidates will show up here once they complete all scheduled interviews and AI evaluation cycles.</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Decision Modal */}
            {isDecisionModalOpen && selectedInterview && typeof document !== 'undefined' && ReactDOM.createPortal(
                <div className="fixed inset-0 bg-gray-950/80 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl p-6 md:p-8 w-full max-w-lg shadow-2xl relative animate-in zoom-in-95 duration-200">
                        <div className="flex items-center justify-between pb-4 border-b border-gray-150 dark:border-gray-850">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white">Record Hiring Decision</h3>
                                <p className="text-xs text-gray-400 mt-0.5">
                                    Set employment decision parameters for {(selectedInterview.applicantId as any)?.candidateName || 'candidate'}.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleSaveDecision} className="space-y-5 pt-5">
                            {/* Decision Select */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest block">Select Status</label>
                                <select
                                    value={decisionStatus}
                                    onChange={(e) => setDecisionStatus(e.target.value as any)}
                                    className="w-full px-4 py-2.5 border border-gray-200 dark:border-gray-800 rounded-xl bg-gray-50 dark:bg-gray-950 text-sm text-gray-850 dark:text-gray-300 outline-none focus:border-primary transition-all duration-300"
                                >
                                    <option value="Offered">Offered (Send Offer Proposal)</option>
                                    <option value="Offer-Accepted">Offer Accepted by Candidate</option>
                                    <option value="Offer-Declined">Offer Declined by Candidate</option>
                                    <option value="Rejected">Rejected (Not Selected)</option>
                                    <option value="Hold">Hold (Keep on Waitlist)</option>
                                </select>
                            </div>

                            {/* Additional parameters if proposing offer */}
                            {['Offered', 'Offer-Accepted'].includes(decisionStatus) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {/* Offered Salary */}
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-gray-400 uppercase tracking-widest block">Offered Annual CTC (₹)</label>
                                        <div className="relative">
                                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-semibold">₹</span>
                                            <input 
                                                type="number"
                                                placeholder="e.g. 850000"
                                                value={offeredSalary}
                                                onChange={(e) => setOfferedSalary(e.target.value)}
                                                className="w-full pl-8 pr-4 py-2 border border-gray-200 dark:border-gray-800 rounded-xl bg-gray-50 dark:bg-gray-950 text-sm text-gray-900 dark:text-white outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all duration-300"
                                            />
                                        </div>
                                    </div>
                                    {/* Joining Date */}
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-gray-400 uppercase tracking-widest block">Proposed Joining Date</label>
                                        <input 
                                            type="date"
                                            value={joiningDate}
                                            onChange={(e) => setJoiningDate(e.target.value)}
                                            className="w-full px-4 py-2 border border-gray-200 dark:border-gray-800 rounded-xl bg-gray-50 dark:bg-gray-950 text-sm text-gray-900 dark:text-white outline-none focus:border-primary transition-all duration-300"
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Actions */}
                            <div className="flex justify-end gap-3 pt-4 border-t border-gray-150 dark:border-gray-850">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsDecisionModalOpen(false);
                                        setSelectedInterview(null);
                                    }}
                                    className="px-4 py-2.5 border border-gray-200 dark:border-gray-850 text-gray-500 dark:text-gray-450 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl text-xs font-bold transition-all"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saveDecisionMutation.isPending}
                                    className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold shadow-md hover:shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                                >
                                    {saveDecisionMutation.isPending ? (
                                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    ) : (
                                        "Save Decision"
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}

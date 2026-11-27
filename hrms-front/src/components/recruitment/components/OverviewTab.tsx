// src/components/recruitment/components/OverviewTab.tsx
import React, { useMemo } from "react";
import { JobOpening, Applicant } from "../types";
import RecruitmentStats from "./RecruitmentStats";
import JobOpeningsTable from "./JobOpeningsTable";
import ApplicantsTable from "./ApplicantsTable";

interface OverviewTabProps {
    stats: {
        openPositions: number;
        totalApplicants: number;
        interviews: number;
        positionsFilled: number;
    };
    jobs: JobOpening[];
    organizationSlug: string;
    copiedJobId: string | null;
    onCopyUrl: (jobSlug: string, jobId: string) => void;
    onViewJobDetails: (job: JobOpening) => void;
    onEditJob: (job: JobOpening) => void;
    onLaunchJob: (id: string) => void;
    onCloseJob: (id: string) => void;
    onDeleteJob: (id: string) => void;
    applicants: Applicant[];
    openDropdownId: string | null;
    onToggleDropdown: (e: React.MouseEvent, applicantId: string) => void;
    onUpdateApplicantStatus: (applicantId: string, candidateName: string, status: Applicant['status']) => void;
    onViewApplicant: (applicant: Applicant) => void;
    onDeleteApplicant: (id: string, candidateName: string) => void;
}

export default function OverviewTab({
    stats,
    jobs,
    organizationSlug,
    copiedJobId,
    onCopyUrl,
    onViewJobDetails,
    onEditJob,
    onLaunchJob,
    onCloseJob,
    onDeleteJob,
    applicants,
    openDropdownId,
    onToggleDropdown,
    onUpdateApplicantStatus,
    onViewApplicant,
    onDeleteApplicant
}: OverviewTabProps) {
    // Show active job openings up to 5
    const overviewJobs = useMemo(() => {
        return jobs
            .filter(j => j.status === "Active")
            .sort((a, b) => {
                const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
                return dateB - dateA;
            })
            .slice(0, 5);
    }, [jobs]);

    // Show recent applications up to 5 applicants
    const overviewApplicants = useMemo(() => {
        return [...applicants]
            .sort((a, b) => {
                const dateA = a.appliedDate ? new Date(a.appliedDate).getTime() : 0;
                const dateB = b.appliedDate ? new Date(b.appliedDate).getTime() : 0;
                return dateB - dateA;
            })
            .slice(0, 5);
    }, [applicants]);

    return (
        <div className="space-y-6">
            <RecruitmentStats stats={stats} />
            
            <JobOpeningsTable 
                jobs={overviewJobs}
                title="Active Job Openings"
                description="List of active roles within the organization (up to 5)."
                organizationSlug={organizationSlug}
                copiedJobId={copiedJobId}
                onCopyUrl={onCopyUrl}
                onViewDetails={onViewJobDetails}
                onEdit={onEditJob}
                onLaunch={onLaunchJob}
                onClose={onCloseJob}
                onDelete={onDeleteJob}
            />

            <ApplicantsTable 
                applicants={overviewApplicants}
                title="Recent Applicants"
                description="Recent applicants processing pipelines and resume reviews (up to 5)."
                openDropdownId={openDropdownId}
                onToggleDropdown={onToggleDropdown}
                onUpdateStatus={onUpdateApplicantStatus}
                onViewApplication={onViewApplicant}
                onDeleteApplicant={onDeleteApplicant}
            />
        </div>
    );
}


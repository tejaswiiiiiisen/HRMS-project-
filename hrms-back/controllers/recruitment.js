const fs = require('fs');
const path = require('path');
const JobOpening = require('../models/JobOpening');
const Applicant = require('../models/Applicant');
const Customer = require('../models/Customer');
const Company = require('../models/Company');
const CompanySettings = require('../models/CompanySettings');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Seed Helper
const seedDefaultRecruitmentData = async (organizationId) => {
    // 1. Initial default jobs definition
    const defaultJobsData = [
        {
            title: "Frontend Developer",
            department: "Engineering",
            employmentType: "Full-time",
            openings: 2,
            experienceRequired: "2-4 years",
            location: "Mumbai, India (Hybrid)",
            description: "We are looking for a skilled React/Next.js developer to build sleek, state-of-the-art interactive dashboards and client-facing web applications. You should be expert in Tailwind CSS, TypeScript, and state management systems like Redux.",
            status: "Active",
            slug: "frontend-developer",
            workMode: "Hybrid",
            salaryRange: "₹8,00,000 - ₹12,00,000 P.A.",
            deadline: "2026-07-15",
            screeningQuestions: [
                { questionText: "How many years of professional experience do you have with React/Next.js?", isOptional: false },
                { questionText: "Link to your top React project or GitHub repository.", isOptional: true }
            ]
        },
        {
            title: "Backend Engineer",
            department: "Engineering",
            employmentType: "Full-time",
            openings: 1,
            experienceRequired: "3-5 years",
            location: "Remote (India)",
            description: "Join our core platform team to develop robust backend services and APIs using Node.js, Express, and MongoDB. Experience in database optimization, multi-tenant architectures, and microservices is highly required.",
            status: "Active",
            slug: "backend-engineer",
            workMode: "Remote",
            salaryRange: "₹10,00,000 - ₹16,00,000 P.A.",
            deadline: "2026-07-20",
            screeningQuestions: [
                { questionText: "Have you ever optimized MongoDB queries at scale? Explain briefly.", isOptional: false }
            ]
        },
        {
            title: "Product Designer",
            department: "Design",
            employmentType: "Contract",
            openings: 1,
            experienceRequired: "2+ years",
            location: "Delhi, India (Onsite)",
            description: "Looking for a creative UI/UX designer to craft modern, user-centric interfaces. Must be proficient in Figma, high-fidelity prototyping, design systems, and conducting user interviews.",
            status: "Draft",
            slug: "product-designer",
            workMode: "On-site",
            salaryRange: "₹6,00,000 - ₹9,00,000 P.A.",
            deadline: "2026-07-10",
            screeningQuestions: []
        },
        {
            title: "HR Specialist",
            department: "Human Resources",
            employmentType: "Full-time",
            openings: 1,
            experienceRequired: "1-3 years",
            location: "Mumbai, India (Onsite)",
            description: "Seeking an enthusiastic HR Specialist to manage end-to-end recruitment pipelines, onboarding workflows, and support employee relations initiatives across the workspace.",
            status: "Closed",
            slug: "hr-specialist",
            workMode: "On-site",
            salaryRange: "₹5,00,000 - ₹7,00,000 P.A.",
            deadline: "2026-06-05",
            screeningQuestions: []
        }
    ];

    // Create the jobs in DB
    const jobsWithOrg = defaultJobsData.map(j => ({ ...j, organizationId }));
    const insertedJobs = await JobOpening.insertMany(jobsWithOrg);

    // Get the generated IDs
    const frontendJob = insertedJobs.find(j => j.slug === 'frontend-developer');
    const backendJob = insertedJobs.find(j => j.slug === 'backend-engineer');

    // Create mock applicants linked to these jobs
    const defaultApplicantsData = [
        {
            jobId: frontendJob._id,
            candidateName: "Jane Doe",
            email: "jane.doe@example.com",
            phone: "+91 98765 43210",
            appliedDate: new Date("2026-06-02T14:20:00.000Z"),
            status: "Shortlisted",
            resumeName: "jane_doe_resume.pdf",
            notes: "Highly qualified candidate. Excellent styling skills and strong portfolio with live Next.js examples.",
            currentLocation: "Mumbai, India",
            highestQualification: "B.Tech in Computer Science",
            yearsOfExperience: 3,
            availableStartDate: "2026-07-01",
            portfolioUrl: "https://janedoe.dev",
            gitHubProfile: "https://github.com/janedoe",
            linkedInProfile: "https://linkedin.com/in/janedoe",
            currentCompany: "Accenture Technologies",
            currentCtc: "₹6,50,000 P.A.",
            expectedCtc: "₹9,80,000 P.A.",
            noticePeriod: "30 Days",
            coverLetterName: "jane_doe_cover_letter.pdf",
            screeningAnswers: [
                { 
                    questionId: frontendJob.screeningQuestions[0]._id.toString(), 
                    questionText: frontendJob.screeningQuestions[0].questionText, 
                    answer: "3 years of professional experience building corporate dashboards." 
                },
                { 
                    questionId: frontendJob.screeningQuestions[1]._id.toString(), 
                    questionText: frontendJob.screeningQuestions[1].questionText, 
                    answer: "https://github.com/janedoe/nextjs-premium-dashboard" 
                }
            ]
        },
        {
            jobId: frontendJob._id,
            candidateName: "Aarav Sharma",
            email: "aarav.sharma@example.com",
            phone: "+91 99988 77766",
            appliedDate: new Date("2026-06-04T09:10:00.000Z"),
            status: "Applied",
            resumeName: "aarav_sharma_cv.pdf",
            notes: "Fresh graduate but has completed a solid 6-month internship with React projects.",
            currentLocation: "Pune, India",
            highestQualification: "B.E. in Information Technology",
            yearsOfExperience: 0,
            availableStartDate: "2026-06-15",
            portfolioUrl: "",
            gitHubProfile: "https://github.com/aaravsharma",
            linkedInProfile: "https://linkedin.com/in/aaravsharma",
            currentCompany: "",
            currentCtc: "",
            expectedCtc: "₹5,00,000 P.A.",
            noticePeriod: "",
            coverLetterName: "",
            screeningAnswers: [
                { 
                    questionId: frontendJob.screeningQuestions[0]._id.toString(), 
                    questionText: frontendJob.screeningQuestions[0].questionText, 
                    answer: "0 years professionally, but have completed multiple academic and internship projects." 
                },
                { 
                    questionId: frontendJob.screeningQuestions[1]._id.toString(), 
                    questionText: frontendJob.screeningQuestions[1].questionText, 
                    answer: "https://github.com/aaravsharma/internship-react-app" 
                }
            ]
        },
        {
            jobId: backendJob._id,
            candidateName: "John Smith",
            email: "john.smith@example.com",
            phone: "+91 98888 11122",
            appliedDate: new Date("2026-06-05T16:45:00.000Z"),
            status: "Interview",
            resumeName: "john_smith_backend.pdf",
            notes: "First technical round scheduled for tomorrow at 2:00 PM. Good MongoDB aggregation knowledge.",
            currentLocation: "Bengaluru, India",
            highestQualification: "Master of Computer Applications (MCA)",
            yearsOfExperience: 4,
            availableStartDate: "2026-07-15",
            portfolioUrl: "",
            gitHubProfile: "https://github.com/johnsmith",
            linkedInProfile: "https://linkedin.com/in/johnsmith",
            currentCompany: "TCS",
            currentCtc: "₹7,20,000 P.A.",
            expectedCtc: "₹11,00,000 P.A.",
            noticePeriod: "60 Days",
            coverLetterName: "john_smith_cover_letter.pdf",
            screeningAnswers: [
                { 
                    questionId: backendJob.screeningQuestions[0]._id.toString(), 
                    questionText: backendJob.screeningQuestions[0].questionText, 
                    answer: "Yes. In my current company, I rewrote aggregate pipelines to utilize compound indices, which reduced server CPU load by 40%." 
                }
            ]
        }
    ];

    const applicantsWithOrg = defaultApplicantsData.map(a => ({ ...a, organizationId }));
    await Applicant.insertMany(applicantsWithOrg);
};

// Helper to safely fall back to the organization context if not defined on user profile (e.g. seeded test users)
const getOrgId = async (req) => {
    let organizationId = req.user?.organizationId;
    if (!organizationId) {
        const fallbackCompany = await Company.findOne({ companyName: /HRMS|Macenza/i });
        if (fallbackCompany) {
            organizationId = fallbackCompany._id.toString();
        } else {
            const firstCompany = await Company.findOne();
            if (firstCompany) {
                organizationId = firstCompany._id.toString();
            }
        }
    }
    return organizationId;
};

// --- HR/Admin Route Handlers ---

exports.getJobs = asyncHandler(async (req, res, next) => {
    const organizationId = await getOrgId(req);
    if (!organizationId) {
        return next(new AppError('Organization context missing', 400));
    }

    // Auto-seed if database is empty for this org
    const count = await JobOpening.countDocuments({ organizationId });
    if (count === 0) {
        await seedDefaultRecruitmentData(organizationId);
    }

    const jobs = await JobOpening.find({ organizationId }).populate('applicantsCount');
    
    res.status(200).json({
        success: true,
        data: jobs
    });
});

exports.createJob = asyncHandler(async (req, res, next) => {
    const organizationId = await getOrgId(req);
    if (!organizationId) {
        return next(new AppError('Organization context missing', 400));
    }

    const jobData = { ...req.body, organizationId };
    
    // Auto generate slug if not present
    if (!jobData.slug) {
        jobData.slug = jobData.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "");
    }

    const newJob = await JobOpening.create(jobData);
    
    res.status(201).json({
        success: true,
        data: newJob
    });
});

exports.updateJob = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const organizationId = await getOrgId(req);

    const job = await JobOpening.findOneAndUpdate(
        { _id: id, organizationId },
        req.body,
        { returnDocument: 'after', runValidators: true }
    ).populate('applicantsCount');

    if (!job) {
        return next(new AppError('Job opening not found or unauthorized', 404));
    }

    res.status(200).json({
        success: true,
        data: job
    });
});

exports.deleteJob = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const organizationId = await getOrgId(req);

    const job = await JobOpening.findOneAndDelete({ _id: id, organizationId });

    if (!job) {
        return next(new AppError('Job opening not found or unauthorized', 404));
    }

    res.status(200).json({
        success: true,
        message: 'Job deleted successfully'
    });
});

exports.getApplicants = asyncHandler(async (req, res, next) => {
    const organizationId = await getOrgId(req);
    if (!organizationId) {
        return next(new AppError('Organization context missing', 400));
    }

    const applicants = await Applicant.find({ organizationId }).populate('jobId', 'title');

    // Map output to match frontend interface (adding jobTitle)
    const mapped = applicants.map(app => {
        const doc = app.toObject();
        return {
            ...doc,
            jobTitle: app.jobId ? app.jobId.title : 'Deleted Job Position'
        };
    });

    res.status(200).json({
        success: true,
        data: mapped
    });
});

exports.updateApplicantStatus = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const { status } = req.body;
    const organizationId = await getOrgId(req);

    if (!status) {
        return next(new AppError('Status is required', 400));
    }

    const applicant = await Applicant.findOneAndUpdate(
        { _id: id, organizationId },
        { status },
        { returnDocument: 'after', runValidators: true }
    ).populate('jobId', 'title');

    if (!applicant) {
        return next(new AppError('Applicant record not found or unauthorized', 404));
    }

    const result = applicant.toObject();
    result.jobTitle = applicant.jobId ? applicant.jobId.title : 'Deleted Job Position';

    res.status(200).json({
        success: true,
        data: result
    });
});

exports.getApplicantById = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const organizationId = await getOrgId(req);

    const applicant = await Applicant.findOne({ _id: id, organizationId }).populate('jobId', 'title');

    if (!applicant) {
        return next(new AppError('Applicant record not found or unauthorized', 404));
    }

    const result = applicant.toObject();
    result.jobTitle = applicant.jobId ? applicant.jobId.title : 'Deleted Job Position';

    res.status(200).json({
        success: true,
        data: result
    });
});

exports.deleteApplicant = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const organizationId = await getOrgId(req);

    const applicant = await Applicant.findOneAndDelete({ _id: id, organizationId });

    if (!applicant) {
        return next(new AppError('Applicant record not found or unauthorized', 404));
    }

    // Cascade delete associated interviews, rounds, and evaluations to prevent ghost entries
    try {
        const Interview = require('../models/Interview');
        const InterviewRound = require('../models/InterviewRound');
        const InterviewEvaluation = require('../models/InterviewEvaluation');

        const interviews = await Interview.find({ applicantId: id });
        for (const interview of interviews) {
            const rounds = await InterviewRound.find({ interviewId: interview._id });
            for (const round of rounds) {
                await InterviewEvaluation.deleteMany({ interviewRoundId: round._id });
                await InterviewRound.deleteOne({ _id: round._id });
            }
            await Interview.deleteOne({ _id: interview._id });
        }
        console.log(`[Cascade Delete] Removed all associated interviews, rounds, and evaluations for deleted applicant ${id}.`);
    } catch (cascadeErr) {
        console.error("Cascade deletion error for applicant:", cascadeErr);
    }

    res.status(200).json({
        success: true,
        message: 'Applicant record deleted successfully'
    });
});

// Re-screen an applicant's resume through the ATS AI service
exports.rescreenApplicant = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const organizationId = await getOrgId(req);

    const applicant = await Applicant.findOne({ _id: id, organizationId });
    if (!applicant) {
        return next(new AppError('Applicant record not found or unauthorized', 404));
    }

    if (!applicant.resumeData || !applicant.resumeData.startsWith('/uploads')) {
        return next(new AppError('No resume file available for this applicant', 400));
    }

    const absoluteResumePath = path.resolve(path.join(__dirname, '..', applicant.resumeData));

    // Fetch the target Job Opening requirements to pass to the screener
    let jobTitle = applicant.position || "";
    let jobDescription = "";
    if (applicant.jobId) {
        const job = await JobOpening.findById(applicant.jobId);
        if (job) {
            jobTitle = job.title;
            jobDescription = `${job.description}\nExperience Required: ${job.experienceRequired}`;
        }
    }

    try {
        const aiResponse = await fetch('http://127.0.0.1:8000/ats/screen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                file_path: absoluteResumePath,
                job_title: jobTitle,
                job_description: jobDescription
            })
        });

        if (!aiResponse.ok) {
            return next(new AppError('ATS AI service is currently unavailable', 503));
        }

        const aiData = await aiResponse.json();
        if (aiData.success && aiData.analysis) {
            const a = aiData.analysis;
            const atsScore = a.ats_score !== undefined ? a.ats_score : 0;

            let parts = [];
            if (a.summary) parts.push(`- **Match Overview**: ${a.summary}`);
            if (a.matched_skills && a.matched_skills.length > 0) parts.push(`- **Matched Skills**: ${a.matched_skills.join(', ')}`);
            if (a.missing_skills && a.missing_skills.length > 0) parts.push(`- **Missing Skills**: ${a.missing_skills.join(', ')}`);
            if (a.strengths && a.strengths.length > 0) parts.push(`- **Strengths**: ${a.strengths.join(', ')}`);
            if (a.weaknesses && a.weaknesses.length > 0) parts.push(`- **Weaknesses**: ${a.weaknesses.join(', ')}`);
            const atsSummary = parts.join('\n') || a.summary || null;

            applicant.atsScore = atsScore;
            applicant.atsSummary = atsSummary;
            if (atsScore >= 70) {
                applicant.status = 'Shortlisted';
            }
            await applicant.save();

            const result = applicant.toObject();
            result.jobTitle = applicant.jobId ? (await applicant.populate('jobId', 'title')).jobId?.title : 'Unknown';

            return res.status(200).json({
                success: true,
                data: result
            });
        }

        return next(new AppError('ATS screening returned no analysis', 500));
    } catch (err) {
        console.error("ATS Re-screening Error:", err.message);
        return next(new AppError('ATS screening failed: ' + err.message, 500));
    }
});


// Helper to look up Customer by organizationSlug using exact, first-word, or CompanySettings mapping
const findCompanyBySlug = async (organizationSlug) => {
    if (!organizationSlug) return null;
    const normalizedName = organizationSlug.replace(/-/g, ' ');

    // 1. Try exact Company companyName match (case-insensitive)
    let company = await Company.findOne({ 
        companyName: new RegExp('^' + normalizedName + '$', 'i') 
    }).lean();
    if (company) return company;

    // 2. Try first word Company companyName match
    const firstWord = normalizedName.split(' ')[0];
    if (firstWord) {
        company = await Company.findOne({ 
            companyName: new RegExp('^' + firstWord + '$', 'i') 
        }).lean();
        if (company) return company;
    }

    // 3. Try to find via CompanySettings matching name or first word
    const settings = await CompanySettings.findOne({
        companyName: new RegExp('^' + normalizedName + '$', 'i')
    }).lean() || (firstWord ? await CompanySettings.findOne({
        companyName: new RegExp('^' + firstWord, 'i')
    }).lean() : null);

    if (settings && settings.organizationId) {
        company = await Company.findById(settings.organizationId).lean();
        if (company) return company;
    }

    // 4. Fallback for single-tenant / local dev scenarios (like getOrgId does)
    const firstCompany = await Company.findOne().lean();
    if (firstCompany) return firstCompany;

    return null;
};

// --- Public Careers Route Handlers ---

exports.getPublicJobs = asyncHandler(async (req, res, next) => {
    const { organizationSlug } = req.params;

    const company = await findCompanyBySlug(organizationSlug);
    if (!company) {
        return next(new AppError('Organization not found', 404));
    }

    const targetOrgId = company._id;
    const jobs = await JobOpening.find({ 
        organizationId: targetOrgId, 
        status: 'Active' 
    }).populate('applicantsCount');

    res.status(200).json({
        success: true,
        data: jobs
    });
});

exports.getPublicJobBySlug = asyncHandler(async (req, res, next) => {
    const { organizationSlug, jobSlug } = req.params;

    const company = await findCompanyBySlug(organizationSlug);
    if (!company) {
        return next(new AppError('Organization not found', 404));
    }

    const targetOrgId = company._id;
    const job = await JobOpening.findOne({ 
        organizationId: targetOrgId, 
        slug: jobSlug,
        status: 'Active'
    });

    if (!job) {
        return next(new AppError('Job opening not found', 404));
    }

    res.status(200).json({
        success: true,
        data: job
    });
});

// Helper to save base64 string as file on disk and return relative path served by Express static middleware
const saveBase64File = (base64Data, originalName, subfolder = 'resumes') => {
    if (!base64Data) return null;
    
    // Check if it is already a URL or relative path
    if (!base64Data.startsWith('data:')) {
        return base64Data;
    }

    try {
        const matches = base64Data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        if (!matches || matches.length !== 3) {
            throw new Error('Invalid base64 format');
        }

        const fileBuffer = Buffer.from(matches[2], 'base64');
        
        // Ensure uploads directory structure exists
        const rootUploadsDir = path.join(__dirname, '..', 'uploads');
        const targetDir = path.join(rootUploadsDir, subfolder);

        if (!fs.existsSync(rootUploadsDir)) {
            fs.mkdirSync(rootUploadsDir, { recursive: true });
        }
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }

        // Generate a unique filename using timestamp and random number
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        const extension = path.extname(originalName) || '.pdf';
        const filename = `${uniqueSuffix}${extension}`;
        
        const filePath = path.join(targetDir, filename);
        fs.writeFileSync(filePath, fileBuffer);

        // Return path served under /uploads
        return `/uploads/${subfolder}/${filename}`;
    } catch (err) {
        console.error(`Failed to save base64 file for ${originalName}:`, err);
        throw err;
    }
};

exports.submitApplication = asyncHandler(async (req, res, next) => {
    const { organizationSlug, jobSlug } = req.params;

    const company = await findCompanyBySlug(organizationSlug);
    if (!company) {
        return next(new AppError('Organization not found', 404));
    }

    const targetOrgId = company._id;
    const job = await JobOpening.findOne({ 
        organizationId: targetOrgId, 
        slug: jobSlug,
        status: 'Active'
    });

    if (!job) {
        return next(new AppError('Job opening not found', 404));
    }

    // Save files on disk if base64 payloads are sent from the careers portal client
    let resumePath = req.body.resumeData;
    if (req.body.resumeData && req.body.resumeData.startsWith('data:')) {
        resumePath = saveBase64File(req.body.resumeData, req.body.resumeName, 'resumes');
    }

    let coverLetterPath = req.body.coverLetterData;
    if (req.body.coverLetterData && req.body.coverLetterData.startsWith('data:')) {
        coverLetterPath = saveBase64File(req.body.coverLetterData, req.body.coverLetterName, 'cover_letters');
    }

    const applicationData = {
        ...req.body,
        resumeData: resumePath,
        coverLetterData: coverLetterPath,
        organizationId: targetOrgId,
        jobId: job._id,
        status: 'Applied',
        appliedDate: new Date(),
        atsScore: null,
        atsSummary: 'ATS screening is in progress...'
    };

    const newApplicant = await Applicant.create(applicationData);

    // Screen the resume asynchronously in the background using hrms-ai microservice if a resume is uploaded
    if (resumePath) {
        (async () => {
            try {
                const absoluteResumePath = path.resolve(path.join(__dirname, '..', resumePath));
                const aiResponse = await fetch('http://127.0.0.1:8000/ats/screen', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        file_path: absoluteResumePath,
                        job_title: job ? job.title : "",
                        job_description: job ? `${job.description}\nExperience Required: ${job.experienceRequired}` : ""
                    })
                });
                if (aiResponse.ok) {
                    const aiData = await aiResponse.json();
                    if (aiData.success && aiData.analysis) {
                        const a = aiData.analysis;
                        const score = a.ats_score !== undefined ? a.ats_score : 0;

                        // Build detailed summary in the same bullet-point format the UI renders
                        let parts = [];
                        if (a.summary) parts.push(`- **Match Overview**: ${a.summary}`);
                        if (a.matched_skills && a.matched_skills.length > 0) parts.push(`- **Matched Skills**: ${a.matched_skills.join(', ')}`);
                        if (a.missing_skills && a.missing_skills.length > 0) parts.push(`- **Missing Skills**: ${a.missing_skills.join(', ')}`);
                        if (a.strengths && a.strengths.length > 0) parts.push(`- **Strengths**: ${a.strengths.join(', ')}`);
                        if (a.weaknesses && a.weaknesses.length > 0) parts.push(`- **Weaknesses**: ${a.weaknesses.join(', ')}`);
                        const summaryText = parts.join('\n') || a.summary || null;

                        const updateObj = {
                            atsScore: score,
                            atsSummary: summaryText
                        };
                        if (score >= 70) {
                            updateObj.status = 'Shortlisted';
                        }
                        await Applicant.findByIdAndUpdate(newApplicant._id, updateObj);
                        console.log(`[Background ATS] Candidate ${newApplicant._id} screened successfully. Score: ${score}. Status updated to Shortlisted if >= 70.`);
                    }
                } else {
                    console.error(`[Background ATS] AI service returned status ${aiResponse.status}`);
                    await Applicant.findByIdAndUpdate(newApplicant._id, {
                        atsSummary: 'ATS screening failed. The AI service is currently unavailable.'
                    });
                }
            } catch (err) {
                console.error("[Background ATS] Screening Error:", err.message);
                await Applicant.findByIdAndUpdate(newApplicant._id, {
                    atsSummary: 'ATS screening failed. The AI service is currently unavailable.'
                });
            }
        })();
    }

    res.status(201).json({
        success: true,
        data: newApplicant
    });
});

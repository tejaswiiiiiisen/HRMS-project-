const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const CompanySettings = require('../models/CompanySettings');
const Company = require('../models/Company');
const User = require('../models/User');

// Helper to convert number to currency string in INR format
const formatCurrency = (amount) => {
    return `Rs. ${Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

// Helper to convert numbers to Indian Rupee Words
function numberToWords(num) {
    const rounded = Math.round(num);
    if (rounded === 0) return 'Rupees Zero Only';
    
    const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 
               'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    
    function helper(n) {
        if (n < 20) return a[n];
        if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '');
        if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + helper(n % 100) : '');
        return '';
    }

    let str = '';
    let crores = Math.floor(rounded / 10000000);
    let tempNum = rounded % 10000000;
    let lakhs = Math.floor(tempNum / 100000);
    tempNum %= 100000;
    let thousands = Math.floor(tempNum / 1000);
    tempNum %= 1000;
    
    if (crores > 0) {
        str += helper(crores) + ' Crore ';
    }
    if (lakhs > 0) {
        str += helper(lakhs) + ' Lakh ';
    }
    if (thousands > 0) {
        str += helper(thousands) + ' Thousand ';
    }
    if (tempNum > 0) {
        str += helper(tempNum);
    }
    
    return `Rupees ${str.trim()} Only`;
}

exports.generatePayslipPdf = async (record, outputPath) => {
    return new Promise(async (resolve, reject) => {
        try {
            // Ensure output directory exists
            const dir = path.dirname(outputPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }

            // Fetch settings, company, and employee details
            const settings = await CompanySettings.findOne(
                record.organizationId ? { organizationId: record.organizationId } : { organizationId: null }
            ).lean();
            
            const company = record.organizationId 
                ? await Company.findById(record.organizationId).lean() 
                : null;

            const employee = await User.findById(record.employeeId).lean();

            // Resolve company details
            const companyName = settings?.companyName || company?.companyName || 'HRMS Technologies';
            const companyAddress = settings?.address || 'Mayo Link Road, Ajmer-305001, Rajasthan, India';
            const companyEmail = company?.email || settings?.email || 'support@hrms.com';
            const companyPhone = company?.phone || settings?.phone || '+91 800 123 4567';
            const gstNumber = settings?.additionalInfo?.gstNumber || '29XXXXX1234X1ZX';
            const website = settings?.additionalInfo?.website || 'www.hrms-portal.com';
            const logoUrl = settings?.companyLogoUrl || '';

            // Initialize PDF
            const doc = new PDFDocument({ size: 'A4', margin: 40 });
            const stream = fs.createWriteStream(outputPath);
            doc.pipe(stream);

            // Brand Colors
            const primaryColor = '#1E3A8A'; // Corporate Navy Blue
            const secondaryColor = '#4B5563'; // Slate Gray
            const textBlack = '#1F2937'; // Off-Black
            const tableHeaderBg = '#F3F4F6'; // Light Gray
            const borderGray = '#E5E7EB'; // Border gray

            // --- HEADER LOGO & INFO (Centered) ---
            let headerY = 40;
            
            // Try to draw logo if available
            if (logoUrl) {
                // If it is a local path
                let logoPath = '';
                if (logoUrl.startsWith('/uploads') || logoUrl.startsWith('uploads')) {
                    logoPath = path.join(__dirname, '..', logoUrl);
                } else if (logoUrl.startsWith('/public') || logoUrl.startsWith('public')) {
                    logoPath = path.join(__dirname, '..', logoUrl);
                } else {
                    logoPath = path.join(__dirname, '../public', logoUrl);
                }
                
                if (fs.existsSync(logoPath) && fs.lstatSync(logoPath).isFile()) {
                    doc.image(logoPath, 272, headerY, { width: 50 });
                    headerY += 60;
                }
            }

            // Company details centered
            doc.fillColor(primaryColor)
               .fontSize(18)
               .font('Helvetica-Bold')
               .text(companyName.toUpperCase(), 40, headerY, { align: 'center' });

            doc.fontSize(8)
               .font('Helvetica')
               .fillColor(secondaryColor)
               .text(`${companyAddress} | Email: ${companyEmail} | Phone: ${companyPhone}`, 40, headerY + 22, { align: 'center' })
               .text(`GSTIN: ${gstNumber} | Website: ${website}`, 40, headerY + 34, { align: 'center' });

            // Horizontal line
            doc.strokeColor(primaryColor)
               .lineWidth(1.5)
               .moveTo(40, headerY + 50)
               .lineTo(555, headerY + 50)
               .stroke();

            // --- PAYSLIP TITLE & METADATA ---
            let monthName = 'N/A';
            let yearStr = 'N/A';
            const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            
            if (record.batchId) {
                const PayrollBatch = require('../models/PayrollBatch');
                const batch = await PayrollBatch.findById(record.batchId).lean();
                if (batch) {
                    monthName = months[batch.month - 1];
                    yearStr = batch.year.toString();
                }
            } else if (record.month && record.year) {
                monthName = months[record.month - 1];
                yearStr = record.year.toString();
            }

            let metaY = headerY + 60;
            doc.fillColor(primaryColor)
               .fontSize(12)
               .font('Helvetica-Bold')
               .text(`SALARY SLIP FOR ${monthName.toUpperCase()} ${yearStr}`, 40, metaY, { align: 'center' });

            doc.fontSize(7.5)
               .font('Helvetica')
               .fillColor(secondaryColor)
               .text(`Generation Date: ${new Date(record.createdAt || Date.now()).toLocaleDateString('en-IN')}`, 40, metaY + 18)
               .text(`Batch ID: ${record.batchId ? record.batchId.toString().toUpperCase() : 'N/A'}`, 40, metaY + 28, { align: 'left' });

            // --- EMPLOYEE INFORMATION SECTION ---
            let empY = metaY + 45;
            doc.fillColor(primaryColor)
               .fontSize(9.5)
               .font('Helvetica-Bold')
               .text('EMPLOYEE DETAILS', 40, empY);

            // Details Box Border
            doc.rect(40, empY + 12, 515, 80).strokeColor(borderGray).lineWidth(1).stroke();

            const drawInfoRow = (lbl1, val1, lbl2, val2, y) => {
                doc.fontSize(8.5).font('Helvetica-Bold').fillColor(secondaryColor).text(lbl1, 50, y);
                doc.font('Helvetica').fillColor(textBlack).text(val1 || 'N/A', 140, y);
                
                doc.font('Helvetica-Bold').fillColor(secondaryColor).text(lbl2, 310, y);
                doc.font('Helvetica').fillColor(textBlack).text(val2 || 'N/A', 410, y);
            };

            const formattedJoinDate = record.dateOfJoining 
                ? new Date(record.dateOfJoining).toLocaleDateString('en-IN')
                : (employee?.profile?.employment?.joiningDate 
                    ? new Date(employee.profile.employment.joiningDate).toLocaleDateString('en-IN')
                    : 'N/A');

            const fullAcc = record.accountNumber || employee?.profile?.financial?.bankDetails?.accountNumber || '';
            const maskedAcc = fullAcc.length > 4 ? `XXXX-XXXX-${fullAcc.slice(-4)}` : (fullAcc || 'N/A');

            const fullPan = employee?.profile?.financial?.panNumber || '';
            const maskedPan = fullPan.length > 4 ? `${fullPan.slice(0, 2)}XXXXXX${fullPan.slice(-2)}` : (fullPan || 'N/A');

            const pfNumber = employee?.profile?.financial?.pfNumber || 'N/A';
            const esicNumber = employee?.profile?.financial?.esicNumber || 'N/A';
            const empType = employee?.profile?.employment?.employmentType || 'Full-Time';
            const empCode = employee?.employeeId || record.empIdString || 'N/A';
            const empEmail = employee?.email || 'N/A';

            let rowY = empY + 20;
            drawInfoRow('Employee Name:', record.employeeName, 'Designation:', record.designation, rowY);
            rowY += 16;
            drawInfoRow('Employee Code:', empCode, 'Department:', record.department, rowY);
            rowY += 16;
            drawInfoRow('Employment Type:', empType, 'Date of Joining:', formattedJoinDate, rowY);
            rowY += 16;
            drawInfoRow('Bank Account No:', maskedAcc, 'PAN:', maskedPan, rowY);

            // --- ATTENDANCE SUMMARY SECTION ---
            let attY = empY + 105;
            doc.fillColor(primaryColor)
               .fontSize(9.5)
               .font('Helvetica-Bold')
               .text('ATTENDANCE SUMMARY', 40, attY);

            doc.rect(40, attY + 12, 515, 30).strokeColor(borderGray).lineWidth(1).stroke();
            
            // Draw attendance blocks
            const totalCalendarDays = record.totalDaysInMonth || 30;
            const workingDays = record.workingDays || 22;
            const weekends = record.weekendsCount || 8;
            const holidays = record.holidaysCount || 0;
            const paidDays = record.daysAttended || 22;
            const presentDays = record.presentDays || 0;
            const paidLeave = record.paidLeave || 0;
            const unpaidLeave = record.unpaidLeaveDays || 0;
            const lwpDays = record.leave || 0;
            const absentDays = record.absentDays || 0;

            const attHeaders = ['Calendar Days', 'Working Days', 'Weekends', 'Holidays', 'Present Days', 'Paid Leaves', 'LWP Days', 'Absent Days', 'Paid Days'];
            const attValues = [totalCalendarDays, workingDays, weekends, holidays, presentDays, paidLeave, lwpDays, absentDays, paidDays];

            let cellWidth = 515 / 9;
            for (let i = 0; i < 9; i++) {
                let cellX = 40 + (i * cellWidth);
                doc.rect(cellX, attY + 12, cellWidth, 15).fill(tableHeaderBg);
                doc.strokeColor(borderGray).lineWidth(0.5).rect(cellX, attY + 12, cellWidth, 30).stroke();
                
                doc.fillColor(secondaryColor)
                   .fontSize(6)
                   .font('Helvetica-Bold')
                   .text(attHeaders[i].toUpperCase(), cellX, attY + 16, { align: 'center', width: cellWidth });

                doc.fillColor(textBlack)
                   .fontSize(8)
                   .font('Helvetica')
                   .text(attValues[i].toString(), cellX, attY + 31, { align: 'center', width: cellWidth });
            }

            // --- SALARY BREAKDOWN TABLE ---
            let tableY = attY + 55;
            
            // Map snapshot allowances and deductions
            const getAllowanceAmount = (name) => {
                const found = (record.allowancesSnapshot || []).find(a => a.name.toLowerCase().trim() === name.toLowerCase().trim());
                return found ? found.amount : 0;
            };
            const hra = getAllowanceAmount('HRA');
            const medical = getAllowanceAmount('Medical Allowance') || getAllowanceAmount('Medical');
            const conveyance = getAllowanceAmount('Conveyance') || getAllowanceAmount('Conveyance Allowance');
            const special = getAllowanceAmount('Special Allowance') || getAllowanceAmount('Special');
            const bonus = getAllowanceAmount('Bonus');
            const incentives = getAllowanceAmount('Incentives') || getAllowanceAmount('Incentive');
            
            const mappedNames = ['hra', 'medical allowance', 'medical', 'conveyance', 'conveyance allowance', 'special allowance', 'special', 'bonus', 'incentives', 'incentive'];
            const otherAllowances = (record.allowancesSnapshot || [])
                .filter(a => !mappedNames.includes(a.name.toLowerCase().trim()))
                .reduce((sum, a) => sum + a.amount, 0);

            const getDeductionAmount = (name) => {
                const found = (record.customDeductionsSnapshot || []).find(d => d.name.toLowerCase().trim() === name.toLowerCase().trim());
                return found ? found.amount : 0;
            };
            const pf = record.fixedDeductions?.pf || 0;
            const esic = record.fixedDeductions?.esic || 0;
            const pt = getDeductionAmount('Professional Tax') || getDeductionAmount('PT');
            const tds = getDeductionAmount('Income Tax') || getDeductionAmount('TDS') || getDeductionAmount('Tax');
            const lwpDeduction = record.fixedDeductions?.unpaidLeaveDeduction || record.lwpDeduction || 0;
            const loanDeduction = record.fixedDeductions?.loanInstalment || record.fixedDeductions?.advances || 0;

            const mappedDeductionNames = [
                'professional tax', 'pt', 
                'income tax', 'tds', 'tax', 
                'provident fund', 'pf', 'epf', 'employee provident fund',
                'esic', 'esic contribution', 'esi',
                'lwp', 'lwp deduction', 'unpaid leave', 'leave without pay',
                'loan', 'loan deduction', 'loan instalment', 'advance', 'advances'
            ];
            const otherDeductions = (record.customDeductionsSnapshot || [])
                .filter(d => !mappedDeductionNames.includes(d.name.toLowerCase().trim()))
                .reduce((sum, d) => sum + d.amount, 0);

            const totalDeductionsVal = pf + esic + pt + tds + lwpDeduction + loanDeduction + otherDeductions;

            // Prepare list of rows for side-by-side tables
            const earningsRows = [
                { label: 'Basic Salary', val: record.basic },
                { label: 'HRA', val: hra },
                { label: 'Medical Allowance', val: medical },
                { label: 'Conveyance Allowance', val: conveyance },
                { label: 'Special Allowance', val: special },
                { label: 'Other Allowances', val: otherAllowances },
                { label: 'Bonus', val: bonus },
                { label: 'Incentives', val: incentives }
            ].filter(r => r.label === 'Basic Salary' || r.val > 0);

            const deductionsRows = [
                { label: 'Provident Fund (PF)', val: pf },
                { label: 'ESIC', val: esic },
                { label: 'Professional Tax (PT)', val: pt },
                { label: 'Income Tax (TDS)', val: tds },
                { label: 'LWP Deduction', val: lwpDeduction },
                { label: 'Loan Deduction', val: loanDeduction }
            ].filter(r => r.val > 0);

            // Add custom deductions with their actual names if they are greater than 0
            const customDeds = (record.customDeductionsSnapshot || [])
                .filter(d => !mappedDeductionNames.includes(d.name.toLowerCase().trim()) && d.amount > 0)
                .map(d => ({ label: d.name, val: d.amount }));
            
            deductionsRows.push(...customDeds);

            const tableRowsCount = Math.max(earningsRows.length, deductionsRows.length);

            // Table Header Rects
            doc.rect(40, tableY, 252, 18).fill(primaryColor);
            doc.rect(302, tableY, 253, 18).fill(primaryColor);

            doc.fillColor('#FFFFFF')
               .fontSize(8.5)
               .font('Helvetica-Bold')
               .text('EARNINGS', 50, tableY + 5)
               .text('AMOUNT', 220, tableY + 5, { align: 'right', width: 62 })
               .text('DEDUCTIONS', 312, tableY + 5)
               .text('AMOUNT', 482, tableY + 5, { align: 'right', width: 62 });

            let curRowY = tableY + 18;
            doc.font('Helvetica').fontSize(8).fillColor(textBlack);

            for (let i = 0; i < tableRowsCount; i++) {
                // Alternating row background
                if (i % 2 === 1) {
                    doc.rect(40, curRowY, 252, 16).fill(tableHeaderBg);
                    doc.rect(302, curRowY, 253, 16).fill(tableHeaderBg);
                }

                doc.fillColor(textBlack);

                // Earnings
                if (i < earningsRows.length) {
                    const r = earningsRows[i];
                    doc.text(r.label, 50, curRowY + 4)
                       .text(formatCurrency(r.val), 200, curRowY + 4, { align: 'right', width: 82 });
                }

                // Deductions
                if (i < deductionsRows.length) {
                    const r = deductionsRows[i];
                    doc.text(r.label, 312, curRowY + 4)
                       .text(formatCurrency(r.val), 462, curRowY + 4, { align: 'right', width: 82 });
                }

                // Draw cell borders
                doc.strokeColor(borderGray).lineWidth(0.5)
                   .moveTo(40, curRowY + 16).lineTo(292, curRowY + 16)
                   .moveTo(302, curRowY + 16).lineTo(555, curRowY + 16)
                   .moveTo(40, curRowY).lineTo(40, curRowY + 16)
                   .moveTo(292, curRowY).lineTo(292, curRowY + 16)
                   .moveTo(302, curRowY).lineTo(302, curRowY + 16)
                   .moveTo(555, curRowY).lineTo(555, curRowY + 16)
                   .stroke();

                curRowY += 16;
            }

            // Totals Row
            doc.rect(40, curRowY, 252, 16).fill('#E5E7EB');
            doc.rect(302, curRowY, 253, 16).fill('#E5E7EB');

            doc.fillColor(textBlack).font('Helvetica-Bold').fontSize(8);
            doc.text('Gross Earnings', 50, curRowY + 4)
               .text(formatCurrency(record.grossTotal), 200, curRowY + 4, { align: 'right', width: 82 })
               .text('Total Deductions', 312, curRowY + 4)
               .text(formatCurrency(totalDeductionsVal), 462, curRowY + 4, { align: 'right', width: 82 });

            doc.strokeColor(borderGray).lineWidth(0.5)
               .moveTo(40, curRowY + 16).lineTo(292, curRowY + 16)
               .moveTo(302, curRowY + 16).lineTo(555, curRowY + 16)
               .moveTo(40, curRowY).lineTo(40, curRowY + 16)
               .moveTo(292, curRowY).lineTo(292, curRowY + 16)
               .moveTo(302, curRowY).lineTo(302, curRowY + 16)
               .moveTo(555, curRowY).lineTo(555, curRowY + 16)
               .stroke();

            // Extra Space
            curRowY += 26;

            // Monthly CTC Info
            doc.fontSize(8).font('Helvetica-Bold').fillColor(secondaryColor)
               .text(`Monthly CTC: ${formatCurrency(record.ctc)}`, 45, curRowY)
               .text(`PF UAN/ID: ${pfNumber} | ESIC Number: ${esicNumber}`, 250, curRowY, { align: 'right', width: 300 });

            curRowY += 18;

            // --- NET PAYABLE BOX ---
            doc.rect(40, curRowY, 515, 38).fill(primaryColor);
            
            doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(11)
               .text('NET SALARY / IN-HAND SALARY', 52, curRowY + 13);
            
            doc.fontSize(13)
               .text(formatCurrency(record.netPayable), 380, curRowY + 12, { align: 'right', width: 160 });

            curRowY += 46;

            // In Words
            doc.fontSize(8.5).font('Helvetica-Bold').fillColor(primaryColor)
               .text('Amount in Words:', 45, curRowY)
               .font('Helvetica-Oblique').fillColor(textBlack)
               .text(numberToWords(record.netPayable), 135, curRowY);

            curRowY += 35;

            // --- FOOTER SIGNATURES & DISCLAIMER ---
            doc.strokeColor(borderGray).lineWidth(0.5)
               .moveTo(40, curRowY).lineTo(555, curRowY).stroke();

            curRowY += 10;
            doc.fontSize(7.5).font('Helvetica').fillColor(secondaryColor)
               .text('This is a system-generated payslip and does not require a physical signature.', 40, curRowY, { align: 'center', width: 515 })
               .text(`${companyName} | Generated on ${new Date().toLocaleString('en-IN')}`, 40, curRowY + 11, { align: 'center', width: 515 });

            // End document
            doc.end();

            stream.on('finish', () => {
                resolve(outputPath);
            });

            stream.on('error', (err) => {
                reject(err);
            });
        } catch (err) {
            reject(err);
        }
    });
};

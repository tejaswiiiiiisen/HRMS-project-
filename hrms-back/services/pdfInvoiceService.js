const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

exports.generateInvoicePDF = async ({ invoiceNumber, issueDate, dueDate, orgName, billingEmail, planName, billingCycle, amount }) => {
   return new Promise((resolve, reject) => {
      try {
         // Define output path in uploads/invoices
         const uploadsDir = path.join(__dirname, '..', 'uploads', 'invoices');
         if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
         }

         const relativePath = `uploads/invoices/invoice-${invoiceNumber}.pdf`;
         const outputPath = path.join(__dirname, '..', relativePath);

         const doc = new PDFDocument({ size: 'A4', margin: 50 });
         const stream = fs.createWriteStream(outputPath);
         doc.pipe(stream);

         // Colors matching branding
         const primaryColor = '#6D5DFD'; // Purple
         const secondaryColor = '#1E293B'; // Dark slate
         const textMuted = '#64748B'; // Muted gray
         const borderGray = '#E2E8F0';

         // --- HEADER ---
         doc.fillColor(primaryColor)
            .fontSize(22)
            .font('Helvetica-Bold')
            .text('HRMS PORTAL', 50, 50);

         doc.fontSize(8)
            .font('Helvetica-Bold')
            .fillColor(textMuted)
            .text('HRMS TECHNOLOGIES PVT. LTD.', 50, 75)
            .font('Helvetica')
            .text('Siddhart Nagar, Mayo Link Road', 50, 88)
            .text('Ajmer-305001, Rajasthan, India', 50, 101)
            .text('GSTIN: 29XXXXX1234X1ZX | Ph: +91 800 123 4567', 50, 114)
            .text('Email: support@hrms.com', 50, 127);

         doc.fontSize(14)
            .font('Helvetica-Bold')
            .fillColor(secondaryColor)
            .text('INVOICE', 400, 50, { align: 'right' });

         doc.fontSize(10)
            .font('Helvetica-Bold')
            .fillColor(primaryColor)
            .text(`#${invoiceNumber}`, 400, 70, { align: 'right' });

         // Horizontal line
         doc.strokeColor(primaryColor)
            .lineWidth(2)
            .moveTo(50, 145)
            .lineTo(545, 145)
            .stroke();

         // --- INVOICE DETAILS ---
         const formatDate = (date) => {
            return new Date(date).toLocaleDateString('en-US', {
               year: 'numeric',
               month: 'long',
               day: 'numeric'
            });
         };

         doc.fontSize(9)
            .font('Helvetica-Bold')
            .fillColor(secondaryColor)
            .text('BILLED TO:', 50, 160);

         doc.font('Helvetica')
            .fillColor('#000000')
            .text(orgName, 50, 175)
            .text(billingEmail, 50, 190);

         doc.fontSize(9)
            .font('Helvetica-Bold')
            .fillColor(secondaryColor)
            .text('INVOICE DATE:', 320, 160)
            .font('Helvetica')
            .fillColor('#000000')
            .text(formatDate(issueDate), 420, 160)
            .font('Helvetica-Bold')
            .fillColor(secondaryColor)
            .text('DUE DATE:', 320, 178)
            .font('Helvetica')
            .fillColor('#000000')
            .text(formatDate(dueDate), 420, 178);

         // Divider
         doc.strokeColor(borderGray)
            .lineWidth(0.5)
            .moveTo(50, 220)
            .lineTo(545, 220)
            .stroke();

         // --- ITEMS TABLE ---
         const tableTop = 240;

         // Header Background
         doc.rect(50, tableTop, 495, 20).fill(primaryColor);

         doc.fontSize(9)
            .font('Helvetica-Bold')
            .fillColor('#FFFFFF')
            .text('DESCRIPTION', 60, tableTop + 6)
            .text('BILLING CYCLE', 250, tableTop + 6)
            .text('AMOUNT', 450, tableTop + 6, { align: 'right', width: 85 });

         // Row Data
         const rowY = tableTop + 20;
         doc.fillColor('#000000').font('Helvetica');

         // Draw border line
         doc.strokeColor(borderGray)
            .lineWidth(0.5)
            .moveTo(50, rowY)
            .lineTo(50, rowY + 30)
            .moveTo(240, rowY)
            .lineTo(240, rowY + 30)
            .moveTo(380, rowY)
            .lineTo(380, rowY + 30)
            .moveTo(545, rowY)
            .lineTo(545, rowY + 30)
            .moveTo(50, rowY + 30)
            .lineTo(545, rowY + 30)
            .stroke();

         // Row Texts
         doc.text(`HRMS - ${planName} Subscription Plan`, 60, rowY + 10)
            .text(billingCycle.charAt(0).toUpperCase() + billingCycle.slice(1), 250, rowY + 10)
            .text(`INR ${Number(amount).toFixed(2)}`, 450, rowY + 10, { align: 'right', width: 85 });

         const totalY = rowY + 50;

         // --- TOTAL ---
         doc.rect(320, totalY, 225, 30).fill('#F8FAFC');
         doc.strokeColor(borderGray)
            .lineWidth(0.5)
            .rect(320, totalY, 225, 30)
            .stroke();

         doc.fillColor(secondaryColor)
            .font('Helvetica-Bold')
            .fontSize(10)
            .text('TOTAL PAID (INR)', 335, totalY + 10)
            .text(`INR ${Number(amount).toFixed(2)}`, 450, totalY + 10, { align: 'right', width: 85 });

         // --- FOOTER ---
         const footerY = totalY + 80;
         doc.fontSize(8)
            .font('Helvetica')
            .fillColor(textMuted)
            .text('Thank you for choosing HRMS! Your account has been activated.', 50, footerY, { align: 'center', width: 495 })
            .text('This is a computer-generated document. No signature is required.', 50, footerY + 15, { align: 'center', width: 495 })
            .text('If you have any questions about this invoice, please reach out to support@hrms.com.', 50, footerY + 30, { align: 'center', width: 495 });

         doc.end();

         stream.on('finish', () => {
            resolve(relativePath);
         });

         stream.on('error', (err) => {
            reject(err);
         });
      } catch (error) {
         reject(error);
      }
   });
};

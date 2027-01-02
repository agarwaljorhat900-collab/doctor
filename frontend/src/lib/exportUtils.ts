import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { formatDateIST } from './istTime';

export interface ExportPatient {
  id: string;
  mrn: string;
  fullName: string;
  age: number;
  gender: string;
  dob: string;
  phone: string;
  email: string;
  address: string;
  bloodGroup: string;
  abhaId: string;
  allergies: string[];
  chronicDiseases: string[];
  currentMedicines: string[];
  previousVisits: Array<{
    visitDate: string;
    doctorName: string;
    chiefComplaint: string;
    diagnosis: string;
    vitals: string;
    prescriptionSummary: string;
  }>;
  createdAt?: string;
}

export interface ExportAppointment {
  bookingId: string;
  patientName: string;
  patientPhone: string;
  specialty: string;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  status: string;
  visitType: string;
}

export interface ExportInvoice {
  invoiceNumber: string;
  patientName: string;
  patientPhone: string;
  subtotal: number;
  discountAmount: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  paidAmount: number;
  paymentMethod: string | null;
  status: string;
  issuedAt: string;
}

export interface ExportBundleInput {
  scopeLabel: string;
  startDate?: string;
  endDate?: string;
  patients: ExportPatient[];
  appointments: ExportAppointment[];
  invoices: ExportInvoice[];
}

function inDateRange(dateStr: string | undefined, start?: string, end?: string): boolean {
  if (!dateStr) return true;
  const d = dateStr.slice(0, 10);
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

function toISTDateKey(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return isoOrDate.slice(0, 10);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function filterBundleByDates(input: ExportBundleInput) {
  const { startDate, endDate } = input;
  const visits = input.patients.flatMap((p) =>
    (p.previousVisits || [])
      .filter((v) => inDateRange(v.visitDate, startDate, endDate))
      .map((v) => ({
        MRN: p.mrn,
        Patient: p.fullName,
        Phone: p.phone,
        VisitDate: v.visitDate,
        Doctor: v.doctorName,
        Complaint: v.chiefComplaint,
        Diagnosis: v.diagnosis,
        Vitals: v.vitals,
        Prescription: v.prescriptionSummary,
      }))
  );

  const appointments = input.appointments.filter((a) =>
    inDateRange(a.appointmentDate, startDate, endDate)
  );

  const invoices = input.invoices.filter((i) =>
    inDateRange(toISTDateKey(i.issuedAt), startDate, endDate)
  );

  return {
    patients: input.patients,
    visits,
    appointments,
    invoices,
  };
}

export function exportBundleToExcel(input: ExportBundleInput): void {
  const filtered = filterBundleByDates(input);
  const wb = XLSX.utils.book_new();

  const patientRows = filtered.patients.map((p) => ({
    MRN: p.mrn,
    Name: p.fullName,
    Age: p.age,
    Gender: p.gender,
    DOB: p.dob,
    Phone: p.phone,
    Email: p.email,
    BloodGroup: p.bloodGroup,
    ABHA: p.abhaId,
    Allergies: p.allergies.join(', '),
    ChronicDiseases: p.chronicDiseases.join(', '),
    CurrentMedicines: p.currentMedicines.join(', '),
    Address: p.address,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(patientRows.length ? patientRows : [{ Info: 'No patients in selection' }]),
    'Patients'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(filtered.visits.length ? filtered.visits : [{ Info: 'No visits in date range' }]),
    'Visit History'
  );

  const aptRows = filtered.appointments.map((a) => ({
    BookingID: a.bookingId,
    Patient: a.patientName,
    Phone: a.patientPhone,
    Date: a.appointmentDate,
    Time: `${a.startTime} - ${a.endTime}`,
    Specialty: a.specialty,
    VisitType: a.visitType,
    Status: a.status,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(aptRows.length ? aptRows : [{ Info: 'No appointments in date range' }]),
    'Appointments'
  );

  const billRows = filtered.invoices.map((i) => ({
    InvoiceNumber: i.invoiceNumber,
    DateIST: toISTDateKey(i.issuedAt),
    Patient: i.patientName,
    Phone: i.patientPhone,
    Subtotal: i.subtotal,
    Discount: i.discountAmount,
    GSTRate: `${i.gstRate}%`,
    GSTAmount: i.gstAmount,
    Total: i.totalAmount,
    Paid: i.paidAmount,
    Balance: Math.max(0, Number((i.totalAmount - i.paidAmount).toFixed(2))),
    Method: i.paymentMethod || '-',
    Status: i.status,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(billRows.length ? billRows : [{ Info: 'No bills in date range' }]),
    'Bills'
  );

  const safeName = input.scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(wb, `clinic-export-${safeName}.xlsx`);
}

export function exportBundleToPdf(input: ExportBundleInput): void {
  const filtered = filterBundleByDates(input);
  const doc = new jsPDF();
  let y = 16;

  const ensureSpace = (needed = 12) => {
    if (y + needed > 282) {
      doc.addPage();
      y = 16;
    }
  };

  doc.setFontSize(15);
  doc.text(`Clinic Export — ${input.scopeLabel}`, 14, y);
  y += 6;
  doc.setFontSize(9);
  doc.text(
    `Date Filter: ${input.startDate || 'All'} to ${input.endDate || 'All'} (IST)`,
    14,
    y
  );
  y += 8;

  doc.setFontSize(11);
  doc.text(`1. Patients (${filtered.patients.length})`, 14, y);
  y += 6;
  doc.setFontSize(8.5);
  for (const p of filtered.patients) {
    ensureSpace(10);
    doc.text(
      `${p.mrn} | ${p.fullName} | ${p.age}y ${p.gender} | ${p.phone} | Blood: ${p.bloodGroup}`,
      14,
      y
    );
    y += 5;
  }

  y += 4;
  ensureSpace(14);
  doc.setFontSize(11);
  doc.text(`2. Visit History (${filtered.visits.length})`, 14, y);
  y += 6;
  doc.setFontSize(8.5);
  for (const v of filtered.visits) {
    ensureSpace(10);
    doc.text(
      `${v.VisitDate} | ${v.Patient} (${v.MRN}) | Dx: ${v.Diagnosis || '-'} | Rx: ${v.Prescription || '-'}`,
      14,
      y
    );
    y += 5;
  }

  y += 4;
  ensureSpace(14);
  doc.setFontSize(11);
  doc.text(`3. Appointments (${filtered.appointments.length})`, 14, y);
  y += 6;
  doc.setFontSize(8.5);
  for (const a of filtered.appointments) {
    ensureSpace(10);
    doc.text(
      `${a.bookingId} | ${formatDateIST(a.appointmentDate)} ${a.startTime} | ${a.patientName} | ${a.status}`,
      14,
      y
    );
    y += 5;
  }

  y += 4;
  ensureSpace(14);
  doc.setFontSize(11);
  doc.text(`4. Bills & Invoices (${filtered.invoices.length})`, 14, y);
  y += 6;
  doc.setFontSize(8.5);
  for (const inv of filtered.invoices) {
    ensureSpace(10);
    doc.text(
      `${inv.invoiceNumber} | ${toISTDateKey(inv.issuedAt)} | ${inv.patientName} | Total: INR ${inv.totalAmount} | Paid: INR ${inv.paidAmount} | ${inv.status.toUpperCase()}`,
      14,
      y
    );
    y += 5;
  }

  const safeName = input.scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`clinic-export-${safeName}.pdf`);
}

function escHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function exportBundleToWord(input: ExportBundleInput): void {
  const filtered = filterBundleByDates(input);
  const html = `
  <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
  <head><meta charset="utf-8"><title>Clinic Export</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #1e293b; }
    h1 { color: #0f172a; font-size: 16pt; }
    h2 { color: #1d4ed8; font-size: 13pt; margin-top: 18px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 9.5pt; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
    th { background: #f1f5f9; }
  </style></head><body>
  <h1>Clinic Export — ${escHtml(input.scopeLabel)}</h1>
  <p>Date Filter (IST): ${escHtml(input.startDate || 'All')} to ${escHtml(input.endDate || 'All')}</p>

  <h2>1. Patient Details (${filtered.patients.length})</h2>
  <table><tr><th>MRN</th><th>Name</th><th>Age/Gender</th><th>Phone</th><th>Blood Group</th><th>Allergies</th><th>Chronic Conditions</th></tr>
  ${filtered.patients
    .map(
      (p) =>
        `<tr><td>${escHtml(p.mrn)}</td><td>${escHtml(p.fullName)}</td><td>${p.age}y ${escHtml(
          p.gender
        )}</td><td>${escHtml(p.phone)}</td><td>${escHtml(p.bloodGroup)}</td><td>${escHtml(
          p.allergies.join(', ')
        )}</td><td>${escHtml(p.chronicDiseases.join(', '))}</td></tr>`
    )
    .join('')}
  </table>

  <h2>2. Visit History (${filtered.visits.length})</h2>
  <table><tr><th>Date</th><th>MRN</th><th>Patient</th><th>Complaint</th><th>Diagnosis</th><th>Prescription</th></tr>
  ${filtered.visits
    .map(
      (v) =>
        `<tr><td>${escHtml(v.VisitDate)}</td><td>${escHtml(v.MRN)}</td><td>${escHtml(
          v.Patient
        )}</td><td>${escHtml(v.Complaint)}</td><td>${escHtml(v.Diagnosis)}</td><td>${escHtml(
          v.Prescription
        )}</td></tr>`
    )
    .join('')}
  </table>

  <h2>3. Appointments (${filtered.appointments.length})</h2>
  <table><tr><th>Booking ID</th><th>Date</th><th>Time</th><th>Patient</th><th>Specialty</th><th>Status</th></tr>
  ${filtered.appointments
    .map(
      (a) =>
        `<tr><td>${escHtml(a.bookingId)}</td><td>${escHtml(a.appointmentDate)}</td><td>${escHtml(
          a.startTime
        )}</td><td>${escHtml(a.patientName)}</td><td>${escHtml(a.specialty)}</td><td>${escHtml(
          a.status
        )}</td></tr>`
    )
    .join('')}
  </table>

  <h2>4. Bills &amp; Invoices (${filtered.invoices.length})</h2>
  <table><tr><th>Invoice #</th><th>Date (IST)</th><th>Patient</th><th>Total (₹)</th><th>Paid (₹)</th><th>Method</th><th>Status</th></tr>
  ${filtered.invoices
    .map(
      (i) =>
        `<tr><td>${escHtml(i.invoiceNumber)}</td><td>${escHtml(
          toISTDateKey(i.issuedAt)
        )}</td><td>${escHtml(i.patientName)}</td><td>₹${i.totalAmount}</td><td>₹${
          i.paidAmount
        }</td><td>${escHtml(i.paymentMethod || '-')}</td><td>${escHtml(
          i.status.toUpperCase()
        )}</td></tr>`
    )
    .join('')}
  </table>
  </body></html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = input.scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  a.href = url;
  a.download = `clinic-export-${safeName}.doc`;
  a.click();
  URL.revokeObjectURL(url);
}

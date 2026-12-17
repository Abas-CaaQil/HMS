// One definition per collection drives its table, form, search and permissions.
const f = (key, label, type = "text", extra = {}) => ({ key, label, type, ...extra });
const ref = (key, label, to) => f(key, label, "ref", { to });
const pick = (key, label, options) => f(key, label, "select", { options });

export const STATUSES = ["Scheduled", "Completed", "Cancelled"];
export const METHODS = ["Cash", "Mobile money", "Card", "Insurance"];
export const ROLES = ["admin","doctor","staff"];
// Older staff accounts retain their narrower database permissions until reassigned.
export const roleGroup = role => ["cashier","receptionist"].includes(role) ? "staff" : ROLES.includes(role) ? role : null;
export const duties = {
  admin:"Manage accounts, doctors, departments, reports and backups.",
  doctor:"Review assigned patients, run consultations and write clinical notes.",
  staff:"Register patients, schedule appointments, manage check-ins and collect payments.",
  receptionist:"Register patients, schedule appointments and manage check-ins.",
  cashier:"Record payments, issue receipts and reconcile balances."
};
const ALL = [...ROLES, "receptionist", "cashier"];
const FRONT = ["admin", "staff", "receptionist"];
const MONEY = ["admin", "staff", "cashier"];

export const SCHEMA = {
  patients: { title: "Patients", one: "patient", icon: "users", read: ALL, write: FRONT,
    fields: [f("name", "Full name"), f("age", "Age", "number"), pick("gender", "Gender", ["Female", "Male"]),
      f("phone", "Phone", "tel",{optional:true}), pick("blood", "Blood group", ["Unknown", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
      f("address", "Address")] },
  doctors: { title: "Doctors", one: "doctor", icon: "stethoscope", read: ALL, write: ["admin"],
    fields: [f("name", "Full name"), ref("departmentId", "Department", "departments"),
      f("specialty", "Specialty"), f("phone", "Phone", "tel",{optional:true})] },
  departments: { title: "Departments", one: "department", icon: "building-2", read: ALL, write: ["admin"],
    fields: [f("name", "Name"), f("location", "Location")] },
  appointments: { title: "Appointments", one: "appointment", icon: "calendar-days", read: [...FRONT, "doctor"], write: FRONT,
    fields: [ref("patientId", "Patient", "patients"), ref("doctorId", "Doctor", "doctors"),
      f("date", "Date", "date"), f("time", "Time", "time"), f("reason", "Reason"), pick("status", "Status", STATUSES)] },
  records: { title: "Medical records", one: "record", icon: "clipboard-plus", read: ["admin", "doctor"], write: ["admin", "doctor"],
    fields: [ref("patientId", "Patient", "patients"), ref("doctorId", "Doctor", "doctors"), f("date", "Date", "date"),
      f("diagnosis", "Diagnosis", "textarea"), f("treatment", "Treatment", "textarea"),
      f("prescription", "Prescription", "textarea", {optional:true}), f("lab", "Lab results", "textarea", {optional:true})] },
  medicines: { title: "Inventory", one: "medicine", icon: "package", read: ["admin","staff","doctor"], write: ["admin","staff"],
    fields: [f("name","Medicine"), f("batch","Batch"), f("quantity","Stock","number"),
      f("threshold","Low stock at","number"), f("expiry","Expiry","date")] },
  bills: { title: "Billing", one: "bill", icon: "receipt", read: MONEY, write: MONEY,
    fields: [ref("patientId", "Patient", "patients"), f("date", "Date", "date"),
      f("description", "Service"), f("total", "Total (USD)", "number")] }
};

// A record cannot be deleted while these collections still point to it.
export const LINKS = {
  patients: ["patientId", ["appointments", "records", "bills"]],
  doctors: ["doctorId", ["appointments", "records"]],
  departments: ["departmentId", ["doctors"]]
};

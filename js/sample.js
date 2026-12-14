// Fictional demo data. Fixed IDs mean loading twice never creates duplicates.
export function sampleData() {
  const day = new Date().toLocaleDateString("en-CA");
  const rows = (prefix, keys, list) => list.map((v, i) =>
    ({ id: prefix + (i + 1), ...Object.fromEntries(keys.map((k, j) => [k, v[j]])) }));
  return {
    departments: rows("dep", ["name", "location"],
      [["General Medicine", "Block A"], ["Pediatrics", "Block B"], ["Cardiology", "Block C"]]),
    doctors: rows("doc", ["name", "departmentId", "specialty", "phone"], [
      ["Dr. Amina Warsame", "dep1", "General practice", "000-100-001"],
      ["Dr. Yusuf Ali", "dep2", "Child health", "000-100-002"],
      ["Dr. Hodan Farah", "dep3", "Heart care", "000-100-003"]]),
    patients: rows("pat", ["name", "age", "gender", "phone", "blood", "address"], [
      ["Sahra Nur", 29, "Female", "000-200-001", "O+", "Sample Street 1"],
      ["Mohamed Abdi", 54, "Male", "000-200-002", "A+", "Sample Street 2"],
      ["Ilhan Osman", 7, "Female", "000-200-003", "B+", "Sample Street 3"],
      ["Bashir Hassan", 41, "Male", "000-200-004", "Unknown", "Sample Street 4"]]),
    appointments: rows("apt", ["patientId", "doctorId", "date", "time", "reason", "status"], [
      ["pat1", "doc1", day, "09:00", "Fever", "Scheduled"],
      ["pat2", "doc3", day, "10:30", "Blood pressure review", "Completed"],
      ["pat3", "doc2", day, "11:15", "Cough", "Scheduled"]]),
    records: rows("rec", ["patientId", "doctorId", "date", "diagnosis", "treatment"],
      [["pat2", "doc3", day, "High blood pressure", "Lifestyle advice and follow-up in one month"]]),
    bills: rows("bil", ["patientId", "date", "description", "total", "paid", "payments"], [
      ["pat1", day, "Consultation", 20, 20, [{ amount: 20, method: "Cash", date: day }]],
      ["pat2", day, "Consultation and ECG", 60, 40, [{ amount: 40, method: "Mobile money", date: day }]],
      ["pat3", day, "Pediatric visit", 25, 0, []]])
  };
}

# E5 Hospital Management System

A web-based system for managing patients, doctors, appointments, medical records and billing. Built by university group E5.

## Features
- Dashboard with live statistics
- Patient, doctor and department management
- Appointment booking
- Medical records and patient history
- Billing, printable receipts and reports
- Admin, Staff and Doctor roles
- JSON backup and restore

## Technologies
HTML, CSS, JavaScript, Firebase Authentication, Firestore, Lucide icons, GitHub Pages

## Setup
1. Create a Firebase project and add your config to `js/firebase.js`.
2. Enable Email/Password authentication.
3. Create a Firestore database and publish `firestore.rules`.
4. Create users, then add `users/{UID}` documents with `name` and `role` (`admin`, `staff` or `doctor`).
5. Run with Live Server or deploy to GitHub Pages.

> Demo project: use fictional data only.

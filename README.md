# College Attendance Management System

**Government Arts and Science College, Mettur**  
**Department of Computer Science**

## Requirements
- Node.js 20 or newer
- VS Code (recommended)

## Quick start on Windows
Open the folder that contains `package.json` and double-click **START-APP.bat**. It installs what is needed the first time and starts the app.
Then open `http://localhost:3000` in Chrome. (If port 3000 is busy, close the other program or see the note at the end.)

## Database (MongoDB Atlas)
Before the first start, follow **SETUP-TAMIL.md** (copy `.env.example` to `.env`, then `npm run migrate`).

## Setup on Windows
1. Extract this ZIP file.
2. Open the extracted `College-Attendance-Management` folder in VS Code.
3. Open Terminal > New Terminal.
4. Run:

```powershell
npm install
```

5. Create or update your own administrator login:

```powershell
npm run create-admin
```

Enter a username, password (at least 8 characters), and full name. The script stores the password as a bcrypt hash in the MongoDB database.

6. Start the application:

```powershell
npm start
```

7. Open `http://localhost:3000` in Chrome.

## First login
Sign in with your existing (migrated) admin account. For a brand new install, run `npm run create-admin`.

## Year-wise passwords (1st / 2nd / 3rd year)
Admin login password is unchanged. To mark attendance for a year you must also enter that year's own password.
Default year passwords (change them!):
- 1st Year: `Year1@123`
- 2nd Year: `Year2@123`
- 3rd Year: `Year3@123`

Change from the app (Daily Attendance > unlock year > "Change year password") or with:

```powershell
npm run set-year-password
```

## Passwords and commands (all of them)
| What | Default | Change it with |
|---|---|---|
| Admin login | your own | `npm run create-admin` |
| 1st / 2nd / 3rd year attendance | `Year1@123`, `Year2@123`, `Year3@123` | `npm run set-year-password` |
| Unhide the student list | `Students@123` | `npm run set-students-password` |
| Final reports (view + PDF download) | `Reports@123` | `npm run set-reports-password` |

The student-list and reports passwords can also be changed inside the app (🔑 Change password button).
Defaults are only created when no password exists yet, so passwords you already set are kept.

## Register numbers
A register number must be unique **inside one year**. The same number can be used in a different year (for example `001` in 1st year and `001` in 2nd year).
Adding or editing a student with a register number that already exists in the same year shows an alert and nothing is saved.

## Reset
Reports page (or Daily Attendance page) > **Reset** on a year: enter that year's password and a new start date.
That year's attendance is cleared and counting starts from the chosen date. Students stay; other years are not touched.

## Dashboard, hide/unhide and reports
- On the dashboard, tap Present / Absent / Late on a year card to see the student names (also Not marked).
- The student list hides right after adding or editing a student. Unhide needs the student-list password.
- Final Reports are locked. Enter the reports password to view and download All / 1st / 2nd / 3rd year PDFs.
- Dashboard shows today's Present / Absent / Late separately for 1st, 2nd and 3rd year.
- Students page: the list is hidden by default and after every add/edit. Click **Unhide students** to view, edit or delete.
- Final report PDF (All Years or one year) shows **Total Students**, and **Class In-charge** and **HOD** signature lines at the bottom.

## Features
- College-branded administrator login and dashboard
- Add, edit, search, and delete students
- Start date per student; no end-date field
- Daily attendance using Present / Absent / Late radio buttons
- Attendance history saved by date in MongoDB
- Final report for each student and all students
- Percentage formula: `Present Days / 90 * 100` (capped at 100%). Late and Absent are displayed separately and are not counted as Present.
- Individual and all-student PDF reports: click PDF, then choose **Save as PDF** in the browser print dialog.

## Notes
- Attendance is saved for the selected date. Mark each date only once; saving again updates that date's status.
- This build uses a fixed 90-day denominator as requested. If your college later wants percentage based on actual working days, the calculation rule should be changed.
- For deployment, set a long random `SESSION_SECRET` in a `.env` file and use HTTPS.

- If port 3000 is already in use, create a file named `.env` in this folder containing `PORT=3001`, then open `http://localhost:3001`.

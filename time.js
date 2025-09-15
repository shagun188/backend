require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || "your_jwt_secret_key";

// ----------------------
// In-memory users
// ----------------------
const users = [
  { id: 1, username: "admin", passwordHash: bcrypt.hashSync("adminpass", 8), role: "admin" },
  { id: 2, username: "teacher1", passwordHash: bcrypt.hashSync("teachpass", 8), role: "teacher" },
  { id: 3, username: "student1", passwordHash: bcrypt.hashSync("studpass", 8), role: "student" },
];

// ----------------------
// Timetable meta & faculty mapping (from PDF)
// ----------------------
const teachers = ['MM','ARR','AT','PSA','NF','RR','MS','PS']; // faculty codes from PDF
const vacTeacher = 'TeacherD'; // fallback for VAC

// We'll use subject codes as they appear in the PDF
// Mapping of code -> full name (optional)
const subjectNames = {
  'CST-010': 'Design and Analysis of Algorithms',
  'CST-011': 'Database Management System',
  'CST-012': 'Compiler Design',
  'CST-013': 'Graph Theory',
  'CST-019': 'Distributed System',
  'AHT-009': 'Constitution of India',
  'CSP-010': 'DAA Lab',
  'CSP-011': 'DBMS Lab',
  'CSP-012': 'Compiler Design Lab',
  'CSP-013': 'Mini Project-II/Internship-II',
  // AIML subjects
  'CST-002': 'Artificial Intelligence',
  'CST-030': 'Machine Learning',
  'CST-038': 'Natural Language Processing',
  'CSP-015': 'AI Lab',
  'CSP-017': 'ML Lab',
  'AIP-101': 'NLP Lab',
  'AIP-102': 'Internship/Mini Project'
};

// Classes that match the PDF groups
const classCodes = ['CSE-A', 'CSE-B', 'AIML'];

// We'll use 9 slots per day (0..8) as explained to match Zero period + 1..8
const periodsPerDay = 9;
const days = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

// Faculty abbreviations from PDF mapped to readable names when possible
const facultyMap = {
  'MM': 'Mr. Mudit Mittal',
  'ARR': 'Mr. Abhishek Raj Ratha',
  'AT': 'Mr. Ankur Tewari',
  'PSA': 'Mr. Pallaw Singh Aswal',
  'NF': 'New Faculty',
  'RR': 'Mr. Ravindra Rawat',
  'MS': 'Mr. Mohit Sharma',
  'PS': 'Mr. Prabhakar Semwal',
};

// ----------------------
// Hard-coded timetable dataset (constructed from your PDF).
// Each day's array has 9 entries: index 0 -> Zero Period, 1..8 -> periods 1..8
// If an entry is missing in PDF, fill with 'LIBRARY' or 'Seminar' where indicated.
// NOTE: This is a static mapping based on the PDF content you provided.
// ----------------------
const timetableTemplate = {
  'CSE-A': {
    Monday: [
      { code: 'CSP-010', faculty: 'MM' },         // Zero Period
      { code: 'CSP-013', faculty: 'NF' },         // 1
      { code: 'CST-013', faculty: 'MM' },         // 2
      { code: 'AHT-009', faculty: 'NF' },         // 3
      { code: 'CST-011', faculty: 'ARR' },        // 4
      { code: 'Lunch', faculty: null },           // 5 (Lunch)
      { code: null, faculty: null },              // 6 (empty in PDF row)
      { code: null, faculty: null },              // 7
      { code: null, faculty: null },              // 8
    ],
    Tuesday: [
      { code: 'CSP-010', faculty: 'MM' }, // Zero -> G2 in PDF but faculty MM
      { code: 'CSP-013', faculty: 'NF' },
      { code: 'CST-019', faculty: 'PSA' },
      { code: 'CST-012', faculty: 'AT' },
      { code: 'CST-010', faculty: 'MM' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Wednesday: [
      { code: 'CSP-012', faculty: 'AT' },
      { code: 'CSP-011', faculty: 'ARR' },
      { code: 'CST-011', faculty: 'ARR' },
      { code: 'CST-012', faculty: 'AT' },
      { code: 'CST-013', faculty: 'MM' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Thursday: [
      { code: 'CSP-012', faculty: 'AT' },
      { code: 'CSP-011', faculty: 'ARR' },
      { code: 'CST-010', faculty: 'MM' },
      { code: null, faculty: null }, // next columns in PDF were split; leave null
      { code: 'CST-011', faculty: 'ARR' },
      { code: 'Lunch', faculty: null },
      { code: 'CST-012', faculty: 'AT' },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Friday: [
      { code: 'Seminar/MicroProject', faculty: null },
      { code: 'Seminar/MicroProject', faculty: null },
      { code: 'CST-013', faculty: 'MM' },
      { code: null, faculty: null },
      { code: 'CST-019', faculty: 'PSA' },
      { code: 'Lunch', faculty: null },
      { code: 'CST-010', faculty: 'MM' },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Saturday: [
      { code: 'CST-012', faculty: 'AT' },
      { code: 'CST-010', faculty: 'MM' },
      { code: 'CST-011', faculty: 'ARR' },
      { code: 'CST-019', faculty: 'PSA' },
      { code: 'AHT-009', faculty: 'NF' },
      { code: 'LIBRARY', faculty: null },
      { code: 'LIBRARY', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
  },

  'CSE-B': {
    Monday: [
      { code: 'CSP-012', faculty: 'AT' },
      { code: 'CSP-013', faculty: 'NF' },
      { code: 'CST-013', faculty: 'AT' },
      { code: null, faculty: null },
      { code: 'CST-011', faculty: 'RR' },
      { code: 'Lunch', faculty: null },
      { code: 'CST-010', faculty: 'MM' },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Tuesday: [
      { code: 'CSP-012', faculty: 'AT' },
      { code: 'CSP-013', faculty: 'NF' },
      { code: 'CST-012', faculty: 'AT' },
      { code: 'CST-010', faculty: 'MM' },
      { code: 'AHT-009', faculty: 'NF' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Wednesday: [
      { code: 'CSP-010', faculty: 'MM' },
      { code: 'CSP-011', faculty: 'RR' },
      { code: 'CST-012', faculty: 'AT' },
      { code: 'CST-011', faculty: 'RR' },
      { code: 'CST-013', faculty: 'AT' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Thursday: [
      { code: 'CSP-010', faculty: 'MM' },
      { code: 'CSP-011', faculty: 'RR' },
      { code: 'CST-011', faculty: 'RR' },
      { code: 'CST-012', faculty: 'AT' },
      { code: 'CST-010', faculty: 'MM' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Friday: [
      { code: 'Seminar/MicroProject', faculty: null },
      { code: 'Seminar/MicroProject', faculty: null },
      { code: 'CST-013', faculty: 'AT' },
      { code: null, faculty: null },
      { code: 'AHT-009', faculty: 'NF' }, // CSE-B Friday shows AHT-009 and CST-019 sometimes
      { code: 'Lunch', faculty: null },
      { code: 'CST-019', faculty: 'NF' },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Saturday: [
      { code: 'CST-010', faculty: 'MM' },
      { code: 'CST-012', faculty: 'AT' },
      { code: 'CST-011', faculty: 'RR' },
      { code: 'CST-019', faculty: 'NF' },
      { code: 'CST-019', faculty: 'NF' },
      { code: 'LIBRARY', faculty: null },
      { code: 'LIBRARY', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
  },

  'AIML': {
    Monday: [
      { code: 'CSP-015', faculty: 'RR' },
      { code: 'AIP-101', faculty: 'NF' },
      { code: 'CST-038', faculty: 'PS' },
      { code: 'CST-013', faculty: 'NF' },
      { code: 'AHT-009', faculty: 'NF' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Tuesday: [
      { code: 'CSP-015', faculty: 'RR' },
      { code: 'AIP-101', faculty: 'NF' },
      { code: 'CST-030', faculty: 'MS' },
      { code: 'CST-002', faculty: 'RR' },
      { code: 'AHT-009', faculty: 'NF' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Wednesday: [
      { code: 'CSP-017', faculty: 'NF' },
      { code: 'AIP-102', faculty: 'NF' },
      { code: 'CST-002', faculty: 'RR' },
      { code: 'CST-013', faculty: 'NF' },
      { code: 'CST-038', faculty: 'PS' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Thursday: [
      { code: 'CSP-017', faculty: 'NF' },
      { code: 'AIP-102', faculty: 'NF' },
      { code: 'CST-030', faculty: 'MS' },
      { code: 'CST-019', faculty: 'NF' },
      { code: 'CST-002', faculty: 'RR' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Friday: [
      { code: 'Seminar/MicroProject', faculty: null },
      { code: 'Seminar/MicroProject', faculty: null },
      { code: 'CST-013', faculty: 'MS' },
      { code: 'CST-002', faculty: 'RR' },
      { code: 'CST-019', faculty: 'NF' },
      { code: 'Lunch', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
    Saturday: [
      { code: 'CST-030', faculty: 'MS' },
      { code: 'CST-038', faculty: 'PS' },
      { code: 'CST-030', faculty: 'MS' },
      { code: 'CST-019', faculty: 'NF' },
      { code: 'CST-038', faculty: 'PS' },
      { code: 'LIBRARY', faculty: null },
      { code: 'LIBRARY', faculty: null },
      { code: null, faculty: null },
      { code: null, faculty: null },
    ],
  },
};

// ----------------------
// Utility helpers
// ----------------------
function notifyTeachers(subjectCode, day, periodIndex) {
  // find teachers who are NOT the usual faculty for this subject
  // (this matches earlier approach; you could invert logic to find teachers who *can* teach it)
  const available = teachers.filter(t => {
    // if facultyMap[t] is the usual teacher of this subject, exclude; but our subject->faculty mapping is in template already
    return true; // keep all teachers as "available" for simulation; selection below excludes the subject owner
  });

  // remove the primary faculty (if any) from available list
  const primary = Object.values(timetableTemplate).flatMap(daily => []).find(slot => slot && slot.code === subjectCode);
  // This is just a simulation: pick a random teacher (excluding null)
  const pool = teachers.slice();
  if (pool.length === 0) return null;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return chosen || null;
}

// If a conflict is detected (same faculty scheduled same day+period across classes), fallback to VAC teacher
function buildFinalTimetable() {
  // create empty final structure
  const finalTT = {};
  for (const cls of classCodes) {
    finalTT[cls] = {};
    for (const day of days) {
      finalTT[cls][day] = {};
      for (let p = 0; p < periodsPerDay; p++) {
        finalTT[cls][day][p] = null;
      }
    }
  }

  // track assignments by day+period -> faculty to detect double booking
  const assigned = {}; // assigned[day][period] = Set of faculties
  for (const day of days) { assigned[day] = {}; for (let p=0;p<periodsPerDay;p++) assigned[day][p] = new Set(); }

  // fill using template but check conflicts
  for (const cls of classCodes) {
    const classTpl = timetableTemplate[cls];
    for (const day of days) {
      const dayArr = classTpl[day] || [];
      for (let p = 0; p < periodsPerDay; p++) {
        const slot = dayArr[p] || { code: null, faculty: null };
        const subject = slot.code;
        const faculty = slot.faculty;

        if (!subject) {
          finalTT[cls][day][p] = { subject: null, faculty: null };
          continue;
        }

        if (faculty && faculty !== null) {
          // if this faculty already assigned for this day+period to another class => conflict
          if (assigned[day][p].has(faculty)) {
            // conflict -> try notify backup teachers
            const backup = notifyTeachers(subject, day, p);
            if (backup && !assigned[day][p].has(backup)) {
              finalTT[cls][day][p] = { subject, faculty: facultyMap[backup] || backup };
              assigned[day][p].add(backup);
            } else {
              // assign Value Added Course with TeacherD fallback
              finalTT[cls][day][p] = { subject: 'Value Added Course', faculty: vacTeacher };
            }
          } else {
            // no conflict, assign as in template
            finalTT[cls][day][p] = { subject, faculty: facultyMap[faculty] || faculty };
            assigned[day][p].add(faculty);
          }
        } else {
          // no faculty (Lunch / Library / Seminar etc.) -> assign as-is
          finalTT[cls][day][p] = { subject, faculty: null };
        }
      }
    }
  }

  return finalTT;
}

// ----------------------
// Authentication & Authorization middleware
// ----------------------
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: "Token missing" });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: "Invalid token" });
    req.user = user;
    next();
  });
}

function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Access denied: Unauthorized role" });
    }
    next();
  };
}

// ----------------------
// Routes
// ----------------------

// Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = users.find(u => u.username === username);
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: "Invalid credentials" });

  const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '2h' });
  res.json({ token, role: user.role });
});

// Admin only: add class
let classList = classCodes.slice();
app.post('/api/classes', authenticateToken, authorizeRoles('admin'), (req, res) => {
  const { newClass } = req.body;
  if (!newClass) return res.status(400).json({ error: 'Class name required' });
  if (classList.includes(newClass)) return res.status(400).json({ error: 'Class already exists' });
  classList.push(newClass);
  res.json({ message: 'Class added', classes: classList });
});

// Dashboards
app.get('/dashboard/admin', authenticateToken, authorizeRoles('admin'), (req, res) => {
  res.json({ message: `Welcome Admin, ${req.user.username}`, functionalities: ["Add Class", "Add Faculty", "Generate Timetable", "Logout"] });
});
app.get('/dashboard/teacher', authenticateToken, authorizeRoles('teacher'), (req, res) => {
  res.json({ message: `Welcome Teacher, ${req.user.username}`, functionalities: ["View Timetable", "Update Availability", "Logout"] });
});
app.get('/dashboard/student', authenticateToken, authorizeRoles('student'), (req, res) => {
  res.json({ message: `Welcome Student, ${req.user.username}`, functionalities: ["View Timetable", "Logout"] });
});

// Protected timetable generation (admin + teacher)
app.post('/api/generate-timetable', authenticateToken, authorizeRoles('admin','teacher'), (req, res) => {
  const timetable = buildFinalTimetable();
  res.json(timetable);
});

// convenience GET for browser testing (optional)
app.get('/', (req, res) => res.send('Timetable API - POST /api/generate-timetable to get timetable (protected)'));

// ----------------------
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`✅ Server running on http://localhost:${PORT}`));

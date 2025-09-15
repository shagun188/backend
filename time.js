 // Load variables from .env file
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
require('dotenv').config();
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

//  Use .env secret key
const JWT_SECRET = process.env.JWT_SECRET;

// Sample users (In-memory)
const users = [
  { id: 1, username: "admin", passwordHash: bcrypt.hashSync("adminpass", 8), role: "admin" },
  { id: 2, username: "teacher1", passwordHash: bcrypt.hashSync("teachpass", 8), role: "teacher" },
  { id: 3, username: "student1", passwordHash: bcrypt.hashSync("studpass", 8), role: "student" },
];

// Middleware to authenticate token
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

// Middleware to check role
function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Access denied: Unauthorized role" });
    }
    next();
  };
}

// Login Endpoint
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = users.find(u => u.username === username);
  if (!user) return res.status(401).json({ error: "Invalid credentials" });

  const validPass = await bcrypt.compare(password, user.passwordHash);
  if (!validPass) return res.status(401).json({ error: "Invalid credentials" });

  // Generate JWT
  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  res.json({ token, role: user.role });
});

// Classes (Admin only)
let classes = ['Class1', 'Class2', 'Class3'];
app.post('/api/classes', authenticateToken, authorizeRoles('admin'), (req, res) => {
  const { newClass } = req.body;
  if (!newClass) return res.status(400).json({ error: 'Class name required' });
  if (classes.includes(newClass)) return res.status(400).json({ error: 'Class already exists' });

  classes.push(newClass);
  res.json({ message: 'Class added', classes });
});

// Admin Dashboard
app.get('/dashboard/admin', authenticateToken, authorizeRoles('admin'), (req, res) => {
  res.json({
    message: `Welcome Admin, ${req.user.username}`,
    functionalities: ["Add Class", "Add Faculty", "Generate Timetable", "Logout"]
  });
});

// Teacher Dashboard
app.get('/dashboard/teacher', authenticateToken, authorizeRoles('teacher'), (req, res) => {
  res.json({
    message: `Welcome Teacher, ${req.user.username}`,
    functionalities: ["View Timetable", "Update Availability", "Logout"]
  });
});

// Student Dashboard
app.get('/dashboard/student', authenticateToken, authorizeRoles('student'), (req, res) => {
  res.json({
    message: `Welcome Student, ${req.user.username}`,
    functionalities: ["View Timetable", "Logout"]
  });
});

// Protected Timetable Generation (admin + teacher)
function generateTimetable() {
  return {
    Class1: ["DAA", "DBMS", "Compiler Design"],
    Class2: ["DAA", "DBMS", "Compiler Design"],
    Class3: ["DAA", "DBMS", "Compiler Design"],
  };
}

app.post('/api/generate-timetable', authenticateToken, authorizeRoles('admin', 'teacher'), (req, res) => {
  const timetable = generateTimetable();
  res.json(timetable);
});

app.listen(4000, () => {
  console.log(' Server running on http://localhost:4000');
});

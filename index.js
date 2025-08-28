const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const mysql = require("mysql2");
const bcrypt = require("bcrypt");
const OpenAI = require("openai");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// --- MySQL database connection ---
const db = mysql.createConnection({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "root",
  database: process.env.DB_NAME || "jobportal",
});

db.connect((err) => {
  if (err) {
    console.error("❌ Database connection failed:", err);
    process.exit(1);
  }
  console.log("✅ MySQL connected...");
});

// --- OpenAI setup ---
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// --- TEST ROUTE ---
app.get("/", (req, res) => {
  res.send("Naukri Clone Backend Running ✅");
});

// --- AUTH ROUTES ---
// Register
app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ message: "All fields required" });

  db.query(
    "SELECT * FROM users WHERE email = ?",
    [email],
    async (err, results) => {
      if (err) return res.status(500).json({ message: "Server error" });
      if (results.length > 0)
        return res.status(409).json({ message: "Email already registered" });

      try {
        const hashedPassword = await bcrypt.hash(password, 10);
        db.query(
          "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
          [name, email, hashedPassword],
          (err2, result2) => {
            if (err2)
              return res
                .status(500)
                .json({ message: "Error registering user" });
            res.status(201).json({
              message: "User registered successfully",
              userId: result2.insertId,
            });
          }
        );
      } catch {
        res.status(500).json({ message: "Server error" });
      }
    }
  );
});

// Login
app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;

  db.query(
    "SELECT * FROM users WHERE email = ?",
    [email],
    async (err, results) => {
      if (err) return res.status(500).json({ message: "Login failed" });
      if (results.length === 0)
        return res.status(401).json({ message: "Invalid credentials" });

      const user = results[0];
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch)
        return res.status(401).json({ message: "Invalid credentials" });

      res.json({
        message: "Login successful",
        user: { id: user.id, name: user.name, email: user.email },
      });
    }
  );
});

// --- JOB ROUTES ---
// Get all jobs
app.get("/api/jobs", (req, res) => {
  db.query("SELECT * FROM jobs ORDER BY created_at DESC", (err, results) => {
    if (err) return res.status(500).json({ message: "Error fetching jobs" });
    res.json(results);
  });
});

// Post a job (no user_id required)
app.post("/api/jobs", (req, res) => {
  const { title, company, description, location } = req.body;
  if (!title) return res.status(400).json({ message: "Title is required" });

  const query =
    "INSERT INTO jobs (title, company, description, location, created_at) VALUES (?, ?, ?, ?, NOW())";
  const params = [title, company || "", description || null, location || ""];

  db.query(query, params, (err, result) => {
    if (err) {
      console.error("Database Error:", err.message, { title, company, description, location });
      return res.status(500).json({ message: "Error adding job", error: err.message });
    }
    res.status(201).json({ message: "Job posted successfully", jobId: result.insertId });
  });
});

// Get job by ID
app.get("/api/jobs/:id", (req, res) => {
  const jobId = req.params.id;
  db.query("SELECT * FROM jobs WHERE id = ?", [jobId], (err, results) => {
    if (err) return res.status(500).json({ message: "Error fetching job" });
    if (results.length === 0) return res.status(404).json({ message: "Job not found" });
    res.json(results[0]);
  });
});

// Update a job
app.put("/api/jobs/:id", (req, res) => {
  const jobId = req.params.id;
  const { title, company, description, location } = req.body;

  db.query(
    "UPDATE jobs SET title = ?, company = ?, description = ?, location = ? WHERE id = ?",
    [title || null, company || null, description || null, location || null, jobId],
    (err, result) => {
      if (err) return res.status(500).json({ message: "Error updating job" });
      if (result.affectedRows === 0) return res.status(404).json({ message: "Job not found" });
      res.json({ message: "Job updated successfully" });
    }
  );
});

// Delete a job
app.delete("/api/jobs/:id", (req, res) => {
  const jobId = req.params.id;

  db.query("DELETE FROM jobs WHERE id = ?", [jobId], (err, result) => {
    if (err) return res.status(500).json({ message: "Error deleting job" });
    if (result.affectedRows === 0) return res.status(404).json({ message: "Job not found" });
    res.json({ message: "Job deleted successfully" });
  });
});

// --- JOB APPLICATION ROUTES ---
// Apply for a job
app.post("/api/apply", (req, res) => {
  const { job_id, name, email, cover_letter } = req.body;

  if (!job_id || !name || !email)
    return res.status(400).json({ message: "Job ID, name, and email are required" });

  const query =
    "INSERT INTO job_applications (job_id, applicant_id, cover_letter, status, applied_at) VALUES (?, ?, ?, 'pending', NOW())";

  // Check if applicant already exists in users table
  db.query("SELECT id FROM users WHERE email = ?", [email], (err, results) => {
    if (err) return res.status(500).json({ message: "Server error" });

    let applicantId;

    if (results.length > 0) {
      // Existing user
      applicantId = results[0].id;
      db.query(query, [job_id, applicantId, cover_letter || ""], (err2, result2) => {
        if (err2) return res.status(500).json({ message: "Error applying for job" });
        res.status(201).json({ message: "Applied successfully", applicationId: result2.insertId });
      });
    } else {
      // New applicant, create user record first
      const tempPassword = Math.random().toString(36).slice(-8);
      bcrypt.hash(tempPassword, 10, (err3, hashedPassword) => {
        if (err3) return res.status(500).json({ message: "Server error" });

        db.query(
          "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
          [name, email, hashedPassword],
          (err4, result4) => {
            if (err4) return res.status(500).json({ message: "Error creating applicant" });

            applicantId = result4.insertId;

            db.query(query, [job_id, applicantId, cover_letter || ""], (err5, result5) => {
              if (err5) return res.status(500).json({ message: "Error applying for job" });
              res.status(201).json({ message: "Applied successfully", applicationId: result5.insertId });
            });
          }
        );
      });
    }
  });
});

// Get all applications for a specific job
app.get("/api/applications/:job_id", (req, res) => {
  const jobId = req.params.job_id;

  const query = `
    SELECT ja.id, ja.cover_letter, ja.status, ja.applied_at, u.name AS applicant_name, u.email AS applicant_email
    FROM job_applications ja
    JOIN users u ON ja.applicant_id = u.id
    WHERE ja.job_id = ?
    ORDER BY ja.applied_at DESC
  `;

  db.query(query, [jobId], (err, results) => {
    if (err) return res.status(500).json({ message: "Error fetching applications" });
    res.json(results);
  });
});

// Update application status
app.put("/api/applications/:id", (req, res) => {
  const appId = req.params.id;
  const { status } = req.body;

  if (!status) return res.status(400).json({ message: "Status is required" });

  db.query("UPDATE job_applications SET status = ? WHERE id = ?", [status, appId], (err, result) => {
    if (err) return res.status(500).json({ message: "Error updating application" });
    if (result.affectedRows === 0) return res.status(404).json({ message: "Application not found" });

    res.json({ message: "Application status updated successfully" });
  });
});

// --- AI CHATBOT ROUTE ---
app.post("/api/chatbot", async (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ message: "Message is required" });

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: message }],
      max_tokens: 200,
    });

    const reply = response.choices[0].message.content;
    res.json({ reply });
  } catch (err) {
    console.error("❌ OpenAI error:", err.response?.data || err.message);
    res.status(500).json({
      reply: "Error connecting to OpenAI",
      error: err.response?.data || err.message,
    });
  }
});

// --- CATCH-ALL ROUTE ---
app.all("*", (req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// --- START SERVER ---
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});

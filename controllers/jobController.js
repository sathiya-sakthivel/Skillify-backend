const db = require("../config/db");

exports.getJobs = (req, res) => {
  db.query("SELECT * FROM jobs", (err, results) => {
    if (err) return res.status(500).json({ message: "Error fetching jobs" });
    res.json(results);
  });
};

exports.createJob = (req, res) => {
  const { title, company, location, description } = req.body;
  if (!title || !company || !location || !description)
    return res.status(400).json({ message: "All fields required" });

  db.query(
    "INSERT INTO jobs (title, company, location, description) VALUES (?, ?, ?, ?)",
    [title, company, location, description],
    (err, result) => {
      if (err) return res.status(500).json({ message: "Error adding job" });
      res.json({ message: "Job posted successfully", jobId: result.insertId });
    }
  );
};

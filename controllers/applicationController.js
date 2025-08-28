const db = require("../config/db");

exports.applyJob = (req, res) => {
  const { job_id, user_id, cover_letter } = req.body;
  if (!job_id || !user_id)
    return res.status(400).json({ message: "Job ID and User ID required" });

  db.query(
    "INSERT INTO job_applications (job_id, user_id, cover_letter) VALUES (?, ?, ?)",
    [job_id, user_id, cover_letter || ""],
    (err, result) => {
      if (err) return res.status(500).json({ message: "Error applying for job" });
      res.json({ message: "Application submitted successfully", applicationId: result.insertId });
    }
  );
};

exports.getApplications = (req, res) => {
  const query = `
    SELECT ja.id, u.name AS user_name, u.email, j.title AS job_title, j.company,
           ja.cover_letter, ja.status, ja.applied_at
    FROM job_applications ja
    JOIN users u ON ja.user_id = u.id
    JOIN jobs j ON ja.job_id = j.id
    ORDER BY ja.applied_at DESC
  `;
  db.query(query, (err, results) => {
    if (err) return res.status(500).json({ message: "Error fetching applications" });
    res.json(results);
  });
};

// backend/config/db.js
const mysql = require("mysql2");

const db = mysql.createConnection({
  host: "localhost",   // change if needed
  user: "root",        // your MySQL username
  password: "root",    // your MySQL password
  database: "jobportal" // your database name
});

db.connect((err) => {
  if (err) {
    console.error("❌ Database connection failed:", err);
    process.exit(1);
  }
  console.log("✅ Database connected successfully");
});

module.exports = db;

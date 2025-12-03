import express from "express";
import db from "../db.js";

const router = express.Router();

console.log("✅ rights.js route file loaded");
// ✅ Get all rights
router.get("/", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM rights");
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error fetching rights" });
  }
});

// ✅ Add new rights
router.post("/", async (req, res) => {
  try {
    const { rights } = req.body; // expect an array of right names
    if (!rights || !Array.isArray(rights))
      return res.status(400).json({ message: "Invalid rights data" });

    const values = rights.map((r) => [r]);
    const [result] = await db.query(
      "INSERT INTO rights (right_name) VALUES ?",
      [values]
    );

    res.json({ message: "Rights added successfully", count: result.affectedRows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error adding rights" });
  }
});

export default router;

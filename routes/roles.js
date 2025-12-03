import express from "express";
import db from "../db.js";


const router = express.Router();
console.log("✅ roles.js route file loaded");
// ➕ Add Role
router.post("/", async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "Role name required" });

  try {
    const [result] = await db.query("INSERT INTO roles (name) VALUES (?)", [name]);
    res.json({ message: "Role added", id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err });
  }
});

// 📋 Get All Roles
router.get("/", async (req, res) => {
  try {
    const [results] = await db.query("SELECT * FROM roles");
    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err });
  }
});

// 🔍 Get Role by ID
router.get("/:id", async (req, res) => {
  try {
    const [result] = await db.query("SELECT * FROM roles WHERE id = ?", [req.params.id]);
    res.json(result[0]);
  } catch (err) {
    res.status(500).json({ error: err });
  }
});

// ✏️ Update Role
router.put("/:id", async (req, res) => {
  const { name } = req.body;
  try {
    await db.query("UPDATE roles SET name = ? WHERE id = ?", [name, req.params.id]);
    res.json({ message: "Role updated" });
  } catch (err) {
    res.status(500).json({ error: err });
  }
});

// ❌ Delete Role
router.delete("/:id", async (req, res) => {
  try {
    await db.query("DELETE FROM roles WHERE id = ?", [req.params.id]);
    res.json({ message: "Role deleted" });
  } catch (err) {
    res.status(500).json({ error: err });
  }
});

export default router;

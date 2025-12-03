import express from "express";
import db from "../db.js";

const router = express.Router();
console.log("✅ assignrights.js route file loaded");
// ✅ Get all roles
router.get("/roles", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM roles");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Error fetching roles" });
  }
});

// ✅ Get all rights
router.get("/rights", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM rights");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: "Error fetching rights" });
  }
});

// ✅ Get assigned rights for a role
router.get("/:roleId", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT RightId FROM assignrights WHERE RoleId = ? AND IsActive = 1",
      [req.params.roleId]
    );
    res.json(rows.map((r) => r.RightId));
  } catch (err) {
    res.status(500).json({ message: "Error fetching assigned rights" });
  }
});

// ✅ Save assigned rights using stored procedure
router.post("/", async (req, res) => {
  const { roleId, rightIds } = req.body;
  if (!roleId || !Array.isArray(rightIds))
    return res.status(400).json({ message: "Invalid data" });

  try {
    const rightIdsStr = rightIds.join(",");
    await db.query("CALL sp_AssignRights(?, ?)", [roleId, rightIdsStr]);
    res.json({ message: "Rights assigned successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error assigning rights" });
  }
});

export default router;

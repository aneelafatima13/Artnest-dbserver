// routes/deliverytypes.js
import express from "express";
import db from "../db.js";

const router = express.Router();
console.log("✅ deliverytypes.js route file loaded");

router.post("/", async (req, res) => {
  const { mode, Id, Type, Payment, IsActive, UserId } = req.body;

  try {
    const [rows] = await db.query("CALL sp_manage_deliverytypes(?, ?, ?, ?, ?,?)", [
      mode,
      Id || null,
      Type || null,
      Payment || 0,
      IsActive ? 1 : 0,
      UserId
    ]);
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).send("Database error");
  }
});

export default router;

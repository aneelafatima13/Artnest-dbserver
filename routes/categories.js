import express from "express";
import db from "../db.js"; // ✅ your DB connection
import LoginUser from "../Models/LoginUser.js"; // if not needed, can be removed

const router = express.Router();
console.log("✅ categories.js route file loaded");
// ========================
// CATEGORY CLASS (MODEL)
// ========================
class Category {
  static async getAll() {
    const [rows] = await db.query("CALL sp_ManageCategories(4, NULL, NULL, NULL, NULL)");
    return rows[0];
  }

  static async getById(id) {
    const [rows] = await db.query("CALL sp_ManageCategories(5, ?, NULL, NULL, NULL)", [id]);
    return rows[0][0];
  }

  static async add(name, createdById = null) {
    await db.query("CALL sp_ManageCategories(1, NULL, ?, ?, NULL)", [name, createdById]);
  }

  static async update(id, name, modifiedById = null) {
    await db.query("CALL sp_ManageCategories(2, ?, ?, NULL, ?)", [id, name, modifiedById]);
  }

  static async delete(id) {
    await db.query("CALL sp_ManageCategories(3, ?, NULL, NULL, NULL)", [id]);
  }
}

// ========================
// EXPRESS ROUTES
// ========================

// ✅ GET all categories
router.get("/", async (req, res) => {
  try {
    const data = await Category.getAll();
    res.json(data);
  } catch (err) {
    console.error("❌ Error fetching categories:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ✅ GET category by ID
router.get("/:id", async (req, res) => {
  try {
    const data = await Category.getById(req.params.id);
    if (!data) return res.status(404).json({ message: "Category not found" });
    res.json(data);
  } catch (err) {
    console.error("❌ Error fetching category:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ✅ ADD category
router.post("/", async (req, res) => {
  try {
    const { name, CreatedBy } = req.body;
    if (!name) return res.status(400).json({ message: "Category name required" });

    // Optional: Validate user if session exists
    if (req.session && req.session.userId && CreatedBy !== req.session.userId) {
      return res.status(403).json({ message: "Operation not allowed" });
    }

    await Category.add(name, CreatedBy);
    res.json({ success: true, message: "Category added successfully" });
  } catch (err) {
    console.error("❌ Error adding category:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ✅ UPDATE category
router.put("/:id", async (req, res) => {
  try {
    const { name, ModifiedBy } = req.body;
    if (!name) return res.status(400).json({ message: "Category name required" });

    if (req.session && req.session.userId && ModifiedBy !== req.session.userId) {
      return res.status(403).json({ message: "Operation not allowed" });
    }

    await Category.update(req.params.id, name, ModifiedBy);
    res.json({ success: true, message: "Category updated successfully" });
  } catch (err) {
    console.error("❌ Error updating category:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// ✅ DELETE category
router.delete("/:id", async (req, res) => {
  try {
    await Category.delete(req.params.id);
    res.json({ success: true, message: "Category deleted successfully" });
  } catch (err) {
    console.error("❌ Error deleting category:", err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;

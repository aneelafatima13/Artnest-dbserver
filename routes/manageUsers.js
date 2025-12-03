import express from "express";
import db from "../db.js";
import LoginUser from "../Models/LoginUser.js";
// @ts-nocheck

const router = express.Router();
console.log("✅ users.js route file loaded");

  
// GET all users (mode = 5)
router.get("/", async (req, res) => {
  try {
    const [rows] = await db.query("CALL sp_ManageUsers(5, NULL, NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)");
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error fetching users" });
  }
});

// GET single user info (mode = 6)
router.get("/:id", async (req, res) => {
  try {
    const [rows] = await db.query("CALL sp_ManageUsers(6, ?, NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)", [req.params.id]);
    res.json(rows[0][0]);
  } catch (err) {
    res.status(500).json({ message: "Error fetching user details" });
  }
});

// POST add/update user
router.post("/", async (req, res) => {
  const {
    mode, Id, FirstName, LastName, UserName, Password, Email, PhoneNo, Address,
    Gender, CNIC, Religion, Nationality, RoleId, DateofBirth, MaritalStatus, CreatedBy, ModifiedBy
  } = req.body;
  const loginUser = new LoginUser(req.session);
  const loginUserId = loginUser.id;
  try {

    let isvalid = true;

if (CreatedBy === loginUserId && ModifiedBy !== null && ModifiedBy === loginUserId) {
  isvalid = false;
}

if (!isvalid) {
  return res.status(403).json({ message: "Operation not allowed" });
}

// Proceed with database query if valid
await db.query("CALL sp_ManageUsers(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [
  mode, Id, FirstName, LastName, UserName, Password, Email, PhoneNo, Address,
  Gender, CNIC, Religion, Nationality, RoleId, DateofBirth, MaritalStatus, CreatedBy, ModifiedBy
]);
res.json({ message: "Operation successful" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error processing request" });
  }
});

router.post("/withrights", async (req, res) => {
  const { UserName, Password } = req.body;

  if (!UserName || !Password) {
    return res.status(400).json({ success: false, message: "Username and password required" });
  }

  try {
    // Call your stored procedure in mode 7 with UserName
    const [rows] = await db.query(
      "CALL sp_ManageUsers(7, NULL, NULL, NULL, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)",
      [UserName]
    );

    const users = rows[0]; // procedure result

    if (!users || users.length === 0) {
      return res.json({ success: false, message: "Invalid username" });
    }

    const user = users[0]; // there should be only one user

debugger;
if (user.Password.trim() !== Password.trim()) {
  return res.json({ success: false, message: "Invalid password" });
}

console.log("user data:", user);
    // Check password
    const loginUser = new LoginUser(req.session);
  loginUser.setUser(user);
    res.json({ success: true, user });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

export default router;

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import bodyParser from "body-parser";
import session from "express-session";
import path from "path";
import LoginUser from "./Models/LoginUser.js"; 
import rolesRoutes from "./routes/roles.js";
import rightsRoutes from "./routes/rights.js";
import assignRightsRoutes from "./routes/assignRights.js";
import manageUsers from "./routes/manageUsers.js";
import categories from "./routes/categories.js";
import products from "./routes/products.js";
import userside from "./routes/Userside.js";
import orders from "./routes/orders.js";
import deliverytypes from "./routes/deliverytypes.js";

// @ts-nochecknode 
dotenv.config(); 
const app = express();
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "https://yourproductiondomain.com"
];

app.use(cors({
  origin: function (origin, callback) {
    // allow requests with no origin (like mobile apps or curl)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      callback(null, true); // allow this origin
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true // allow cookies
}));

app.use(bodyParser.json());
app.use(
  session({
    secret: "1234", // change this
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 60 * 60 * 1000 }, // 1 hour
  })
);

// ✅ Mount routes
app.use("/api/roles", rolesRoutes);
app.use("/api/rights", rightsRoutes);
app.use("/api/assignrights", assignRightsRoutes);
app.use("/api/users", manageUsers);
app.use("/api/categories", categories);
app.use("/api/products", products);
app.use("/api/userside", userside);
app.use("/api/orders", orders);
app.use("/api/deliverytypes", deliverytypes);
app.post("/api/logout", (req, res) => {
  const loginUser = new LoginUser(req.session);
  loginUser.clear();
  req.session.destroy(err => {
    if (err) return res.status(500).json({ message: "Logout failed" });
    res.clearCookie("connect.sid");
    res.json({ message: "Logged out successfully" });
  });
});

app.listen(5000, () => console.log("🚀 Server running on port 5000"));

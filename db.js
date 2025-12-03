import mysql from "mysql2/promise";

const db = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "Bjan@21319",
  database: "artnestdb",
});

export default db;

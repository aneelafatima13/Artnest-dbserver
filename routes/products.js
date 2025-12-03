import express from "express";
import multer from "multer";
import db from "../db.js";
import path from "path";
import fs from "fs";

const router = express.Router();
console.log("✅ products.js route file loaded");

// ========================
// MULTER CONFIG (disk storage)
// ========================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const username = req.body.UserName || "UnknownUser"; // must be sent from frontend
    const productName = req.body.Name?.replace(/\s+/g, "_") || "UnknownProduct";
    const uploadDir = path.join("uploads", "Products", username, productName);

    // Create nested directories if not exist
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + "-" + file.originalname;
    cb(null, uniqueName);
  },
});

const upload = multer({ storage });

// ========================
// PRODUCT MODEL
// ========================
class Product {
  static async getAll() {
    const [rows] = await db.query(
      "CALL sp_ManageProducts(4, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)"
    );
    return rows[0];
  }

  static async getById(id) {
    const [rows] = await db.query(
      "CALL sp_ManageProducts(5, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)",
      [id]
    );
    return rows[0][0];
  }

  // ADD product
static async add(product) {
  const {
    Name,
    Price,
    Height,
    Width,
    Shape,
    AvailableQuantity,
    CategoryId,
    OnSale,
    Addedby,
    Details,
    SalePercentage,
  } = product;

  const InStock = AvailableQuantity > 0 ? 1 : 0; // ✅ auto compute InStock

  await db.query(
    "CALL sp_ManageProducts(1, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)",
    [
      Name,
      Price,
      Height || 0,
      Width || 0,
      Shape,
      AvailableQuantity || 0,
      CategoryId,
      OnSale ? 1 : 0,
      InStock,
      Addedby,
      Addedby, // Modifiedby can be same at creation
      Details,
      SalePercentage,
    ]
  );

  const [[{ LastId }]] = await db.query("SELECT LAST_INSERT_ID() AS LastId");
  return LastId;
}

// UPDATE product
static async update(product) {
  const {
    Id,
    Name,
    Price,
    Height,
    Width,
    Shape,
    AvailableQuantity,
    CategoryId,
    OnSale,
    Modifiedby,
    Details,
    SalePercentage,
  } = product;

  const InStock = AvailableQuantity > 0 ? 1 : 0; // ✅ auto compute

  await db.query(
    "CALL sp_ManageProducts(2, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      Id,
      Name,
      Price,
      Height || 0,
      Width || 0,
      Shape,
      AvailableQuantity || 0,
      CategoryId,
      OnSale ? 1 : 0,
      InStock,
      Modifiedby,
      Modifiedby,
      Details,
      SalePercentage,
    ]
  );
}

  static async delete(id) {
    await db.query(
      "CALL sp_ManageProducts(3, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)",
      [id]
    );
    await db.query("CALL sp_ManageProductImages(2, NULL, ?, NULL, NULL, NULL)", [id]);
  }

  static async addImages(productId, files, userId, isPrimaryFlags = []) {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const isPrimary =
        isPrimaryFlags[i] === "true" || isPrimaryFlags[i] === true ? 1 : 0;
      const filePath = file.path.replace(/\\/g, "/"); // normalize slashes

      await db.query(
        "CALL sp_ManageProductImages(1, NULL, ?, ?, ?, ?)",
        [productId, filePath, userId, isPrimary]
      );
    }
  }

static async getImages(productId) {
  const [rows] = await db.query(
    "CALL sp_ManageProductImages(4, NULL, ?, NULL, NULL, NULL)",
    [productId]
  );

  // stored procs return arrays inside arrays; pick the first result set
  const images = (rows && rows[0]) ? rows[0] : rows;

  // map Buffer -> number/boolean
  return images.map((r) => {
    // r.IsPrimary might be Buffer or already number/boolean
    let isPrimary = r.IsPrimary;

    if (Buffer.isBuffer(isPrimary)) {
      // Buffer like <Buffer 01> or <Buffer 00>
      isPrimary = isPrimary[0] === 1 ? 1 : 0;
    } else if (typeof isPrimary === "object" && isPrimary !== null && Array.isArray(isPrimary.data)) {
      // defensive: handle { type: 'Buffer', data: [1] }
      isPrimary = isPrimary.data && isPrimary.data[0] === 1 ? 1 : 0;
    } else {
      // leave numbers/booleans as-is
      isPrimary = isPrimary ? 1 : 0;
    }

    return { ...r, IsPrimary: isPrimary };
  });
}


  static async getImages3(productId) {
    const [rows] = await db.query(
      "CALL sp_ManageProductImages(4, NULL, ?, NULL, NULL, NULL)",
      [productId]
    );
    return rows[0];
  }
}

// ✅ Normalize MySQL BIT fields to boolean
const normalizeBit = (bit) =>
  bit && typeof bit === "object" && "data" in bit ? !!bit.data[0] : !!bit;

         // normal 0/1 or boolean

// ========================
// ROUTES
// ========================

// GET all products
router.get("/", async (req, res) => {
  try {
    const data = await Product.getAll();
    const normalized = data.map((p) => ({
      ...p,
      OnSale: normalizeBit(p.OnSale),
      InStock: normalizeBit(p.InStock),
    }));

    res.json(normalized);
  } catch (err) {
    console.error("❌ Error fetching products:", err);
    res.status(500).json({ message: "Server error" });
  }
});



// ADD product
router.post("/", upload.array("Images"), async (req, res) => {
  try {
    const {
      Name,
      Price,
      Height,
      Width,
      Shape,
      AvailableQuantity,
      CategoryId,
      OnSale,
      Addedby,
      Details,
      SalePercentage,
    } = req.body;

    if (!Name || !Price || !CategoryId)
      return res.status(400).json({ message: "Required fields missing" });

    const productId = await Product.add({
      Name,
      Price,
      Height,
      Width,
      Shape,
      AvailableQuantity,
      CategoryId,
      OnSale,
      Addedby,
      Details,
      SalePercentage,
    });

    if (req.files?.length) {
      const isPrimaryFlags = Array.isArray(req.body.IsPrimaryFlags)
        ? req.body.IsPrimaryFlags
        : [req.body.IsPrimaryFlags];

      await Product.addImages(productId, req.files, Addedby, isPrimaryFlags);
    }

    res.json({ success: true, message: "Product added successfully", productId });
  } catch (err) {
    console.error("❌ Error adding product:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// UPDATE product
router.put("/:id", upload.array("Images"), async (req, res) => {
  try {
    const {
      Name,
      Price,
      Height,
      Width,
      Shape,
      AvailableQuantity,
      CategoryId,
      OnSale,
      Modifiedby,
      Details,
      SalePercentage,
    } = req.body;

    if (!Name || !Price || !CategoryId)
      return res.status(400).json({ message: "Required fields missing" });

    await Product.update({
      Id: req.params.id,
      Name,
      Price,
      Height,
      Width,
      Shape,
      AvailableQuantity,
      CategoryId,
      OnSale,
      Modifiedby,
      Details,
      SalePercentage,
    });

    if (req.files?.length) {
      await db.query("CALL sp_ManageProductImages(2, NULL, ?, NULL, NULL, NULL)", [
        req.params.id,
      ]);

      const isPrimaryFlags = Array.isArray(req.body.IsPrimaryFlags)
        ? req.body.IsPrimaryFlags
        : [req.body.IsPrimaryFlags];

      await Product.addImages(req.params.id, req.files, Modifiedby, isPrimaryFlags);
    }

    res.json({ success: true, message: "Product updated successfully" });
  } catch (err) {
    console.error("❌ Error updating product:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE product
router.delete("/:id", async (req, res) => {
  try {
    await Product.delete(req.params.id);
    res.json({ success: true, message: "Product deleted successfully" });
  } catch (err) {
    console.error("❌ Error deleting product:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE image
router.delete("/product-images/:id", async (req, res) => {
  try {
    const imageId = req.params.id;
    await db.query("CALL sp_ManageProductImages(3, ?, NULL, NULL, NULL, NULL)", [imageId]);
    res.json({ success: true, message: "Image deleted successfully" });
  } catch (err) {
    console.error("❌ Error deleting product image:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// SET image as primary
router.put("/product-images/:id/set-primary", async (req, res) => {
  try {
    const imageId = req.params.id;
    const { productId } = req.body;
    if (!productId)
      return res.status(400).json({ message: "ProductId is required" });

    await db.query("CALL sp_ManageProductImages(5, ?, ?, NULL, NULL, NULL)", [
      imageId,
      productId,
    ]);
    res.json({ success: true, message: "Primary image updated" });
  } catch (err) {
    console.error("❌ Error setting primary image:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// UPLOAD IMAGES for existing product
router.post("/:id/images", upload.array("Images"), async (req, res) => {
  try {
    const productId = req.params.id;
    const userId = req.body.Addedby;

    if (!req.files?.length) {
      return res.status(400).json({ message: "No images provided" });
    }

    const isPrimaryFlags = Array.isArray(req.body.IsPrimaryFlags)
      ? req.body.IsPrimaryFlags
      : [req.body.IsPrimaryFlags];

    await Product.addImages(productId, req.files, userId, isPrimaryFlags);

    res.json({ success: true, message: "Images uploaded successfully" });
  } catch (err) {
    console.error("❌ Error uploading product images:", err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET product by ID (with images)
router.get("/:id", async (req, res) => {
  try {
    const data = await Product.getById(req.params.id);
    if (!data) return res.status(404).json({ message: "Product not found" });

    const images = await Product.getImages(req.params.id);
    const normalizedImages = images.map((img) => ({
      ...img,
      // keep IsPrimary as 0 or 1
      IsPrimary: img.IsPrimary,
    }));

    res.json({ ...data, Images: normalizedImages });
  } catch (err) {
    console.error("❌ Error fetching product:", err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;

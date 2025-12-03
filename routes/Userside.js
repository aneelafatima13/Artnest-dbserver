import express from "express";
import multer from "multer";
import db from "../db.js";
import path from "path";
import fs from "fs";
import { sendOrderEmail } from "../utils/email.js";
import { fileURLToPath } from "url";

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log("✅ userside.js route file loaded");
// Get Top 20 Products with Primary Image
router.get("/top-products", async (req, res) => {
  try {
    console.log("📦 Fetching top products...");

    const [rows] = await db.query(
      "CALL sp_ManageProducts(6, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)"
    );

    console.log("✅ Products fetched successfully:", rows[0]?.length || 0);
    res.json(rows[0]);
  } catch (err) {
    console.error("❌ Error fetching top products:", err.message);
    res.status(500).json({ message: err.message });
  }
});
// Check if email exists
router.post("/check-email", async (req, res) => {
  const { email } = req.body;

  try {
    const [rows] = await db.query(
      "SELECT Id as CustomerId, FirstName, LastName FROM customersinfo WHERE Email = ? LIMIT 1",
      [email]
    );

    if (rows.length > 0) {
      return res.status(200).json({
        exists: true,
        existingCustomerId: rows[0].CustomerId,
        customer: rows[0],
        message: "Email already registered. Do you want to continue?"
      });
    }

    res.status(200).json({ exists: false });
  } catch (err) {
    console.error("❌ Error checking email:", err);
    res.status(500).json({ message: err.message });
  }
});
router.post("/place-order", async (req, res) => {
  const body = req.body;
  console.log("📦 Incoming order data:", body);

  try {
    // Parse Products JSON safely
    let products = JSON.parse(body.p_ProductsJSON || "[]");
    const username = body.p_FirstName?.trim() || "UnknownUser";

    // ✅ Copy product images
    products = products.map(product => {
      if (product.ProductImage) {
        const productName = product.ProductName?.replace(/\s+/g, "_") || "UnknownProduct";
        const srcPath = path.join(__dirname, "..", product.ProductImage.replace(/^http:\/\/localhost:5000\//, ""));
        const destDir = path.join(__dirname, "..", "uploads", "OrderedProducts", username, productName);
        fs.mkdirSync(destDir, { recursive: true });

        const ext = path.extname(srcPath);
        const fileName = Date.now() + ext;
        const destPath = path.join(destDir, fileName);

        try {
          fs.copyFileSync(srcPath, destPath);
          product.ProductImage = path.relative(path.join(__dirname, ".."), destPath).replace(/\\/g, "/");
        } catch (err) {
          console.error(`❌ Failed to copy image for product ${product.ProductName}:`, err);
        }
      }
      return product;
    });

    // 🧩 1️⃣ Manage Customer
    const [customerRows] = await db.query(
      "CALL ManageCustomers(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        body.p_FirstName,
        body.p_LastName,
        body.p_CompanyName,
        body.p_Email,
        body.p_Country,
        body.p_Address,
        body.p_Town,
        body.p_ZipCode,
        body.p_PhoneNo,
        body.p_Comments,
        body.p_AccountsCreated,
        body.p_ShippedAddress,
        1 // mode
      ]
    );

    const CustomerId = customerRows?.[0]?.[0]?.CustomerId;
    if (!CustomerId) throw new Error("❌ CustomerId not returned from ManageCustomers");

    // 🧩 2️⃣ Manage Orders
    const [orderRows] = await db.query(
      "CALL ManageOrders(?, ?, ?, ?, ?, ?)",
      [
        CustomerId,
        body.p_Delivery,
        body.p_DeliveryPayment,
        body.p_TotalAmount,
        body.p_ProductsTotal,
        body.p_PaymentType
      ]
    );

    const { OrderId, OrderNumber } = orderRows?.[0]?.[0] || {};
    if (!OrderId) throw new Error("❌ OrderId not returned from ManageOrders");

    // 🧩 3️⃣ Insert products one by one
    for (const product of products) {
      await db.query(
        "CALL ManageOrderedProducts(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          OrderId,
          CustomerId,
          product.ProductId,
          product.ProductName,
          product.ProductImage,
          product.ProductDetails,
          product.ProductActualPrice,
          product.OrderedQuantity,
          product.DiscountRate,
          product.DiscountPrice,
          product.PriceafterDiscount,
          product.TotalProductPayment,
          body.p_ShippedAddress || body.p_Address,
          1, // insert mode
          null
        ]
      );
    }

    // ✅ Build simple product table for emails
    const itemsHtml = products.map(p => `
      <tr>
        <td style="padding:8px;">${p.ProductName}</td>
        <td style="padding:8px; text-align:center;">${p.OrderedQuantity}</td>
        <td style="padding:8px;">Rs ${p.PriceafterDiscount}</td>
        <td style="padding:8px;">Rs ${p.TotalProductPayment}</td>
      </tr>
    `).join("");

    // ✅ Common footer with branding
    const siteUrl = "https://yourstore.com";
    const adminUrl = "https://admin.yourstore.com";

    // 🧾 Customer email HTML
    const customerHtml = `
      <div style="font-family:Arial, sans-serif; color:#333;">
        <h2 style="color:#007bff;">Order Confirmation - ${OrderNumber}</h2>
        <p>Hi <strong>${body.p_FirstName}</strong>,</p>
        <p>Thank you for shopping with <strong>YourStore</strong>! Your order has been successfully placed.</p>
        <p><b>Order Number:</b> ${OrderNumber}</p>
        <table border="1" cellpadding="5" cellspacing="0" width="100%" style="border-collapse:collapse; margin-top:10px;">
          <thead style="background-color:#f2f2f2;">
            <tr>
              <th align="left">Product</th>
              <th>Qty</th>
              <th align="left">Price</th>
              <th align="left">Total</th>
            </tr>
          </thead>
          <tbody>${itemsHtml}</tbody>
        </table>
        <p style="margin-top:10px;">Subtotal: <b>Rs ${body.p_ProductsTotal}</b></p>
        <p>Delivery: <b>${body.p_Delivery}</b> ${
          body.p_Delivery === "Paid" ? `(Rs ${body.p_DeliveryPayment})` : ""
        }</p>
        <p>Total Amount: <b>Rs ${body.p_TotalAmount}</b></p>
        <p>You can track your order anytime by visiting <a href="${siteUrl}" target="_blank">${siteUrl}</a>.</p>
        <hr/>
        <p style="font-size:13px; color:#777;">This is an automated message. Please do not reply.</p>
      </div>
    `;

    // 🧾 Admin notification email
    const adminHtml = `
      <div style="font-family:Arial, sans-serif; color:#333;">
        <h2 style="color:#dc3545;">🛍️ New Order Received - ${OrderNumber}</h2>
        <p>A new order has been placed by <strong>${body.p_FirstName} ${body.p_LastName}</strong>.</p>
        <p><b>Email:</b> ${body.p_Email}<br/>
           <b>Phone:</b> ${body.p_PhoneNo}<br/>
           <b>Address:</b> ${body.p_Address}, ${body.p_Town}, ${body.p_Country}</p>
        <table border="1" cellpadding="5" cellspacing="0" width="100%" style="border-collapse:collapse; margin-top:10px;">
          <thead style="background-color:#f8d7da;">
            <tr>
              <th align="left">Product</th>
              <th>Qty</th>
              <th align="left">Price</th>
              <th align="left">Total</th>
            </tr>
          </thead>
          <tbody>${itemsHtml}</tbody>
        </table>
        <p><b>Total:</b> Rs ${body.p_TotalAmount}</p>
        <p>Check order details in admin panel: <a href="${adminUrl}" target="_blank">${adminUrl}</a></p>
      </div>
    `;

    // Attach images for customer email
    const attachments = products
      .filter(p => p.ProductImage)
      .map(p => ({
        filename: path.basename(p.ProductImage),
        path: path.join(__dirname, "..", p.ProductImage),
        cid: p.ProductName.replace(/\s+/g, "_")
      }));

    // ✉️ Send to customer
    await sendOrderEmail({
      to: body.p_Email,
      subject: `Your Order Confirmation - ${OrderNumber}`,
      html: customerHtml,
      attachments
    });

    // ✉️ Send to admin
    await sendOrderEmail({
      to: "aneelafatimacst@gmail.com", // your admin email
      subject: `New Order Received - ${OrderNumber}`,
      html: adminHtml
    });

    res.status(200).json({
      message: "Order placed successfully!",
      orderData: { CustomerId, OrderId, OrderNumber }
    });

  } catch (err) {
    console.error("❌ Error placing order:", err);
    res.status(500).json({ message: err.message });
  }
});

router.post("/signup", async (req, res) => {
  const body = req.body;
console.log(body);
  try {
    const [customerRows] = await db.query(
      "CALL ManageCustomers(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        body.p_FirstName || null,
        body.p_LastName || null,
        null, // p_CompanyName
        body.p_Email || null,
        null, // p_Country
        null, // p_Address
        null, // p_Town
        null, // p_ZipCode
        null, // p_PhoneNo
        null, // p_Comments
        1,    // p_AccountsCreated
        null, // p_ShippedAddress
        1     // mode = create
      ]
    );

    const CustomerId = customerRows?.[0]?.[0]?.CustomerId;
    if (!CustomerId) throw new Error("❌ CustomerId not returned from ManageCustomers");

console.log("customerRows:",customerRows);
console.log("customerRows[0]:",customerRows[0]);
console.log("CustomerId:",CustomerId);

   if (CustomerId !== null) {
  return res.status(200).json({
    success: true,
    message: "Account created successfully.",
    customer: {
      CustomerId: CustomerId,
      FirstName: body.p_FirstName,
      LastName: body.p_LastName,
      Email: body.p_Email,
    },
  });
} 
else{
res.status(400).json({ success: false, message: "Failed to create account." });
    }

    
  } catch (err) {
    console.error("❌ Error creating account:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post("/get-orders-by-email", async (req, res) => {
  try {
    const { email } = req.body;
    console.log("📩 Email received:", email);

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    // ⚙️ Execute the stored procedure
    const [results] = await db.query("CALL GetOrdersByEmail(?)", [email]);

    // ✅ MySQL CALL with multiple SELECT returns nested arrays:
    // [
    //   [CustomerInfo], [Orders], [OrderedProducts], [OrderStatusHistory], [OrderedProductStatusHistory]
    // ]
    if (!Array.isArray(results) || results.length === 0) {
      return res.status(404).json({ message: "No data found for this email." });
    }

    const customerData = results[0] || [];
    const ordersData = results[1] || [];
    const orderedProductsData = results[2] || [];
    const orderStatusesData = results[3] || [];
    const orderedProductStatusesData = results[4] || [];

    if (customerData.length === 0) {
      return res.status(404).json({ message: "Customer not found." });
    }

    // 🧩 Combine orders with their products + status history
    const ordersWithDetails = ordersData.map(order => {
      const orderProducts = orderedProductsData.filter(p => p.OrderId === order.OrderId);
      const orderStatusHistory = orderStatusesData.filter(os => os.OrderId === order.OrderId);

      // 🔗 Attach ordered product status history
      const productsWithStatuses = orderProducts.map(prod => {
        const productStatusHistory = orderedProductStatusesData.filter(
          ops => ops.OrderedProductId === prod.OrderedProductId
        );
        return { ...prod, statusHistory: productStatusHistory };
      });

      return {
        ...order,
        products: productsWithStatuses,
        statusHistory: orderStatusHistory
      };
    });

    // 🎁 Final structured response
    const response = {
      message: "Orders fetched successfully",
      customer: customerData[0],
      orders: ordersWithDetails
    };

    console.log("✅ Final structured response ready to send.");
    res.status(200).json(response);

  } catch (err) {
    console.error("❌ Error fetching orders:", err);
    res.status(500).json({ message: "Server error while fetching orders." });
  }
});


router.get("/get", async (req, res) => {
  try {
    const {
      sortBy = "newest",
      page = 1,
      pageSize = 12,
      categoryId,
      minPrice,
      maxPrice,
      onSale,
    } = req.query;

    const normalize = (val) =>
  val === undefined || val === null || val === "null" || val === "" ? null : val;

const parsedCategoryId = normalize(categoryId) ? parseInt(categoryId) : null;
const parsedMinPrice = normalize(minPrice) ? parseFloat(minPrice) : null;
const parsedMaxPrice = normalize(maxPrice) ? parseFloat(maxPrice) : null;
const parsedOnSale =
  normalize(onSale) === null
    ? null
    : onSale === "true" || onSale === "1"
    ? 1
    : onSale === "false" || onSale === "0"
    ? 0
    : null;

    const [results] = await db.query(
      `CALL GetProductsWithFilters(?, ?, ?, ?, ?, ?, ?)`,
      [
        sortBy,
        parseInt(page),
        parseInt(pageSize),
        parsedCategoryId,
        parsedMinPrice,
        parsedMaxPrice,
        parsedOnSale,
      ]
    );

    // ✅ Access correct result sets
    const products = results[0] || [];
    const totalCount =
      results.length > 1 && results[1].length > 0
        ? results[1][0].TotalCount
        : 0;

    res.json({ products, totalCount });
  } catch (error) {
    console.error("❌ Error fetching products:", error);
    res.status(500).json({ message: error.message });
  }
});


export default router;

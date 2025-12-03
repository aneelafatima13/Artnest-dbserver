// 📁 routes/adminRoutes.js
import express from "express";
import db from "../db.js";
import nodemailer from "nodemailer";

const router = express.Router();

// ============================
// Get All Customers (Paginated) + Orders + Products + Status Histories
// ============================
router.post("/get-all-customers-with-orders", async (req, res) => {
  try {
    let { page, limit } = req.body;

    // Default pagination
    page = parseInt(page) || 1;
    limit = parseInt(limit) || 10;

    console.log(`📦 Fetching customers: page ${page}, limit ${limit}`);

    // Call your stored procedure
    const [results] = await db.query("CALL GetAllCustomersWithOrdersPaginated(?, ?)", [
      page,
      limit,
    ]);

    // Stored procedure returns multiple result sets
    const customers = results[0] || [];
    const orders = results[1] || [];
    const orderedProducts = results[2] || [];
    const orderStatuses = results[3] || [];
    const orderedProductStatuses = results[4] || [];

    // ✅ Combine data
    const structuredData = customers.map((cust) => {
      const custOrders = orders
        .filter((o) => o.CustomerId === cust.CustomerId)
        .map((o) => {
          // All ordered products belonging to this order
          const orderProducts = orderedProducts
            .filter((p) => p.OrderId === o.OrderId)
            .map((p) => ({
              ...p,
              statuses: orderedProductStatuses.filter(
                (ops) => ops.OrderedProductId === p.OrderedProductId
              ),
            }));

          return {
            ...o,
            products: orderProducts,
            statuses: orderStatuses.filter((os) => os.OrderId === o.OrderId),
          };
        });

      return {
        ...cust,
        orders: custOrders,
      };
    });

    // ✅ Send response
    res.json({
      message: "Customers with orders fetched successfully",
      page,
      limit,
      totalCustomers: customers.length,
      customers: structuredData,
    });
  } catch (err) {
    console.error("❌ Error fetching paginated customers:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

router.post("/manage-orders-product-status", async (req, res) => {
  try {
    const { Mode, OrderId, OrderedProductId, AdminUserId, CustomerId, ProductName } = req.body;
console.log("methods call");
console.log(req.body);
    // ✅ Basic validation
    if (!Mode || !OrderId || !OrderedProductId || !ProductName) {
      return res.status(400).json({ message: "Missing required parameters." });
    }
if ((!AdminUserId && !CustomerId) || (AdminUserId && CustomerId)) {
  return res.status(400).json({ message: "Provide either AdminUserId or CustomerId, not both." });
}

    // ✅ Call stored procedure
    const [result] = await db.query(
      "CALL ManageOrderProductStatuses(?, ?, ?, ?, ?, ?)",
      [Mode, OrderId, OrderedProductId, AdminUserId, CustomerId, ProductName]
    );

    // ✅ When product is shipped (Mode = 2)
    if (Mode === 2) {
      // Fetch all order + product + customer info for this specific product
      const [rows] = await db.query("CALL GetOrderProductDetailsByOrderedProductId(?)", [OrderedProductId]);

      // Extract data sets returned by the stored procedure
      const customer = rows[0]?.[0];
      const order = rows[1]?.[0];
      const product = rows[2]?.[0];

      if (customer && order && product) {
        const siteUrl = process.env.SITE_URL || "https://yourstore.com";

        // 🧾 Build HTML email content
        const itemsHtml = `
          <tr>
            <td>${product.ProductName}</td>
            <td align="center">${product.OrderedQuantity}</td>
            <td>Rs ${Number(product.PriceafterDiscount).toFixed(2)}</td>
            <td>Rs ${Number(product.TotalProductPayment).toFixed(2)}</td>
          </tr>
        `;

        const customerHtml = `
          <div style="font-family:Arial, sans-serif; color:#333;">
            <h2 style="color:#007bff;">Your Order is on the Way 🚚</h2>
            <p>Hi <strong>${customer.FirstName}</strong>,</p>
            <p>Your product <b>${product.ProductName}</b> from Order <b>#${order.OrderNumber}</b> has been <strong>shipped</strong>.</p>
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
            <p style="margin-top:10px;">Subtotal: <b>Rs ${order.ProductsTotal}</b></p>
            <p>Delivery: <b>${order.Delivery}</b> ${
              order.Delivery === "Paid" ? `(Rs ${order.DeliveryPayment})` : ""
            }</p>
            <p>Total Amount: <b>Rs ${order.TotalAmount}</b></p>
            <p>You can track your order anytime at <a href="${siteUrl}" target="_blank">${siteUrl}</a>.</p>
            <hr/>
            <p style="font-size:13px; color:#777;">This is an automated message. Please do not reply.</p>
          </div>
        `;

        // 📧 Send email
        await sendOrderEmail({
          to: customer.Email,
          subject: `Your Product ${product.ProductName} is on the Way 🚚`,
          html: customerHtml,
        });
      }
    }

    // ✅ Success response
    res.json({
      message: "Order product status updated successfully.",
      mode: Mode,
      orderId: OrderId,
      result,
    });
  } catch (err) {
    console.error("❌ Error in manage-orders-product-status:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

router.post("/manage-orders-status", async (req, res) => {
  try {
    const { Mode, OrderId, AdminUserId, CustomerId } = req.body;
console.log("methods call");
console.log(req.body);
    if (!Mode) {
      return res.status(400).json({ message: "Missing mode." });
    }

    if (!OrderId) {
      return res.status(400).json({ message: "Missing Order Id." });
    }

    if ((!AdminUserId && !CustomerId) || (AdminUserId && CustomerId)) {
  return res.status(400).json({ message: "Provide either AdminUserId or CustomerId, not both." });
}

    // 1️⃣ Update order statuses
    const [result] = await db.query("CALL ManageOrderStatuses(?, ?, ?, ?)", [
      Mode,
      OrderId,
      AdminUserId,
      CustomerId,
    ]);

    // 2️⃣ If shipped → send email
    if (Mode === 2) {
      console.log("mode 2 calls");
      // Fetch all order details
      const [dataSets] = await db.query("CALL GetOrderDetailsByOrderId(?)", [
        OrderId,
      ]);

      const customerInfo = dataSets[0]?.[0];
      const orderInfo = dataSets[1]?.[0];
      const orderedProducts = dataSets[2] || [];

      if (!customerInfo || !orderInfo) {
        console.warn("⚠️ No customer or order info found for order:", OrderId);
      } else {
        const { Email, FirstName } = customerInfo;
        const {
          OrderNumber,
          ProductsTotal,
          Delivery,
          DeliveryPayment,
          TotalAmount,
        } = orderInfo;

        const siteUrl = "https://yourstore.com"; // change to your site

        // 🧾 Build ordered products table
        const itemsHtml = orderedProducts
          .map(
            (p) => `
            <tr>
              <td>${p.ProductName}</td>
              <td align="center">${p.OrderedQuantity}</td>
              <td align="right">Rs ${Number(p.PriceafterDiscount).toFixed(2)}</td>
              <td align="right">Rs ${Number(p.TotalProductPayment).toFixed(2)}</td>
            </tr>`
          )
          .join("");

        // ✉️ Build email HTML
        const customerHtml = `
          <div style="font-family:Arial, sans-serif; color:#333;">
            <h2 style="color:#007bff;">Your Order Has Been Shipped - #${OrderNumber}</h2>
            <p>Hi <strong>${FirstName}</strong>,</p>
            <p>Good news! Your order <b>#${OrderNumber}</b> is now <b>on the way 🚚</b>.</p>
            <p>Once you receive your order, please update its status to <b>Received</b> in your account.</p>
            <hr/>
            <table border="1" cellpadding="6" cellspacing="0" width="100%" style="border-collapse:collapse; margin-top:10px;">
              <thead style="background-color:#f2f2f2;">
                <tr>
                  <th align="left">Product</th>
                  <th align="center">Qty</th>
                  <th align="right">Price</th>
                  <th align="right">Total</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>
            <p style="margin-top:10px;">Subtotal: <b>Rs ${ProductsTotal}</b></p>
            <p>Delivery: <b>${Delivery}</b> ${
              Delivery === "Paid" ? `(Rs ${DeliveryPayment})` : ""
            }</p>
            <p>Total Amount: <b>Rs ${TotalAmount}</b></p>
            <p>You can track your order anytime by visiting 
              <a href="${siteUrl}/orders/${OrderId}" target="_blank">${siteUrl}</a>.
            </p>
            <hr/>
            <p style="font-size:13px; color:#777;">This is an automated message. Please do not reply.</p>
          </div>
        `;

        // 3️⃣ Configure transporter
        const transporter = nodemailer.createTransport({
          service: "gmail",
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          },
        });

        // 4️⃣ Send email
        await transporter.sendMail({
          from: `"YourStore" <${process.env.SMTP_USER}>`,
          to: Email,
          subject: `Your Order #${OrderNumber} Has Been Shipped`,
          html: customerHtml,
        });

        console.log(`📧 Shipment email sent to ${Email}`);
      }
    }

    res.json({
      message: "Order status updated successfully.",
      mode: Mode,
      orderId: OrderId,
      result,
    });
  } catch (err) {
    console.error("❌ Error in ManageOrderStatuses:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

export default router;

import nodemailer from "nodemailer";

export const sendOrderEmail = async ({ to, subject, html }) => {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: false, // true if using 465
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: `"ArtNest Console" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
  });
};

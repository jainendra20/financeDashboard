// server.js
import express from "express";
import multer from "multer";
import csvParser from "csv-parser";
import fs from "fs";
import { randomUUID } from "crypto";

const app = express();
const port = 3000;
app.use(express.json()); // for parsing application/json

const upload = multer({ dest: "uploads/" });

// In-memory data store
let transactions = [];

// ------------------ UPLOAD CSV ------------------
app.post("/upload", upload.single("file"), (req, res) => {
  const file = req.file;
  //const uploadId = randomUUID();
  let { uploadId } = req.query;

  if (!uploadId || uploadId.trim() === "") {
    uploadId = randomUUID();   // generate new
  }
  
  if (!file) return res.status(400).json({ error: "No file uploaded" });

  const newTransactions = [];

  fs.createReadStream(file.path)
    .pipe(csvParser())
    .on("data", (row) => {
      newTransactions.push({
        transactionId: row.transactionId || randomUUID(),
        description: row.description || "",
        amount: parseFloat(row.amount) || 0,
        category: row.category || "Unknown",
        status: row.status || "PENDING",
        createdAt: row.createdAt || new Date().toISOString(),
        uploadId,
      });
    })
    .on("end", () => {
      transactions.push(...newTransactions);
      fs.unlinkSync(file.path);
      console.log(`✅ Uploaded ${newTransactions.length} transactions`);
      res.json({ uploadId, count: newTransactions.length });
    })
    .on("error", (err) => {
      console.error("CSV parse error:", err);
      res.status(500).json({ error: "Failed to parse CSV" });
    });
});

// ------------------ FETCH TRANSACTIONS ------------------
app.get("/transactions", (req, res) => {
  
const { uploadId } = req.query;

  if (uploadId) {
    const filtered = transactions.filter(t => t.uploadId === uploadId);
    return res.json(filtered);
  }
  
  res.json(transactions);
});

// ------------------ UPDATE CATEGORY ------------------
app.put("/transactions/:transactionId", (req, res) => {
  const { transactionId } = req.params;
  const { category } = req.body;

  const transaction = transactions.find(t => t.transactionId === transactionId);
  if (!transaction) {
    return res.status(404).json({ error: "Transaction not found" });
  }

  transaction.category = category;
  res.json({ message: "Category updated successfully", transaction });
});

// ------------------ MONTHLY SUMMARY REPORT ------------------
app.get("/summary", (req, res) => {

  let summaryMap = {};

  // Group transactions by YYYY-MM
  transactions.forEach(t => {
    const [year, month] = t.createdAt.split("-"); // "2025-11-10"
    const key = `${year}-${month}`;

    if (!summaryMap[key]) {
      summaryMap[key] = {
        year,
        month,
        totalExpense: 0,
        byCategory: {},
        transactionCount: 0
      };
    }

    const s = summaryMap[key];

    s.totalExpense += t.amount;
    s.transactionCount += 1;
    s.byCategory[t.category] = (s.byCategory[t.category] || 0) + t.amount;
  });

  // Convert to array format
  const summaryList = Object.values(summaryMap).map(s => ({
    ...s,
    totalExpense: s.totalExpense.toFixed(2)
  }));

  res.json(summaryList);
});


const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("Render Server running on port " + PORT);
});

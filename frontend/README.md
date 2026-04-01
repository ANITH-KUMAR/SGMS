# 🛒 Smart Grocery Management System (SGMS)

A full-stack Grocery Store Management System with Voice Assistant support for managing inventory, billing, stock tracking, expiry alerts, and revenue monitoring.

---

## 📌 Problem Statement

Small and medium grocery stores often struggle with:

- Manual stock management
- No expiry tracking
- No low-stock alerts
- Billing errors
- Lack of analytics
- No automation or voice support

This leads to stock losses, expired products, and inefficient operations.

---

## 🚀 Proposed Solution

SGMS is a web-based smart inventory and billing system that:

- Manages products and stock batches
- Tracks expiry items
- Detects low stock
- Generates bills
- Calculates revenue
- Supports voice-controlled operations

The system integrates a rule-based voice assistant to perform operations like:

- Add stock
- Check stock
- Generate bill
- Add items to bill
- Close bill
- View expiry items
- View low stock
- Check total revenue

---

## 🛠️ Tech Stack

### Frontend
- React.js
- Axios
- Recharts (Sales Graph)
- Tailwind CSS
- Web Speech API (Voice Recognition & Speech Synthesis)

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose

### Database
- MongoDB Atlas / Local MongoDB

---

## ⚙️ Installation Guide

```bash
cd backend
npm install
node server.js

Server runs on:
http://localhost:4000

Frontend Setup
cd frontend
npm install
npm start

Frontend runs on:
http://localhost:3000

This project is developed for educational and demonstration purposes.
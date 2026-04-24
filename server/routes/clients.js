/**
 * Clients route module.
 *
 * This module handles local client registration and login,
 * plus proxy operations for client creation, updates, retrieval,
 * and deletion through the upstream Hackathon API.
 */
import { Router } from "express";
import bcrypt from "bcrypt";
import { query } from "../database.js";
import { hackathonRequest } from "../services/hackathonApi.js";

const router = Router();

// Register new user
router.post("/register", async (req, res, next) => {
  try {
    const { first_name, last_name, email, phone_number, township, street, password } = req.body;

    // Hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    // Insert into MySQL
    const sql = `INSERT INTO clients (first_name, last_name, email, phone_number, township, street, password_hash)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const result = await query(sql, [first_name, last_name, email, phone_number, township, street, password_hash]);

    // Try to also add to API client list (don't fail if API is down)
    try {
      await hackathonRequest("/clients/create", {
        method: "POST",
        body: {
          FirstName: first_name,
          LastName: last_name,
          Email: email,
          PhoneNumber: phone_number,
          Township: township,
          Street: street
        }
      });
    } catch (apiError) {
      console.warn("Failed to add user to hackathon API:", apiError.message);
    }

    res.status(201).json({
      message: "User registered successfully",
      userId: result.insertId
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      res.status(400).json({ error: "Email or phone number already exists" });
    } else {
      next(error);
    }
  }
});

// Login user
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Find user by email
    const sql = `SELECT id, first_name, last_name, email, phone_number, township, street, password_hash
                 FROM clients WHERE email = ?`;
    const users = await query(sql, [email]);

    if (users.length === 0) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const user = users[0];

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    // Return user data (excluding password hash)
    const { password_hash, ...userData } = user;
    res.json({
      message: "Login successful",
      user: userData
    });
  } catch (error) {
    next(error);
  }
});

router.post("/create", async (req, res, next) => {
  try {
    const data = await hackathonRequest("/clients/create", {
      method: "POST",
      body: req.body
    });
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
});

router.post("/update", async (req, res, next) => {
  try {
    const data = await hackathonRequest("/clients/update", {
      method: "POST",
      body: req.body
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/", async (_req, res, next) => {
  try {
    const data = await hackathonRequest("/clients");
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const data = await hackathonRequest(`/client/${encodeURIComponent(req.params.id)}`);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const data = await hackathonRequest(`/clients/${encodeURIComponent(req.params.id)}`, {
      method: "DELETE"
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
});

export default router;

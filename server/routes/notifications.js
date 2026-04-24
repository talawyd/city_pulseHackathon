/**
 * Notifications route module.
 *
 * This module proxies notification-related requests to the upstream
 * hackathon API, exposing townships, streets, notification creation,
 * read/unread toggles, and general notification queries.
 */
import { Router } from "express";
import { hackathonRequest } from "../services/hackathonApi.js";

const router = Router();

router.get("/townships", async (_req, res, next) => {
  try {
    const data = await hackathonRequest("/notifications/townships");
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/streets/:township", async (req, res, next) => {
  try {
    const township = encodeURIComponent(req.params.township);
    const data = await hackathonRequest(`/notifications/streets/${township}`);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/townshipclients/:township", async (req, res, next) => {
  try {
    const township = encodeURIComponent(req.params.township);
    const data = await hackathonRequest(`/notifications/townshipclients/${township}`);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/streetclients/:street/:township", async (req, res, next) => {
  try {
    const street = encodeURIComponent(req.params.street);
    const township = encodeURIComponent(req.params.township);
    const data = await hackathonRequest(`/notifications/streetclients/${street}/${township}`);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.post("/create", async (req, res, next) => {
  try {
    const data = await hackathonRequest("/notifications/create", {
      method: "POST",
      body: req.body
    });
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
});

router.post("/clear", async (_req, res, next) => {
  try {
    const data = await hackathonRequest("/notifications/clear", {
      method: "POST"
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/", async (_req, res, next) => {
  try {
    const data = await hackathonRequest("/notifications");
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/client/:id", async (req, res, next) => {
  try {
    const id = encodeURIComponent(req.params.id);
    const data = await hackathonRequest(`/notifications/${id}`);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/item/:id", async (req, res, next) => {
  try {
    const id = encodeURIComponent(req.params.id);
    const data = await hackathonRequest(`/notification/${id}`);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/read/:id", async (req, res, next) => {
  try {
    const id = encodeURIComponent(req.params.id);
    const data = await hackathonRequest(`/notifications/read/${id}`);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get("/unread/:id", async (req, res, next) => {
  try {
    const id = encodeURIComponent(req.params.id);
    const data = await hackathonRequest(`/notifications/unread/${id}`);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

export default router;

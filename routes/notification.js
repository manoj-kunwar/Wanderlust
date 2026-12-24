const express = require("express");
const router = express.Router();
const notificationController = require("../controllers/notification");
const { isLoggedIn } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");

router.get("/", isLoggedIn, wrapAsync(notificationController.index));
router.get("/:id/read", isLoggedIn, wrapAsync(notificationController.markAsRead));
router.post("/mark-all-read", isLoggedIn, wrapAsync(notificationController.markAllRead));
router.post("/clear-all", isLoggedIn, wrapAsync(notificationController.clearAll));

module.exports = router;

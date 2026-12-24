const express = require("express");
const router = express.Router();
const messageController = require("../controllers/message");
const { isLoggedIn } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");

// Inbox
router.get("/", isLoggedIn, wrapAsync(messageController.index));

// Send message
router.post("/send", isLoggedIn, wrapAsync(messageController.sendMessage));

// View conversation thread
router.get("/:conversationId", isLoggedIn, wrapAsync(messageController.showConversation));

module.exports = router;

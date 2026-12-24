const express = require("express");
const router = express.Router();
const profileController = require("../controllers/profile");
const { isLoggedIn } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");

router.get("/profile", isLoggedIn, wrapAsync(profileController.showProfile));
router.post("/profile", isLoggedIn, wrapAsync(profileController.updateProfile));
router.get("/travel-personality", isLoggedIn, profileController.renderPersonalityQuiz);
router.post("/travel-personality", isLoggedIn, wrapAsync(profileController.updatePersonality));

module.exports = router;

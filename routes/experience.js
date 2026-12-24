const express = require("express");
const router = express.Router();
const experienceController = require("../controllers/experience");
const { isLoggedIn, isHost, validateExperience } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");
const { upload } = require("../cloudConfig");

router
    .route("/")
    .get(wrapAsync(experienceController.index))
    .post(
        isLoggedIn,
        isHost,
        upload.single("experience[image]"),
        validateExperience,
        wrapAsync(experienceController.createExperience)
    );

// New Experience (Host only)
router.get("/new", isLoggedIn, isHost, experienceController.renderNewForm);

router
    .route("/:id")
    .get(wrapAsync(experienceController.showExperience))
    .put(
        isLoggedIn,
        isHost,
        upload.single("experience[image]"),
        validateExperience,
        wrapAsync(experienceController.updateExperience)
    )
    .delete(isLoggedIn, isHost, wrapAsync(experienceController.destroy));

// Edit Experience (Host only)
router.get("/:id/edit", isLoggedIn, isHost, wrapAsync(experienceController.renderEditForm));

// Book Experience (Traveler and Host can book)
router.post("/:id/book", isLoggedIn, wrapAsync(experienceController.bookExperience));

module.exports = router;

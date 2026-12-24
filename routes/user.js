const express = require("express");
const router = express.Router();
const wrapAsync = require("../utils/wrapAsync");
const passport = require("passport");
const { isLoggedIn, saveRedirectUrl } = require("../middleware.js");
const userController = require("../controllers/users.js");

router
    .route("/signup")
    .get(userController.renderSignupForm)
    .post(wrapAsync(userController.signup));

router
    .route("/login")
    .get(userController.renderLoginForm)
    .post(
        saveRedirectUrl,
        (req, res, next) => {
            const role = (req.query.role || req.body.loginRole || "").toLowerCase();
            const failureRedirect = role ? `/login?role=${role}` : "/login";
            passport.authenticate("local", {
                failureRedirect,
                failureFlash: true
            })(req, res, next);
        },
        userController.login
    );

router.get("/logout", userController.logout);

// Become a Host routes
router
    .route("/become-host")
    .get(userController.renderBecomeHost)
    .post(isLoggedIn, wrapAsync(userController.activateHost));

module.exports = router;
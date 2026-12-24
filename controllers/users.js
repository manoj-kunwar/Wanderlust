const User = require("../models/user");

// Render Signup Form (supports ?role=traveler, ?role=host, or entry selection)
module.exports.renderSignupForm = (req, res) => {
    const role = (req.query.role || "").toLowerCase();
    res.render("users/signup.ejs", { role });
};

// Process Signup
module.exports.signup = async (req, res, next) => {
    try {
        let { username, email, password, role, phone, bio } = req.body;
        // Role is either 'user' (Traveler) or 'host' (Host)
        const userRole = (role === "host") ? "host" : "user";
        const isVerifiedHost = userRole === "host";

        const newUser = new User({ 
            email, 
            username, 
            role: userRole, 
            isVerifiedHost,
            phone: phone ? phone.trim() : "",
            bio: bio ? bio.trim() : ""
        });
        const registeredUser = await User.register(newUser, password);

        req.login(registeredUser, (err) => {
            if (err) {
                return next(err);
            }
            if (registeredUser.role === "host") {
                req.flash("success", `Welcome to the Wanderlust Host community, ${registeredUser.username}! Your host account is active.`);
                return res.redirect("/host/dashboard");
            }
            req.flash("success", `Welcome to Wanderlust, ${registeredUser.username}! Explore destinations, plan trips with AI, and book unforgettable stays.`);
            res.redirect("/");
        });
    } catch (e) {
        req.flash("error", e.message);
        const redirectRole = req.body.role === "host" ? "host" : "traveler";
        res.redirect(`/signup?role=${redirectRole}`);
    }
};

// Render Login Form (supports ?role=traveler, ?role=host, or entry selection)
module.exports.renderLoginForm = (req, res) => {
    const role = (req.query.role || "").toLowerCase();
    res.render("users/login.ejs", { role });
};

// Process Login with Host Role Verification
module.exports.login = async (req, res) => {
    const loginRole = (req.query.role || req.body.loginRole || "").toLowerCase();

    // If logging in via Host portal, verify that account has role === 'host'
    if (loginRole === "host") {
        if (req.user.role !== "host") {
            // Traveler attempted Host portal -> Log out and reject
            req.logout((err) => {
                req.flash("error", "This account is not registered as a Host. Please use Travel login or become a Host first.");
                return res.redirect("/login?role=traveler");
            });
            return;
        }
        req.flash("success", `Welcome back, Host ${req.user.username}!`);
        let redirectUrl = res.locals.redirectUrl || "/host/dashboard";
        return res.redirect(redirectUrl);
    }

    req.flash("success", `Welcome back, ${req.user.username}!`);
    let redirectUrl = res.locals.redirectUrl || "/";
    res.redirect(redirectUrl);
};

module.exports.logout = (req, res, next) => {
    req.logout((err) => {
        if (err) {
            return next(err);
        }
        req.flash("success", "You have been logged out. See you on your next journey!");
        res.redirect("/");
    });
};

// Render Become a Host Onboarding (for existing logged-in travelers)
module.exports.renderBecomeHost = (req, res) => {
    if (!req.isAuthenticated()) {
        req.session.redirectUrl = "/become-host";
        req.flash("error", "Please log in or sign up to become a host on Wanderlust.");
        return res.redirect("/login?role=host");
    }
    if (req.user.role === "host") {
        req.flash("success", "You are already an active Host on Wanderlust!");
        return res.redirect("/host/dashboard");
    }
    res.render("users/become-host.ejs");
};

// Activate Host Account (for existing logged-in travelers)
module.exports.activateHost = async (req, res) => {
    if (!req.isAuthenticated()) {
        req.session.redirectUrl = "/become-host";
        req.flash("error", "Please log in first.");
        return res.redirect("/login?role=host");
    }
    const { phone, bio } = req.body;
    req.user.role = "host";
    req.user.isVerifiedHost = true;
    if (phone && phone.trim()) req.user.phone = phone.trim();
    if (bio && bio.trim()) req.user.bio = bio.trim();
    await req.user.save();

    req.flash("success", `Congratulations ${req.user.username}! Your Host account is now active. Welcome to the Wanderlust host community!`);
    res.redirect("/host/dashboard");
};
const Listing = require("./models/listing");
const Review = require("./models/review");
const Trip = require("./models/trip");
const ExpressError = require("./utils/ExpressError.js");
const { listingSchema, reviewSchema, bookingSchema, experienceSchema } = require("./schema.js");

module.exports.isLoggedIn = (req, res, next) => {
    if (!req.isAuthenticated()) {
        req.session.redirectUrl = req.originalUrl;
        req.flash("error", "You must be logged in first!");
        return res.redirect("/login");
    }
    if (req.user && req.user.isSuspended) {
        req.logout(() => {
            req.flash("error", "Your account has been suspended. Please contact support.");
            return res.redirect("/login");
        });
        return;
    }
    next();
};

module.exports.saveRedirectUrl = (req, res, next) => {
    if (req.session.redirectUrl) {  
        res.locals.redirectUrl = req.session.redirectUrl;
    }
    next();
};

// Enforce Admin-Only Role
module.exports.isAdmin = (req, res, next) => {
    if (!req.isAuthenticated()) {
        req.session.redirectUrl = req.originalUrl;
        req.flash("error", "Please login with an administrator account.");
        return res.redirect("/login");
    }
    if (req.user && req.user.isSuspended) {
        req.logout(() => {
            req.flash("error", "Your account has been suspended. Please contact support.");
            return res.redirect("/login");
        });
        return;
    }
    if (req.user.role !== "admin") {
        req.flash("error", "Access denied. Administrator privileges required.");
        return res.redirect("/listings");
    }
    next();
};

// Enforce Host-Only Role
module.exports.isHost = (req, res, next) => {
    if (!req.isAuthenticated()) {
        req.session.redirectUrl = req.originalUrl;
        req.flash("error", "Host access required. Please log in first.");
        return res.redirect("/login");
    }
    if (!req.user || req.user.role !== "host") {
        req.flash("error", "Host access required. Become a host to access these tools.");
        return res.redirect("/become-host");
    }
    next();
};

// Enforce Listing Ownership (Host can only modify own listings, no admin bypass)
module.exports.isOwner = async (req, res, next) => {
    let { id } = req.params;
    let listing = await Listing.findById(id);
    if (!listing) {
        req.flash("error", "Listing does not exist!");
        return res.redirect("/listings");
    }
    if (!listing.owner.equals(res.locals.currUser._id)) {
        req.flash("error", "You do not own this listing.");
        return res.redirect(`/listings/${id}`);
    }
    next();
};

// Validate Listing Input
module.exports.validateListing = (req, res, next) => {
    let { error } = listingSchema.validate(req.body);
    if (error) {  
        let errMsg = error.details.map((el) => el.message).join(",");
        throw new ExpressError(400, errMsg);
    } else {
        next();
    }
};

// Validate Reviews Input
module.exports.validateReview = (req, res, next) => {
    let { error } = reviewSchema.validate(req.body);
    if (error) { 
        let errMsg = error.details.map((el) => el.message).join(",");
        throw new ExpressError(400, errMsg);
    } else {
        next();
    }
};

// Validate Booking Input
module.exports.validateBooking = (req, res, next) => {
    let { error } = bookingSchema.validate(req.body);
    if (error) { 
        let errMsg = error.details.map((el) => el.message).join(",");
        throw new ExpressError(400, errMsg);
    } else {
        next();
    }
};

// Validate Experience Input
module.exports.validateExperience = (req, res, next) => {
    let { error } = experienceSchema.validate(req.body);
    if (error) { 
        let errMsg = error.details.map((el) => el.message).join(",");
        throw new ExpressError(400, errMsg);
    } else {
        next();
    }
};

// Enforce Review Author Ownership
module.exports.isReviewAuthor = async (req, res, next) => {
    let { id, reviewId } = req.params;
    let review = await Review.findById(reviewId);
    if (!review) {
        req.flash("error", "Review not found!");
        return res.redirect(`/listings/${id}`);
    }
    if (!review.author.equals(res.locals.currUser._id)) {
        req.flash("error", "You are not the author of this review.");
        return res.redirect(`/listings/${id}`);
    }
    next();
};
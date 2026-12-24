const User = require("../models/user");
const Listing = require("../models/listing");
const Booking = require("../models/booking");
const Review = require("../models/review");
const Experience = require("../models/experience");
const Wishlist = require("../models/wishlist");

module.exports.dashboard = async (req, res) => {
    const totalUsers = await User.countDocuments();
    const totalListings = await Listing.countDocuments();
    const totalBookings = await Booking.countDocuments();
    const totalReviews = await Review.countDocuments();
    const totalExperiences = await Experience.countDocuments();

    // Calculate gross platform revenue
    const allBookings = await Booking.find({ status: { $in: ["confirmed", "completed"] } });
    const gmv = allBookings.reduce((sum, b) => sum + (b.totalPrice || 0), 0);

    const recentBookings = await Booking.find()
        .populate("user")
        .populate("listing")
        .sort({ createdAt: -1 })
        .limit(10);

    const users = await User.find().sort({ createdAt: -1 }).limit(15);
    const listings = await Listing.find().populate("owner").sort({ createdAt: -1 }).limit(15);
    const reviews = await Review.find().populate("author").populate("listing").sort({ createdAt: -1 }).limit(15);

    res.render("admin/dashboard", {
        totalUsers,
        totalListings,
        totalBookings,
        totalReviews,
        totalExperiences,
        gmv,
        recentBookings,
        users,
        listings,
        reviews
    });
};

// Toggle user suspension
module.exports.toggleUserSuspension = async (req, res) => {
    const { userId } = req.params;
    const user = await User.findById(userId);

    if (!user) {
        req.flash("error", "User not found.");
        return res.redirect("/admin");
    }

    if (user.role === "admin") {
        req.flash("error", "Cannot suspend another administrator.");
        return res.redirect("/admin");
    }

    user.isSuspended = !user.isSuspended;
    await user.save();

    req.flash("success", `User ${user.username} has been ${user.isSuspended ? 'suspended' : 'reinstated'}.`);
    res.redirect("/admin#users-tab");
};

// Toggle listing verification
module.exports.toggleListingVerification = async (req, res) => {
    const { listingId } = req.params;
    const listing = await Listing.findById(listingId);

    if (!listing) {
        req.flash("error", "Listing not found.");
        return res.redirect("/admin");
    }

    listing.isVerified = !listing.isVerified;
    await listing.save();

    req.flash("success", `Listing "${listing.title}" verification status updated.`);
    res.redirect("/admin#listings-tab");
};

// Moderate / delete review
module.exports.deleteReview = async (req, res) => {
    const { reviewId } = req.params;
    const review = await Review.findById(reviewId);

    if (review) {
        await Listing.findByIdAndUpdate(review.listing, { $pull: { reviews: review._id } });
        await Review.findByIdAndDelete(reviewId);
        req.flash("success", "Review removed by administrator.");
    } else {
        req.flash("error", "Review not found.");
    }

    res.redirect("/admin#reviews-tab");
};

// Delete a listing (admin moderation)
module.exports.deleteListing = async (req, res) => {
    const { listingId } = req.params;
    const listing = await Listing.findByIdAndDelete(listingId);

    if (!listing) {
        req.flash("error", "Listing not found.");
        return res.redirect("/admin#listings-tab");
    }

    // Clean up dependent references so wishboards and reviews stay consistent.
    await Review.deleteMany({ listing: listing._id });
    await Wishlist.updateMany({ listings: listing._id }, { $pull: { listings: listing._id } });

    req.flash("success", `Listing "${listing.title}" has been removed.`);
    res.redirect("/admin#listings-tab");
};

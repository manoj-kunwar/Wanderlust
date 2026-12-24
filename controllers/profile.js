const User = require("../models/user");
const Booking = require("../models/booking");
const Review = require("../models/review");
const Wishlist = require("../models/wishlist");
const { getRecommendations } = require("../services/recommendationService");

module.exports.showProfile = async (req, res) => {
    const user = await User.findById(req.user._id);
    const bookingsCount = await Booking.countDocuments({ user: req.user._id });
    const reviewsCount = await Review.countDocuments({ author: req.user._id });
    const wishlistsCount = await Wishlist.countDocuments({ user: req.user._id });
    const { recommendations, reason } = await getRecommendations(user);

    res.render("users/profile", {
        user,
        bookingsCount,
        reviewsCount,
        wishlistsCount,
        recommendations,
        reason
    });
};

module.exports.renderPersonalityQuiz = (req, res) => {
    res.render("users/personality", {
        currentTraits: req.user.travelPersonality || []
    });
};

module.exports.updatePersonality = async (req, res) => {
    let { traits } = req.body;
    if (!traits) traits = [];
    if (!Array.isArray(traits)) traits = [traits];

    const user = await User.findById(req.user._id);
    user.travelPersonality = traits;
    user.personalityCompleted = true;
    await user.save();

    req.flash("success", "Travel Personality updated! Your recommendations have been personalized.");
    res.redirect("/profile");
};

module.exports.updateProfile = async (req, res) => {
    const { bio, phone, avatar } = req.body;
    const user = await User.findById(req.user._id);

    if (typeof bio !== "undefined") user.bio = bio.trim();
    if (typeof phone !== "undefined") user.phone = phone.trim();
    if (avatar && avatar.trim() !== "") user.avatar = avatar.trim();

    await user.save();
    req.flash("success", "Profile details saved successfully.");
    res.redirect("/profile");
};

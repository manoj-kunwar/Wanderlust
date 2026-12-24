const Listing = require("../models/listing");
const Review = require("../models/review");
const Booking = require("../models/booking");

module.exports.createReview = async (req, res) => {
    let listing = await Listing.findById(req.params.id);
    if (!listing) {
        req.flash("error", "Listing not found!");
        return res.redirect("/listings");
    }

    // Only users with an eligible confirmed or completed booking can review
    const booking = await Booking.findOne({
        user: req.user._id,
        listing: listing._id,
        status: { $in: ["confirmed", "completed"] },
    });

    if (!booking) {
        req.flash("error", "Only guests with a confirmed or completed stay can leave a verified review.");
        return res.redirect(`/listings/${listing._id}`);
    }

    const newReview = new Review({
        ...req.body.review,
        author: req.user._id,
        listing: listing._id,
        verifiedStay: true,
        booking: booking._id,
    });

    listing.reviews.push(newReview._id);

    await newReview.save();
    await listing.save();

    booking.reviewed = true;
    await booking.save();

    req.flash("success", "Verified Review Submitted! Thank you for sharing your feedback.");
    res.redirect(`/listings/${listing._id}`);
};

module.exports.destroy = async (req, res) => {
    let { id, reviewId } = req.params;

    await Listing.findByIdAndUpdate(id, {
        $pull: { reviews: reviewId },
    });
    await Review.findByIdAndDelete(reviewId);
    req.flash("success", "Review Deleted!");
    res.redirect(`/listings/${id}`);
};
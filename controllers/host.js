const Listing = require("../models/listing");
const Booking = require("../models/booking");
const Experience = require("../models/experience");
const ExperienceBooking = require("../models/experienceBooking");
const Review = require("../models/review");

// Host Dashboard Overview
module.exports.dashboard = async (req, res) => {
    const myListings = await Listing.find({ owner: req.user._id }).populate("reviews");
    const listingIds = myListings.map(l => l._id);

    const allBookings = await Booking.find({ listing: { $in: listingIds } })
        .populate("listing")
        .populate("user")
        .sort({ createdAt: -1 });

    const upcomingBookings = allBookings.filter(b => b.status === "confirmed" && new Date(b.checkOut) >= new Date());
    const completedBookings = allBookings.filter(b => b.status === "completed" || (b.status === "confirmed" && new Date(b.checkOut) < new Date()));

    // Total revenue from confirmed and completed bookings
    const totalRevenue = allBookings
        .filter(b => b.status === "confirmed" || b.status === "completed")
        .reduce((sum, b) => sum + (b.subtotal || 0), 0);

    // Calculate average rating across all host's listings (avoiding fake defaults)
    let allRatings = [];
    myListings.forEach(l => {
        if (l.reviews && l.reviews.length > 0) {
            l.reviews.forEach(r => {
                if (r.rating) allRatings.push(r.rating);
            });
        }
    });
    const avgRating = allRatings.length > 0
        ? (allRatings.reduce((a, b) => a + b, 0) / allRatings.length).toFixed(1)
        : null;

    // Occupancy estimation (total booked nights in next 30 days / (total listings * 30))
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const next30DayBookings = allBookings.filter(b =>
        b.status === "confirmed" &&
        b.checkIn <= in30Days &&
        b.checkOut >= now
    );
    const bookedNights = next30DayBookings.reduce((sum, b) => sum + (b.nights || 1), 0);
    const totalPossibleNights = Math.max(1, myListings.length * 30);
    const occupancyRate = Math.min(100, Math.round((bookedNights / totalPossibleNights) * 100));

    // Recent reviews
    const recentReviews = await Review.find({ listing: { $in: listingIds } })
        .populate("author")
        .populate("listing")
        .sort({ createdAt: -1 })
        .limit(5);

    // My experiences
    const myExperiences = await Experience.find({ host: req.user._id });

    res.render("host/dashboard", {
        myListings,
        activeListingsCount: myListings.filter(l => l.status === "active").length,
        myExperiences,
        allBookings,
        upcomingBookings,
        completedBookings,
        totalRevenue,
        avgRating,
        occupancyRate,
        totalReviews: allRatings.length,
        recentReviews
    });
};

// My Listings (Only listings owned by current host)
module.exports.myListings = async (req, res) => {
    const myListings = await Listing.find({ owner: req.user._id })
        .populate("reviews")
        .sort({ createdAt: -1 });

    // Map bookings count per listing
    const listingIds = myListings.map(l => l._id);
    const bookings = await Booking.find({ listing: { $in: listingIds }, status: "confirmed" });

    const bookingCountMap = {};
    bookings.forEach(b => {
        const idStr = b.listing.toString();
        bookingCountMap[idStr] = (bookingCountMap[idStr] || 0) + 1;
    });

    res.render("host/listings", {
        myListings,
        bookingCountMap
    });
};

// Host Bookings (Stays and Experiences reserved on this host's properties)
module.exports.hostBookings = async (req, res) => {
    const myListings = await Listing.find({ owner: req.user._id });
    const listingIds = myListings.map(l => l._id);

    const stayBookings = await Booking.find({ listing: { $in: listingIds } })
        .populate("listing")
        .populate("user")
        .sort({ checkIn: -1 });

    const myExperiences = await Experience.find({ host: req.user._id });
    const expIds = myExperiences.map(e => e._id);

    const expBookings = await ExperienceBooking.find({ experience: { $in: expIds } })
        .populate("experience")
        .populate("guest")
        .sort({ date: -1 });

    res.render("host/bookings", {
        stayBookings,
        expBookings
    });
};

// Host Experiences Management
module.exports.hostExperiences = async (req, res) => {
    const myExperiences = await Experience.find({ host: req.user._id }).sort({ createdAt: -1 });
    const expIds = myExperiences.map(e => e._id);

    const bookings = await ExperienceBooking.find({ experience: { $in: expIds }, status: "confirmed" });
    const bookingCounts = {};
    bookings.forEach(b => {
        const idStr = b.experience.toString();
        bookingCounts[idStr] = (bookingCounts[idStr] || 0) + 1;
    });

    res.render("host/experiences", {
        myExperiences,
        bookingCounts
    });
};

// Host Availability Calendar
module.exports.calendar = async (req, res) => {
    const myListings = await Listing.find({ owner: req.user._id });
    const selectedListingId = req.query.listingId || (myListings[0] ? myListings[0]._id : null);

    let selectedListing = null;
    let bookings = [];

    if (selectedListingId) {
        selectedListing = await Listing.findOne({ _id: selectedListingId, owner: req.user._id });
        if (selectedListing) {
            bookings = await Booking.find({
                listing: selectedListing._id,
                status: "confirmed"
            }).populate("user");
        }
    }

    res.render("host/calendar", {
        myListings,
        selectedListing,
        bookings
    });
};

// Block dates on a listing
module.exports.blockDates = async (req, res) => {
    const { listingId, startDate, endDate } = req.body;
    const listing = await Listing.findOne({ _id: listingId, owner: req.user._id });

    if (!listing) {
        req.flash("error", "Listing not found or access denied.");
        return res.redirect("/host/calendar");
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) {
        req.flash("error", "Please provide a valid date range to block.");
        return res.redirect(`/host/calendar?listingId=${listingId}`);
    }

    // Check if dates conflict with active confirmed bookings
    const conflict = await Booking.findOne({
        listing: listing._id,
        status: "confirmed",
        $or: [
            { checkIn: { $lt: end, $gte: start } },
            { checkOut: { $gt: start, $lte: end } }
        ]
    });

    if (conflict) {
        req.flash("error", "Cannot block dates that overlap with an existing confirmed guest reservation!");
        return res.redirect(`/host/calendar?listingId=${listingId}`);
    }

    let cur = new Date(start);
    const newBlocked = [];
    while (cur < end) {
        newBlocked.push(new Date(cur));
        cur.setDate(cur.getDate() + 1);
    }

    listing.blockedDates = Array.from(new Set([...(listing.blockedDates || []), ...newBlocked]));
    await listing.save();

    req.flash("success", "Dates blocked successfully.");
    res.redirect(`/host/calendar?listingId=${listingId}`);
};

// Unblock dates on a listing
module.exports.unblockDates = async (req, res) => {
    const { listingId, dateToUnblock } = req.body;
    const listing = await Listing.findOne({ _id: listingId, owner: req.user._id });

    if (!listing) {
        req.flash("error", "Listing not found.");
        return res.redirect("/host/calendar");
    }

    if (dateToUnblock === "all") {
        listing.blockedDates = [];
    } else {
        const target = new Date(dateToUnblock).toDateString();
        listing.blockedDates = listing.blockedDates.filter(d => new Date(d).toDateString() !== target);
    }

    await listing.save();
    req.flash("success", "Dates unblocked.");
    res.redirect(`/host/calendar?listingId=${listingId}`);
};

// Host Earnings Overview
module.exports.earnings = async (req, res) => {
    const myListings = await Listing.find({ owner: req.user._id });
    const listingIds = myListings.map(l => l._id);

    const allBookings = await Booking.find({ listing: { $in: listingIds } })
        .populate("listing")
        .populate("user")
        .sort({ checkIn: -1 });

    const confirmedStays = allBookings.filter(b => b.status === "confirmed" || b.status === "completed");
    const totalStayRevenue = confirmedStays.reduce((sum, b) => sum + (b.subtotal || 0), 0);

    const myExperiences = await Experience.find({ host: req.user._id });
    const expIds = myExperiences.map(e => e._id);
    const expBookings = await ExperienceBooking.find({ experience: { $in: expIds } })
        .populate("experience")
        .populate("guest")
        .sort({ date: -1 });

    const confirmedExp = expBookings.filter(b => b.status === "confirmed" || b.status === "completed");
    const totalExpRevenue = confirmedExp.reduce((sum, b) => sum + (b.totalPrice || 0), 0);

    const totalGrossRevenue = totalStayRevenue + totalExpRevenue;

    res.render("host/earnings", {
        myListings,
        confirmedStays,
        totalStayRevenue,
        myExperiences,
        confirmedExp,
        totalExpRevenue,
        totalGrossRevenue
    });
};

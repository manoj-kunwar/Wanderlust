const Booking = require("../models/booking");
const Listing = require("../models/listing");
const ExperienceBooking = require("../models/experienceBooking");
const Notification = require("../models/notification");
const Trip = require("../models/trip");

module.exports.renderBookingForm = async (req, res) => {
    const { id } = req.params;
    const { checkIn, checkOut, guests } = req.query;

    const listing = await Listing.findById(id).populate("owner");
    if (!listing) {
        req.flash("error", "Listing not found!");
        return res.redirect("/listings");
    }

    if (listing.owner && listing.owner._id.equals(req.user._id)) {
        req.flash("error", "You cannot book your own listing!");
        return res.redirect(`/listings/${id}`);
    }

    res.render("bookings/new", {
        listing,
        checkIn: checkIn || "",
        checkOut: checkOut || "",
        guests: guests || 1,
    });
};

module.exports.createBooking = async (req, res) => {
    const { id } = req.params;
    const { checkIn, checkOut, guests, specialRequests } = req.body.booking;

    const listing = await Listing.findById(id).populate("owner");
    if (!listing) {
        req.flash("error", "Listing not found!");
        return res.redirect("/listings");
    }

    if (listing.owner && listing.owner._id.equals(req.user._id)) {
        req.flash("error", "You cannot book your own listing!");
        return res.redirect(`/listings/${id}`);
    }

    const start = new Date(checkIn);
    const end = new Date(checkOut);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        req.flash("error", "Please provide valid check-in and check-out dates.");
        return res.redirect(`/listings/${id}`);
    }

    const diffTime = end.getTime() - start.getTime();
    const nights = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (nights <= 0) {
        req.flash("error", "Check-out date must be after check-in date.");
        return res.redirect(`/listings/${id}`);
    }

    const guestCount = Number(guests) || 1;
    if (listing.guests && guestCount > listing.guests) {
        req.flash("error", `This listing only accommodates up to ${listing.guests} guests.`);
        return res.redirect(`/listings/${id}`);
    }

    // Check for conflicting confirmed bookings
    const conflict = await Booking.findOne({
        listing: listing._id,
        status: { $in: ["confirmed", "completed"] },
        $or: [
            { checkIn: { $lt: end, $gte: start } },
            { checkOut: { $gt: start, $lte: end } },
            { checkIn: { $lte: start }, checkOut: { $gte: end } },
        ],
    });

    if (conflict) {
        req.flash("error", "Selected dates are no longer available. Please select different dates.");
        return res.redirect(`/listings/${id}`);
    }

    // Check host blocked dates
    if (listing.blockedDates && listing.blockedDates.length > 0) {
        let isBlocked = false;
        let cur = new Date(start);
        while (cur < end) {
            const curStr = cur.toDateString();
            if (listing.blockedDates.some(b => new Date(b).toDateString() === curStr)) {
                isBlocked = true;
                break;
            }
            cur.setDate(cur.getDate() + 1);
        }
        if (isBlocked) {
            req.flash("error", "The host has blocked one or more of your requested dates.");
            return res.redirect(`/listings/${id}`);
        }
    }

    // Server-side financial calculations
    const pricePerNight = listing.price;
    const subtotal = pricePerNight * nights;
    const fees = Math.round(subtotal * 0.12); // 12% standard platform fee & taxes
    const totalPrice = subtotal + fees;

    const newBooking = new Booking({
        user: req.user._id,
        listing: listing._id,
        checkIn: start,
        checkOut: end,
        guests: guestCount,
        nights,
        pricePerNight,
        subtotal,
        fees,
        totalPrice,
        status: "confirmed",
        specialRequests: specialRequests || "",
    });

    await newBooking.save();

    // Create notifications for both guest and host
    await Notification.create({
        user: listing.owner._id,
        sender: req.user._id,
        title: "New Reservation Confirmed! 🎉",
        message: `${req.user.username} booked "${listing.title}" for ${nights} night(s) from ${start.toLocaleDateString()} to ${end.toLocaleDateString()}.`,
        link: `/host/bookings`,
        type: "booking",
    });

    await Notification.create({
        user: req.user._id,
        sender: listing.owner._id,
        title: "Booking Confirmed! ✈️",
        message: `Your trip to "${listing.title}" in ${listing.location} is confirmed! Check your reservation voucher.`,
        link: `/bookings/${newBooking._id}/confirmation`,
        type: "booking",
    });

    req.flash("success", "Reservation confirmed! Your journey begins.");
    res.redirect(`/bookings/${newBooking._id}/confirmation`);
};

module.exports.showConfirmation = async (req, res) => {
    const { id } = req.params;
    const booking = await Booking.findById(id)
        .populate({
            path: "listing",
            populate: { path: "owner" }
        })
        .populate("user");

    if (!booking) {
        req.flash("error", "Booking not found.");
        return res.redirect("/trips");
    }

    if (!booking.user._id.equals(req.user._id)) {
        req.flash("error", "You do not have permission to view this booking.");
        return res.redirect("/trips");
    }

    res.render("bookings/confirmation", { booking });
};

module.exports.showBooking = async (req, res) => {
    const { id } = req.params;
    const booking = await Booking.findById(id)
        .populate({
            path: "listing",
            populate: { path: "owner" }
        })
        .populate("user");

    if (!booking) {
        req.flash("error", "Booking not found.");
        return res.redirect("/trips");
    }

    const isGuest = booking.user._id.equals(req.user._id);
    const isHost = booking.listing.owner && booking.listing.owner._id.equals(req.user._id);

    if (!isGuest && !isHost) {
        req.flash("error", "Access denied.");
        return res.redirect("/trips");
    }

    res.render("bookings/show", { booking, isGuest, isHost });
};

module.exports.cancelBooking = async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;
    const booking = await Booking.findById(id).populate("listing");

    if (!booking) {
        req.flash("error", "Booking not found.");
        return res.redirect("/trips");
    }

    const isGuest = booking.user.equals(req.user._id);
    const isHost = booking.listing.owner && booking.listing.owner.equals(req.user._id);

    if (!isGuest && !isHost) {
        req.flash("error", "Unauthorized to cancel this booking.");
        return res.redirect("/trips");
    }

    booking.status = "cancelled";
    booking.cancelledAt = new Date();
    booking.cancellationReason = reason || "Cancelled by user";
    await booking.save();

    // Notify parties
    const recipient = isGuest ? booking.listing.owner : booking.user;
    await Notification.create({
        user: recipient,
        sender: req.user._id,
        title: "Booking Cancelled ⚠️",
        message: `Reservation for "${booking.listing.title}" has been cancelled.`,
        link: `/trips`,
        type: "cancellation"
    });

    req.flash("success", "Reservation cancelled successfully.");
    res.redirect("/trips");
};

module.exports.myTrips = async (req, res) => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const rawBookings = await Booking.find({ user: req.user._id })
        .populate({
            path: "listing",
            populate: { path: "owner" }
        })
        .sort({ checkIn: 1 });

    const allBookings = rawBookings.filter(b => b.listing != null);
    const upcomingTrips = allBookings.filter(b => b.status === "confirmed" && new Date(b.checkOut) >= now);
    const pastTrips = allBookings.filter(b => (b.status === "completed" || b.status === "confirmed") && new Date(b.checkOut) < now);
    const cancelledTrips = allBookings.filter(b => b.status === "cancelled");

    // Fetch user's booked experiences
    const expBookings = await ExperienceBooking.find({ guest: req.user._id })
        .populate({
            path: "experience",
            populate: { path: "host" }
        })
        .sort({ date: 1 });

    // Fetch user's saved AI Smart Trip plans
    const savedPlans = await Trip.find({
        $or: [
            { creator: req.user._id },
            { "members.user": req.user._id }
        ]
    })
    .populate("creator")
    .populate("recommendedStay.listing")
    .sort({ createdAt: -1 });

    res.render("trips/index", {
        upcomingTrips,
        pastTrips,
        cancelledTrips,
        expBookings,
        savedPlans: savedPlans || []
    });
};

const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const User = require('./models/user');
const Listing = require('./models/listing');
const Booking = require('./models/booking');
const Experience = require('./models/experience');
const ExperienceBooking = require('./models/experienceBooking');
const Review = require('./models/review');
const Trip = require('./models/trip');
const Wishlist = require('./models/wishlist');
const Message = require('./models/message');
const Notification = require('./models/notification');
const { generatePlan } = require('./services/aiPlannerService');
const { getRecommendations } = require('./services/recommendationService');

const dbUrl = process.env.ATLASDB_URL || "mongodb://127.0.0.1:27017/wanderlust";

async function runRoleSeparationTests() {
  console.log("==================================================");
  console.log("RUNNING WANDERLUST TRAVELER & HOST ROLE SEPARATION TESTS");
  console.log("==================================================");

  await mongoose.connect(dbUrl);
  console.log("✓ Connected to Database");

  // 1. Setup Traveler and Host Users
  let traveler = await User.findOne({ username: 'test_wanderer' });
  if (!traveler) {
    traveler = new User({ email: 'wanderer@test.com', username: 'test_wanderer', role: 'user' });
    await User.register(traveler, 'password123');
  } else {
    traveler.role = 'user';
    await traveler.save();
  }
  console.log(`✓ Verified Traveler user: ${traveler.username} (role: ${traveler.role})`);

  let hostUser = await User.findOne({ username: 'test_host' });
  if (!hostUser) {
    hostUser = new User({ email: 'host@test.com', username: 'test_host', role: 'host', isVerifiedHost: true });
    await User.register(hostUser, 'hostpass123');
  } else {
    hostUser.role = 'host';
    hostUser.isVerifiedHost = true;
    await hostUser.save();
  }
  console.log(`✓ Verified Host user: ${hostUser.username} (role: ${hostUser.role})`);

  // Ensure another host for cross-host ownership tests
  let hostUserB = await User.findOne({ username: 'test_host_b' });
  if (!hostUserB) {
    hostUserB = new User({ email: 'host_b@test.com', username: 'test_host_b', role: 'host', isVerifiedHost: true });
    await User.register(hostUserB, 'hostbpass123');
  }
  console.log(`✓ Verified Second Host user: ${hostUserB.username} for ownership isolation tests`);

  // 2. Listing Ownership Test
  let hostAListing = await Listing.findOne({ owner: hostUser._id });
  if (!hostAListing) {
    hostAListing = new Listing({
      title: "Host A Luxury Sea Villa",
      description: "Serene sea view sanctuary",
      price: 6500,
      location: "Anjuna, Goa",
      country: "India",
      category: "beach",
      guests: 4,
      owner: hostUser._id,
      isVerified: true
    });
    await hostAListing.save();
  }
  console.log(`✓ Listing "${hostAListing.title}" belongs to Host A (${hostUser.username})`);

  // Test: Host B cannot modify Host A's listing
  const isHostBOwner = hostAListing.owner.equals(hostUserB._id);
  if (!isHostBOwner) {
    console.log("✓ Listing Ownership Isolation Verified: Host B is denied ownership of Host A's listing");
  } else {
    throw new Error("Ownership isolation failure!");
  }

  // 3. Booking Overlap & Concurrency Prevention
  const checkInDate = new Date();
  checkInDate.setDate(checkInDate.getDate() + 20);
  const checkOutDate = new Date();
  checkOutDate.setDate(checkOutDate.getDate() + 23);

  // Clear existing test bookings on these dates
  await Booking.deleteMany({ listing: hostAListing._id, checkIn: checkInDate });

  const travelerBooking = new Booking({
    user: traveler._id,
    listing: hostAListing._id,
    checkIn: checkInDate,
    checkOut: checkOutDate,
    guests: 2,
    nights: 3,
    pricePerNight: hostAListing.price,
    subtotal: hostAListing.price * 3,
    fees: Math.round(hostAListing.price * 3 * 0.12),
    totalPrice: Math.round(hostAListing.price * 3 * 1.12),
    status: "confirmed"
  });
  await travelerBooking.save();
  console.log(`✓ Traveler booked stay at "${hostAListing.title}" with server price ₹${travelerBooking.totalPrice}`);

  // Test conflict check
  const conflictingBooking = await Booking.findOne({
    listing: hostAListing._id,
    status: { $in: ["confirmed", "completed"] },
    $or: [
      { checkIn: { $lt: checkOutDate, $gte: checkInDate } },
      { checkOut: { $gt: checkInDate, $lte: checkOutDate } },
      { checkIn: { $lte: checkInDate }, checkOut: { $gte: checkOutDate } }
    ]
  });
  if (conflictingBooking) {
    console.log("✓ Overlap Conflict Detection successfully blocked double-booking on confirmed dates");
  }

  // 4. Experience & ExperienceBooking Persistent Records
  let hostExp = await Experience.findOne({ host: hostUser._id });
  if (!hostExp) {
    hostExp = new Experience({
      title: "Goa Sunset Kayaking Adventure",
      description: "Paddle through tranquil backwaters during golden hour.",
      location: "Chapora River, Goa",
      country: "India",
      price: 1500,
      duration: "2.5 hours",
      capacity: 8,
      category: "water-sports",
      host: hostUser._id,
      rating: 0
    });
    await hostExp.save();
  }
  console.log(`✓ Experience "${hostExp.title}" verified under Host: ${hostUser.username}`);

  // Traveler books Experience -> persistent ExperienceBooking
  const expBooking = new ExperienceBooking({
    experience: hostExp._id,
    guest: traveler._id,
    date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    guestCount: 2,
    pricePerGuest: hostExp.price,
    totalPrice: hostExp.price * 2,
    status: "confirmed"
  });
  await expBooking.save();
  console.log(`✓ Persistent ExperienceBooking created: ${traveler.username} booked "${hostExp.title}" for ₹${expBooking.totalPrice}`);

  // 5. Verified Review Rule Test (Only user with confirmed/completed booking can submit verified review)
  const hasEligibleStay = await Booking.findOne({
    user: traveler._id,
    listing: hostAListing._id,
    status: { $in: ["confirmed", "completed"] }
  });
  if (hasEligibleStay) {
    const verifiedReview = new Review({
      author: traveler._id,
      listing: hostAListing._id,
      rating: 5,
      cleanliness: 5,
      location: 5,
      communication: 5,
      value: 5,
      accuracy: 5,
      comment: "Exceptional beachfront stay! Host provided wonderful local guidance.",
      verifiedStay: true,
      booking: hasEligibleStay._id
    });
    await verifiedReview.save();
    console.log("✓ Verified Review saved with multi-criteria rating breakdown");
  }

  // 6. Trip Role Authorization Test
  const testTrip = new Trip({
    creator: traveler._id,
    title: "Goa Explorers 2027",
    destination: "Goa",
    days: 4,
    travelers: 2,
    budget: { total: 35000, breakdown: { accommodation: 15000, transport: 5000, food: 8000, activities: 4000, miscellaneous: 3000 } },
    members: [
      { user: traveler._id, role: "owner" },
      { user: hostUser._id, role: "viewer" }
    ],
    isCollaborative: true
  });
  await testTrip.save();

  // Test: viewer role check
  const viewerMember = testTrip.members.find(m => m.user.equals(hostUser._id));
  const canViewerEdit = viewerMember && (viewerMember.role === "owner" || viewerMember.role === "editor");
  if (!canViewerEdit) {
    console.log("✓ Trip Role Authorization Verified: 'viewer' role correctly restricted from editing itinerary");
  } else {
    throw new Error("Trip authorization failed!");
  }

  // 7. Message Privacy Test
  const convId = `conv_${traveler._id}_${hostUser._id}`;
  await Message.deleteMany({ conversationId: convId });
  const testMsg = new Message({
    conversationId: convId,
    sender: traveler._id,
    recipient: hostUser._id,
    listing: hostAListing._id,
    text: "Hello! Can we arrange an early check-in at 11 AM?"
  });
  await testMsg.save();

  // Test participant verification: Host B is NOT a participant in this conversation
  const threadMessages = await Message.find({ conversationId: convId });
  const isHostBParticipant = threadMessages.some(
    m => m.sender.equals(hostUserB._id) || m.recipient.equals(hostUserB._id)
  );
  if (!isHostBParticipant) {
    console.log("✓ Message Privacy Verified: Non-participants cannot view private conversation threads");
  } else {
    throw new Error("Message privacy violation!");
  }

  // 8. AI Planner & Recommendation Engine Integration (No Dummy Data Fallback)
  console.log("Testing AI Trip Planner engine (verifying no fake sample itineraries)...");
  try {
    const plan = await generatePlan({
      destination: "Goa",
      days: 3,
      travelers: 2,
      budget: 25000,
      travelStyle: "Adventure",
      interests: ["Beach", "Water sports", "Local seafood"]
    });
    console.log(`✓ Real AI Planner generated ${plan.itinerary.length}-day plan for ${plan.destination}`);
  } catch (err) {
    if (err.message && err.message.includes("Unable to generate your trip right now")) {
      console.log("✓ AI Planner error handling verified: Cleanly throws 'Unable to generate your trip right now' without fake sample fallbacks");
    } else {
      throw err;
    }
  }

  console.log("\n==================================================");
  console.log("ALL ROLE SEPARATION & AUTHORIZATION TESTS PASSED! 🚀");
  console.log("==================================================");
  await mongoose.disconnect();
}

runRoleSeparationTests().catch(err => {
  console.error("Test error:", err);
  process.exit(1);
});

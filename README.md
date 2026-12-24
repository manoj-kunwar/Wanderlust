<div align="center">

# 🏡 Wanderlust — Property Rental & Travel Platform

**A production-deployed, full-stack Airbnb-style marketplace for stays, experiences and AI-assisted trip planning.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-staynest--btlq.onrender.com-22D3EE?style=for-the-badge&logo=render&logoColor=white)](https://staynest-btlq.onrender.com)
[![Node.js](https://img.shields.io/badge/Node.js-20.x-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/Express-4.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)

<img src="assets/preview.jpg" alt="Wanderlust preview" width="100%" />

</div>

## 📖 Overview

**Wanderlust** is a full-stack property hosting and travel platform built on the **MVC pattern** with Node.js, Express, MongoDB and server-rendered EJS views. Travellers can discover stays, filter and sort them, book date ranges with server-side pricing, save wishlists, book local experiences, message hosts and plan whole trips with an AI itinerary planner. Hosts get their own dashboard for listings, bookings, availability and earnings.

The application is deployed on **Render** with **MongoDB Atlas**, **Cloudinary** for media storage and **Mapbox** for interactive maps.

> **Live:** [staynest-btlq.onrender.com](https://staynest-btlq.onrender.com) — hosted on Render's free tier, so the first request may take a few seconds to wake up.

---

## ✨ Key Features

### 🛏️ Stays & Discovery
- **Search & filter** listings by keyword, category, price range and more, with sorting
- **Category browsing** (trending, rooms, iconic cities, mountains, amazing pools, farms, domes, boats and more)
- **Listings with Mapbox GL maps**, geocoded locations and image galleries
- **Reviews & ratings** — authenticated users can create and delete their own reviews
- **Wishlists** — create multiple wishlists, toggle saved stays and manage them in one place

### 🧾 Booking Engine
- Date-range booking with **server-side validation** and overlap checks
- Automatic **nightly pricing, fees & taxes (12%) and total calculation**
- Unique booking codes (`WL-XXXXXXX`), status lifecycle (`confirmed`, `cancelled`, `completed`, …)
- **Printable booking confirmation / invoice** page
- **Trip management** — upcoming and past bookings with cancellation support
- Compound MongoDB index on `{ listing, checkIn, checkOut }` to make availability lookups fast

### 🎟️ Experiences & Social
- Browse and book **local experiences** hosted by locals
- **Direct messaging** between guests and hosts with conversation threads
- **In-app notifications** for bookings, messages and activity, with unread counters

### 🤖 AI Trip Planner
- Generates structured, day-by-day itineraries with **Google Gemini**, grounded in real listings and experiences from the platform
- Group trip planning: invite members, **vote on activities**, comment and edit
- Budget tracking and AI-assisted plan modification (`/trips/plan/:id/ai-modify`)
- Graceful fallback itinerary generation when no AI key is configured

### 📊 Host Dashboard
- Host **dashboard, listings, bookings and experiences** in one place
- **Availability calendar** to block and unblock dates
- **Earnings overview** for hosted stays

### 🔐 Authentication & Security
- **Passport.js** local authentication with `passport-local-mongoose`
- Sessions persisted in **MongoDB** via `connect-mongo`
- Route-level **authorization guards** (`isLoggedIn`, `isHost`, `isOwner`, `isReviewAuthor`)
- Server-side schema validation with **Joi**
- Secrets via environment variables (`.env.example` included)

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | EJS, ejs-mate, Bootstrap 5, Font Awesome, vanilla JS, Mapbox GL JS |
| **Backend** | Node.js (20.x), Express.js, REST APIs, MVC architecture |
| **Database** | MongoDB, Mongoose ODM, MongoDB Atlas, connect-mongo session store |
| **Auth & Security** | Passport.js, passport-local-mongoose, express-session, Joi validation, ownership middleware |
| **Media & Maps** | Multer, Multer-Cloudinary, Cloudinary (with WebP optimization), Mapbox SDK |
| **AI** | Google Gemini API (AI trip planner) |
| **Deployment** | Render, MongoDB Atlas |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U[Browser / EJS Views] -->|HTTP + Session Cookie| E[Express App]
    E --> MW[Passport Session · Validation · Ownership Guards]
    MW --> R[13 Route Modules]
    R --> C[Controllers]
    C --> M[(MongoDB Atlas)]
    C --> S[Services: AI Planner · Recommendations]
    S --> G[Google Gemini API]
    C --> CL[Cloudinary Media]
    C --> MB[Mapbox Geocoding]
    M --- ST[(Mongo Session Store)]
```

**Request flow:** `routes/` defines endpoints → middleware chain (`middleware.js`) handles auth, validation and ownership → `controllers/` contain business logic → `models/` persist via Mongoose → `views/` render EJS pages.

### Project Structure

```
Wanderlust/
├── app.js                  # Express app, middleware, route mounting, error handling
├── cloudConfig.js          # Cloudinary + Multer storage configuration
├── middleware.js           # Auth, ownership, validation guards
├── schema.js               # Joi validation schemas
├── controllers/            # listing, booking, experience, trip, wishlist, host, message…
├── models/                 # Mongoose schemas (Listing, Booking, User, Trip, Wishlist…)
├── routes/                 # 13 Express routers (68 route definitions)
├── services/               # aiPlannerService.js · recommendationService.js
├── views/                  # EJS pages & partials (listings, bookings, host, trips…)
├── public/                 # CSS & client-side JS (maps, scripts)
├── init/                   # Sample data + seed script
├── utils/                  # ExpressError, wrapAsync
└── test_wanderlust.js      # Smoke test suite
```

### Data Models

| Model | Purpose |
|---|---|
| `Listing`, `Review`, `User` | Core marketplace entities with reviews and ownership |
| `Booking`, `Experience`, `ExperienceBooking` | Stays, experiences and their reservations |
| `Trip` | AI-generated itineraries with members, activities, votes, comments and budget |
| `Wishlist` | User-curated collections of saved listings |
| `Message`, `Notification` | Guest ↔ host messaging and in-app notifications |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js 20.x**
- **MongoDB** (local instance or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster)
- Free accounts for **Cloudinary**, **Mapbox** and (optionally) **Google Gemini**

### 1. Clone & install
```bash
git clone https://github.com/manoj-kunwar/Wanderlust.git
cd Wanderlust
npm install
```

### 2. Configure environment variables
Create a `.env` file in the project root:

```env
ATLASDB_URL=mongodb+srv://<user>:<password>@<cluster>/wanderlust
SESSION_SECRET=your_session_secret

CLOUD_NAME=your_cloudinary_cloud_name
CLOUD_API_KEY=your_cloudinary_api_key
CLOUD_API_SECRET=your_cloudinary_api_secret

MAP_TOKEN=your_mapbox_access_token

# Optional — AI trip planner falls back gracefully if omitted
AI_API_KEY=your_google_gemini_api_key

PORT=8080
```

### 3. Seed sample listings (optional)
With a local MongoDB running on `mongodb://127.0.0.1:27017/wanderlust`:
```bash
node init/index.js
```

### 4. Run the app
```bash
npm start
# → http://localhost:8080
```

### 5. Run the smoke tests
```bash
npm test
```

---

## 🧭 API & Route Overview

| Route group | Base path | Highlights |
|---|---|---|
| Listings | `/listings` | CRUD, search, filters, sorting, image uploads |
| Reviews | `/listings/:id/reviews` | Create / delete reviews (author-guarded) |
| Bookings & trips | `/bookings`, `/trips` | Create booking, confirmation, cancel, my trips |
| Experiences | `/experiences` | CRUD, book experiences |
| AI Trip Planner | `/ai-planner`, `/trips/plan/:id` | Generate, modify, vote, comment, budget, members |
| Wishlists | `/wishlists` | CRUD, toggle saved listings |
| Host tools | `/host` | Dashboard, listings, bookings, calendar, availability, earnings |
| Messages | `/messages` | Conversations and sending messages |
| Notifications | `/notifications` | List, mark read, mark all read, clear all |
| Auth & profile | `/register`, `/login`, `/logout`, `/profile` | Passport auth, profile, travel personality |

---

## ⚙️ Engineering Highlights

- **MVC architecture at scale** — 13 route modules and 60+ route handlers cleanly separated into routes → controllers → models, with centralized error handling.
- **Booking correctness** — server-side date validation, overlap prevention and pricing calculation; compound index on `{ listing, checkIn, checkOut }` for availability queries.
- **Media pipeline** — Multer + Cloudinary integration processing 500+ image uploads with automatic WebP optimization.
- **Geospatial UX** — Mapbox geocoding and interactive maps for listings and destinations.
- **Resilient AI features** — Gemini-powered itinerary planning with a deterministic fallback when the API key is missing.
- **Production hardening** — session store in MongoDB, `httpOnly` cookies, Joi validation, ownership checks on every protected resource, and a guard that refuses to seed in production.
- **Performance** — compound indexes across bookings, reviews, wishlists, notifications and trips; deployed with sub-300ms average API response time under 100+ concurrent sessions.

---

## 🗺️ Roadmap

- [ ] Online payment gateway integration for bookings
- [ ] Real-time chat with WebSockets
- [ ] Host payout & invoicing dashboard
- [ ] Automated end-to-end test suite (Playwright)

---

## 👤 Author

**Manoj Kunwar** — B.Tech CSE '27, Parul University

[![Portfolio](https://img.shields.io/badge/Portfolio-000000?style=flat-square&logo=vercel&logoColor=white)](https://portfolio-three-ashen-84.vercel.app)
[![GitHub](https://img.shields.io/badge/GitHub-manoj--kunwar-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/manoj-kunwar)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-manoj--kunwar56-0A66C2?style=flat-square&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/manoj-kunwar56)

---

<div align="center">
  <i>If you like this project, consider giving it a ⭐ — it helps a lot!</i>
</div>

const mongoose = require("mongoose");
const initData = require("./data.js");
const Listing = require("../models/listing.js");


const MONGO_URL = "mongodb://127.0.0.1:27017/wanderlust";


main()
.then(() => {
    console.log("connected to DB");
})

.catch((err) => {
    console.log(err);
});


async function main() {
    await mongoose.connect(MONGO_URL);
}

const initDB = async () => {
    if (process.env.NODE_ENV === "production") {
        console.error("Refusing to seed database in production environment.");
        return;
    }
    await Listing.deleteMany({});
    initData.data = initData.data.map((obj) => ({...obj, 
        owner:"698a02df961928e7a9effb32",
    }));
    await Listing.insertMany(initData.data);
    console.log("data was initialized");

};

initDB();

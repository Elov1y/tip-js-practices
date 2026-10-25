import "./event-loop.js";
Promise.resolve().then(() => console.log("G: собственная микрозадача"));